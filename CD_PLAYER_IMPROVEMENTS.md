# Turning this into a portfolio BGM player — suggestions

Context: today's player is a full-size "glass card" (18rem wide, always-open controls). For a portfolio site you want something much smaller — an ambient background-music control that sits quietly in a corner, looks like a spinning CD/vinyl, and starts playing (with a spin animation) on click. Below are suggestions, split into UI, function, and a "must handle" section, followed by a complete working example you can drop into a page.

## 1. UI suggestions

- **Shrink to a corner widget, not a card.** Fix it to `bottom-right` (or `bottom-left`) of the viewport, ~56–64px collapsed diameter, so it never competes with portfolio content. Expand to show title/controls only on hover/focus, collapse again on mouse-leave.
- **Make the disc *be* the play button.** One circular element that is simultaneously: play/pause target, spinning-record animation, and (optionally) a progress ring drawn with an SVG `<circle>` (`stroke-dasharray`/`stroke-dashoffset`) so users can see track progress without opening a panel.
- **Spin via CSS, not JS.** `animation: spin 6s linear infinite; animation-play-state: paused;` toggled to `running` by a single data attribute (`data-playing="true"`). This is what the reference implementation below does — cheap, smooth, and pauses instantly without restarting the rotation from 0.
- **Respect `prefers-reduced-motion`.** Some visitors disable animation for medical/vestibular reasons — swap the spin for a static pulse or just an icon swap when that media query matches.
- **Optional vinyl tonearm.** A small pseudo-element "arm" that rotates ~25° onto the disc when playing and lifts off when paused reads as more "CD/turntable" than a bare spinning circle — nice polish but skip it for v1 if time is tight.
- **First-visit affordance.** Browsers block autoplay, so the widget *must* start paused. Give the disc a subtle pulse/glow or a one-time tooltip ("♪ background music") so visitors know it's clickable, rather than a static icon that looks decorative.
- **Default muted/low volume + remember the choice.** Don't blast audio at 70% on first click. Start around 20–30%, and persist the user's volume/mute choice in `localStorage` so returning visitors aren't surprised.
- **Dark-mode-proof styling.** Use the same translucent glass look you already have (`backdrop-filter: blur()`), it works well as a floating widget over arbitrary portfolio backgrounds.

## 2. Function suggestions

- **Ship it as a self-contained widget/Web Component**, not page-specific globals (`TRACKS`, `audio`, `elTitle`, …ID lookups). A `<bgm-player>` custom element (or at minimum an IIFE) means you can paste the same script tag onto every portfolio page without collisions.
- **Persisting playback across page navigations is the hard part.** A plain multi-page portfolio reloads the DOM (and kills the `<audio>` element) on every link click. Options, roughly in order of effort:
  1. **Do nothing** — audio restarts per page. Fine if pages are mostly single-page-app-like or visits are short.
  2. **`localStorage`-based hand-off**: on `beforeunload`, store `{trackIndex, currentTime, wasPlaying, volume}`; on load, restore state and — since a *new* user gesture is required for autoplay — auto-resume only if the browser allows it (attempt `play()`, fall back to showing the "paused, click to resume" state).
  3. **True persistence**: turn the portfolio into an SPA (React/Vue + router) so the player component never unmounts, or host the player in a persistent `<iframe>`/PostMessage bridge shared across pages. This is the only way to get gapless continuous playback across navigations.
  - Given the scope of a portfolio site, **option 2 is the pragmatic sweet spot** — implemented below.
- **Preload lazily.** Use `preload="none"` on the `<audio>` element (you currently use `"metadata"`); a BGM widget shouldn't cost bytes until the visitor opts in.
- **Fade instead of snap.** A quick `setInterval`/`requestAnimationFrame` volume ramp on play/pause/track-change avoids the jarring "pop" of BGM audio starting instantly.
- **Compress the audio files.** The FLAC files in [`data/music`](data/music) are lossless and large (multiple MB each) — great for a dedicated music player, wasteful for background ambience. Transcode to `.mp3` (128–192kbps) or `.opus`/`.ogg` for web delivery; this alone will cut load time dramatically.
- **Shuffle/random-start.** For ambient BGM, starting on a random track each visit feels less repetitive than always opening on track 1.
- **Pause when the tab is hidden** (`document.visibilitychange`) so background tabs don't keep playing music nobody hears — saves bandwidth/battery and avoids the "why do I hear music, where's it coming from" moment when a visitor has 10 tabs open.
- **Graceful load-error handling.** If a track 404s or the format isn't supported, catch it and auto-advance to the next track instead of silently breaking playback.

## 3. Must-handle before shipping publicly

- **Licensing.** The current tracklist is commercial David Tao songs. Using copyrighted commercial music as background audio on a public portfolio site (without a license) is a real legal/DMCA risk, independent of anything above. Swap in music you own the rights to, royalty-free tracks (e.g. from Epidemic Sound, Free Music Archive, YouTube Audio Library, or your own compositions), or get explicit permission before deploying this publicly.
- **Autoplay policy.** Never attempt `audio.play()` on page load without a user gesture — it will be blocked by every modern browser and can throw unhandled promise rejections if not caught.

---

## 4. Reference implementation

A small, dependency-free CD-player widget: click the disc to play/pause (spin animation + progress ring), hover to reveal title/prev/next/volume, state persisted across page loads via `localStorage`. Verified working (play/pause toggle, panel expand, spin state) in-browser before writing this up.

### `bgm-player.html` (drop this markup wherever you want the widget to appear — typically once, just before `</body>`)

```html
<div class="bgm-player" id="bgmPlayer" data-playing="false">
  <div class="bgm-panel">
    <div class="bgm-info">
      <p class="bgm-title" id="bgmTitle">—</p>
      <p class="bgm-artist" id="bgmArtist">—</p>
    </div>
    <div class="bgm-controls">
      <button class="bgm-btn" id="bgmPrev" aria-label="Previous track">⏮</button>
      <button class="bgm-btn" id="bgmNext" aria-label="Next track">⏭</button>
      <input class="bgm-volume" id="bgmVolume" type="range" min="0" max="1" step="0.01" aria-label="Volume" />
    </div>
  </div>

  <button class="bgm-disc" id="bgmToggle" aria-label="Play background music">
    <svg class="bgm-ring" viewBox="0 0 64 64" aria-hidden="true">
      <circle class="bgm-ring-track" cx="32" cy="32" r="29" />
      <circle class="bgm-ring-fill" id="bgmRingFill" cx="32" cy="32" r="29" />
    </svg>
    <div class="bgm-disc-art"></div>
    <span class="bgm-icon" id="bgmIcon">&#9654;</span>
  </button>
</div>

<script src="bgm-player.js" defer></script>
```

### `bgm-player.css`

```css
.bgm-player {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 1000;
  display: flex;
  flex-direction: row-reverse;
  align-items: center;
  font-family: "DM Sans", sans-serif;
}

/* --- Disc / play button --- */
.bgm-disc {
  position: relative;
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  border: none;
  border-radius: 50%;
  padding: 0;
  cursor: pointer;
  background: radial-gradient(circle at 50% 50%, #2b2b33 0 20%, #111 21% 32%, #1d1d24 33% 62%, #0c0c10 63% 100%);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
  animation: bgm-spin 5s linear infinite;
  animation-play-state: paused;
  transition: transform 0.15s ease;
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
}

@keyframes bgm-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .bgm-disc {
    animation: none;
  }
  .bgm-player[data-playing="true"] .bgm-disc-art {
    box-shadow: inset 0 0 0 2px #002fa7;
  }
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

/* First-visit "click me" pulse, removed after first interaction */
.bgm-player[data-hint="true"] .bgm-disc {
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), 0 0 0 0 rgba(0, 47, 167, 0.6);
  animation: bgm-spin 5s linear infinite, bgm-pulse 2s ease-out infinite;
}

@keyframes bgm-pulse {
  0% { box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), 0 0 0 0 rgba(0, 47, 167, 0.55); }
  70% { box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), 0 0 0 12px rgba(0, 47, 167, 0); }
  100% { box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), 0 0 0 0 rgba(0, 47, 167, 0); }
}

/* --- Progress ring --- */
.bgm-ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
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
  stroke-dasharray: 182; /* 2 * PI * r(29) */
  stroke-dashoffset: 182;
  transition: stroke-dashoffset 0.2s linear;
}

/* --- Expandable panel --- */
.bgm-panel {
  max-width: 0;
  opacity: 0;
  overflow: hidden;
  margin-right: 0;
  height: 56px;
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

.bgm-btn:hover {
  color: #fff;
}

.bgm-volume {
  flex: 1;
  accent-color: #002fa7;
  height: 3px;
}
```

### `bgm-player.js`

```js
(function () {
  const TRACKS = [
    { title: "Airport 10:30", artist: "David Tao", src: "data/music/01. Airport_1030.flac" },
    { title: "Love Very Simple", artist: "David Tao", src: "data/music/02.Love_Very_Simple.flac" },
    { title: "Beach", artist: "David Tao", src: "data/music/03.Beach.flac" },
    // ...rest of the tracklist — replace with royalty-free/licensed BGM tracks before shipping.
  ];

  const STORAGE_KEY = "bgm-player-state";
  const FADE_MS = 400;
  const RING_CIRC = 182;

  const el = {
    player: document.getElementById("bgmPlayer"),
    toggle: document.getElementById("bgmToggle"),
    icon: document.getElementById("bgmIcon"),
    ring: document.getElementById("bgmRingFill"),
    title: document.getElementById("bgmTitle"),
    artist: document.getElementById("bgmArtist"),
    prev: document.getElementById("bgmPrev"),
    next: document.getElementById("bgmNext"),
    volume: document.getElementById("bgmVolume"),
  };

  const audio = new Audio();
  audio.preload = "none";
  audio.loop = false;

  const saved = readState();
  let trackIndex = saved.trackIndex ?? Math.floor(Math.random() * TRACKS.length);
  let targetVolume = saved.volume ?? 0.25;
  let fadeTimer = null;

  function readState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
      return {};
    }
  }

  function saveState(extra) {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ trackIndex, volume: targetVolume, wasPlaying: !audio.paused, currentTime: audio.currentTime, ...extra })
    );
  }

  function loadTrack(idx, { autoplay = false, resumeAt = 0 } = {}) {
    trackIndex = ((idx % TRACKS.length) + TRACKS.length) % TRACKS.length;
    const track = TRACKS[trackIndex];
    audio.src = encodeURI(track.src);
    el.title.textContent = track.title;
    el.artist.textContent = track.artist;
    if (resumeAt) audio.currentTime = resumeAt;
    if (autoplay) play();
  }

  function fadeTo(vol, ms) {
    clearInterval(fadeTimer);
    const start = audio.volume;
    const steps = Math.max(1, Math.round(ms / 30));
    let i = 0;
    fadeTimer = setInterval(() => {
      i++;
      audio.volume = start + (vol - start) * (i / steps);
      if (i >= steps) {
        audio.volume = vol;
        clearInterval(fadeTimer);
      }
    }, 30);
  }

  function play() {
    audio.volume = 0;
    audio
      .play()
      .then(() => {
        fadeTo(targetVolume, FADE_MS);
        el.player.dataset.playing = "true";
        el.player.dataset.hint = "false";
        el.icon.innerHTML = "&#10074;&#10074;";
      })
      .catch(() => {
        // Autoplay blocked or track failed to load — stay in paused state.
        el.player.dataset.playing = "false";
      });
  }

  function pause() {
    fadeTo(0, FADE_MS);
    setTimeout(() => audio.pause(), FADE_MS);
    el.player.dataset.playing = "false";
    el.icon.innerHTML = "&#9654;";
  }

  function togglePlay() {
    if (audio.paused) play();
    else pause();
  }

  function next() {
    const wasPlaying = !audio.paused;
    loadTrack(trackIndex + 1, { autoplay: wasPlaying });
  }

  function prev() {
    const wasPlaying = !audio.paused;
    loadTrack(trackIndex - 1, { autoplay: wasPlaying });
  }

  audio.addEventListener("timeupdate", () => {
    const pct = isFinite(audio.duration) && audio.duration > 0 ? audio.currentTime / audio.duration : 0;
    el.ring.style.strokeDashoffset = String(RING_CIRC * (1 - pct));
  });
  audio.addEventListener("ended", next);
  audio.addEventListener("error", next); // skip broken/missing tracks instead of stalling

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !audio.paused) pause();
  });

  window.addEventListener("beforeunload", () => saveState());

  el.toggle.addEventListener("click", togglePlay);
  el.prev.addEventListener("click", prev);
  el.next.addEventListener("click", next);
  el.volume.addEventListener("input", (e) => {
    targetVolume = Number(e.target.value);
    audio.volume = targetVolume;
    saveState();
  });

  // --- init ---
  el.volume.value = String(targetVolume);
  loadTrack(trackIndex, { resumeAt: saved.currentTime || 0 });
  el.player.dataset.hint = saved.trackIndex === undefined ? "true" : "false"; // pulse only for brand-new visitors
  if (saved.wasPlaying) {
    // Browser will block this without a fresh gesture; falls back to paused state automatically via the .catch() in play().
    play();
  }
})();
```

### Integration notes

- Include `bgm-player.css` in `<head>` and the HTML snippet + `bgm-player.js` near the end of `<body>` on every page of the portfolio.
- Point `TRACKS[].src` at compressed, licensed/royalty-free audio files (see [§3](#3-must-handle-before-shipping-publicly)).
- The `localStorage` hand-off (§2, option 2) means playback position/track/volume carry over between pages, but actual audio always stops during navigation and needs a real click to resume on the next page (browser autoplay policy) — the widget still auto-attempts and gracefully falls back to a paused-but-ready state.
- If continuous, gapless playback across page loads matters more than the extra engineering cost, revisit the SPA/iframe approaches in §2 instead of the `localStorage` hand-off.
