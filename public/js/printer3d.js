/* Reusable 3D printer diorama; decorative only and safe to omit if JS is unavailable. */
(() => {
  class PdPrinterScene extends HTMLElement {
    connectedCallback() {
      if (this.dataset.ready) return;
      this.dataset.ready = 'true';
      this.innerHTML = `
        <div class="pd3d-stage">
          <div class="pd3d-aura"></div>
          <div class="pd3d-grid"></div>
          <div class="pd3d-shadow"></div>
          <div class="pd3d-paper" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <div class="pd3d-model">
            <div class="pd3d-face pd3d-front">
              <span class="pd3d-name">PRINTDROP</span>
              <span class="pd3d-screen"><b>READY</b><i></i></span>
              <span class="pd3d-led"></span>
              <span class="pd3d-slot"></span>
              <span class="pd3d-tray"></span>
            </div>
            <div class="pd3d-face pd3d-side"></div>
            <div class="pd3d-face pd3d-back"></div>
            <div class="pd3d-face pd3d-left"></div>
            <div class="pd3d-face pd3d-top"></div>
            <div class="pd3d-face pd3d-bottom"></div>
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
