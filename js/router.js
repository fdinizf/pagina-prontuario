/**
 * ROUTER.JS - Sistema de roteamento SPA (Single Page Application)
 * ============================================================================
 */

import { CONFIG } from './config.js';

/**
 * Eventos de roteador
 */
export const RouterEvents = {
  ROUTE_CHANGE: 'router:routechange',
  ROUTE_NOT_FOUND: 'router:notfound'
};

/**
 * Classe Router - Gerencia navegação SPA
 */
export class Router {
  static #currentRoute = null;
  static #routes = new Map();
  static #pageCache = new Map();

  /**
   * Registra uma rota
   * @param {string} path - Caminho
   * @param {function} handler - Função que renderiza a página
   */
  static register(path, handler) {
    if (typeof handler !== 'function') {
      throw new Error('Handler deve ser uma função');
    }
    this.#routes.set(path, handler);
  }

  /**
   * Navega para uma rota
   * @param {string} path - Caminho
   * @param {boolean} replace - Usar replaceState ao invés de pushState
   */
  static async navigate(path, replace = false) {
    const normalizedPath = path.startsWith('/') ? path : '/' + path;

    if (!this.#routes.has(normalizedPath)) {
      console.warn(`Rota não encontrada: ${normalizedPath}`);
      this.dispatchEvent(RouterEvents.ROUTE_NOT_FOUND, { path: normalizedPath });
      return false;
    }

    const handler = this.#routes.get(normalizedPath);

    try {
      await handler();

      if (replace) {
        history.replaceState({ path: normalizedPath }, '', normalizedPath);
      } else {
        history.pushState({ path: normalizedPath }, '', normalizedPath);
      }

      this.#currentRoute = normalizedPath;

      this.dispatchEvent(RouterEvents.ROUTE_CHANGE, {
        path: normalizedPath,
        route: normalizedPath
      });

      window.scrollTo(0, 0);

      return true;
    } catch (error) {
      console.error(`Erro ao navegar para ${normalizedPath}:`, error);
      return false;
    }
  }

  /**
   * Obtém rota atual
   */
  static getCurrent() {
    return this.#currentRoute || this.#getInitialRoute();
  }

  /**
   * Obtém rota inicial
   */
  static #getInitialRoute() {
    const currentPath = window.location.pathname;
    const pathname = currentPath.endsWith('/') ? currentPath : `${currentPath}/`;
    const path = window.location.hash
      ? `${pathname}${window.location.hash}`
      : pathname;

    if (this.#routes.has(path)) {
      this.#currentRoute = path;
      return path;
    }

    if (this.#routes.has(pathname)) {
      this.#currentRoute = pathname;
      return pathname;
    }

    return CONFIG.ROUTES.HOME;
  }

  /**
   * Inicializa router
   */
  static init() {
    window.addEventListener('popstate', event => {
      const path = event.state?.path || this.#getInitialRoute();
      this.navigate(path, true);
    });

    const initialRoute = this.#getInitialRoute();
    this.#currentRoute = initialRoute;

    document.addEventListener('click', event => {
      const link = event.target.closest('a[data-link]');
      if (link) {
        event.preventDefault();
        const href = link.getAttribute('href');
        if (href) {
          this.navigate(href);
        }
      }
    });

    console.log('Router inicializado. Rota atual:', initialRoute);
  }

  /**
   * Cache de página
   */
  static cachePageContent(path, content) {
    this.#pageCache.set(path, content);
  }

  /**
   * Obtém página em cache
   */
  static getCachedPage(path) {
    return this.#pageCache.get(path) || null;
  }

  /**
   * Limpa cache de página
   */
  static clearPageCache(path) {
    if (path) {
      this.#pageCache.delete(path);
    } else {
      this.#pageCache.clear();
    }
  }

  /**
   * Dispara evento customizado
   */
  static dispatchEvent(eventName, detail = {}) {
    const event = new CustomEvent(eventName, { detail });
    window.dispatchEvent(event);
  }

  /**
   * Obtém lista de rotas registradas
   */
  static getRoutes() {
    return Array.from(this.#routes.keys());
  }

  /**
   * Verifica se rota existe
   */
  static hasRoute(path) {
    return this.#routes.has(path);
  }
}

export default Router;
