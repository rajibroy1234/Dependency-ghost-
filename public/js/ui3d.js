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
    const width = rect.width, height = rect.height, block = 8;
    const columns = Math.ceil(width / block), rows = Math.ceil(height / block);
    const cells = Array.from({ length: columns * rows }, (_, index) => index);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    const background = getComputedStyle(document.body).getPropertyValue('--bg').trim() || '#faf9f5';
    const ink = getComputedStyle(document.body).getPropertyValue('--text').trim() || '#26231f';
    const start = performance.now(), duration = 570;
    const draw = now => {
      const t = Math.min(1, (now - start) / duration);
      context.clearRect(0, 0, width, height);
      const visible = Math.floor(cells.length * Math.min(1, t * 1.22));
      context.fillStyle = background;
      for (let i = 0; i < visible; i++) {
        const cell = cells[i], x = (cell % columns) * block, y = Math.floor(cell / columns) * block;
        context.fillRect(x, y, block, block);
      }
      if (t > .56) {
        context.globalAlpha = Math.min(1, (t - .56) * 5);
        context.fillStyle = ink;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.font = '700 13px monospace';
        context.fillText('00 00', width / 2, height / 2 - 7);
        context.font = '700 8px monospace';
        context.fillText('0 BYTES IN RAM', width / 2, height / 2 + 10);
        context.globalAlpha = 1;
      }
      if (t < 1) requestAnimationFrame(draw);
      else { canvas.remove(); resolve(); }
    };
    requestAnimationFrame(draw);
  });
})();
