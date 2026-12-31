(() => {
  const steamLogo = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="#18598c"/><g fill="none" stroke="white"><circle cx="31" cy="16" r="9" stroke-width="3"/><circle cx="31" cy="16" r="5" stroke-width="2"/><circle cx="17" cy="32" r="6" stroke-width="2"/><path d="M2 25l15 7M20 29l7-7" stroke-width="6" stroke-linecap="round"/></g></svg>';
  const logos = { steam: steamLogo };
  window.openGate = async (kind, done) => {
    if (!logos[kind]) return;
    const from = document.activeElement;
    window.metroGate.open(from, kind, logos[kind], done);
  };
  window.cinema = { active: false, label: text => text, toggle() {} };
  const SEO_TITLE = 'PS Launcher Simulator – Multi-Console UI | pslauncher.site';
  const SEO_DESC = 'PS Launcher Simulator is a free browser console launcher inspired by PS5, PS2, PS1, and Xbox dashboards with game library UI, media, and controller navigation.';
  const CANONICAL_ORIGIN = 'https://pslauncher.site';
  const VIEW_META = {
    Games: {
      title: 'PS Launcher Simulator – Games Library | pslauncher.site',
      desc: 'Browse the PS Launcher Simulator game library UI featuring 25 curated titles, animated PS5 backgrounds, classic PS1/PS2 themes, and controller navigation.'
    },
    Media: {
      title: 'PS Launcher Simulator – Media Hub | pslauncher.site',
      desc: 'Explore the Media hub inside PS Launcher Simulator, a free multi-console web launcher inspired by PlayStation (PS1, PS2, PS5) and Xbox interfaces.'
    }
  };
  document.title = SEO_TITLE;

  function syncCanonical() {
    const pathname = location.pathname && location.pathname !== '/' ? location.pathname : '/';
    const url = CANONICAL_ORIGIN + pathname;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical && canonical.getAttribute('href') !== url) canonical.setAttribute('href', url);
    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl && ogUrl.getAttribute('content') !== url) ogUrl.setAttribute('content', url);
    const twUrl = document.querySelector('meta[name="twitter:url"]');
    if (twUrl && twUrl.getAttribute('content') !== url) twUrl.setAttribute('content', url);
  }

  let lastViewKey = '';
  function syncViewMeta() {
    const activeTab = document.querySelector('nav.tb-tabs .tb-tab.on, nav.tb-tabs .tb-tab[aria-selected="true"]');
    const key = activeTab?.textContent?.trim() || '';
    if (key === lastViewKey) return;
    lastViewKey = key;
    const meta = VIEW_META[key] || { title: SEO_TITLE, desc: SEO_DESC };
    if (document.title !== meta.title) document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl && descEl.getAttribute('content') !== meta.desc) descEl.setAttribute('content', meta.desc);
  }

  function labelFromNode(el) {
    const direct = el.getAttribute('title') || el.dataset?.name || el.dataset?.label || '';
    if (direct.trim()) return direct.trim();
    const container = el.closest('[data-name], [title], .tile, .lib-tile, .hub-card, .st-tile, .ws-item');
    if (container) {
      const fromText =
        container.getAttribute('data-name') ||
        container.getAttribute('title') ||
        container.querySelector('.lt-name, .ws-name, .hub-title, .hc-title, .st-name, .tile-name')?.textContent ||
        '';
      if (fromText.trim()) return fromText.trim();
    }
    const src = el.getAttribute?.('src') || '';
    const match = src.match(/\/assets\/ps5\/([^/]+)\/([^.?]+)/i);
    if (match) {
      const game = match[1].replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      const kind = match[2].replace(/-/g, ' ');
      return `${game} ${kind}`;
    }
    return '';
  }

  function enhanceA11yAndPerf(root = document) {
    if (!root || !root.querySelectorAll) return;
    const navLabels = [
      ['nav.tb-tabs', 'Primary navigation'],
      ['nav.lib-tabs', 'Library navigation'],
      ['nav.set-nav', 'Settings categories'],
      ['nav.dl-nav', 'Downloads navigation'],
      ['nav.st-tabs', 'Store categories']
    ];
    for (const [sel, label] of navLabels) {
      root.querySelectorAll(sel).forEach(nav => {
        if (!nav.getAttribute('aria-label')) nav.setAttribute('aria-label', label);
      });
    }
    root.querySelectorAll('header.topbar').forEach(h => {
      if (!h.getAttribute('aria-label')) h.setAttribute('aria-label', 'PS Launcher top bar');
    });
    root.querySelectorAll('button').forEach(btn => {
      if (btn.getAttribute('aria-label') || btn.textContent.trim()) return;
      const label = labelFromNode(btn);
      if (label) btn.setAttribute('aria-label', label);
    });
    root.querySelectorAll('img').forEach(img => {
      if (!img.getAttribute('decoding')) img.setAttribute('decoding', 'async');
      if (img.closest('#hero-bg')) {
        img.setAttribute('loading', 'eager');
        img.setAttribute('fetchpriority', 'high');
      } else if (!img.getAttribute('loading')) {
        img.setAttribute('loading', 'lazy');
      }
      if (!img.hasAttribute('alt') || img.getAttribute('alt') === '') {
        const label = labelFromNode(img);
        if (label) img.setAttribute('alt', label);
      }
    });
    syncViewMeta();
  }

  function wireAboutDialog() {
    const btn = document.getElementById('psl-about-btn');
    const dialog = document.getElementById('psl-about-dialog');
    if (!btn || !dialog || btn.dataset.wired) return;
    btn.dataset.wired = '1';
    const closeBtn = dialog.querySelector('.psl-about-close');
    btn.addEventListener('click', () => {
      if (!dialog.open) dialog.showModal();
    });
    closeBtn?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', e => {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      btn.focus({ preventScroll: true });
    });
  }

  let a11yQueued = false;
  function queueEnhance() {
    if (a11yQueued) return;
    a11yQueued = true;
    requestAnimationFrame(() => {
      a11yQueued = false;
      enhanceA11yAndPerf(document);
    });
  }

  syncCanonical();
  addEventListener('popstate', syncCanonical);
  addEventListener('DOMContentLoaded', () => {
    note();
    wireAboutDialog();
    enhanceA11yAndPerf(document);
    const target = document.getElementById('app') || document.body;
    if (window.MutationObserver && target) {
      new MutationObserver(queueEnhance).observe(target, { childList: true, subtree: true });
    }
  });
  if (document.readyState !== 'loading') setTimeout(() => { note(); wireAboutDialog(); enhanceA11yAndPerf(document); }, 0);
  function note() {
    const status = document.querySelector('.offer-locker .locker-status');
    if (!status) return void setTimeout(note, 200);
    if (document.querySelector('.locker-note')) return;
    const p = document.createElement('p'); p.className = 'locker-note'; p.hidden = true;
    status.before(p);
    p.style.padding = '0 ' + getComputedStyle(status).paddingRight + ' 0 ' + getComputedStyle(status).paddingLeft;
    p.style.margin = '6px ' + getComputedStyle(status).marginRight + ' 0 ' + getComputedStyle(status).marginLeft;
  }
  const keys = { Escape: 'back', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  addEventListener('keydown', e => {
    const aboutDialog = document.getElementById('psl-about-dialog');
    if (aboutDialog?.open) {
      e.stopImmediatePropagation();
      if (e.key === 'Escape') { e.preventDefault(); aboutDialog.close(); }
      return;
    }
    if (!document.querySelector('.offer-locker[open]') || e.target.tagName === 'VIDEO') return;
    e.stopImmediatePropagation();
    if (keys[e.key]) { e.preventDefault(); window.metroGate.handle(keys[e.key]); }
  }, true);
})();
