/**
 * APP.JS - Inicialização e orquestração da aplicação
 * VERSÃO CORRIGIDA - Erros críticos resolvidos
 * ============================================================================
 */

import { CONFIG } from './config.js';
import { initializeStorage, FavoritesManager, HeardManager, HistoryManager, ThemeManager } from './storage.js';
import { DataManager, ApiQuota } from './data.js';
import { AudioPlayer, PlayerEvents } from './player.js';
import { Router, RouterEvents } from './router.js';
import { DOM, EpisodeRenderer, Feedback, SpecialtyParser } from './ui.js';

/**
 * Estado global da aplicação
 */
class AppState {
  static catalog = null;
  static tracksMap = {};
  static episodesFlat = [];
  static currentTrackKey = null;
  static openSpecialties = new Set();
  static openSyndromes = new Set();
  static openConditions = new Set();
  static searchQuery = '';
  static favoritesOnly = false;
  static player = null;
}

/**
 * Inicializa aplicação
 */
async function initializeApp() {
  console.log('🎙️ R.A.P.I.D.I.M - Inicializando...');

  // 1. Inicializar armazenamento
  initializeStorage();
  console.log('✓ Storage inicializado');

  // 2. Configurar rotas
  setupRoutes();
  console.log('✓ Rotas configuradas');

  // 3. Inicializar router
  Router.init();
  console.log('✓ Router inicializado');

  // 4. Instanciar player
  const playerContainer = document.getElementById('playerContainer');
  if (playerContainer) {
    AppState.player = new AudioPlayer('playerContainer', {
      onTrackSelect: (index, track) => {
        AppState.currentTrackKey = track.key;
        updateUIForCurrentTrack();
      }
    });
    console.log('✓ Player instanciado');

    setupPlayerListeners();
  }

  // 5. Carregar dados iniciais
  await loadData();
  console.log('✓ Dados carregados');

  // 6. Setup global listeners
  setupGlobalListeners();
  console.log('✓ Global listeners configurados');

  // 7. Renderizar página inicial
  const initialRoute = Router.getCurrent();
  await Router.navigate(initialRoute, true);

  console.log('🎙️ Aplicação pronta!');
}

/**
 * Configura rotas da aplicação
 */
function setupRoutes() {
  Router.register(CONFIG.ROUTES.HOME, async () => {
    await renderHome();
  });

  Router.register(CONFIG.ROUTES.CATALOG, async () => {
    await renderCatalog();
  });
}

/**
 * Carrega dados (episodes.json e release)
 */
async function loadData() {
  try {
    const main = DOM.$('main');

    if (main) {
      Feedback.showLoading(main, 'Carregando episódios...');
    }

    const result = await DataManager.loadAll();

    AppState.catalog = result.catalog;

    // Obter array plano para o player
    AppState.episodesFlat = DataManager.getAllEpisodesFlat();
    console.log(`✓ ${AppState.episodesFlat.length} episódios em array plano`);

    // Parser: Converter estrutura hierárquica em mapa plano
    if (AppState.catalog.specialties) {
      AppState.tracksMap = SpecialtyParser.parseToTracksMap(AppState.catalog.specialties);
      console.log(`✓ Parser: ${Object.keys(AppState.tracksMap).length} episódios mapeados`);
    }

    // Passar array plano para player
    if (AppState.player && AppState.episodesFlat.length > 0) {
      AppState.player.loadPlaylist(AppState.episodesFlat);
      console.log(`✓ Player: ${AppState.episodesFlat.length} episódios carregados`);
    }

    // Verificar quota
    checkApiQuota();

    if (AppState.episodesFlat.length === 0) {
      Feedback.showError(main, 'Nenhum episódio encontrado. Verifique a conexão.');
    }

    console.log(`✓ Carregados ${AppState.episodesFlat.length} episódios`);
  } catch (error) {
    console.error('Erro ao carregar dados:', error);

    const main = DOM.$('main');
    if (main) {
      Feedback.showError(
        main,
        `Erro ao carregar episódios: ${error.message}. Tente novamente.`
      );
    }

    throw error;
  }
}

/**
 * Verifica e mostra avisos de quota da API
 */
function checkApiQuota() {
  const warning = ApiQuota.getWarningMessage();
  if (warning) {
    const quotaWarning = DOM.$('#quotaWarning');
    if (quotaWarning) {
      quotaWarning.textContent = warning;
      quotaWarning.hidden = false;
    }
  }
}

/**
 * Renderiza página HOME
 */
async function renderHome() {
  const main = DOM.$('main');
  if (!main) return;

  DOM.clear(main);

  const layout = DOM.create('div', { class: 'layout' });
  const mainColumn = DOM.create('div', { class: 'main-column' });

  const welcomePanel = DOM.create('section', { class: 'panel' });
  welcomePanel.innerHTML = `
    <h2>🏠 Bem-vindo ao R.A.P.I.D.I.M</h2>
    <p>Revisão e Atualização de Patologias e Indicações Diagnósticas Inteligentes em Medicina</p>
    <p style="color: var(--muted); font-size: 0.9rem;">
      Acesse o <a href="${CONFIG.ROUTES.CATALOG}" data-link>catálogo completo</a> para explorar todos os episódios.
    </p>
  `;

  mainColumn.append(welcomePanel);

  if (AppState.episodesFlat.length > 0) {
    const favoriteTracks = AppState.episodesFlat
      .filter(t => FavoritesManager.has(t.key))
      .slice(0, 5);

    if (favoriteTracks.length > 0) {
      const favPanel = DOM.create('section', { class: 'panel' });
      favPanel.innerHTML = `
        <div class="section-heading">
          <h2>⭐ Favoritos Recentes</h2>
          <p>${favoriteTracks.length} episódio${favoriteTracks.length !== 1 ? 's' : ''}</p>
        </div>
      `;

      const favList = DOM.create('div');
      for (const track of favoriteTracks) {
        const fakeEpisode = {
          key: track.key,
          title: track.title,
          description: track.description
        };

        const row = EpisodeRenderer.renderEpisodeRow(fakeEpisode, track, false, {
          onPlayClick: (episode, t) => playTrack(t),
          onHeardToggle: (episode, checked) => {
            if (checked) HeardManager.add(episode.key);
            else HeardManager.remove(episode.key);
          },
          onFavoriteClick: (episode, isFav) => {
            if (isFav) FavoritesManager.add(episode.key);
            else FavoritesManager.remove(episode.key);
            renderHome();
          }
        });
        favList.append(row);
      }

      favPanel.append(favList);
      mainColumn.append(favPanel);
    }
  }

  const sidebar = DOM.create('aside', { class: 'panel sidebar' });
  sidebar.innerHTML = `
    <div class="section-heading">
      <h2>🕘 Histórico</h2>
      <p id="historyCount">Seus últimos episódios</p>
    </div>
  `;

  const historyList = DOM.create('div', { class: 'history-list' });
  renderHistory(historyList);
  sidebar.append(historyList);

  layout.append(mainColumn, sidebar);
  main.append(layout);
}

/**
 * Renderiza página CATÁLOGO
 */
async function renderCatalog() {
  const main = DOM.$('main');
  if (!main) return;

  DOM.clear(main);

  const toolbar = DOM.create('div', { class: 'toolbar' });

  const searchInput = DOM.create('input', {
    attrs: {
      type: 'search',
      placeholder: '🔎 Buscar áudio, síndrome ou condição…',
      id: 'searchCatalog'
    }
  });

  const favBtn = DOM.create('button', {
    class: 'btn',
    text: '☆ Favoritos',
    attrs: { type: 'button', id: 'favoritesBtn' }
  });

  favBtn.addEventListener('click', () => {
    AppState.favoritesOnly = !AppState.favoritesOnly;
    favBtn.setAttribute('aria-pressed', String(AppState.favoritesOnly));
    favBtn.textContent = AppState.favoritesOnly ? '★ Todos' : '☆ Favoritos';
    renderEpisodesList();
  });

  searchInput.addEventListener('input', (e) => {
    AppState.searchQuery = e.target.value;
    renderEpisodesList();
  });

  toolbar.append(searchInput, favBtn);
  main.append(toolbar);

  const countContainer = DOM.create('div', {
    class: 'section-heading',
    id: 'episodeCountContainer'
  });
  main.append(countContainer);

  const container = DOM.create('div', {
    id: 'episodesList',
    class: 'episodes-container'
  });

  main.append(container);

  renderEpisodesList();
}

/**
 * Renderiza lista de episódios
 */
function renderEpisodesList() {
  const container = DOM.$('#episodesList');
  const countContainer = DOM.$('#episodeCountContainer');

  if (!container) return;

  DOM.clear(container);

  let filtered = SpecialtyParser.filterSpecialtiesWithEpisodes(
    AppState.catalog.specialties || []
  );

  if (AppState.searchQuery) {
    filtered = SpecialtyParser.filterSpecialties(filtered, AppState.searchQuery);
  }

  if (AppState.favoritesOnly) {
    filtered = SpecialtyParser.filterFavorites(filtered);
  }

  let episodeCount = 0;
  for (const specialty of filtered) {
    for (const syndrome of specialty.syndromes || []) {
      for (const condition of syndrome.conditions || []) {
        episodeCount += condition.episodes?.length || 0;
      }
    }
  }

  if (episodeCount === 0) {
    Feedback.showMessage(
      container,
      AppState.favoritesOnly
        ? 'Nenhum favorito encontrado'
        : 'Nenhum episódio encontrado com esses critérios'
    );

    if (countContainer) {
      countContainer.innerHTML = `<h2>📚 Módulos e episódios</h2><p>0 episódios</p>`;
    }
    return;
  }

  if (countContainer) {
    countContainer.innerHTML = `
      <h2>📚 Módulos e episódios</h2>
      <p>${episodeCount} episódio${episodeCount !== 1 ? 's' : ''}</p>
    `;
  }

  const accordion = EpisodeRenderer.renderSpecialtiesAccordion(filtered, AppState.tracksMap, {
    openSpecialties: AppState.openSpecialties,
    openSyndromes: AppState.openSyndromes,
    openConditions: AppState.openConditions,
    currentTrackKey: AppState.currentTrackKey,
    onPlayClick: (episode, track) => playTrack(track),
    onHeardToggle: (episode, checked) => {
      if (checked) HeardManager.add(episode.key);
      else HeardManager.remove(episode.key);
    },
    onFavoriteClick: (episode, isFav) => {
      if (isFav) FavoritesManager.add(episode.key);
      else FavoritesManager.remove(episode.key);
      renderEpisodesList();
    }
  });

  container.append(accordion);
  setupAccordionListeners();
}

/**
 * Setup de listeners para acordeom
 */
function setupAccordionListeners() {
  DOM.$$('.specialty').forEach(el => {
    el.addEventListener('toggle', () => {
      const specialtyId = el.getAttribute('data-specialty-id');
      if (el.open) {
        AppState.openSpecialties.add(specialtyId);
      } else {
        AppState.openSpecialties.delete(specialtyId);
      }
    });
  });

  DOM.$$('.syndrome').forEach(el => {
    el.addEventListener('toggle', () => {
      const specialtyId = el.closest('.specialty')?.getAttribute('data-specialty-id');
      const syndromeId = el.getAttribute('data-syndrome-id');
      const key = `${specialtyId}|||${syndromeId}`;
      if (el.open) {
        AppState.openSyndromes.add(key);
      } else {
        AppState.openSyndromes.delete(key);
      }
    });
  });

  DOM.$$('.condition').forEach(el => {
    el.addEventListener('toggle', () => {
      const specialtyId = el.closest('.specialty')?.getAttribute('data-specialty-id');
      const syndromeId = el.closest('.syndrome')?.getAttribute('data-syndrome-id');
      const conditionId = el.getAttribute('data-condition-id');
      const key = `${specialtyId}|||${syndromeId}|||${conditionId}`;
      if (el.open) {
        AppState.openConditions.add(key);
      } else {
        AppState.openConditions.delete(key);
      }
    });
  });
}

/**
 * Renderiza histórico
 */
function renderHistory(container) {
  if (!container) {
    container = DOM.$('.history-list');
  }

  DOM.clear(container);

  const recent = HistoryManager.getRecent(8);

  if (recent.length === 0) {
    const empty = DOM.create('p', {
      class: 'empty-state',
      text: 'Os episódios que você reproduzir aparecerão aqui'
    });
    container.append(empty);
    return;
  }

  for (const item of recent) {
    const track = AppState.episodesFlat.find(t => t.key === item.key);
    if (!track) continue;

    const btn = DOM.create('button', {
      class: 'history-item',
      attrs: { type: 'button' }
    });

    const icon = DOM.create('span', {
      class: 'history-play',
      text: '▶'
    });

    const meta = DOM.create('span', { class: 'history-meta' });

    const name = DOM.create('span', {
      class: 'history-name',
      text: track.title
    });

    const date = DOM.create('span', {
      class: 'history-date'
    });

    const stamp = new Date(item.playedAt);
    date.textContent = `${track.specialty} · ${stamp.toLocaleString('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short'
    })}`;

    meta.append(name, date);
    btn.append(icon, meta);

    btn.addEventListener('click', () => playTrack(track));

    container.append(btn);
  }

  const countEl = DOM.$('#historyCount');
  if (countEl) {
    countEl.textContent = `${recent.length} episódio${recent.length === 1 ? '' : 's'} recentes`;
  }
}

/**
 * Reproduz track
 */
async function playTrack(track) {
  if (!AppState.player || !track) return;

  const index = AppState.episodesFlat.findIndex(t => t.key === track.key);

  if (index >= 0) {
    await AppState.player.loadTrack(index);
  }
}

/**
 * Atualiza UI para track atual
 */
function updateUIForCurrentTrack() {
  renderEpisodesList();
}

/**
 * Setup de listeners do player
 */
function setupPlayerListeners() {
  if (!AppState.player) return;

  const container = document.getElementById('playerContainer');

  container?.addEventListener(PlayerEvents.TRACK_CHANGE, (e) => {
    AppState.currentTrackKey = e.detail.track.key;
    updateUIForCurrentTrack();
  });

  container?.addEventListener(PlayerEvents.PLAY, () => {
    updateUIForCurrentTrack();
  });

  container?.addEventListener(PlayerEvents.PAUSE, () => {
    updateUIForCurrentTrack();
  });

  container?.addEventListener(PlayerEvents.ENDED, () => {
    if (AppState.currentTrackKey) {
      HeardManager.add(AppState.currentTrackKey);
    }
  });
}

/**
 * Setup de listeners globais
 */
function setupGlobalListeners() {
  const themeBtn = DOM.$('[data-theme-toggle]');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      ThemeManager.toggle();
    });
  }

  window.addEventListener(RouterEvents.ROUTE_CHANGE, (e) => {
    console.log('Rota mudou:', e.detail.path);
  });
}

/**
 * Iniciar quando DOM estiver pronto
 */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeApp);
} else {
  initializeApp().catch(error => {
    console.error('Erro ao inicializar aplicação:', error);
  });
}

export { AppState, initializeApp };
