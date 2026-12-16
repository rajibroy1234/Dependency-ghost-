(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const cardSelector = '.composer, .shop-card, .login-card, .sidebar-box, .queue-count, .job-card, .status-card';
  let activeCard = null;
  let pendingPointer = null;
  let frame = 0;

  function resetTilt(card) {
    if (!card) return;
    card.classList.remove('motion-active');
    card.style.removeProperty('--rx');
    card.style.removeProperty('--ry');
    card.style.removeProperty('--mx');
    card.style.removeProperty('--my');
    if (activeCard === card) activeCard = null;
  }

  function paintTilt() {
    frame = 0;
    if (!pendingPointer) return;
    const { card, x, y } = pendingPointer;
    pendingPointer = null;
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = Math.max(0, Math.min(1, (x - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (y - rect.top) / rect.height));
    const limit = card.classList.contains('job-card') ? 4 : 5.5;
    card.style.setProperty('--mx', `${px * 100}%`);
    card.style.setProperty('--my', `${py * 100}%`);
    card.style.setProperty('--rx', `${((0.5 - py) * limit).toFixed(2)}deg`);
    card.style.setProperty('--ry', `${((px - 0.5) * limit).toFixed(2)}deg`);
    card.classList.add('motion-active');
  }

  document.addEventListener('pointermove', event => {
    if (reduceMotion.matches || !finePointer.matches) return;
    const card = event.target.closest?.(cardSelector);
    if (!card) return;
    if (activeCard && activeCard !== card) resetTilt(activeCard);
    activeCard = card;
    pendingPointer = { card, x: event.clientX, y: event.clientY };
    if (!frame) frame = requestAnimationFrame(paintTilt);
  }, { passive: true });

  document.addEventListener('pointerout', event => {
    const card = event.target.closest?.(cardSelector);
    if (card && !card.contains(event.relatedTarget)) resetTilt(card);
  }, { passive: true });

  window.playWipeParticles = card => new Promise(resolve => {
    if (!card || reduceMotion.matches) return resolve();
    const rect = card.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const canvas = document.createElement('canvas');
    canvas.className = 'wipe-particles';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    card.appendChild(canvas);
    const context = canvas.getContext('2d');
    if (!context) { canvas.remove(); return resolve(); }
    context.scale(dpr, dpr);
    const width = rect.width;
    const height = rect.height;
    const colors = ['#d97757', '#403d38', '#bcb5a9', '#e8b19e'];
    const bits = Array.from({ length: 32 }, () => ({
      x: Math.random() * width,
      y: height * (.25 + Math.random() * .55),
      vx: (Math.random() - .45) * 105,
      vy: -25 - Math.random() * 65,
      size: 2 + Math.random() * 3.5,
      color: colors[Math.floor(Math.random() * colors.length)],
      spin: (Math.random() - .5) * 5
    }));
    const start = performance.now();
    const duration = 570;
    const draw = now => {
      const t = Math.min(1, (now - start) / duration);
      context.clearRect(0, 0, width, height);
      for (const bit of bits) {
        const seconds = t * .72;
        const x = bit.x + bit.vx * seconds;
        const y = bit.y + bit.vy * seconds + 85 * seconds * seconds;
        context.globalAlpha = Math.max(0, 1 - t * 1.15);
        context.fillStyle = bit.color;
        context.save();
        context.translate(x, y);
        context.rotate(bit.spin * t);
        context.fillRect(-bit.size / 2, -bit.size / 2, bit.size, bit.size * 1.65);
        context.restore();
      }
      context.globalAlpha = 1;
      if (t < 1) requestAnimationFrame(draw);
      else { canvas.remove(); resolve(); }
    };
    requestAnimationFrame(draw);
  });
})();
