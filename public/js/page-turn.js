(() => {
  'use strict';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const transitionDuration = 720;
  const exitKey = 'printdrop:page-turn-on-return';
  let audioContext;
  let noiseBuffer;
  let transitionActive = false;
  let appNavigation = false;

  function getAudioContext() {
    if (audioContext) return audioContext;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      audioContext = new AudioContextClass();
      return audioContext;
    } catch (_) {
      return null;
    }
  }

  function resumeAudio(context) {
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function playButtonSound() {
    const context = getAudioContext();
    if (!context) return;
    resumeAudio(context);
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(930, now);
    oscillator.frequency.exponentialRampToValueAtTime(620, now + 0.055);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.022, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.08);
  }

  function getNoiseBuffer(context) {
    if (noiseBuffer && noiseBuffer.sampleRate === context.sampleRate) return noiseBuffer;
    const length = Math.ceil(context.sampleRate * 0.38);
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length * 0.25);
    return noiseBuffer;
  }

  function playPageTurnSound() {
    const context = getAudioContext();
    if (!context) return;
    resumeAudio(context);
    const now = context.currentTime;

    const rustle = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const rustleGain = context.createGain();
    rustle.buffer = getNoiseBuffer(context);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.frequency.exponentialRampToValueAtTime(850, now + 0.31);
    rustleGain.gain.setValueAtTime(0.0001, now);
    rustleGain.gain.exponentialRampToValueAtTime(0.045, now + 0.035);
    rustleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    rustle.connect(filter);
    filter.connect(rustleGain);
    rustleGain.connect(context.destination);
    rustle.start(now);
    rustle.stop(now + 0.36);

    const thump = context.createOscillator();
    const thumpGain = context.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(145, now + 0.23);
    thump.frequency.exponentialRampToValueAtTime(78, now + 0.39);
    thumpGain.gain.setValueAtTime(0.0001, now + 0.23);
    thumpGain.gain.exponentialRampToValueAtTime(0.035, now + 0.25);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    thump.connect(thumpGain);
    thumpGain.connect(context.destination);
    thump.start(now + 0.23);
    thump.stop(now + 0.43);
  }

  function showBookTurn(direction = 'forward', withSound = true) {
    if (transitionActive) return false;
    if (withSound) playPageTurnSound();
    if (reducedMotion.matches || !document.body) return false;
    transitionActive = true;

    const scene = document.createElement('div');
    scene.id = 'pd-book-transition';
    scene.className = direction === 'back' ? 'pd-book-transition pd-book-transition--back' : 'pd-book-transition';
    scene.setAttribute('aria-hidden', 'true');
    scene.innerHTML = '<div class="pd-book"><div class="pd-book-page pd-book-page--left"></div><div class="pd-book-page pd-book-page--right"></div><div class="pd-book-spine"></div><div class="pd-book-leaf"><div class="pd-book-leaf-face pd-book-leaf-front"></div><div class="pd-book-leaf-face pd-book-leaf-back"></div></div></div>';
    document.body.append(scene);

    window.setTimeout(() => {
      scene.remove();
      transitionActive = false;
    }, transitionDuration);
    return true;
  }

  function pageDestination(anchor) {
    if (anchor.target && anchor.target.toLowerCase() !== '_self') return null;
    if (anchor.hasAttribute('download')) return null;
    let destination;
    try { destination = new URL(anchor.href, window.location.href); } catch (_) { return null; }
    if (destination.origin !== window.location.origin) return null;
    if (destination.pathname === window.location.pathname && destination.search === window.location.search) return null;
    return destination;
  }

  document.addEventListener('click', (event) => {
    const control = event.target.closest('button, [role="button"], a.button');
    if (!control || control.disabled || control.getAttribute('aria-disabled') === 'true') return;

    const navAnchor = control.matches('a[href]') ? pageDestination(control) : null;
    if (!navAnchor) playButtonSound();
  }, true);

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target.closest('a[href]');
    if (!anchor) return;
    const destination = pageDestination(anchor);
    if (!destination) return;

    event.preventDefault();
    if (transitionActive) return;
    const started = showBookTurn('forward', true);
    if (!started) {
      appNavigation = true;
      window.location.assign(destination.href);
      return;
    }
    window.setTimeout(() => {
      appNavigation = true;
      window.location.assign(destination.href);
    }, transitionDuration - 30);
  }, true);

  window.addEventListener('pagehide', () => {
    if (appNavigation) return;
    try { sessionStorage.setItem(exitKey, '1'); } catch (_) { /* Storage can be unavailable in private contexts. */ }
    playPageTurnSound();
  });

  window.addEventListener('pageshow', (event) => {
    let cameBack = event.persisted;
    try {
      if (sessionStorage.getItem(exitKey) === '1') {
        cameBack = true;
        sessionStorage.removeItem(exitKey);
      }
    } catch (_) { /* Storage can be unavailable in private contexts. */ }
    const navigation = performance.getEntriesByType?.('navigation')?.[0];
    if (cameBack || navigation?.type === 'back_forward') showBookTurn('back', false);
  });
})();
