/**
 * STORAGE.JS - Wrapper para localStorage com validação
 * ============================================================================
 */

import { CONFIG, VALIDATORS } from './config.js';

/**
 * Verifica disponibilidade de localStorage
 */
export const isStorageAvailable = (() => {
  try {
    const test = '__prontuario_storage_test__';
    localStorage.setItem(test, '1');
    localStorage.removeItem(test);
    return true;
  } catch (error) {
    console.warn('localStorage indisponível:', error);
    return false;
  }
})();

/**
 * Classe para gerenciar armazenamento local
 */
export class LocalStorage {
  /**
   * Lê valor do localStorage com fallback
   */
  static read(key, fallback) {
    if (!isStorageAvailable) return fallback;

    try {
      const value = localStorage.getItem(key);
      if (value === null) return fallback;
      return JSON.parse(value);
    } catch (error) {
      console.warn(`Falha lendo ${key}; dados inválidos foram ignorados`, error);
      return fallback;
    }
  }

  /**
   * Escreve valor no localStorage
   */
  static write(key, value) {
    if (!isStorageAvailable) return false;

    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.warn(
        `Falha salvando ${key}; o armazenamento pode estar cheio ou bloqueado`,
        error
      );
      return false;
    }
  }

  /**
   * Remove valor do localStorage
   */
  static remove(key) {
    if (!isStorageAvailable) return false;

    try {
      localStorage.removeItem(key);
      return true;
    } catch (error) {
      console.warn(`Falha removendo ${key}`, error);
      return false;
    }
  }

  /**
   * Limpa todo o localStorage
   */
  static clear() {
    if (!isStorageAvailable) return false;

    try {
      localStorage.clear();
      return true;
    } catch (error) {
      console.warn('Falha limpando localStorage', error);
      return false;
    }
  }
}

/**
 * Gerenciador de Favoritos
 */
export class FavoritesManager {
  static #storage_key = CONFIG.STORAGE.FAVORITES;
  static #favorites = new Set();

  static init() {
    const stored = LocalStorage.read(this.#storage_key, []);
    this.#favorites = new Set(VALIDATORS.sanitizeStringArray(stored));
  }

  static add(key) {
    this.#favorites.add(key);
    this.#persist();
  }

  static remove(key) {
    this.#favorites.delete(key);
    this.#persist();
  }

  static toggle(key) {
    if (this.#favorites.has(key)) {
      this.remove(key);
      return false;
    } else {
      this.add(key);
      return true;
    }
  }

  static has(key) {
    return this.#favorites.has(key);
  }

  static getAll() {
    return new Set(this.#favorites);
  }

  static #persist() {
    LocalStorage.write(this.#storage_key, [...this.#favorites]);
  }
}

/**
 * Gerenciador de Ouvidos
 */
export class HeardManager {
  static #storage_key = CONFIG.STORAGE.HEARD;
  static #heard = new Set();

  static init() {
    const stored = LocalStorage.read(this.#storage_key, []);
    this.#heard = new Set(VALIDATORS.sanitizeStringArray(stored));
  }

  static add(key) {
    this.#heard.add(key);
    this.#persist();
  }

  static remove(key) {
    this.#heard.delete(key);
    this.#persist();
  }

  static toggle(key) {
    if (this.#heard.has(key)) {
      this.remove(key);
      return false;
    } else {
      this.add(key);
      return true;
    }
  }

  static has(key) {
    return this.#heard.has(key);
  }

  static getAll() {
    return new Set(this.#heard);
  }

  static #persist() {
    LocalStorage.write(this.#storage_key, [...this.#heard]);
  }
}

/**
 * Gerenciador de Histórico
 */
export class HistoryManager {
  static #storage_key = CONFIG.STORAGE.HISTORY;
  static #history = [];

  static init() {
    const stored = LocalStorage.read(this.#storage_key, []);
    this.#history = VALIDATORS.sanitizeHistory(stored);
  }

  static add(key) {
    this.#history = VALIDATORS.sanitizeHistory([
      { key, playedAt: new Date().toISOString() },
      ...this.#history
    ]);
    this.#persist();
  }

  static getRecent(limit = 10) {
    return this.#history.slice(0, limit);
  }

  static getAll() {
    return [...this.#history];
  }

  static clear() {
    this.#history = [];
    this.#persist();
  }

  static #persist() {
    LocalStorage.write(this.#storage_key, this.#history);
  }
}

/**
 * Gerenciador de Bookmarks (Marcações)
 */
export class BookmarksManager {
  static #storage_key = CONFIG.STORAGE.BOOKMARKS;
  static #bookmarks = {};

  static init() {
    const stored = LocalStorage.read(this.#storage_key, {});
    this.#bookmarks = VALIDATORS.sanitizeBookmarks(stored);
  }

  static add(episodeKey, time, text) {
    if (!this.#bookmarks[episodeKey]) {
      this.#bookmarks[episodeKey] = [];
    }

    const bookmark = {
      id: String(Date.now()),
      time: Number(time),
      text: String(text).trim().slice(0, CONFIG.LIMITS.BOOKMARK_TEXT_MAX)
    };

    this.#bookmarks[episodeKey].push(bookmark);
    this.#bookmarks = VALIDATORS.sanitizeBookmarks(this.#bookmarks);
    this.#persist();

    return bookmark;
  }

  static remove(episodeKey, bookmarkId) {
    if (!this.#bookmarks[episodeKey]) return false;

    this.#bookmarks[episodeKey] = this.#bookmarks[episodeKey].filter(b => b.id !== bookmarkId);

    if (!this.#bookmarks[episodeKey].length) {
      delete this.#bookmarks[episodeKey];
    }

    this.#persist();
    return true;
  }

  static getForEpisode(episodeKey) {
    return this.#bookmarks[episodeKey] || [];
  }

  static getAll() {
    return JSON.parse(JSON.stringify(this.#bookmarks));
  }

  static clear() {
    this.#bookmarks = {};
    this.#persist();
  }

  static #persist() {
    LocalStorage.write(this.#storage_key, this.#bookmarks);
  }
}

/**
 * Gerenciador de Tema
 */
export class ThemeManager {
  static #storage_key = CONFIG.STORAGE.THEME;
  static #theme = 'dark';

  static init() {
    this.#theme = LocalStorage.read(this.#storage_key, 'dark');
    this.apply(this.#theme);
  }

  static get() {
    return this.#theme;
  }

  static toggle() {
    this.#theme = this.#theme === 'dark' ? 'light' : 'dark';
    this.apply(this.#theme);
    LocalStorage.write(this.#storage_key, this.#theme);
    return this.#theme;
  }

  static apply(theme) {
    if (theme === 'light') {
      document.body.classList.add('light');
    } else {
      document.body.classList.remove('light');
    }
    this.#theme = theme;
  }
}

/**
 * Inicializa todos os gerenciadores
 */
export function initializeStorage() {
  FavoritesManager.init();
  HeardManager.init();
  HistoryManager.init();
  BookmarksManager.init();
  ThemeManager.init();
}

export default {
  LocalStorage,
  FavoritesManager,
  HeardManager,
  HistoryManager,
  BookmarksManager,
  ThemeManager,
  initializeStorage
};
