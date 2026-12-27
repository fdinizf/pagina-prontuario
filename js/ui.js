/**
 * UI.JS - Utilitários de renderização e manipulação de DOM
 * ADAPTADO PARA ESTRUTURA HIERÁRQUICA DE 3 NÍVEIS
 * ============================================================================
 */

import { UTILS } from './config.js';
import { FavoritesManager, HeardManager, BookmarksManager } from './storage.js';

/**
 * Helpers para manipulação de DOM
 */
export const DOM = {
  /**
   * Seleciona elemento
   */
  $(selector) {
    return document.querySelector(selector);
  },

  /**
   * Seleciona todos
   */
  $$(selector) {
    return document.querySelectorAll(selector);
  },

  /**
   * Cria elemento
   */
  create(tag, options = {}) {
    const element = document.createElement(tag);

    if (options.id) element.id = options.id;
    if (options.class) element.className = options.class;
    if (options.text) element.textContent = options.text;
    if (options.html) element.innerHTML = options.html;
    if (options.attrs) {
      Object.entries(options.attrs).forEach(([key, value]) => {
        element.setAttribute(key, value);
      });
    }

    return element;
  },

  /**
   * Adiciona classe
   */
  addClass(element, className) {
    if (element) element.classList.add(className);
  },

  /**
   * Remove classe
   */
  removeClass(element, className) {
    if (element) element.classList.remove(className);
  },

  /**
   * Toggle classe
   */
  toggleClass(element, className) {
    if (element) element.classList.toggle(className);
  },

  /**
   * Verifica classe
   */
  hasClass(element, className) {
    return element?.classList.contains(className) || false;
  },

  /**
   * Mostra elemento
   */
  show(element) {
    if (element) element.style.display = '';
  },

  /**
   * Esconde elemento
   */
  hide(element) {
    if (element) element.style.display = 'none';
  },

  /**
   * Limpa conteúdo
   */
  clear(element) {
    if (element) element.innerHTML = '';
  },

  /**
   * Substitui conteúdo
   */
  setHTML(element, html) {
    if (element) element.innerHTML = html;
  },

  /**
   * Define texto
   */
  setText(element, text) {
    if (element) element.textContent = text;
  }
};

/**
 * Renderizador de episódios para NOVA ESTRUTURA (3 níveis)
 */
export class EpisodeRenderer {
  /**
   * Renderiza card de episódio (para catálogo)
   */
  static renderEpisodeCard(episode, track, options = {}) {
    const isFavorite = FavoritesManager.has(episode.key);
    const isHeard = HeardManager.has(episode.key);
    const bookmarks = BookmarksManager.getForEpisode(episode.key);

    const card = DOM.create('div', {
      class: 'episode-card'
    });

    const header = DOM.create('div', { class: 'episode-card-header' });

    const titleBtn = DOM.create('button', {
      class: 'episode-title',
      text: episode.title || track?.title || episode.key,
      attrs: { type: 'button' }
    });

    if (options.onPlayClick) {
      titleBtn.addEventListener('click', () => options.onPlayClick(episode, track));
    }

    const favBtn = DOM.create('button', {
      class: `fav ${isFavorite ? 'active' : ''}`,
      text: isFavorite ? '♥' : '♡',
      attrs: { type: 'button' }
    });

    if (options.onFavoriteClick) {
      favBtn.addEventListener('click', () => {
        options.onFavoriteClick(episode, !isFavorite);
        DOM.toggleClass(favBtn, 'active');
        favBtn.textContent = DOM.hasClass(favBtn, 'active') ? '♥' : '♡';
      });
    }

    header.append(titleBtn, favBtn);

    const description = DOM.create('p', {
      class: 'episode-description',
      text: episode.description || 'Sem descrição disponível'
    });

    let sourcesHTML = '';
    if (episode.sources && episode.sources.length > 0) {
      sourcesHTML = `
        <details class="episode-sources">
          <summary>📚 ${episode.sources.length} fonte${episode.sources.length !== 1 ? 's' : ''}</summary>
          <ul>
            ${episode.sources.map(source => `<li>${source}</li>`).join('')}
          </ul>
        </details>
      `;
    }

    const metaText = track?.conditionPath
      ? `${track.conditionPath}`
      : 'Sem classificação';

    const meta = DOM.create('div', {
      class: 'episode-meta',
      html: `
        <span class="badge">${metaText}</span>
        ${isHeard ? '<span class="badge heard">✓ Ouvido</span>' : ''}
        ${bookmarks.length > 0 ? `<span class="badge primary">${bookmarks.length} 📌</span>` : ''}
      `
    });

    const controls = DOM.create('div', { class: 'episode-controls' });

    const playBtn = DOM.create('button', {
      class: 'btn',
      text: '▶ Reproduzir',
      attrs: { type: 'button' }
    });

    if (options.onPlayClick) {
      playBtn.addEventListener('click', () => options.onPlayClick(episode, track));
    }

    controls.append(playBtn);

    card.append(header, description);
    if (sourcesHTML) {
      card.innerHTML += sourcesHTML;
    }
    card.append(meta, controls);

    return card;
  }

  /**
   * Renderiza item de episódio em linha (para lista accordion)
   */
  static renderEpisodeRow(episode, track, isPlaying = false, options = {}) {
    const isFavorite = FavoritesManager.has(episode.key);
    const isHeard = HeardManager.has(episode.key);

    const row = DOM.create('div', {
      class: `audio-row ${isPlaying ? 'is-playing' : ''}`
    });

    const playBtn = DOM.create('button', {
      class: 'episode-play',
      text: isPlaying ? '⏸' : '▶',
      attrs: { type: 'button' }
    });

    if (options.onPlayClick) {
      playBtn.addEventListener('click', () => options.onPlayClick(episode, track));
    }

    const titleBtn = DOM.create('button', {
      class: `episode-title ${isPlaying ? 'current' : ''}`,
      text: episode.title || episode.key,
      attrs: { type: 'button' }
    });

    if (options.onPlayClick) {
      titleBtn.addEventListener('click', () => options.onPlayClick(episode, track));
    }

    const heardLabel = DOM.create('label', {
      class: 'heard'
    });

    const heardCheck = DOM.create('input', {
      attrs: {
        type: 'checkbox',
        checked: isHeard
      }
    });

    if (options.onHeardToggle) {
      heardCheck.addEventListener('change', () => {
        options.onHeardToggle(episode, heardCheck.checked);
      });
    }

    heardLabel.append(heardCheck, document.createTextNode(' Ouvido'));

    const favBtn = DOM.create('button', {
      class: `fav ${isFavorite ? 'active' : ''}`,
      text: isFavorite ? '♥' : '♡',
      attrs: { type: 'button' }
    });

    if (options.onFavoriteClick) {
      favBtn.addEventListener('click', () => {
        options.onFavoriteClick(episode, !isFavorite);
        DOM.toggleClass(favBtn, 'active');
        favBtn.textContent = DOM.hasClass(favBtn, 'active') ? '♥' : '♡';
      });
    }

    row.append(playBtn, titleBtn, heardLabel, favBtn);
    return row;
  }

  /**
   * Renderiza acordeom COMPLETO para nova estrutura (3 níveis)
   */
  static renderSpecialtiesAccordion(specialties, tracksMap, options = {}) {
    const container = DOM.create('div', { class: 'specialties-container' });

    for (const specialty of specialties) {
      const specialtyDetails = DOM.create('details', {
        class: 'specialty',
        attrs: { 'data-specialty-id': specialty.id }
      });

      if (options.openSpecialties?.has(specialty.id)) {
        specialtyDetails.open = true;
      }

      const specialtySummary = DOM.create('summary', { class: 'specialty-summary' });
      const specialtyTitleSpan = DOM.create('span', { text: specialty.name });
      const specialtyCountSpan = DOM.create('span', {
        class: 'specialty-count',
        text: `${this.countEpisodes(specialty)} episódio(s)`
      });

      specialtySummary.append(specialtyTitleSpan, specialtyCountSpan);
      specialtyDetails.append(specialtySummary);

      for (const syndrome of specialty.syndromes || []) {
        const syndromeDetails = DOM.create('details', {
          class: 'syndrome',
          attrs: { 'data-syndrome-id': syndrome.id }
        });

        const syndromeStateKey = `${specialty.id}|||${syndrome.id}`;
        if (options.openSyndromes?.has(syndromeStateKey)) {
          syndromeDetails.open = true;
        }

        const syndromeSummary = DOM.create('summary', { class: 'syndrome-summary' });
        const syndromeTitleSpan = DOM.create('span', { text: syndrome.name });
        const syndromeCountSpan = DOM.create('span', {
          class: 'syndrome-count',
          text: `${this.countEpisodesInSyndrome(syndrome)} episódio(s)`
        });

        syndromeSummary.append(syndromeTitleSpan, syndromeCountSpan);
        syndromeDetails.append(syndromeSummary);

        for (const condition of syndrome.conditions || []) {
          const conditionDetails = DOM.create('details', {
            class: 'condition',
            attrs: { 'data-condition-id': condition.id }
          });

          const conditionStateKey = `${specialty.id}|||${syndrome.id}|||${condition.id}`;
          if (options.openConditions?.has(conditionStateKey)) {
            conditionDetails.open = true;
          }

          const conditionSummary = DOM.create('summary', { class: 'condition-summary' });
          const conditionTitleSpan = DOM.create('span', { text: condition.name });
          const conditionCountSpan = DOM.create('span', {
            class: 'condition-count',
            text: `${condition.episodes?.length || 0} episódio(s)`
          });

          conditionSummary.append(conditionTitleSpan, conditionCountSpan);
          conditionDetails.append(conditionSummary);

          for (const episode of condition.episodes || []) {
            const track = tracksMap[episode.key];
            const isPlaying = options.currentTrackKey === episode.key;

            const row = this.renderEpisodeRow(episode, track, isPlaying, {
              onPlayClick: options.onPlayClick,
              onHeardToggle: options.onHeardToggle,
              onFavoriteClick: options.onFavoriteClick
            });

            conditionDetails.append(row);
          }

          syndromeDetails.append(conditionDetails);
        }

        specialtyDetails.append(syndromeDetails);
      }

      container.append(specialtyDetails);
    }

    return container;
  }

  /**
   * Conta total de episódios em uma especialidade
   */
  static countEpisodes(specialty) {
    let count = 0;
    for (const syndrome of specialty.syndromes || []) {
      count += this.countEpisodesInSyndrome(syndrome);
    }
    return count;
  }

  /**
   * Conta total de episódios em uma síndrome
   */
  static countEpisodesInSyndrome(syndrome) {
    let count = 0;
    for (const condition of syndrome.conditions || []) {
      count += condition.episodes?.length || 0;
    }
    return count;
  }
}

/**
 * Utilitários de feedback
 */
export const Feedback = {
  /**
   * Mostra loading
   */
  showLoading(element, message = 'Carregando...') {
    if (element) {
      element.innerHTML = `
        <div class="loading" style="text-align: center; padding: 2rem; color: var(--muted);">
          <p>${message}</p>
          <div style="font-size: 2rem; animation: spin 1s linear infinite;">⏳</div>
        </div>
      `;
    }
  },

  /**
   * Mostra erro
   */
  showError(element, message = 'Erro ao carregar dados') {
    if (element) {
      element.innerHTML = `
        <div class="error" style="padding: 2rem; color: #ffb1bf; background: color-mix(in srgb, #ffb1bf 10%, var(--panel)); border-radius: 10px; border-left: 4px solid #ffb1bf;">
          <strong>❌ Erro</strong>
          <p>${message}</p>
          <button onclick="location.reload()" class="btn" style="margin-top: 1rem;">
            🔄 Recarregar página
          </button>
        </div>
      `;
    }
  },

  /**
   * Mostra mensagem
   */
  showMessage(element, message, type = 'info') {
    if (element) {
      const bg =
        type === 'error'
          ? '#ffb1bf33'
          : type === 'success'
            ? '#00ff0033'
            : '#42ded233';
      const color =
        type === 'error' ? '#ffb1bf' : type === 'success' ? '#00ff00' : '#42ded2';

      element.innerHTML = `
        <div style="padding: 1rem; background: ${bg}; border-left: 4px solid ${color}; border-radius: 8px; color: var(--text);">
          ${message}
        </div>
      `;
    }
  }
};

/**
 * Parser de Especialidades - Converte dados do episodes.json para tracksMap
 */
export class SpecialtyParser {
  /**
   * Filtra especialidades sem episódios sem alterar o catálogo original
   */
  static filterSpecialtiesWithEpisodes(specialties) {
    return specialties.filter(specialty =>
      specialty.syndromes?.some(syndrome =>
        syndrome.conditions?.some(condition => condition.episodes?.length > 0)
      )
    );
  }

  /**
   * Converte array de especialidades em um mapa plano de tracks
   */
  static parseToTracksMap(specialties) {
    const tracksMap = {};

    for (const specialty of specialties) {
      for (const syndrome of specialty.syndromes || []) {
        for (const condition of syndrome.conditions || []) {
          for (const episode of condition.episodes || []) {
            tracksMap[episode.key] = {
              key: episode.key,
              title: episode.title || episode.key,
              description: episode.description || '',
              sources: episode.sources || [],
              specialty: specialty.name,
              specialtyId: specialty.id,
              syndrome: syndrome.name,
              syndromeId: syndrome.id,
              condition: condition.name,
              conditionId: condition.id,
              conditionPath: `${specialty.name} > ${syndrome.name} > ${condition.name}`,
              hierarchyPath: `${specialty.id}|||${syndrome.id}|||${condition.id}`
            };
          }
        }
      }
    }

    return tracksMap;
  }

  /**
   * Filtra especialidades por query de busca
   */
  static filterSpecialties(specialties, query) {
    if (!query || query.trim() === '') {
      return specialties;
    }

    const q = UTILS.normalize(query.trim());
    const filtered = [];

    for (const specialty of specialties) {
      const filteredSyndromes = [];

      for (const syndrome of specialty.syndromes || []) {
        const filteredConditions = [];

        for (const condition of syndrome.conditions || []) {
          const filteredEpisodes = condition.episodes?.filter(ep => {
            const searchText = UTILS.normalize(
              `${ep.title} ${ep.description} ${condition.name} ${syndrome.name} ${specialty.name}`
            );
            return searchText.includes(q);
          }) || [];

          if (filteredEpisodes.length > 0) {
            filteredConditions.push({
              ...condition,
              episodes: filteredEpisodes
            });
          }
        }

        if (filteredConditions.length > 0) {
          filteredSyndromes.push({
            ...syndrome,
            conditions: filteredConditions
          });
        }
      }

      if (filteredSyndromes.length > 0) {
        filtered.push({
          ...specialty,
          syndromes: filteredSyndromes
        });
      }
    }

    return filtered;
  }

  /**
   * Filtra especialidades por favoritos
   */
  static filterFavorites(specialties) {
    const filtered = [];

    for (const specialty of specialties) {
      const filteredSyndromes = [];

      for (const syndrome of specialty.syndromes || []) {
        const filteredConditions = [];

        for (const condition of syndrome.conditions || []) {
          const filteredEpisodes = condition.episodes?.filter(ep =>
            FavoritesManager.has(ep.key)
          ) || [];

          if (filteredEpisodes.length > 0) {
            filteredConditions.push({
              ...condition,
              episodes: filteredEpisodes
            });
          }
        }

        if (filteredConditions.length > 0) {
          filteredSyndromes.push({
            ...syndrome,
            conditions: filteredConditions
          });
        }
      }

      if (filteredSyndromes.length > 0) {
        filtered.push({
          ...specialty,
          syndromes: filteredSyndromes
        });
      }
    }

    return filtered;
  }
}

export default { DOM, EpisodeRenderer, Feedback, SpecialtyParser };
