/* Reusable, presentation-only PrintDrop pixel mascot. */
(() => {
  const STATES = new Set(['idle', 'sleep', 'loading', 'printing', 'done', 'error']);
  const SIZES = new Set([24, 48, 72, 96]);

  class PdMascot extends HTMLElement {
    static get observedAttributes() { return ['state', 'size']; }

    connectedCallback() {
      if (!STATES.has(this.getAttribute('state'))) this.setAttribute('state', 'idle');
      this.render();
    }

    attributeChangedCallback(name) {
      if (name === 'size' && this.isConnected) this.render();
    }

    getSize() {
      const size = Number(this.getAttribute('size') || 72);
      return SIZES.has(size) ? size : 72;
    }

    render() {
      const size = this.getSize();
      this.setAttribute('role', 'img');
      this.setAttribute('aria-label', 'PrintDrop pixel printer mascot');
      this.innerHTML = `
        <svg width="${size}" height="${size}" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" aria-hidden="true">
          <rect x="5" y="22" width="14" height="1" fill="var(--px-shadow)" />
          <g class="m-fx m-fx-zzz" fill="var(--px-accent)"><rect x="19" y="2" width="3" height="1"/><rect x="20" y="3" width="1" height="1"/><rect x="19" y="4" width="3" height="1"/></g>
          <g class="m-fx m-fx-spark"><rect x="2" y="3" width="1" height="3" fill="var(--px-ok)"/><rect x="1" y="4" width="3" height="1" fill="var(--px-ok)"/><rect x="21" y="2" width="1" height="3" fill="var(--px-accent)"/><rect x="20" y="3" width="3" height="1" fill="var(--px-accent)"/></g>
          <g class="m-rig">
            <g class="m-paper"><rect x="7" y="2" width="10" height="6" fill="var(--px-ink)"/><rect x="8" y="3" width="8" height="5" fill="var(--px-paper)"/><rect x="9" y="4" width="5" height="1" fill="var(--px-accent)"/><rect x="9" y="6" width="4" height="1" fill="var(--px-shadow)"/></g>
            <rect x="2" y="12" width="2" height="3" fill="var(--px-ink)"/><rect x="3" y="13" width="1" height="1" fill="var(--px-accent)"/><rect x="20" y="12" width="2" height="3" fill="var(--px-ink)"/><rect x="20" y="13" width="1" height="1" fill="var(--px-accent)"/>
            <rect x="4" y="6" width="16" height="13" fill="var(--px-ink)"/><rect x="5" y="7" width="14" height="11" fill="var(--px-body)"/><rect x="5" y="7" width="14" height="1" fill="var(--px-highlight)"/><rect x="7" y="6" width="10" height="1" fill="var(--px-ink)"/>
            <rect x="6" y="9" width="12" height="7" fill="var(--px-paper)"/><rect x="6" y="9" width="12" height="1" fill="var(--px-subtle)"/><rect x="7" y="14" width="1" height="1" fill="var(--px-accent)"/><rect x="16" y="14" width="1" height="1" fill="var(--px-accent)"/>
            <rect class="m-led" x="16" y="17" width="2" height="1" fill="var(--px-ok)"/><rect class="m-foot-left" x="6" y="19" width="3" height="2" fill="var(--px-ink)"/><rect class="m-foot-right" x="15" y="19" width="3" height="2" fill="var(--px-ink)"/>
            <g class="m-expr m-expr-idle" fill="var(--px-ink)"><rect x="8" y="11" width="2" height="2"/><rect x="14" y="11" width="2" height="2"/><rect x="11" y="14" width="2" height="1"/></g>
            <g class="m-expr m-expr-blink" fill="var(--px-ink)"><rect x="8" y="12" width="2" height="1"/><rect x="14" y="12" width="2" height="1"/><rect x="11" y="14" width="2" height="1"/></g>
            <g class="m-expr m-expr-load" fill="var(--px-ink)"><rect x="8" y="11" width="2" height="2"/><rect x="14" y="11" width="2" height="2"/><rect x="11" y="14" width="2" height="1"/></g>
            <g class="m-expr m-expr-happy" fill="var(--px-ink)"><rect x="7" y="12" width="1" height="1"/><rect x="8" y="11" width="1" height="1"/><rect x="9" y="12" width="1" height="1"/><rect x="14" y="12" width="1" height="1"/><rect x="15" y="11" width="1" height="1"/><rect x="16" y="12" width="1" height="1"/><rect x="10" y="13" width="1" height="1"/><rect x="11" y="14" width="2" height="1"/><rect x="13" y="13" width="1" height="1"/></g>
            <g class="m-expr m-expr-err" fill="var(--px-ink)"><rect x="8" y="11" width="1" height="1"/><rect x="9" y="12" width="1" height="1"/><rect x="8" y="13" width="1" height="1"/><rect x="15" y="11" width="1" height="1"/><rect x="14" y="12" width="1" height="1"/><rect x="15" y="13" width="1" height="1"/><rect x="10" y="14" width="4" height="1" fill="var(--px-error)"/></g>
            <rect class="m-fx m-fx-sweat" x="16" y="10" width="1" height="2" fill="var(--px-accent)"/>
          </g>
        </svg>`;
    }
  }

  if (!customElements.get('pd-mascot')) customElements.define('pd-mascot', PdMascot);

  // These observers only mirror existing UI state into the mascot's state attribute.
  const watch = (selector, callback, attributes = ['class', 'hidden']) => {
    const element = document.querySelector(selector);
    if (!element) return;
    const observer = new MutationObserver(callback);
    observer.observe(element, { attributes: true, attributeFilter: attributes, childList: true, characterData: true, subtree: true });
    callback();
  };
  const setState = (id, state) => {
    const mascot = document.getElementById(id);
    if (mascot && STATES.has(state)) mascot.setAttribute('state', state);
  };
  const hasText = selector => Boolean(document.querySelector(selector)?.textContent.trim());
  const visible = selector => {
    const element = document.querySelector(selector);
    return Boolean(element && !element.hidden && !element.classList.contains('hidden'));
  };

  watch('#login-error', () => setState('authBot', hasText('#login-error') ? 'error' : 'idle'), ['class']);
  watch('#register-error', () => {
    setState('registerBot', hasText('#register-error') ? 'error' : hasText('#register-result') || (hasText('#pin-match-status') && !document.querySelector('#pin-match-status')?.classList.contains('mismatch')) ? 'done' : document.querySelector('#pin-match-status')?.classList.contains('mismatch') ? 'error' : 'idle');
  });
  watch('#register-result', () => {
    setState('registerBot', hasText('#register-error') ? 'error' : hasText('#register-result') ? 'done' : document.querySelector('#pin-match-status')?.classList.contains('mismatch') ? 'error' : hasText('#pin-match-status') ? 'done' : 'idle');
  });
  watch('#pin-match-status', () => {
    setState('registerBot', hasText('#register-error') ? 'error' : hasText('#register-result') ? 'done' : document.querySelector('#pin-match-status')?.classList.contains('mismatch') ? 'error' : hasText('#pin-match-status') ? 'done' : 'idle');
  });
  watch('#error', () => setState('upBot', hasText('#error') ? 'error' : visible('#pixel-upload-progress') ? 'loading' : 'idle'));
  watch('#pixel-upload-progress', () => setState('upBot', hasText('#error') ? 'error' : visible('#pixel-upload-progress') ? 'loading' : 'idle'));
  const syncTicket = () => setState('jobBot', visible('#wiped-indicator') ? 'done' : visible('#printing-indicator') ? 'printing' : 'idle');
  watch('#printing-indicator', syncTicket);
  watch('#wiped-indicator', syncTicket);
})();
