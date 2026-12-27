/**
 * DATA.JS - Carregamento e gerenciamento centralizado de dados
 * REFATORADO PARA ESTRUTURA HIERÁRQUICA DE 3 NÍVEIS
 * ============================================================================
 */

import { CONFIG, VALIDATORS, UTILS } from './config.js';
import { LocalStorage } from './storage.js';

/**
 * Estado global de API quota
 */
export class ApiQuota {
  static remaining = null;
  static limit = null;
  static reset = null;

  static update(response) {
    this.remaining = Number(response.headers.get('X-RateLimit-Remaining'));
    this.limit = Number(response.headers.get('X-RateLimit-Limit'));
    this.reset = Number(response.headers.get('X-RateLimit-Reset')) * 1000;

    if (!Number.isFinite(this.remaining)) this.remaining = null;
    if (!Number.isFinite(this.limit)) this.limit = null;
    if (!Number.isFinite(this.reset)) this.reset = null;
  }

  static isExhausted() {
    return this.remaining === 0;
  }

  static getWarningMessage() {
    if (this.remaining === 0 && this.reset) {
      const minutes = Math.max(0, Math.ceil((this.reset - Date.now()) / 60000));
      return `Limite da API do GitHub atingido. Novas consultas ficam indisponíveis por aproximadamente ${minutes} minuto${minutes === 1 ? '' : 's'}.`;
    }

    if (this.remaining !== null && this.remaining <= 10) {
      return `A API do GitHub está quase sem consultas: ${this.remaining}${this.limit !== null ? ` de ${this.limit}` : ''} restante${this.remaining === 1 ? '' : 's'}.`;
    }

    return null;
  }
}

/**
 * Gerenciador centralizado de dados
 */
export class DataManager {
  static catalog = null;
  static releaseAssets = [];

  /**
   * Busca JSON com tratamento de erro
   */
  static async fetchJSON(url, options = {}) {
    let response;

    try {
      response = await fetch(url, { ...options, cache: 'no-store' });
    } catch (error) {
      throw new Error('Falha de rede ao carregar os dados');
    }

    // Atualizar quota
    ApiQuota.update(response);

    // Verificar limites da API
    if (response.status === 403 || response.status === 429) {
      const reset = Number(response.headers.get('X-RateLimit-Reset'));
      const resetText = reset
        ? ` Próxima renovação estimada: ${new Date(reset * 1000).toLocaleString('pt-BR')}.`
        : '';
      throw new Error(`Limite de acesso do GitHub atingido.${resetText}`);
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    try {
      return await response.json();
    } catch (error) {
      throw new Error('Resposta recebida não é um JSON válido');
    }
  }

  /**
   * Obtém release cacheado
   */
  static getCachedRelease() {
    const cache = LocalStorage.read(CONFIG.STORAGE.RELEASE_CACHE, null);

    if (!cache || typeof cache.savedAt !== 'number') return null;

    if (Date.now() - cache.savedAt > CONFIG.STORAGE.RELEASE_CACHE_TTL) return null;

    if (!cache.value || !Array.isArray(cache.value.assets)) return null;

    return cache.value;
  }

  /**
   * Salva release em cache
   */
  static setCachedRelease(release) {
    LocalStorage.write(CONFIG.STORAGE.RELEASE_CACHE, {
      value: release,
      savedAt: Date.now()
    });
  }

  /**
   * Valida e processa catálogo (NOVA ESTRUTURA COM SPECIALTIES)
   */
  static validateAndProcessCatalog(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw Error('Formato inválido em episodes.json');
    }

    if (!Array.isArray(value.specialties)) {
      value.specialties = [];
    }

    if (!Array.isArray(value.modules)) value.modules = [];
    if (!Array.isArray(value.rules)) value.rules = [];
    if (!value.titles || typeof value.titles !== 'object' || Array.isArray(value.titles)) {
      value.titles = {};
    }

    value.version = value.version || 2;

    return value;
  }

  /**
   * Conta total de episódios na estrutura hierárquica
   */
  static countTotalEpisodes(specialties) {
    let count = 0;

    for (const specialty of specialties || []) {
      for (const syndrome of specialty.syndromes || []) {
        for (const condition of syndrome.conditions || []) {
          count += condition.episodes?.length || 0;
        }
      }
    }

    return count;
  }

  /**
   * Converte o catálogo e os assets da release em tracks reproduzíveis
   */
  static getAllEpisodesFlat() {
    const assetsByName = new Map();
    let invalidAssets = 0;
    let duplicateAssets = 0;

    for (const asset of this.releaseAssets) {
      if (!asset || typeof asset.name !== 'string' || typeof asset.browser_download_url !== 'string') {
        invalidAssets += 1;
        continue;
      }

      const url = VALIDATORS.isValidAudioUrl(asset.browser_download_url, asset.name);
      if (!url) {
        invalidAssets += 1;
        continue;
      }

      if (assetsByName.has(asset.name)) {
        duplicateAssets += 1;
      } else {
        assetsByName.set(asset.name, { ...asset, safeUrl: url });
      }
    }

    const catalogEpisodes = [];
    for (const specialty of this.catalog?.specialties || []) {
      for (const syndrome of specialty.syndromes || []) {
        for (const condition of syndrome.conditions || []) {
          for (const episode of condition.episodes || []) {
            catalogEpisodes.push({
              ...episode,
              specialty: specialty.name,
              specialtyId: specialty.id,
              syndrome: syndrome.name,
              syndromeId: syndrome.id,
              condition: condition.name,
              conditionId: condition.id,
              conditionPath: `${specialty.name} > ${syndrome.name} > ${condition.name}`,
              hierarchyPath: `${specialty.id}|||${syndrome.id}|||${condition.id}`
            });
          }
        }
      }
    }

    const tracks = [];
    const seenKeys = new Set();
    let missingAssets = 0;
    let duplicateEpisodes = 0;

    const appendTrack = episode => {
      if (typeof episode.key !== 'string' || !episode.key.trim()) return;
      const key = episode.key.trim();
      if (seenKeys.has(key)) {
        duplicateEpisodes += 1;
        return;
      }

      const releaseAsset = assetsByName.get(key);
      if (!releaseAsset) {
        missingAssets += 1;
        return;
      }

      seenKeys.add(key);
      const specialty = typeof episode.specialty === 'string' && episode.specialty ? episode.specialty : 'Outros';
      const syndrome = typeof episode.syndrome === 'string' && episode.syndrome ? episode.syndrome : 'Outros';
      const condition = typeof episode.condition === 'string' && episode.condition ? episode.condition : 'Outros';
      const episodeTitle = typeof episode.title === 'string' ? episode.title.trim() : '';
      const catalogTitle = this.catalog?.titles?.[key];

      tracks.push({
        key,
        title: episodeTitle || (typeof catalogTitle === 'string' ? catalogTitle.trim() : '') || this.titleFromFilename(key),
        description: typeof episode.description === 'string' ? episode.description : '',
        sources: Array.isArray(episode.sources) ? episode.sources : [],
        specialty,
        specialtyId: typeof episode.specialtyId === 'string' ? episode.specialtyId : '',
        syndrome,
        syndromeId: typeof episode.syndromeId === 'string' ? episode.syndromeId : '',
        condition,
        conditionId: typeof episode.conditionId === 'string' ? episode.conditionId : '',
        conditionPath: typeof episode.conditionPath === 'string' ? episode.conditionPath : `${specialty} > ${syndrome} > ${condition}`,
        hierarchyPath: typeof episode.hierarchyPath === 'string' ? episode.hierarchyPath : '',
        url: releaseAsset.safeUrl
      });
    };

    if (catalogEpisodes.length > 0) {
      for (const episode of catalogEpisodes) {
        appendTrack(episode);
      }
    } else {
      const rules = (this.catalog?.rules || [])
        .filter(rule => rule && typeof rule.match === 'string')
        .map(rule => ({ ...rule, regex: UTILS.compileRegex(rule.match) }));

      for (const name of assetsByName.keys()) {
        const rule = rules.find(item => item.regex?.test(name));
        appendTrack({
          key: name,
          title: this.catalog?.titles?.[name] || '',
          specialty: rule?.module || 'Outros',
          syndrome: rule?.submodule || 'Outros',
          condition: rule?.complex || 'Outros'
        });
      }
    }

    if (missingAssets || invalidAssets || duplicateAssets || duplicateEpisodes) {
      console.warn(
        `Playlist: ${missingAssets} episódio(s) sem asset, ${invalidAssets} asset(s) inválido(s), ${duplicateAssets} asset(s) duplicado(s) e ${duplicateEpisodes} chave(s) duplicada(s).`
      );
    }

    return tracks;
  }

  /**
   * Adiciona à seção temporária os áudios válidos da release ausentes do catálogo
   */
  static addUncataloguedReleaseAssets() {
    const specialties = this.catalog?.specialties;
    if (!Array.isArray(specialties) || specialties.length === 0) return 0;

    const catalogKeys = new Set();
    for (const specialty of specialties) {
      for (const syndrome of specialty.syndromes || []) {
        for (const condition of syndrome.conditions || []) {
          for (const episode of condition.episodes || []) {
            if (typeof episode.key === 'string') catalogKeys.add(episode.key);
          }
        }
      }
    }

    const seenAssets = new Set();
    const newEpisodes = [];
    for (const asset of this.releaseAssets) {
      if (
        !asset ||
        typeof asset.name !== 'string' ||
        !asset.name.trim() ||
        typeof asset.browser_download_url !== 'string' ||
        !VALIDATORS.isValidAudioUrl(asset.browser_download_url, asset.name) ||
        catalogKeys.has(asset.name) ||
        seenAssets.has(asset.name)
      ) {
        continue;
      }

      seenAssets.add(asset.name);
      const catalogTitle = this.catalog.titles?.[asset.name];
      newEpisodes.push({
        key: asset.name,
        title: typeof catalogTitle === 'string' && catalogTitle.trim()
          ? catalogTitle.trim()
          : this.titleFromFilename(asset.name),
        description: '',
        sources: []
      });
    }

    if (newEpisodes.length === 0) return 0;

    let specialtyId = 'NOVOS_AUDIOS';
    let suffix = 1;
    while (specialties.some(specialty => specialty.id === specialtyId)) {
      specialtyId = `NOVOS_AUDIOS_${suffix}`;
      suffix += 1;
    }

    specialties.unshift({
      id: specialtyId,
      name: 'Novos áudios',
      order: 0,
      syndromes: [{
        id: 'AGUARDANDO_CLASSIFICACAO',
        name: 'Aguardando classificação',
        conditions: [{
          id: 'SEM_CLASSIFICACAO',
          name: 'Sem classificação',
          episodes: newEpisodes
        }]
      }]
    });

    this.catalog.total_episodes = this.countTotalEpisodes(specialties);
    return newEpisodes.length;
  }

  /**
   * Carrega dados completos (release + catálogo)
   */
  static async loadAll() {
    this.catalog = null;
    this.releaseAssets = [];

    try {
      const [releaseResult, catalogResult] = await Promise.allSettled([
        this.fetchJSON(CONFIG.API.RELEASE, {
          headers: { Accept: 'application/vnd.github+json' }
        }).catch(async error => {
          const cached = this.getCachedRelease();
          if (cached) {
            console.warn('⚠️ Usando release em cache');
            return cached;
          }
          throw error;
        }),
        this.fetchJSON(CONFIG.API.CATALOG).then(cat => this.validateAndProcessCatalog(cat))
      ]);

      let loadedCatalog = {
        version: 2,
        specialties: [],
        modules: [],
        rules: [],
        titles: {}
      };
      let catalogFailed = catalogResult.status === 'rejected';

      if (!catalogFailed) {
        loadedCatalog = catalogResult.value;
      } else {
        console.warn('⚠️ Catálogo indisponível:', catalogResult.reason);
      }

      this.catalog = loadedCatalog;

      if (releaseResult.status === 'fulfilled') {
        const release = releaseResult.value;

        if (release && Array.isArray(release.assets)) {
          this.releaseAssets = release.assets;

          if (release) {
            this.setCachedRelease(release);
          }
        }
      }

      if (releaseResult.status === 'rejected') {
        throw releaseResult.reason;
      }

      this.addUncataloguedReleaseAssets();
      const totalEpisodes = this.countTotalEpisodes(loadedCatalog.specialties);

      return {
        catalog: loadedCatalog,
        catalogFailed,
        episodeCount: totalEpisodes,
        hasSpecialties: loadedCatalog.specialties && loadedCatalog.specialties.length > 0
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Busca especialidade por ID
   */
  static getSpecialtyById(specialtyId) {
    return this.catalog?.specialties?.find(s => s.id === specialtyId) || null;
  }

  /**
   * Busca síndrome por ID
   */
  static getSyndromeById(specialtyId, syndromeId) {
    const specialty = this.getSpecialtyById(specialtyId);
    return specialty?.syndromes?.find(s => s.id === syndromeId) || null;
  }

  /**
   * Busca condição por ID
   */
  static getConditionById(specialtyId, syndromeId, conditionId) {
    const syndrome = this.getSyndromeById(specialtyId, syndromeId);
    return syndrome?.conditions?.find(c => c.id === conditionId) || null;
  }

  /**
   * Busca episódio por chave (arquivo)
   */
  static getEpisodeByKey(key) {
    if (!this.catalog?.specialties) return null;

    for (const specialty of this.catalog.specialties) {
      for (const syndrome of specialty.syndromes || []) {
        for (const condition of syndrome.conditions || []) {
          const episode = condition.episodes?.find(ep => ep.key === key);
          if (episode) return episode;
        }
      }
    }

    return null;
  }

  /**
   * Obtém título de um episódio
   */
  static getTitleForEpisode(key) {
    if (this.catalog?.titles?.[key]) {
      return this.catalog.titles[key];
    }

    const episode = this.getEpisodeByKey(key);
    if (episode?.title) {
      return episode.title;
    }

    return this.titleFromFilename(key);
  }

  /**
   * Extrai título do nome do arquivo
   */
  static titleFromFilename(file) {
    return file
      .replace(/\.(m4a|mp3|ogg|wav)$/i, '')
      .replace(/[._-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
}

export default DataManager;
