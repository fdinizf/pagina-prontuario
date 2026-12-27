/**
 * CONFIG.JS - Constantes e configurações globais
 * ============================================================================
 */

const APP_BASE_PATH = new URL('../', import.meta.url).pathname;

export const CONFIG = {
  // URLs dos dados
  API: {
    RELEASE: 'https://api.github.com/repos/fdinizf/pagina-prontuario/releases/tags/1.0',
    CATALOG: new URL('../episodes.json', import.meta.url).href
  },

  // Validação de áudio
  AUDIO: {
    HOSTS: new Set([
      'github.com',
      'objects.githubusercontent.com',
      'release-assets.githubusercontent.com',
      'raw.githubusercontent.com'
    ]),
    EXTENSIONS: /\.(m4a|mp3|ogg|wav)$/i,
    MAX_SIZE: 1024 * 1024 * 1024, // 1GB
    REPO_PATH: /^\/fdinizf\/pagina-prontuario\/releases\/download\//i,
    QUERY_MAX_LENGTH: 1000
  },

  // Storage
  STORAGE: {
    RELEASE_CACHE: 'prontuario:release-cache',
    RELEASE_CACHE_TTL: 60 * 60 * 1000, // 1 hora
    FAVORITES: 'prontuario:favorites',
    HEARD: 'prontuario:heard',
    BOOKMARKS: 'prontuario:bookmarks',
    HISTORY: 'prontuario:history',
    THEME: 'prontuario:theme',
    PLAYER_STATE: 'prontuario:player-state'
  },

  // Limites
  LIMITS: {
    HISTORY_MAX: 30,
    BOOKMARKS_PER_EPISODE: 100,
    BOOKMARK_TEXT_MAX: 50,
    STRING_MAX_LENGTH: 500,
    ID_MAX_LENGTH: 100
  },

  // UI
  UI: {
    DEBOUNCE_PROGRESS: 100,
    SCROLL_BEHAVIOR: 'smooth',
    ANIMATION_DURATION: 150
  },

  // Roteamento
  ROUTES: {
    HOME: APP_BASE_PATH,
    CATALOG: `${APP_BASE_PATH}#catalog`
  }
};

/**
 * Validadores
 */
export const VALIDATORS = {
  /**
   * Verifica se é uma URL de áudio válida
   */
  isValidAudioUrl(url, assetName = '') {
    if (typeof url !== 'string' || typeof assetName !== 'string') return false;

    try {
      const parsedUrl = new URL(url);

      if (parsedUrl.protocol !== 'https:') return false;
      if (parsedUrl.username || parsedUrl.password) return false;

      if (!CONFIG.AUDIO.HOSTS.has(parsedUrl.hostname.toLowerCase())) return false;

      const hasValidExt =
        CONFIG.AUDIO.EXTENSIONS.test(assetName) ||
        CONFIG.AUDIO.EXTENSIONS.test(parsedUrl.pathname);

      if (!hasValidExt) return false;

      if (parsedUrl.hostname === 'github.com') {
        if (!CONFIG.AUDIO.REPO_PATH.test(parsedUrl.pathname)) return false;
      }

      if (
        (parsedUrl.hostname === 'objects.githubusercontent.com' ||
          parsedUrl.hostname === 'release-assets.githubusercontent.com') &&
        parsedUrl.search.length > CONFIG.AUDIO.QUERY_MAX_LENGTH
      ) {
        return false;
      }

      parsedUrl.hash = '';
      return parsedUrl.href;
    } catch {
      return false;
    }
  },

  /**
   * Sanitiza array de strings
   */
  sanitizeStringArray(values) {
    if (!Array.isArray(values)) return [];

    const seen = new Set();
    const safe = [];

    for (const value of values) {
      if (typeof value === 'string') {
        const key = value.trim();
        if (
          key &&
          key.length <= CONFIG.LIMITS.STRING_MAX_LENGTH &&
          !seen.has(key)
        ) {
          seen.add(key);
          safe.push(key);
        }
      }
    }

    return safe;
  },

  /**
   * Sanitiza histórico
   */
  sanitizeHistory(values) {
    if (!Array.isArray(values)) return [];

    const seen = new Set();
    const safe = [];

    for (const item of values) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;

      if (
        typeof item.key !== 'string' ||
        !item.key.trim() ||
        item.key.length > CONFIG.LIMITS.STRING_MAX_LENGTH
      )
        continue;

      if (typeof item.playedAt !== 'string') continue;

      const date = new Date(item.playedAt);
      if (Number.isNaN(date.valueOf())) continue;

      if (seen.has(item.key)) continue;

      seen.add(item.key);
      safe.push({
        key: item.key.trim(),
        playedAt: date.toISOString()
      });
    }

    return safe.slice(0, CONFIG.LIMITS.HISTORY_MAX);
  },

  /**
   * Sanitiza bookmarks
   */
  sanitizeBookmarks(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

    const safe = {};

    for (const [key, items] of Object.entries(value)) {
      if (
        typeof key !== 'string' ||
        !key.trim() ||
        key.length > CONFIG.LIMITS.STRING_MAX_LENGTH ||
        !Array.isArray(items)
      )
        continue;

      const seen = new Set();
      const clean = [];

      for (const item of items) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;

        if (
          typeof item.id !== 'string' ||
          !item.id.trim() ||
          item.id.length > CONFIG.LIMITS.ID_MAX_LENGTH
        )
          continue;

        if (typeof item.text !== 'string') continue;

        if (typeof item.time !== 'number' || !Number.isFinite(item.time) || item.time < 0)
          continue;

        const text = item.text.trim().slice(0, CONFIG.LIMITS.BOOKMARK_TEXT_MAX);

        if (!text || seen.has(item.id)) continue;

        seen.add(item.id);
        clean.push({
          id: item.id,
          time: item.time,
          text
        });
      }

      if (clean.length) {
        safe[key.trim()] = clean.slice(0, CONFIG.LIMITS.BOOKMARKS_PER_EPISODE);
      }
    }

    return safe;
  },

  /**
   * Valida catálogo
   */
  validateCatalog(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw Error('Formato inválido em episodes.json');
    }

    if (!Array.isArray(value.rules)) value.rules = [];
    if (!Array.isArray(value.modules)) value.modules = [];
    if (!value.titles || typeof value.titles !== 'object' || Array.isArray(value.titles)) {
      value.titles = {};
    }
    if (!Array.isArray(value.episodes)) value.episodes = [];
    if (!Array.isArray(value.specialties)) value.specialties = [];

    value.rules = value.rules
      .filter(rule => rule && typeof rule.match === 'string' && typeof rule.module === 'string')
      .map(rule => ({
        ...rule,
        submodule: typeof rule.submodule === 'string' ? rule.submodule : 'Outros áudios',
        complex: typeof rule.complex === 'string' ? rule.complex : ''
      }));

    value.episodes = value.episodes
      .filter(ep => ep && typeof ep === 'object' && ep.key && ep.title)
      .map(ep => ({
        key: String(ep.key),
        title: String(ep.title),
        description: typeof ep.description === 'string' ? ep.description : '',
        sources: Array.isArray(ep.sources) ? ep.sources.map(s => String(s)) : [],
        module: typeof ep.module === 'string' ? ep.module : 'Outros',
        submodule: typeof ep.submodule === 'string' ? ep.submodule : 'Outros',
        complex: typeof ep.complex === 'string' ? ep.complex : ''
      }));

    return value;
  }
};

/**
 * Utilitários
 */
export const UTILS = {
  /**
   * Formata tempo em MM:SS
   */
  formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  },

  /**
   * Normaliza string para busca
   */
  normalize(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR');
  },

  /**
   * Compila regex com tratamento de erro
   */
  compileRegex(pattern) {
    try {
      return new RegExp(pattern, 'i');
    } catch (error) {
      console.warn('Regex inválida ignorada:', pattern, error);
      return null;
    }
  },

  /**
   * Aguarda um tempo
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  },

  /**
   * Debounce
   */
  debounce(func, delay) {
    let timeoutId;
    return function (...args) {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => func(...args), delay);
    };
  }
};

export default CONFIG;
