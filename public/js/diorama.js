(() => {
  const scene = document.querySelector('.paper-slot-art');
  if (!scene) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  let frame = 0;
  let point = null;

  const reset = () => {
    point = null;
    scene.style.setProperty('--scene-rx', '0deg');
    scene.style.setProperty('--scene-ry', '0deg');
  };

  const paint = () => {
    frame = 0;
    if (!point || reduceMotion.matches || !finePointer.matches) return;
    const rect = scene.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (point.x - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (point.y - rect.top) / rect.height));
    scene.style.setProperty('--scene-rx', `${((.5 - y) * 5).toFixed(2)}deg`);
    scene.style.setProperty('--scene-ry', `${((x - .5) * 7).toFixed(2)}deg`);
  };

  window.addEventListener('pointermove', event => {
    if (reduceMotion.matches || !finePointer.matches) return;
    point = { x: event.clientX, y: event.clientY };
    if (!frame) frame = requestAnimationFrame(paint);
  }, { passive: true });

  window.addEventListener('pointerleave', reset, { passive: true });
  reduceMotion.addEventListener?.('change', event => { if (event.matches) reset(); });
})();
