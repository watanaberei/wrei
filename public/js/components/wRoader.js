///////////////////////// START public/js/components/wRoader.js (NEW FILE — version 2.39) /////////////////////////
// NEW FILE (version 2.39): public/js/components/wRoader.js
// Purpose : wRoader — a tiny lazy loader for every card picture / video (Figma 560:360322).
//           1. a card's media is NOT loaded when the card is built: rwsCard.js hands it to wRoader
//              (wRoader.init().add(element, src)) instead of setting src
//           2. until it loads, the frame shows a solid colour picked by its shape
//              (3x2 / 2x3 / 1x1 / 5x3 / 3x5 -> G.wRoader.colors)
//           3. media start loading when they are on screen OR within one tile of it (in any direction,
//              at any scroll speed), so they are usually ready by the time they scroll in
//           4. when loaded they fade in (250ms); media that finish together fade in one after the
//              other (stagger, like the rest of the site)
//           One IntersectionObserver per scrolling area (the canvas viewport, the open page), because a
//           card inside an overflow:hidden area is never "visible" to an observer of the window.
// Usage   : const loader = wRoader.init();   // once (rwsApp.js); later calls return the same object
//           loader.add(imgOrVideo, src);      // rwsCard.js, instead of el.src = src
// Settings: RwsGlobal.values.wRoader (global.js)

// wRoader -> modular object with ONE function: init(config)
const wRoader = {
  init(config) {
    const FILE = 'components/wRoader.js';
    if (wRoader.ready) return wRoader.ready;
    const G = RwsGlobal.values;
    const settings = Object.assign({}, G.wRoader || {}, config || {});

    // ---------------------------------------------------------------
    // 1. Off (or an old browser): load straight away, no fade
    // ---------------------------------------------------------------
    if (settings.enabled === false || !('IntersectionObserver' in window)) {
      wRoader.ready = { add: (el, src) => { if (src) el.src = src; return el; }, enabled: false };
      RwsLog.log(FILE, 'wRoader off — media load directly', { enabled: settings.enabled });
      return wRoader.ready;
    }

    // ---------------------------------------------------------------
    // 2. Helpers: shape colour, the scrolling area, the stagger queue
    // ---------------------------------------------------------------
    const colors = settings.colors || {};
    // colorOf(): nearest of the five Figma shapes by width / height
    const colorOf = (width, height) => {
      if (!width || !height) return colors.square;
      const ratio = width / height;
      const shapes = [['tall', 375 / 625], ['portrait', 405 / 540], ['square', 1], ['landscape', 540 / 405], ['wide', 625 / 375]];
      return colors[shapes.reduce((best, shape) => (Math.abs(shape[1] - ratio) < Math.abs(best[1] - ratio) ? shape : best))[0]];
    };
    // rootOf(): the clipping area the element scrolls in (canvas viewport, open page) or the window
    const rootOf = (el) => el.closest('.rws-viewport, .rws-modal__scroll') || null;
    // the board is scaled: one tile on screen = tilePx x the current board scale
    const marginOf = (root) => {
      const board = root && root.querySelector('.rws-board');
      const scale = board ? (parseFloat(getComputedStyle(board).getPropertyValue('--rws-board-scale')) || 1) : 1;
      return `${Math.round(settings.tilePx * scale * settings.preloadTiles)}px`;
    };
    let queue = [];
    let queueTimer = 0;
    // reveal(): media that finished loading fade in one after the other
    const reveal = (el) => {
      queue.push(el);
      if (queueTimer) return;
      queueTimer = requestAnimationFrame(() => {
        const batch = queue;
        queue = [];
        queueTimer = 0;
        batch.forEach((item, index) => {
          item.style.setProperty('--wroader-delay', `${Math.min(index * settings.staggerMs, settings.staggerMaxMs)}ms`);
          item.classList.add('is-wloaded');
          if (item.parentElement) item.parentElement.classList.add('has-wloaded');
        });
      });
    };

    // ---------------------------------------------------------------
    // 3. Load when near: one observer per scrolling area
    // ---------------------------------------------------------------
    const observers = new Map();
    let loadedCount = 0;
    const start = (el) => {
      const src = el.dataset.wsrc;
      if (!src) return;
      delete el.dataset.wsrc;
      const done = () => { loadedCount += 1; reveal(el); };
      if (el.tagName === 'VIDEO') {
        el.addEventListener('loadeddata', done, { once: true });
        if (el.preload === 'none') el.preload = 'metadata';
      } else {
        el.addEventListener('load', done, { once: true });
      }
      el.addEventListener('error', () => { RwsLog.log(FILE, 'Media failed — shown anyway', src.split('?')[0].slice(-60)); reveal(el); }, { once: true });
      el.src = src;
      if (el.tagName === 'IMG' && el.complete && el.naturalWidth) done();   // already in the browser cache
    };
    const observerFor = (root) => {
      if (observers.has(root)) return observers.get(root);
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          const holder = entry.target.parentElement;
          // the shape colour, the first time the frame has a size
          if (holder && !holder.dataset.wcolor && entry.boundingClientRect.width) {
            holder.dataset.wcolor = colorOf(entry.boundingClientRect.width, entry.boundingClientRect.height);
            holder.style.setProperty('--wroader-color', holder.dataset.wcolor);
          }
          if (!entry.isIntersecting) return;
          observer.unobserve(entry.target);
          start(entry.target);
        });
      }, { root: root, rootMargin: marginOf(root), threshold: 0 });
      observers.set(root, observer);
      RwsLog.log(FILE, 'Watching a scrolling area', { area: root ? root.className.split(' ')[0] : 'window', preload: marginOf(root) });
      return observer;
    };
    // a card is built before it is on the page: watch it from the next frame
    let pending = [];
    let pendingTimer = 0;
    const watchPending = () => {
      pendingTimer = 0;
      const list = pending;
      pending = [];
      list.forEach((el) => {
        if (!el.isConnected) { if (el.dataset.wsrc) pending.push(el); return; }   // not on the page yet
        observerFor(rootOf(el)).observe(el);
      });
      if (pending.length) pendingTimer = setTimeout(watchPending, 120);
    };

    // ---------------------------------------------------------------
    // 4. add(): what rwsCard.js calls instead of el.src = src
    // ---------------------------------------------------------------
    const add = (el, src) => {
      if (!el || !src) return el;
      el.dataset.wsrc = src;
      el.classList.add('wroader');
      if (el.loading) el.loading = 'eager';   // wRoader decides when; the browser loads at once then
      pending.push(el);
      if (!pendingTimer) pendingTimer = setTimeout(watchPending, 0);
      return el;
    };

    // the board scale changes on resize: new observers pick up the new tile size
    window.addEventListener('resize', () => {
      observers.forEach((observer) => observer.disconnect());
      observers.clear();
      document.querySelectorAll('[data-wsrc]').forEach((el) => { pending.push(el); });
      if (!pendingTimer) pendingTimer = setTimeout(watchPending, 150);
    });

    wRoader.ready = { add: add, enabled: true, stats: () => ({ loaded: loadedCount, waiting: document.querySelectorAll('[data-wsrc]').length }) };
    RwsLog.log(FILE, 'wRoader ready', { preloadTiles: settings.preloadTiles, fadeMs: settings.fadeMs, staggerMs: settings.staggerMs });
    return wRoader.ready;
  }
};

window.wRoader = wRoader;
RwsLog.log('components/wRoader.js', 'wRoader component loaded');
///////////////////////// END public/js/components/wRoader.js (NEW FILE — version 2.39) /////////////////////////
