/**
 * PLAYER.JS - Classe AudioPlayer componentizada
 * ============================================================================
 */

import { UTILS, VALIDATORS } from './config.js';
import { HistoryManager, BookmarksManager } from './storage.js';

/**
 * Eventos customizados do player
 */
export const PlayerEvents = {
  PLAY: 'player:play',
  PAUSE: 'player:pause',
  ENDED: 'player:ended',
  TIME_UPDATE: 'player:timeupdate',
  TRACK_CHANGE: 'player:trackchange',
  ERROR: 'player:error',
  LOADED: 'player:loaded'
};

/**
 * Classe AudioPlayer - Reprodutor de áudio componentizado
 */
export class AudioPlayer {
  /**
   * @param {string} containerId - ID do elemento container
   * @param {object} options - Opções de configuração
   */
  constructor(containerId, options = {}) {
    this.container = document.getElementById(containerId);
    if (!this.container) {
      throw new Error(`Container com ID "${containerId}" não encontrado`);
    }

    // Elementos do DOM
    this.audio = document.createElement('audio');
    this.audioElement = this.container.querySelector('audio') || this.audio;

    this.nowElement = this.container.querySelector('.player-now');
    this.seekElement = this.container.querySelector('.player-seek');
    this.pigElement = this.container.querySelector('.player-pig');
    this.currentTimeElement = this.container.querySelector('[data-current-time]');
    this.durationElement = this.container.querySelector('[data-duration]');
    this.playPauseButton = this.container.querySelector('[data-play-pause]');
    this.previousButton = this.container.querySelector('[data-previous]');
    this.nextButton = this.container.querySelector('[data-next]');
    this.back10Button = this.container.querySelector('[data-back-10]');
    this.forward30Button = this.container.querySelector('[data-forward-30]');
    this.speedSelect = this.container.querySelector('.speed');
    this.volumeInput = this.container.querySelector('.volume');
    this.continuousButton = this.container.querySelector('[data-continuous]');
    this.bookmarkForm = this.container.querySelector('.player-bookmark-form');
    this.bookmarkText = this.bookmarkForm?.querySelector('input[type="text"]');
    this.bookmarkTimestamp = this.bookmarkForm?.querySelector('[data-bookmark-timestamp]');
    this.charCount = this.bookmarkForm?.querySelector('.char-count');

    // State
    this.currentTrack = null;
    this.currentTrackIndex = -1;
    this.tracks = [];
    this.isPlaying = false;
    this.isContinuous = false;
    this.lastProgressUpdate = 0;

    // Callbacks
    this.onTrackSelect = options.onTrackSelect || null;
    this.onPlaylistNavigate = options.onPlaylistNavigate || null;

    // Inicializar
    this.setupEventListeners();
  }

  /**
   * Configura event listeners
   */
  setupEventListeners() {
    if (this.playPauseButton) {
      this.playPauseButton.addEventListener('click', () => this.togglePlayPause());
    }

    if (this.previousButton) {
      this.previousButton.addEventListener('click', () => this.previous());
    }

    if (this.nextButton) {
      this.nextButton.addEventListener('click', () => this.next());
    }

    if (this.back10Button) {
      this.back10Button.addEventListener('click', () => this.skip(-10));
    }

    if (this.forward30Button) {
      this.forward30Button.addEventListener('click', () => this.skip(30));
    }

    this.audioElement.addEventListener('play', () => this.handlePlay());
    this.audioElement.addEventListener('pause', () => this.handlePause());
    this.audioElement.addEventListener('ended', () => this.handleEnded());
    this.audioElement.addEventListener('timeupdate', () => this.handleTimeUpdate());
    this.audioElement.addEventListener('loadedmetadata', () => this.handleLoadedMetadata());
    this.audioElement.addEventListener('error', () => this.handleError());

    if (this.seekElement) {
      this.seekElement.addEventListener('input', event => this.handleSeek(event));
    }

    if (this.speedSelect) {
      this.speedSelect.addEventListener('change', event => {
        this.audioElement.playbackRate = Number(event.target.value) || 1;
      });
    }

    if (this.volumeInput) {
      this.volumeInput.addEventListener('input', event => {
        this.audioElement.volume = Number(event.target.value);
      });
    }

    if (this.continuousButton) {
      this.continuousButton.addEventListener('click', () => this.toggleContinuous());
    }

    if (this.bookmarkForm) {
      this.bookmarkForm.addEventListener('submit', e => this.handleBookmarkSubmit(e));
      if (this.bookmarkText) {
        this.bookmarkText.addEventListener('input', e => this.updateCharCount(e));
      }
    }
  }

  /**
   * Carrega playlist de tracks
   */
  loadPlaylist(tracks) {
    this.tracks = tracks;
    this.currentTrackIndex = -1;
    this.updateUI();
  }

  /**
   * Carrega e inicia reprodução de um track
   */
  async loadTrack(trackIndex) {
    if (trackIndex < 0 || trackIndex >= this.tracks.length) {
      return false;
    }

    const track = this.tracks[trackIndex];

    const safeURL = VALIDATORS.isValidAudioUrl(track.url, track.key);
    if (!safeURL) {
      this.showError('URL de áudio inválida');
      return false;
    }

    this.currentTrackIndex = trackIndex;
    this.currentTrack = track;

    this.audioElement.src = safeURL;

    if (this.nowElement) {
      this.nowElement.textContent = `Reproduzindo: ${track.title}`;
      this.nowElement.classList.remove('empty');
    }

    if (this.currentTimeElement) {
      this.currentTimeElement.textContent = '0:00';
    }

    if (this.durationElement) {
      this.durationElement.textContent = '0:00';
    }

    if (this.bookmarkTimestamp) {
      this.bookmarkTimestamp.textContent = '0:00';
    }

    if (this.seekElement) {
      this.seekElement.value = 0;
      this.seekElement.style.setProperty('--progress', '0%');
    }

    if (this.pigElement) {
      this.pigElement.style.left = '0%';
    }

    HistoryManager.add(track.key);

    if (this.onTrackSelect) {
      this.onTrackSelect(trackIndex, track);
    }

    this.dispatchEvent(PlayerEvents.TRACK_CHANGE, {
      track,
      trackIndex
    });

    this.play();

    return true;
  }

  /**
   * Reproduz áudio
   */
  play() {
    if (!this.currentTrack) return;
    this.audioElement.play().catch(err => {
      console.error('Erro ao reproduzir:', err);
      this.showError('Não foi possível reproduzir o áudio');
    });
  }

  /**
   * Pausa áudio
   */
  pause() {
    this.audioElement.pause();
  }

  /**
   * Alterna play/pause
   */
  togglePlayPause() {
    if (!this.currentTrack && this.tracks.length > 0) {
      this.loadTrack(0);
    } else if (this.audioElement.paused) {
      this.play();
    } else {
      this.pause();
    }
  }

  /**
   * Pula N segundos
   */
  skip(seconds) {
    if (!Number.isFinite(this.audioElement.duration)) return;
    this.audioElement.currentTime = Math.max(
      0,
      Math.min(this.audioElement.duration, this.audioElement.currentTime + seconds)
    );
  }

  /**
   * Track anterior
   */
  previous() {
    if (this.currentTrackIndex > 0) {
      this.loadTrack(this.currentTrackIndex - 1);
    }
  }

  /**
   * Próximo track
   */
  next() {
    if (this.currentTrackIndex + 1 < this.tracks.length) {
      this.loadTrack(this.currentTrackIndex + 1);
    }
  }

  /**
   * Alterna modo contínuo
   */
  toggleContinuous() {
    this.isContinuous = !this.isContinuous;
    if (this.continuousButton) {
      this.continuousButton.setAttribute('aria-pressed', String(this.isContinuous));
      this.continuousButton.textContent = this.isContinuous
        ? '🔁 Contínuo: sim'
        : '🔁 Contínuo: não';
    }
  }

  /**
   * Seek
   */
  handleSeek(event) {
    const progress = Number(event.target.value) / 1000;
    event.target.style.setProperty('--progress', `${progress * 100}%`);

    if (this.pigElement) {
      this.pigElement.style.left = `${progress * 100}%`;
    }

    if (this.audioElement.duration) {
      this.audioElement.currentTime = (progress / 100) * this.audioElement.duration;
    }
  }

  /**
   * Handler: play
   */
  handlePlay() {
    this.isPlaying = true;
    this.updatePlayButton();
    this.dispatchEvent(PlayerEvents.PLAY);
  }

  /**
   * Handler: pause
   */
  handlePause() {
    this.isPlaying = false;
    this.updatePlayButton();
    this.dispatchEvent(PlayerEvents.PAUSE);
  }

  /**
   * Handler: ended
   */
  handleEnded() {
    if (this.currentTrack) {
      // Marcar como ouvido
    }

    this.dispatchEvent(PlayerEvents.ENDED);

    if (this.isContinuous) {
      if (this.currentTrackIndex + 1 < this.tracks.length) {
        this.loadTrack(this.currentTrackIndex + 1);
      } else if (this.tracks.length > 0) {
        this.loadTrack(0);
      }
    }
  }

  /**
   * Handler: timeupdate
   */
  handleTimeUpdate() {
    const now = performance.now();
    if (now - this.lastProgressUpdate < 100) return;
    this.lastProgressUpdate = now;

    const progress = this.audioElement.duration ? this.audioElement.currentTime / this.audioElement.duration : 0;

    if (this.seekElement) {
      this.seekElement.value = Math.round(progress * 1000);
      this.seekElement.style.setProperty('--progress', `${progress * 100}%`);
    }

    if (this.pigElement) {
      this.pigElement.style.left = `${progress * 100}%`;
    }

    if (this.currentTimeElement) {
      this.currentTimeElement.textContent = UTILS.formatTime(this.audioElement.currentTime);
    }

    if (this.bookmarkTimestamp) {
      this.bookmarkTimestamp.textContent = UTILS.formatTime(this.audioElement.currentTime);
    }

    this.dispatchEvent(PlayerEvents.TIME_UPDATE, {
      currentTime: this.audioElement.currentTime,
      duration: this.audioElement.duration,
      progress
    });
  }

  /**
   * Handler: loadedmetadata
   */
  handleLoadedMetadata() {
    if (this.durationElement) {
      this.durationElement.textContent = UTILS.formatTime(this.audioElement.duration);
    }

    this.dispatchEvent(PlayerEvents.LOADED, {
      duration: this.audioElement.duration
    });
  }

  /**
   * Handler: error
   */
  handleError() {
    const errorMsg = this.audioElement.error?.message || 'Erro ao carregar mídia';
    this.showError(errorMsg);
    this.dispatchEvent(PlayerEvents.ERROR, { error: errorMsg });
  }

  /**
   * Handler: submit do formulário de bookmark
   */
  handleBookmarkSubmit(event) {
    event.preventDefault();

    if (this.currentTrackIndex < 0 || !Number.isFinite(this.audioElement.currentTime)) {
      return;
    }

    const text = this.bookmarkText?.value.trim() || '';
    if (!text) return;

    BookmarksManager.add(this.currentTrack.key, this.audioElement.currentTime, text);

    if (this.bookmarkForm) {
      this.bookmarkForm.reset();
    }

    if (this.charCount) {
      this.charCount.textContent = '0/50';
    }

    this.dispatchEvent('player:bookmarkadd', {
      bookmarkKey: this.currentTrack.key,
      bookmarkTime: this.audioElement.currentTime,
      bookmarkText: text
    });
  }

  /**
   * Atualiza contador de caracteres
   */
  updateCharCount(event) {
    if (!this.charCount) return;
    this.charCount.textContent = `${event.target.value.length}/50`;
  }

  /**
   * Atualiza botão de play/pause
   */
  updatePlayButton() {
    if (!this.playPauseButton) return;

    if (this.isPlaying) {
      this.playPauseButton.textContent = '⏸';
      this.playPauseButton.setAttribute('aria-label', 'Pausar');
      this.playPauseButton.title = 'Pausar';
    } else {
      this.playPauseButton.textContent = '▶';
      this.playPauseButton.setAttribute('aria-label', 'Reproduzir');
      this.playPauseButton.title = 'Reproduzir';
    }
  }

  /**
   * Atualiza UI geral
   */
  updateUI() {
    if (this.nowElement && !this.currentTrack) {
      this.nowElement.textContent = 'Selecione um áudio para reproduzir';
      this.nowElement.classList.add('empty');
    }
    this.updatePlayButton();
  }

  /**
   * Mostra erro
   */
  showError(message) {
    console.error('Player Error:', message);
    if (this.nowElement) {
      this.nowElement.textContent = `Erro: ${message}`;
      this.nowElement.classList.add('empty');
    }
  }

  /**
   * Dispara evento customizado
   */
  dispatchEvent(eventName, detail = {}) {
    const event = new CustomEvent(eventName, { detail });
    this.container.dispatchEvent(event);
  }

  /**
   * Obtém estado atual
   */
  getState() {
    return {
      currentTrack: this.currentTrack,
      currentTrackIndex: this.currentTrackIndex,
      isPlaying: this.isPlaying,
      currentTime: this.audioElement.currentTime,
      duration: this.audioElement.duration,
      playbackRate: this.audioElement.playbackRate,
      volume: this.audioElement.volume,
      isContinuous: this.isContinuous
    };
  }
}

export default AudioPlayer;
