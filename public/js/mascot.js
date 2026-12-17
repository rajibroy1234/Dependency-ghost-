/* Distinct, presentation-only PrintDrop pixel mascots. No business logic lives here. */
(() => {
  const STATES = new Set(['idle', 'sleep', 'loading', 'printing', 'done', 'error']);
  const SIZES = new Set([24, 32, 36, 40, 48, 56, 64, 72, 96]);
  const SPRITES = {
    guard: {
      label: 'pixel counter guard',
      shape: `<rect x="5" y="6" width="14" height="14" fill="var(--px-ink)"/><rect x="6" y="7" width="12" height="12" fill="var(--px-body)"/><rect x="7" y="4" width="10" height="2" fill="var(--px-ink)"/><rect x="5" y="5" width="14" height="2" fill="var(--px-accent)"/><rect x="3" y="10" width="2" height="5" fill="var(--px-ink)"/><rect x="19" y="10" width="2" height="5" fill="var(--px-ink)"/><rect x="7" y="9" width="10" height="7" fill="var(--px-paper)"/><rect x="6" y="17" width="12" height="2" fill="var(--px-highlight)"/>`,
      prop: `<rect x="10" y="2" width="4" height="1" fill="var(--px-ink)"/><rect x="9" y="3" width="6" height="1" fill="var(--px-ink)"/><rect x="10" y="4" width="4" height="2" fill="var(--px-sage)"/>`
    },
    builder: {
      label: 'pixel shop builder',
      shape: `<rect x="5" y="7" width="14" height="13" fill="var(--px-ink)"/><rect x="6" y="8" width="12" height="11" fill="var(--px-body)"/><rect x="8" y="3" width="8" height="2" fill="var(--px-ink)"/><rect x="6" y="5" width="12" height="2" fill="var(--px-accent)"/><rect x="4" y="6" width="16" height="2" fill="var(--px-ink)"/><rect x="3" y="11" width="2" height="5" fill="var(--px-ink)"/><rect x="19" y="11" width="2" height="5" fill="var(--px-ink)"/><rect x="7" y="9" width="10" height="6" fill="var(--px-paper)"/>`,
      prop: `<rect x="16" y="9" width="5" height="7" fill="var(--px-ink)"/><rect x="17" y="10" width="3" height="5" fill="var(--px-paper)"/><rect x="18" y="11" width="2" height="1" fill="var(--px-accent)"/>`
    },
    sleepy: {
      label: 'pixel sleepy paper stack',
      shape: `<rect x="4" y="9" width="16" height="10" fill="var(--px-ink)"/><rect x="5" y="10" width="14" height="8" fill="var(--px-body)"/><rect x="6" y="6" width="12" height="3" fill="var(--px-ink)"/><rect x="7" y="7" width="10" height="2" fill="var(--px-paper)"/><rect x="8" y="5" width="8" height="2" fill="var(--px-highlight)"/><rect x="2" y="12" width="2" height="4" fill="var(--px-ink)"/><rect x="20" y="12" width="2" height="4" fill="var(--px-ink)"/>`,
      prop: `<rect x="8" y="4" width="8" height="1" fill="var(--px-accent)"/><rect x="9" y="3" width="6" height="1" fill="var(--px-ink)"/>`
    },
    gear: {
      label: 'pixel gear mechanic',
      shape: `<rect x="5" y="8" width="14" height="12" fill="var(--px-ink)"/><rect x="6" y="9" width="12" height="10" fill="var(--px-body)"/><rect x="9" y="5" width="6" height="2" fill="var(--px-ink)"/><rect x="7" y="3" width="2" height="2" fill="var(--px-accent)"/><rect x="15" y="3" width="2" height="2" fill="var(--px-accent)"/><rect x="10" y="2" width="4" height="2" fill="var(--px-ink)"/><rect x="9" y="4" width="6" height="1" fill="var(--px-ink)"/><rect x="3" y="11" width="2" height="4" fill="var(--px-ink)"/><rect x="19" y="11" width="2" height="4" fill="var(--px-ink)"/><rect x="7" y="10" width="10" height="6" fill="var(--px-paper)"/>`,
      prop: `<rect x="10" y="2" width="4" height="4" fill="var(--px-sage)"/><rect x="11" y="3" width="2" height="2" fill="var(--px-paper)"/>`
    },
    courier: {
      label: 'pixel paper courier',
      shape: `<rect x="5" y="7" width="14" height="13" fill="var(--px-ink)"/><rect x="6" y="8" width="12" height="11" fill="var(--px-body)"/><rect x="3" y="10" width="2" height="6" fill="var(--px-ink)"/><rect x="19" y="10" width="2" height="6" fill="var(--px-ink)"/><rect x="2" y="12" width="2" height="2" fill="var(--px-accent)"/><rect x="20" y="12" width="2" height="2" fill="var(--px-accent)"/><rect x="7" y="9" width="10" height="6" fill="var(--px-paper)"/><rect x="8" y="10" width="8" height="1" fill="var(--px-accent)"/>`,
      prop: `<rect x="15" y="4" width="6" height="6" fill="var(--px-ink)"/><rect x="16" y="5" width="4" height="4" fill="var(--px-accent)"/><rect x="17" y="6" width="2" height="2" fill="var(--px-paper)"/>`
    },
    receipt: {
      label: 'pixel receipt keeper',
      shape: `<rect x="6" y="4" width="12" height="17" fill="var(--px-ink)"/><rect x="7" y="5" width="10" height="14" fill="var(--px-paper)"/><rect x="8" y="3" width="8" height="2" fill="var(--px-highlight)"/><rect x="8" y="7" width="7" height="1" fill="var(--px-shadow)"/><rect x="8" y="9" width="5" height="1" fill="var(--px-accent)"/><rect x="8" y="17" width="2" height="2" fill="var(--px-paper)"/><rect x="12" y="17" width="2" height="2" fill="var(--px-paper)"/><rect x="4" y="10" width="2" height="5" fill="var(--px-ink)"/><rect x="18" y="10" width="2" height="5" fill="var(--px-ink)"/>`,
      prop: `<rect x="9" y="5" width="6" height="2" fill="var(--px-accent)"/><rect x="10" y="5" width="4" height="1" fill="var(--px-paper)"/>`
    }
  };

  class PdMascot extends HTMLElement {
    static get observedAttributes() { return ['state', 'size', 'variant']; }

    connectedCallback() {
      if (!STATES.has(this.getAttribute('state'))) this.setAttribute('state', 'idle');
      if (!SPRITES[this.getAttribute('variant')]) this.setAttribute('variant', 'builder');
      this.render();
    }

    attributeChangedCallback(name) {
      if ((name === 'size' || name === 'variant') && this.isConnected) this.render();
    }

    getSize() {
      const size = Number(this.getAttribute('size') || 48);
      return SIZES.has(size) ? size : 48;
    }

    render() {
      const size = this.getSize();
      const sprite = SPRITES[this.getAttribute('variant')] || SPRITES.builder;
      this.setAttribute('role', 'img');
      this.setAttribute('aria-label', `PrintDrop ${sprite.label}`);
      this.innerHTML = `
        <svg width="${size}" height="${size}" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" aria-hidden="true">
          <rect x="5" y="22" width="14" height="1" fill="var(--px-shadow)"/>
          <g class="m-fx m-fx-zzz" fill="var(--px-accent)"><rect x="19" y="2" width="3" height="1"/><rect x="20" y="3" width="1" height="1"/><rect x="19" y="4" width="3" height="1"/></g>
          <g class="m-fx m-fx-spark"><rect x="2" y="3" width="1" height="3" fill="var(--px-sage)"/><rect x="1" y="4" width="3" height="1" fill="var(--px-sage)"/><rect x="21" y="2" width="1" height="3" fill="var(--px-accent)"/><rect x="20" y="3" width="3" height="1" fill="var(--px-accent)"/></g>
          <g class="m-rig">
            ${sprite.shape}
            <g class="m-paper">${sprite.prop}</g>
            <rect class="m-led" x="16" y="17" width="2" height="1" fill="var(--px-sage)"/>
            <rect class="m-foot-left" x="7" y="20" width="3" height="2" fill="var(--px-ink)"/><rect class="m-foot-right" x="14" y="20" width="3" height="2" fill="var(--px-ink)"/>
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

  // Existing UI observers only mirror page state into these decorative characters.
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
