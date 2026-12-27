(() => {
  'use strict';

  const YT_HOSTS = [
    'https://www.youtube-nocookie.com',
    'https://www.youtube.com',
  ];
  const GTA_VI_VIDEO_ID = 'l4ukT5Ie-Go';
  const HUD_HIDE_MS = 2800;
  const PREBUFFER_TARGET = 0.08;      // Wait for ~8% buffered before revealing playback
  const MAX_PREBUFFER_WAIT_MS = 12000; // Cap wait on very slow connections so playback always starts
  const NO_API_FALLBACK_MS = 3800;    // Reveal if iframe postMessage events are blocked (e.g. strict privacy tools)

  const ICON_SOUND_ON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>' +
    '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>' +
    '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>' +
    '</svg>';

  const ICON_SOUND_OFF =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>' +
    '<line x1="23" y1="9" x2="17" y2="15"/>' +
    '<line x1="17" y1="9" x2="23" y2="15"/>' +
    '</svg>';

  let root = null;
  let videoWrap = null;
  let intro = null;
  let introLogo = null;
  let introTitle = null;
  let introBar = null;
  let introFill = null;
  let shield = null;
  let hud = null;
  let muteBtn = null;
  let soundPromptBtn = null;
  let exitBtn = null;
  let iframe = null;

  let isOpen = false;
  let isMuted = true;
  let activeHost = YT_HOSTS[0];
  let activeVideoId = null;
  let activeGame = null;
  let activeGameId = null;
  let triedFallbackHost = false;
  let prevFocus = null;
  let wasAmbientPlaying = false;

  let hasRevealed = false;
  let gotApiEvent = false;
  let lastPlayerState = -1;
  let lastLoadedFraction = 0;
  let lastCurrentTime = 0;

  let hudTimer = 0;
  let prebufferCapTimer = 0;
  let noApiTimer = 0;
  let playRetryTimer = 0;
  let closeTimer = 0;
  let hudHovered = false;
  let sessionId = 0;

  function isGtaVi(game) {
    if (!game) return false;
    if (game.id === 'browser-grand-theft-auto-vi') return true;
    return /^grand theft auto vi$/i.test(String(game.name || '').trim());
  }

  function ensureDom() {
    if (root) return;

    root = document.createElement('div');
    root.id = 'ps-game-player';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Game player');
    root.hidden = true;

    videoWrap = document.createElement('div');
    videoWrap.className = 'gp-video-wrap';

    intro = document.createElement('div');
    intro.className = 'gp-intro';
    const introInner = document.createElement('div');
    introInner.className = 'gp-intro-inner';

    introLogo = document.createElement('img');
    introLogo.className = 'gp-intro-logo';
    introLogo.alt = '';
    introLogo.hidden = true;

    introTitle = document.createElement('h2');
    introTitle.className = 'gp-intro-title';
    introTitle.hidden = true;

    introBar = document.createElement('div');
    introBar.className = 'gp-intro-bar is-indeterminate';
    introBar.setAttribute('aria-hidden', 'true');

    introFill = document.createElement('div');
    introFill.className = 'gp-intro-fill';
    introBar.append(introFill);

    introInner.append(introLogo, introTitle, introBar);
    intro.append(introInner);

    // Transparent interaction layer prevents accidental clicks from opening YouTube.
    // First click while muted also unlocks audio & kicks off playback cleanly.
    shield = document.createElement('div');
    shield.className = 'gp-shield';
    shield.setAttribute('aria-hidden', 'true');
    shield.addEventListener('pointerdown', () => {
      if (isMuted) {
        enableSoundAndPlay();
      } else {
        wakeHud();
      }
    });
    shield.addEventListener('dblclick', e => e.preventDefault());

    hud = document.createElement('div');
    hud.className = 'gp-hud';

    soundPromptBtn = document.createElement('button');
    soundPromptBtn.type = 'button';
    soundPromptBtn.className = 'gp-btn gp-sound-prompt';
    soundPromptBtn.innerHTML = `${ICON_SOUND_OFF}<span>Tap for Sound</span>`;
    soundPromptBtn.setAttribute('aria-label', 'Turn on sound');
    soundPromptBtn.addEventListener('click', enableSoundAndPlay);

    muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'gp-btn gp-mute';
    muteBtn.addEventListener('click', toggleMute);

    exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'gp-btn gp-exit';
    exitBtn.setAttribute('aria-label', 'Exit game');
    exitBtn.innerHTML = '<kbd>ESC</kbd><span>Exit Game</span>';
    exitBtn.addEventListener('click', close);

    hud.append(soundPromptBtn, muteBtn, exitBtn);
    hud.addEventListener('pointerenter', () => {
      hudHovered = true;
      clearTimeout(hudTimer);
      root.classList.add('is-hud-visible');
      root.classList.remove('is-idle');
    });
    hud.addEventListener('pointerleave', () => {
      hudHovered = false;
      scheduleHideHud();
    });

    root.append(videoWrap, intro, shield, hud);
    root.addEventListener('mousemove', wakeHud, { passive: true });
    root.addEventListener('touchstart', wakeHud, { passive: true });
    root.addEventListener('focusin', () => wakeHud());

    document.body.append(root);
    paintAudioUi();
  }

  function paintAudioUi() {
    if (!muteBtn || !soundPromptBtn) return;
    muteBtn.innerHTML = isMuted ? ICON_SOUND_OFF : ICON_SOUND_ON;
    muteBtn.setAttribute('aria-label', isMuted ? 'Unmute audio' : 'Mute audio');
    muteBtn.setAttribute('aria-pressed', String(isMuted));
    muteBtn.title = isMuted ? 'Unmute (M)' : 'Mute (M)';
    muteBtn.hidden = isMuted;
    soundPromptBtn.hidden = !isMuted;
    if (root) {
      root.classList.toggle('is-muted', isMuted);
    }
  }

  function setBufferProgress(fraction) {
    if (!introBar || !introFill) return;
    const pct = Math.max(0, Math.min(100, Math.round((fraction / PREBUFFER_TARGET) * 100)));
    if (pct > 0) {
      introBar.classList.remove('is-indeterminate');
      introFill.style.setProperty('--gp-progress', `${pct}%`);
    } else {
      introBar.classList.add('is-indeterminate');
      introFill.style.setProperty('--gp-progress', '0%');
    }
  }

  function showCurtain() {
    if (!intro || !iframe) return;
    // Keep curtain over YouTube while unstarted/buffering/paused so its center button/spinner stay hidden
    intro.classList.remove('is-hidden');
    iframe.classList.remove('is-ready');
  }

  function revealVideo({ rewindIfNeeded = false } = {}) {
    if (!isOpen || !intro || !iframe) return;
    if (rewindIfNeeded && lastCurrentTime > 1.2) {
      sendPlayerCommand('seekTo', [0, true]);
    }
    hasRevealed = true;
    clearTimeout(prebufferCapTimer);
    clearTimeout(noApiTimer);
    iframe.classList.add('is-ready');
    intro.classList.add('is-hidden');
  }

  function requestBestQuality() {
    sendPlayerCommand('setPlaybackQualityRange', ['hd1080', 'highres']);
    sendPlayerCommand('setPlaybackQuality', ['hd1080']);
  }

  function sendPlayerCommand(func, args = []) {
    if (!iframe || !iframe.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        activeHost
      );
    } catch {}
  }

  function enableSoundAndPlay() {
    isMuted = false;
    paintAudioUi();
    requestBestQuality();
    sendPlayerCommand('unMute');
    sendPlayerCommand('setVolume', [100]);
    sendPlayerCommand('playVideo');
    wakeHud();
  }

  function toggleMute() {
    if (isMuted) {
      enableSoundAndPlay();
      return;
    }
    isMuted = true;
    paintAudioUi();
    sendPlayerCommand('mute');
    wakeHud();
  }

  function scheduleHideHud() {
    clearTimeout(hudTimer);
    if (!isOpen || hudHovered || isMuted) return;
    hudTimer = setTimeout(() => {
      if (!isOpen || hudHovered || isMuted) return;
      if (hud && hud.contains(document.activeElement)) {
        document.activeElement.blur?.();
      }
      root.classList.remove('is-hud-visible');
      root.classList.add('is-idle');
    }, HUD_HIDE_MS);
  }

  function wakeHud() {
    if (!isOpen || !root) return;
    root.classList.add('is-hud-visible');
    root.classList.remove('is-idle');
    scheduleHideHud();
  }

  function buildEmbedUrl(videoId, host) {
    const params = new URLSearchParams({
      autoplay: '1',
      mute: '1',
      controls: '0',
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
      iv_load_policy: '3',
      cc_load_policy: '0',
      disablekb: '1',
      fs: '0',
      loop: '1',
      playlist: videoId,
      vq: 'hd1080',
      enablejsapi: '1',
    });
    if (window.location.origin && /^https?:/.test(window.location.origin)) {
      params.set('origin', window.location.origin);
    }
    return `${host}/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
  }

  async function pauseLauncherAudio() {
    try {
      const sound = await window.launcherModules?.sound;
      if (!sound) return;
      const session = sound.homeSession?.();
      wasAmbientPlaying = Boolean(session?.active && session?.status === 'Playing');
      sound.pauseTheme?.();
      if (wasAmbientPlaying) sound.setAmbient?.(false);
    } catch {}
  }

  async function resumeLauncherAudio() {
    try {
      const sound = await window.launcherModules?.sound;
      if (!sound) return;
      if (wasAmbientPlaying) {
        sound.setAmbient?.(true);
      }
      wasAmbientPlaying = false;
    } catch {}
  }

  function destroyIframe() {
    clearTimeout(playRetryTimer);
    clearTimeout(prebufferCapTimer);
    clearTimeout(noApiTimer);
    if (!iframe) return;
    const old = iframe;
    iframe = null;
    old.onload = null;
    old.onerror = null;
    try {
      old.src = 'about:blank';
    } catch {}
    old.remove();
  }

  function setIntroContent(game) {
    const logoUrl = game?.fastArt?.logo || '';
    const title = game?.name || 'Grand Theft Auto VI';
    if (logoUrl) {
      introLogo.src = logoUrl;
      introLogo.alt = title;
      introLogo.hidden = false;
      introTitle.hidden = true;
    } else {
      introLogo.hidden = true;
      introTitle.textContent = title;
      introTitle.hidden = false;
    }
    setBufferProgress(0);
    intro.classList.remove('is-hidden');
  }

  function mountIframe(videoId, host, currentSession) {
    destroyIframe();
    activeHost = host;
    hasRevealed = false;
    gotApiEvent = false;
    lastPlayerState = -1;
    lastLoadedFraction = 0;
    lastCurrentTime = 0;

    const frame = document.createElement('iframe');
    frame.className = 'gp-frame';
    frame.title = activeGame?.name || 'Game video player';
    frame.allow =
      'autoplay; accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.setAttribute('frameborder', '0');
    frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    frame.setAttribute('tabindex', '-1');
    frame.setAttribute('aria-hidden', 'true');

    const kickPlayback = () => {
      if (currentSession !== sessionId || !isOpen || iframe !== frame) return;
      try {
        frame.contentWindow?.postMessage(
          JSON.stringify({ event: 'listening' }),
          activeHost
        );
      } catch {}
      requestBestQuality();
      sendPlayerCommand('mute');
      sendPlayerCommand('playVideo');
    };

    frame.onload = () => {
      if (currentSession !== sessionId || !isOpen) return;
      kickPlayback();
      clearTimeout(playRetryTimer);
      playRetryTimer = setTimeout(kickPlayback, 450);

      // If strict extensions block YouTube postMessage events, reveal after a safe delay
      clearTimeout(noApiTimer);
      noApiTimer = setTimeout(() => {
        if (currentSession !== sessionId || !isOpen || gotApiEvent || hasRevealed) return;
        revealVideo();
      }, NO_API_FALLBACK_MS);

      // On very slow connections, start playing after pre-buffer cap instead of waiting forever
      clearTimeout(prebufferCapTimer);
      prebufferCapTimer = setTimeout(() => {
        if (currentSession !== sessionId || !isOpen || hasRevealed) return;
        if (lastPlayerState === 1 || lastLoadedFraction > 0) {
          revealVideo({ rewindIfNeeded: true });
        } else {
          kickPlayback();
        }
      }, MAX_PREBUFFER_WAIT_MS);
    };

    frame.onerror = () => {
      if (currentSession !== sessionId || !isOpen) return;
      if (!triedFallbackHost) {
        triedFallbackHost = true;
        mountIframe(videoId, YT_HOSTS[1], currentSession);
      }
    };

    frame.src = buildEmbedUrl(videoId, host);
    iframe = frame;
    videoWrap.append(frame);
  }

  function open(game, videoId) {
    if (!videoId) return;
    ensureDom();
    clearTimeout(closeTimer);
    clearTimeout(prebufferCapTimer);
    clearTimeout(noApiTimer);
    clearTimeout(hudTimer);
    clearTimeout(playRetryTimer);

    const currentSession = ++sessionId;
    isOpen = true;
    // Start muted so autoplay & background pre-buffering work reliably
    isMuted = true;
    triedFallbackHost = false;
    hudHovered = false;
    activeGame = game || null;
    activeVideoId = videoId;
    activeGameId = game?.id || 'browser-grand-theft-auto-vi';
    prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    paintAudioUi();
    setIntroContent(game);
    root.setAttribute('aria-label', `${game?.name || 'Game'} player`);

    window.browserGameSession = {
      active: true,
      running: () => (activeGameId ? [{ id: activeGameId }] : []),
    };

    pauseLauncherAudio();
    mountIframe(videoId, YT_HOSTS[0], currentSession);

    document.body.classList.add('gp-active');
    root.hidden = false;
    void root.offsetWidth;
    root.classList.add('is-open');
    wakeHud();
  }

  function close() {
    if (!isOpen || !root) return;
    isOpen = false;
    ++sessionId;
    clearTimeout(hudTimer);
    clearTimeout(prebufferCapTimer);
    clearTimeout(noApiTimer);
    clearTimeout(playRetryTimer);
    clearTimeout(closeTimer);

    destroyIframe();

    root.classList.remove('is-open', 'is-hud-visible', 'is-idle', 'is-muted');
    document.body.classList.remove('gp-active');
    activeGameId = null;
    activeGame = null;
    activeVideoId = null;
    hasRevealed = false;
    window.browserGameSession = undefined;

    resumeLauncherAudio();

    const focusTarget = prevFocus;
    prevFocus = null;
    if (focusTarget && document.contains(focusTarget)) {
      try {
        focusTarget.focus({ preventScroll: true });
      } catch {}
    }

    closeTimer = setTimeout(() => {
      if (!isOpen && root) root.hidden = true;
    }, 460);
  }

  window.addEventListener('message', event => {
    if (
      !isOpen ||
      !YT_HOSTS.includes(event.origin) ||
      !iframe ||
      event.source !== iframe.contentWindow
    ) {
      return;
    }
    try {
      const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      if (data?.event === 'infoDelivery' && data.info) {
        gotApiEvent = true;
        clearTimeout(noApiTimer);

        if (typeof data.info.muted === 'boolean' && data.info.muted !== isMuted) {
          isMuted = data.info.muted;
          paintAudioUi();
          if (!isMuted) scheduleHideHud();
        }
        if (typeof data.info.currentTime === 'number') {
          lastCurrentTime = data.info.currentTime;
        }
        if (typeof data.info.videoLoadedFraction === 'number') {
          lastLoadedFraction = data.info.videoLoadedFraction;
          if (!hasRevealed) {
            setBufferProgress(lastLoadedFraction);
          }
        }
        if (typeof data.info.playerState === 'number') {
          lastPlayerState = data.info.playerState;
        }

        // State machine: cover YouTube's play button/spinner whenever not actively playing
        if (lastPlayerState === 1) {
          requestBestQuality();
          if (!hasRevealed) {
            if (lastLoadedFraction >= PREBUFFER_TARGET) {
              revealVideo({ rewindIfNeeded: true });
            }
          } else {
            revealVideo();
          }
        } else if (lastPlayerState === 0) {
          // Video ended: keep curtain up & loop cleanly without flashing YouTube end-screen
          showCurtain();
          sendPlayerCommand('seekTo', [0, true]);
          sendPlayerCommand('playVideo');
        } else if (lastPlayerState === 3) {
          // Mid-playback buffering: show sleek dark loading screen instead of YouTube's spinner
          showCurtain();
          if (hasRevealed) {
            setBufferProgress(0);
          }
        } else if (lastPlayerState === 2 || lastPlayerState === 5 || lastPlayerState === -1) {
          // Unstarted/cued/paused: keep curtain up & resume automatically
          showCurtain();
          if (isMuted) sendPlayerCommand('mute');
          sendPlayerCommand('playVideo');
        }
      } else if (data?.event === 'onError' && !triedFallbackHost && activeVideoId) {
        triedFallbackHost = true;
        mountIframe(activeVideoId, YT_HOSTS[1], sessionId);
      }
    } catch {}
  });

  window.addEventListener(
    'keydown',
    event => {
      if (!isOpen) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
        return;
      }
      if (event.key === 'm' || event.key === 'M') {
        event.preventDefault();
        event.stopImmediatePropagation();
        toggleMute();
        return;
      }
      const inHud = hud && hud.contains(event.target);
      if (event.key === 'Tab') {
        wakeHud();
        return;
      }
      if (inHud && (event.key === 'Enter' || event.key === ' ')) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (isMuted && (event.key === 'Enter' || event.key === ' ')) {
        enableSoundAndPlay();
      } else {
        wakeHud();
      }
    },
    true
  );

  const installPadGuard = () => {
    const gate = window.metroGate;
    if (!gate || gate._gpGuarded) return;
    const origHandle = gate.handle;
    gate.handle = action => {
      if (!isOpen) return origHandle ? origHandle(action) : false;
      if (action === 'back' || action === 'guide') close();
      else if (action === 'confirm' && isMuted) enableSoundAndPlay();
      else wakeHud();
      return true;
    };
    gate._gpGuarded = true;
  };
  installPadGuard();
  window.addEventListener('DOMContentLoaded', installPadGuard);

  window.psGamePlayer = Object.freeze({
    open,
    close,
    isOpen: () => isOpen,
    isGtaVi,
  });

  function installLaunchHooks() {
    if (typeof window.showVerification === 'function' && !window.showVerification._gpWrapped) {
      const origShow = window.showVerification;
      const wrappedShow = function (game) {
        if (isGtaVi(game)) {
          open(game, GTA_VI_VIDEO_ID);
          return Promise.resolve({ continued: true });
        }
        return origShow.apply(this, arguments);
      };
      wrappedShow._gpWrapped = true;
      window.showVerification = wrappedShow;
    }

    if (typeof window.openOfferLocker === 'function' && !window.openOfferLocker._gpWrapped) {
      const origLocker = window.openOfferLocker;
      const wrappedLocker = function (game) {
        if (isGtaVi(game)) {
          open(game, GTA_VI_VIDEO_ID);
          return Promise.resolve({ continued: true });
        }
        return origLocker.apply(this, arguments);
      };
      wrappedLocker._gpWrapped = true;
      window.openOfferLocker = wrappedLocker;
    }
  }
  installLaunchHooks();
  window.addEventListener('DOMContentLoaded', installLaunchHooks);
})();
