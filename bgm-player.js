// Self-contained <bgm-player> custom element.
// Drop <bgm-player></bgm-player> + this script tag on any page — no globals, no ID collisions.
class BgmPlayer extends HTMLElement {
	static TRACKS = [
		{ title: "Airport 10:30", artist: "David Tao", src: "data/music/01. Airport_1030.flac" },
		{ title: "Love Very Simple", artist: "David Tao", src: "data/music/02.Love_Very_Simple.flac" },
		{ title: "Beach", artist: "David Tao", src: "data/music/03.Beach.flac" },
		{ title: "Seventeen", artist: "David Tao", src: "data/music/04.Seventeen.flac" },
		{ title: "Longing for the Spring Breeze", artist: "David Tao", src: "data/music/05.Longing_for_the_Spring_Breeze.flac" },
		{ title: "Bastard", artist: "David Tao", src: "data/music/06.Bastard.flac" },
		{ title: "Right and Wrong", artist: "David Tao", src: "data/music/07.Right_and_Wrong.flac" },
		{ title: "Quicksand", artist: "David Tao", src: "data/music/08.Quicjsand.flac" },
		{ title: "Heart Flying Wild", artist: "David Tao", src: "data/music/09.Heart_Flying_Wild.flac" },
		{ title: "Say Goodbye Before Saying Goodbye", artist: "David Tao", src: "data/music/10.Say_Goodbye_Before_Saying_Goodbye.flac" },
		{ title: "Beach Piano", artist: "David Tao", src: "data/music/11.Beach_Piano.flac" },
	];

	static STORAGE_STATE_KEY = "bgm-player-state";
	static STORAGE_VISITED_KEY = "bgm-visited";
	static DEFAULT_VOLUME = 0.25;
	static FADE_MS = 400;
	static RING_CIRC = 2 * Math.PI * 29;

	connectedCallback() {
		if (this._initialized) return;
		this._initialized = true;
		this._erroredTracks = new Set();
		this._render();
		this._bind();
		this._init();
	}

	disconnectedCallback() {
		clearInterval(this._fadeTimer);
		document.removeEventListener("visibilitychange", this._onVisibilityChange);
		window.removeEventListener("beforeunload", this._onBeforeUnload);
	}

	_render() {
		const shadow = this.attachShadow({ mode: "open" });
		shadow.innerHTML = `
			<style>
				:host {
					all: initial;
					font-family: "DM Sans", sans-serif;
				}
				.bgm-player {
					position: fixed;
					right: 20px;
					bottom: 20px;
					z-index: 1000;
					display: flex;
					flex-direction: row-reverse;
					align-items: center;
				}
				.bgm-disc-wrap {
					position: relative;
					width: 60px;
					height: 60px;
					flex-shrink: 0;
				}
				.bgm-disc {
					position: absolute;
					inset: 0;
					width: 100%;
					height: 100%;
					border: none;
					border-radius: 50%;
					padding: 0;
					cursor: pointer;
					background:
						repeating-radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.05) 0 1px, transparent 1px 4px),
						radial-gradient(circle at 50% 50%, #2b2b33 0 20%, #111 21% 32%, #1d1d24 33% 62%, #0c0c10 63% 100%);
					box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
					animation: bgm-spin 5s linear infinite;
					animation-play-state: paused;
					transition: transform 0.15s ease, box-shadow 0.3s ease;
				}
				.bgm-player[data-playing="true"] .bgm-disc {
					animation-play-state: running;
				}
				.bgm-disc:active {
					transform: scale(0.94);
				}
				.bgm-disc-art {
					position: absolute;
					inset: 0;
					margin: auto;
					width: 16px;
					height: 16px;
					border-radius: 50%;
					background: #0a0a0f;
					box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.15);
					pointer-events: none;
				}
				@keyframes bgm-spin {
					to { transform: rotate(360deg); }
				}
				.bgm-icon {
					position: absolute;
					inset: 0;
					display: flex;
					align-items: center;
					justify-content: center;
					font-size: 12px;
					color: #fff;
					pointer-events: none;
					filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.6));
				}
				.bgm-ring {
					position: absolute;
					inset: 0;
					width: 100%;
					height: 100%;
					transform: rotate(-90deg);
					pointer-events: none;
				}
				.bgm-ring-track {
					fill: none;
					stroke: rgba(255, 255, 255, 0.12);
					stroke-width: 3;
				}
				.bgm-ring-fill {
					fill: none;
					stroke: #002fa7;
					stroke-width: 3;
					stroke-linecap: round;
					stroke-dasharray: 182.2;
					stroke-dashoffset: 182.2;
					transition: stroke-dashoffset 0.2s linear;
				}
				.bgm-tonearm {
					position: absolute;
					top: -6px;
					right: -10px;
					width: 34px;
					height: 4px;
					border-radius: 2px;
					background: linear-gradient(90deg, #e2e2e2, #8a8a8a);
					transform-origin: right center;
					transform: rotate(-4deg);
					transition: transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
					z-index: 2;
					pointer-events: none;
				}
				.bgm-tonearm::before {
					content: "";
					position: absolute;
					right: -5px;
					top: -4px;
					width: 12px;
					height: 12px;
					border-radius: 50%;
					background: #444;
					box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.15);
				}
				.bgm-tonearm::after {
					content: "";
					position: absolute;
					left: -2px;
					top: -1px;
					width: 6px;
					height: 6px;
					border-radius: 50%;
					background: #fff;
				}
				.bgm-player[data-playing="true"] .bgm-tonearm {
					transform: rotate(-25deg);
				}
				.bgm-player[data-hint="true"] .bgm-disc {
					animation: bgm-spin 5s linear infinite, bgm-pulse 2s ease-out infinite;
				}
				@keyframes bgm-pulse {
					0% { box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), 0 0 0 0 rgba(0, 47, 167, 0.55); }
					70% { box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), 0 0 0 12px rgba(0, 47, 167, 0); }
					100% { box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), 0 0 0 0 rgba(0, 47, 167, 0); }
				}
				.bgm-tooltip {
					position: absolute;
					right: 68px;
					bottom: 18px;
					white-space: nowrap;
					background: rgba(20, 20, 30, 0.9);
					color: #fff;
					font-size: 11px;
					padding: 6px 10px;
					border-radius: 8px;
					border: 1px solid rgba(255, 255, 255, 0.12);
					opacity: 0;
					transform: translateX(6px);
					pointer-events: none;
					transition: opacity 0.3s ease, transform 0.3s ease;
				}
				.bgm-player[data-hint="true"] .bgm-tooltip {
					opacity: 1;
					transform: translateX(0);
				}
				@media (prefers-reduced-motion: reduce) {
					.bgm-disc { animation: none !important; }
					.bgm-player[data-playing="true"] .bgm-disc-art {
						box-shadow: inset 0 0 0 2px #002fa7;
					}
					.bgm-tonearm { transition: none; }
				}
				.bgm-panel {
					max-width: 0;
					opacity: 0;
					overflow: hidden;
					margin-right: 0;
					height: 60px;
					display: flex;
					flex-direction: column;
					justify-content: center;
					gap: 4px;
					padding: 0;
					border-radius: 12px;
					background: rgba(255, 255, 255, 0.08);
					backdrop-filter: blur(20px);
					border: 1px solid rgba(255, 255, 255, 0.12);
					transition: max-width 0.25s ease, opacity 0.2s ease, margin 0.25s ease, padding 0.25s ease;
				}
				.bgm-player:hover .bgm-panel,
				.bgm-player:focus-within .bgm-panel {
					max-width: 220px;
					opacity: 1;
					margin-right: 10px;
					padding: 8px 12px;
				}
				.bgm-title {
					color: #fff;
					font-size: 12px;
					font-weight: 600;
					white-space: nowrap;
					overflow: hidden;
					text-overflow: ellipsis;
				}
				.bgm-artist {
					color: rgba(255, 255, 255, 0.5);
					font-size: 10px;
					white-space: nowrap;
					overflow: hidden;
					text-overflow: ellipsis;
				}
				.bgm-controls {
					display: flex;
					align-items: center;
					gap: 6px;
					margin-top: 2px;
				}
				.bgm-btn {
					border: none;
					background: transparent;
					color: rgba(255, 255, 255, 0.7);
					cursor: pointer;
					font-size: 11px;
					padding: 2px 4px;
				}
				.bgm-btn:hover { color: #fff; }
				.bgm-volume {
					flex: 1;
					accent-color: #002fa7;
					height: 3px;
				}
			</style>

			<div class="bgm-player" data-playing="false" data-hint="false">
				<div class="bgm-panel">
					<div class="bgm-info">
						<p class="bgm-title">—</p>
						<p class="bgm-artist">—</p>
					</div>
					<div class="bgm-controls">
						<button class="bgm-btn bgm-prev" aria-label="Previous track">⏮</button>
						<button class="bgm-btn bgm-next" aria-label="Next track">⏭</button>
						<input class="bgm-volume" type="range" min="0" max="1" step="0.01" aria-label="Volume" />
					</div>
				</div>

				<div class="bgm-disc-wrap">
					<div class="bgm-tooltip">♪ background music</div>
					<div class="bgm-tonearm" aria-hidden="true"></div>
					<button class="bgm-disc" aria-label="Play background music">
						<svg class="bgm-ring" viewBox="0 0 64 64" aria-hidden="true">
							<circle class="bgm-ring-track" cx="32" cy="32" r="29" />
							<circle class="bgm-ring-fill" cx="32" cy="32" r="29" />
						</svg>
						<div class="bgm-disc-art"></div>
						<span class="bgm-icon">&#9654;</span>
					</button>
				</div>
			</div>
		`;

		this.el = {
			player: shadow.querySelector(".bgm-player"),
			toggle: shadow.querySelector(".bgm-disc"),
			icon: shadow.querySelector(".bgm-icon"),
			ringFill: shadow.querySelector(".bgm-ring-fill"),
			title: shadow.querySelector(".bgm-title"),
			artist: shadow.querySelector(".bgm-artist"),
			prev: shadow.querySelector(".bgm-prev"),
			next: shadow.querySelector(".bgm-next"),
			volume: shadow.querySelector(".bgm-volume"),
		};

		this.audio = new Audio();
		this.audio.preload = "none"; // don't cost bytes until the visitor opts in
	}

	_readState() {
		try {
			return JSON.parse(localStorage.getItem(BgmPlayer.STORAGE_STATE_KEY)) || {};
		} catch {
			return {};
		}
	}

	_saveState() {
		localStorage.setItem(
			BgmPlayer.STORAGE_STATE_KEY,
			JSON.stringify({
				trackIndex: this.trackIndex,
				currentTime: this.audio.currentTime,
				wasPlaying: !this.audio.paused,
				volume: this._targetVolume,
			})
		);
	}

	_fadeTo(vol, ms) {
		clearInterval(this._fadeTimer);
		const audio = this.audio;
		const start = audio.volume;
		const steps = Math.max(1, Math.round(ms / 30));
		let i = 0;
		this._fadeTimer = setInterval(() => {
			i++;
			audio.volume = Math.max(0, Math.min(1, start + (vol - start) * (i / steps)));
			if (i >= steps) {
				audio.volume = vol;
				clearInterval(this._fadeTimer);
			}
		}, 30);
	}

	_setPlaying(playing) {
		this.el.player.dataset.playing = String(playing);
		this.el.icon.innerHTML = playing ? "&#10074;&#10074;" : "&#9654;";
		this.el.toggle.setAttribute("aria-label", playing ? "Pause background music" : "Play background music");
	}

	_dismissHint() {
		this.el.player.dataset.hint = "false";
		localStorage.setItem(BgmPlayer.STORAGE_VISITED_KEY, "true");
	}

	_loadTrack(idx, { autoplay = false, resumeAt = 0 } = {}) {
		const len = BgmPlayer.TRACKS.length;
		this.trackIndex = ((idx % len) + len) % len;
		const track = BgmPlayer.TRACKS[this.trackIndex];
		this._pendingResume = resumeAt;
		this.audio.src = encodeURI(track.src);
		this.el.title.textContent = track.title;
		this.el.artist.textContent = track.artist;
		this.el.ringFill.style.strokeDashoffset = String(BgmPlayer.RING_CIRC);
		if (autoplay) this._play();
	}

	_play() {
		this.audio.volume = 0;
		this.audio
			.play()
			.then(() => this._fadeTo(this._targetVolume, BgmPlayer.FADE_MS))
			.catch(() => {}); // autoplay blocked or track unavailable — stays in paused UI state
	}

	_pause() {
		this._fadeTo(0, BgmPlayer.FADE_MS);
		setTimeout(() => {
			if (!this.audio.paused) this.audio.pause();
		}, BgmPlayer.FADE_MS);
	}

	_togglePlay() {
		this._dismissHint();
		if (this.audio.paused) this._play();
		else this._pause();
	}

	_next(autoplay) {
		this._loadTrack(this.trackIndex + 1, { autoplay });
	}

	_prev(autoplay) {
		this._loadTrack(this.trackIndex - 1, { autoplay });
	}

	_bind() {
		this._onVisibilityChange = () => {
			if (document.hidden && !this.audio.paused) this._pause();
		};
		this._onBeforeUnload = () => this._saveState();

		this.audio.addEventListener("loadedmetadata", () => {
			if (this._pendingResume) {
				this.audio.currentTime = this._pendingResume;
				this._pendingResume = 0;
			}
		});
		this.audio.addEventListener("timeupdate", () => {
			const d = this.audio.duration;
			const pct = isFinite(d) && d > 0 ? this.audio.currentTime / d : 0;
			this.el.ringFill.style.strokeDashoffset = String(BgmPlayer.RING_CIRC * (1 - pct));
		});
		this.audio.addEventListener("play", () => {
			this._setPlaying(true);
			this._dismissHint();
		});
		this.audio.addEventListener("pause", () => this._setPlaying(false));
		this.audio.addEventListener("ended", () => this._next(true));
		this.audio.addEventListener("error", () => {
			// skip a broken/missing track instead of stalling; give up once every track has failed once
			this._erroredTracks.add(this.trackIndex);
			if (this._erroredTracks.size < BgmPlayer.TRACKS.length) this._next(true);
		});

		this.el.toggle.addEventListener("click", () => this._togglePlay());
		this.el.prev.addEventListener("click", () => this._prev(!this.audio.paused));
		this.el.next.addEventListener("click", () => this._next(!this.audio.paused));
		this.el.volume.addEventListener("input", (e) => {
			this._targetVolume = Number(e.target.value);
			this.audio.volume = this._targetVolume;
			this._saveState();
		});

		document.addEventListener("visibilitychange", this._onVisibilityChange);
		window.addEventListener("beforeunload", this._onBeforeUnload);
	}

	_init() {
		const saved = this._readState();

		this._targetVolume = isFinite(saved.volume) ? saved.volume : BgmPlayer.DEFAULT_VOLUME;
		this.audio.volume = this._targetVolume;
		this.el.volume.value = String(this._targetVolume);

		// Resume the same track across page loads; fresh sessions get a random start.
		const startIndex = Number.isInteger(saved.trackIndex) ? saved.trackIndex : Math.floor(Math.random() * BgmPlayer.TRACKS.length);
		this._loadTrack(startIndex, { resumeAt: saved.currentTime || 0 });

		this.el.player.dataset.hint = localStorage.getItem(BgmPlayer.STORAGE_VISITED_KEY) ? "false" : "true";

		if (saved.wasPlaying) {
			// Browser autoplay policy will likely block this without a fresh gesture;
			// _play()'s .catch() leaves the widget in its paused state when that happens.
			this._play();
		}
	}
}

customElements.define("bgm-player", BgmPlayer);
