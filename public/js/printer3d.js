/* Reusable 3D pixel-mascot diorama; decorative only. */
(() => {
  const SCENE_MASCOTS = { hero: 'courier', login: 'sleepy', register: 'gear', queue: 'receipt', upload: 'guard', ticket: 'builder' };

  class PdPrinterScene extends HTMLElement {
    connectedCallback() {
      if (this.dataset.ready) return;
      this.dataset.ready = 'true';
      const scene = this.getAttribute('variant') || 'hero';
      const mascot = SCENE_MASCOTS[scene] || 'builder';
      const size = scene === 'hero' ? 72 : scene === 'queue' ? 64 : 56;
      this.innerHTML = `
        <div class="pd3d-stage">
          <div class="pd3d-aura"></div>
          <div class="pd3d-grid"></div>
          <div class="pd3d-shadow"></div>
          <div class="pd3d-paper" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <div class="pd3d-model">
            <pd-mascot class="pd3d-scene-mascot" variant="${mascot}" state="idle" size="${size}"></pd-mascot>
          </div>
          <div class="pd3d-slip" aria-hidden="true"></div>
          <div class="pd3d-cube" aria-hidden="true"></div>
          <div class="pd3d-stamp" aria-hidden="true"></div>
        </div>`;

      const stage = this.querySelector('.pd3d-stage');
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      const reset = () => {
        stage.style.setProperty('--pd3d-rx', '0deg');
        stage.style.setProperty('--pd3d-ry', '0deg');
      };
      this.addEventListener('pointermove', event => {
        if (reduceMotion.matches) return;
        if (event.pointerType === 'touch') return;
        const bounds = this.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return;
        const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
        const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
        stage.style.setProperty('--pd3d-rx', `${((.5 - y) * 8).toFixed(2)}deg`);
        stage.style.setProperty('--pd3d-ry', `${((x - .5) * 11).toFixed(2)}deg`);
      }, { passive: true });
      this.addEventListener('pointerleave', reset, { passive: true });
      this.addEventListener('pointercancel', reset, { passive: true });
      reduceMotion.addEventListener?.('change', event => { if (event.matches) reset(); });
    }
  }

  if (!customElements.get('pd-printer-scene')) customElements.define('pd-printer-scene', PdPrinterScene);
})();
