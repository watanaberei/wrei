///////////////////////// START public/js/components/wRoader.js (NEW FILE — version 2.39) /////////////////////////
// NEW FILE (version 2.39): public/js/components/wRoader.js
// MODIFIED (version 2.57): pick() — full screen always the highest resolution (Large Full), sizes by real pixels
// MODIFIED (version 2.56): the shape colour is set as soon as a card is on the page (from its layout:
//   landscape / portrait / square / wide / tall) — before, it waited for the observer, so cards that
//   were not seen yet (e.g. Search results) stayed white instead of coloured
// MODIFIED (version 2.53): fresh links — Notion's file links (Amazon S3, signed) stop working after 1 hour.
//   A page showing an older copy of the data (saved copy, CDN copy, a tab left open) had blank tiles.
//   refresh(fresh) swaps every expired link — in the site data held in memory AND on the page — for the
//   new one (same file path, new signature), without reloading. It runs when live data arrives, when a
//   Notion file fails to load, and when the links in the data are older than ~50 minutes.
// MODIFIED (version 2.47): videos free their download slot at loadedmetadata (pictures never wait behind them)
// MODIFIED (version 2.42): sized copies — data.media (scripts/notion-variants.js) -> pick(): Large (desktop,
//   1280px+), Medium (tablet, 768px+) or Small (phone); thumbnails on cards, full sizes on pages / books
// MODIFIED (version 2.41): one paced queue for the WHOLE site instead of "load only when near":
//   priority 1 = media on screen or one tile away (any direction, any scroll speed)
//   priority 2 = the rest of the page you are on
//   priority 3 = every picture of the other pages (Agency, Books covers, Info …) from the data,
//                fetched in the background so they are ready before you open that page
//   priority 4 = the inside pages of the books (big spreads), last
//   Only a few downloads run at once (concurrency / backgroundConcurrency), so the screen you are
//   looking at always goes first and the rest follows at a normal pace instead of all at once.
// Purpose : wRoader — a tiny media loader for every card picture / video (Figma 560:360322).
//           1. a card's media is NOT loaded when the card is built: rwsCard.js hands it to wRoader
//              (wRoader.init().add(element, src)) instead of setting src
//           2. until it loads, the frame shows a solid colour picked by its shape
//              (3x2 / 2x3 / 1x1 / 5x3 / 3x5 -> G.wRoader.colors)
//           3. when loaded it fades in (250ms); media that finish together fade in one after the
//              other (stagger, like the rest of the site)
//           One IntersectionObserver per scrolling area (the canvas viewport, the open page), because a
//           card inside an overflow:hidden area is never "visible" to an observer of the window.
// Usage   : const loader = wRoader.init();   // once (rwsApp.js); later calls return the same object
//           loader.add(imgOrVideo, src);      // rwsCard.js, instead of el.src = src
//           loader.prefetch(data);            // rwsApp.js, once the data is in (NEW version 2.41)
//           loader.pick(src, 'full' | 'thumb')  // NEW (version 2.42): the sized copy for this screen
//           loader.refresh(freshData)         // NEW (version 2.53): swap expired Notion links for fresh ones
// Settings: RwsGlobal.values.wRoader (global.js)

// wRoader -> modular object with ONE function: init(config)
const wRoader = {
  init(config) {
    const FILE = 'components/wRoader.js';
    if (wRoader.ready) return wRoader.ready;
    const G = RwsGlobal.values;
    const settings = Object.assign({ concurrency: 6, backgroundConcurrency: 3, backgroundDelayMs: 1200 }, G.wRoader || {}, config || {});

    // ---------------------------------------------------------------
    // 1. Off (or an old browser): load straight away, no fade
    // ---------------------------------------------------------------
    if (settings.enabled === false || !('IntersectionObserver' in window)) {
      wRoader.ready = { add: (el, src) => { if (src) el.src = src; return el; }, prefetch: () => {}, pick: (src) => src, refresh: () => {}, enabled: false };   // MODIFIED (version 2.53): + pick / refresh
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
    let revealQueue = [];
    let revealTimer = 0;
    // reveal(): media that finished loading fade in one after the other
    const reveal = (el) => {
      revealQueue.push(el);
      if (revealTimer) return;
      revealTimer = requestAnimationFrame(() => {
        const batch = revealQueue;
        revealQueue = [];
        revealTimer = 0;
        batch.forEach((item, index) => {
          item.style.setProperty('--wroader-delay', `${Math.min(index * settings.staggerMs, settings.staggerMaxMs)}ms`);
          item.classList.add('is-wloaded');
          if (item.parentElement) item.parentElement.classList.add('has-wloaded');
        });
      });
    };

    ///////////////////////// START sized copies (NEW version 2.42) /////////////////////////
    // pick(): the sized copy of a file for this screen, else the file itself
    let media = {};
    let mediaByPath = {};   // NEW (version 2.53): the same table keyed by file path (no signature)
    const pathOf = (url) => String(url || '').split('#')[0].split('?')[0];   // NEW (version 2.53)
    const pick = (src, kind) => {
      const hashAt = String(src || '').indexOf('#');
      const key = hashAt === -1 ? src : src.slice(0, hashAt);   // a video's "#t=0.1" start time is kept
      const tail = hashAt === -1 ? '' : src.slice(hashAt);
      const entry = key && (media[key] || mediaByPath[pathOf(key)]);   // MODIFIED (version 2.53): an older link to the same file matches too
      if (!entry) return src;
      ///////////////////////// START sharp full screen (MODIFIED version 2.57) /////////////////////////
      // Full screen = the highest resolution: Large Full (the file's own size) on every screen bigger
      // than a phone, and on a phone whenever its real pixels (width x pixel ratio) pass Small Full's
      // 1440 px. Thumbnails pick by real pixels too (a 2x laptop gets the large thumbnail).
      const width = window.innerWidth;
      const pixels = width * (window.devicePixelRatio || 1);
      const size = kind === 'full'
        ? (width >= 768 || pixels > 1440 ? 'large' : 'small')
        : (pixels >= 1600 ? 'large' : (pixels >= 1080 ? 'medium' : 'small'));
      ///////////////////////// END sharp full screen (MODIFIED version 2.57) /////////////////////////
      const want = kind === 'full' ? 'full' : 'thumb';
      const chosen = (entry[size] && entry[size][want]) || (entry.large && entry.large[want]);
      return chosen ? chosen + tail : src;
    };
    ///////////////////////// END sized copies (NEW version 2.42) /////////////////////////

    ///////////////////////// START paced queue (NEW version 2.41) /////////////////////////
    // ---------------------------------------------------------------
    // 3. One paced queue: near items first, then the page, then the other pages, then book spreads
    // ---------------------------------------------------------------
    const near = new Set();        // page elements on screen / one tile away
    const onPage = [];             // page elements not near yet (in build order)
    const fetchList = [];          // { url, level } pictures of other pages (prefetch)
    const fetched = new Set();     // urls already asked for
    const keep = [];               // prefetched Image objects (kept so the browser keeps them)
    let active = 0;
    let loadedCount = 0;
    let backgroundOn = false;
    const slowNetwork = Boolean(navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || '')));

    // start(): one page element -> its src is set; the slot frees when it loads / fails / 15s pass
    const start = (el) => {
      const src = el.dataset.wsrc;
      if (!src) return false;
      delete el.dataset.wsrc;
      near.delete(el);
      fetched.add(src);
      active += 1;
      let freed = false;
      const free = () => { if (freed) return; freed = true; active -= 1; pump(); };
      const done = () => { loadedCount += 1; reveal(el); free(); };
      if (el.tagName === 'VIDEO') {
        el.addEventListener('loadeddata', done, { once: true });
        // MODIFIED (version 2.47): a video frees its download slot as soon as its size / length are
        // known (loadedmetadata) — the rest streams on its own, so pictures never wait behind videos
        el.addEventListener('loadedmetadata', free, { once: true });
        if (el.preload === 'none') el.preload = 'metadata';
      } else {
        el.addEventListener('load', done, { once: true });
      }
      // MODIFIED (version 2.56): a failed file keeps the shape colour (was revealed = white); the fresh-links
      // swap (section 7) gives it a new link, and its load then reveals it
      el.addEventListener('error', () => {
        RwsLog.log(FILE, 'Media failed — colour kept until it loads', src.split('?')[0].slice(-60));
        el.addEventListener(el.tagName === 'VIDEO' ? 'loadeddata' : 'load', () => reveal(el), { once: true });
        free();
      }, { once: true });
      setTimeout(free, 15000);   // a stuck download never blocks the queue
      el.src = src;
      if (el.tagName === 'IMG' && el.complete && el.naturalWidth) done();   // already in the browser cache
      return true;
    };
    // prefetchOne(): a picture of another page goes into the browser's cache (new Image)
    const prefetchOne = (url) => {
      if (fetched.has(url)) return false;
      fetched.add(url);
      active += 1;
      let freed = false;
      const free = () => { if (freed) return; freed = true; active -= 1; pump(); };
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => { loadedCount += 1; free(); };
      img.onerror = free;
      setTimeout(free, 20000);
      img.src = url;
      keep.push(img);
      return true;
    };
    // pump(): fill the free download slots, most important first
    const pump = () => {
      // 1. on screen / one tile away — up to `concurrency` at once
      while (active < settings.concurrency && near.size) {
        const el = near.values().next().value;
        near.delete(el);
        if (el.isConnected) start(el);
      }
      if (near.size || !backgroundOn) return;
      // 2-4. the background — fewer at once, so a new screen always gets the slots first
      while (active < settings.backgroundConcurrency) {
        let el = null;
        while (onPage.length && !el) {
          const next = onPage.shift();
          if (next.isConnected && next.dataset.wsrc) el = next;
        }
        if (el) { start(el); continue; }
        fetchList.sort((a, b) => a.level - b.level);
        let item = null;
        while (fetchList.length && !item) {
          const next = fetchList.shift();
          if (!fetched.has(next.url) && !(slowNetwork && next.level >= 4)) item = next;
        }
        if (!item) return;
        prefetchOne(item.url);
      }
    };
    // the background starts a moment after the first screen asked for its media
    setTimeout(() => { backgroundOn = true; RwsLog.log(FILE, 'Background loading on', { page: onPage.length, otherPages: fetchList.length }); pump(); }, settings.backgroundDelayMs);
    ///////////////////////// END paced queue (NEW version 2.41) /////////////////////////

    // ---------------------------------------------------------------
    // 4. Watch: one observer per scrolling area marks what is near
    // ---------------------------------------------------------------
    const observers = new Map();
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
          if (!entry.isIntersecting || !entry.target.dataset.wsrc) return;
          observer.unobserve(entry.target);
          near.add(entry.target);   // MODIFIED (version 2.41): queued first (was: loaded straight away)
        });
        pump();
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
        ///////////////////////// START colour now (NEW version 2.56) /////////////////////////
        const holder = el.parentElement;
        if (holder && !holder.dataset.wcolor) {
          const card = el.closest('[data-layout]');
          const layout = card && card.dataset.layout;
          const rect = holder.getBoundingClientRect();
          const color = (layout && colors[layout]) || (rect.width ? colorOf(rect.width, rect.height) : colors.square);
          if (color) { holder.dataset.wcolor = color; holder.style.setProperty('--wroader-color', color); }
        }
        ///////////////////////// END colour now (NEW version 2.56) /////////////////////////
        observerFor(rootOf(el)).observe(el);
        onPage.push(el);   // NEW (version 2.41): also in the background list of this page
      });
      if (pending.length) pendingTimer = setTimeout(watchPending, 120);
      pump();
    };

    // ---------------------------------------------------------------
    // 5. add(): what rwsCard.js calls instead of el.src = src
    // ---------------------------------------------------------------
    const add = (el, src, kind) => {
      if (!el || !src) return el;
      el.dataset.wsrc = pick(src, kind || 'thumb');   // MODIFIED (version 2.42): the sized copy (cards = thumbnail)
      el.classList.add('wroader');
      if (el.loading) el.loading = 'eager';   // wRoader decides when; the browser loads at once then
      pending.push(el);
      if (!pendingTimer) pendingTimer = setTimeout(watchPending, 0);
      return el;
    };

    ///////////////////////// START prefetch (NEW version 2.41) /////////////////////////
    // ---------------------------------------------------------------
    // 6. prefetch(data): every picture in the site data, so other pages open already loaded
    //    level 3 = card / logo / stack / book-cover pictures, level 4 = book inside pages
    //    (videos are left out — they load when their card is near)
    // ---------------------------------------------------------------
    const isPicture = (value) => typeof value === 'string' && /\.(png|jpe?g|webp|gif|avif|svg)(\?|#|$)/i.test(value) && !/\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(value);
    const prefetch = (data) => {
      if (!data) return;
      media = data.media || {};   // NEW (version 2.42): sized copies from Notion
      held = data;                // NEW (version 2.53): the data the site uses (refresh() updates it in place)
      mediaByPath = Object.keys(media).reduce((all, key) => Object.assign(all, { [pathOf(key)]: media[key] }), {});
      checkAge();
      RwsLog.log(FILE, 'Sized copies', { files: Object.keys(media).length });
      const seen = new Set();
      const walk = (value, level) => {
        if (!value || typeof value !== 'object') return;
        if (Array.isArray(value)) { value.forEach((item) => walk(item, level)); return; }
        Object.keys(value).forEach((key) => {
          const item = value[key];
          if (key === 'steps' && Array.isArray(item)) {
            // a book: its cover with the other pictures, its inside pages last
            item.forEach((step, index) => {
              const url = pick(step && (step.src || step), 'full');   // MODIFIED (version 2.42): the sized copy
              if (isPicture(url) && !seen.has(url)) { seen.add(url); fetchList.push({ url: url, level: index === 0 ? 3 : 4 }); }
            });
            return;
          }
          if (key === 'media') return;   // NEW (version 2.42): the sized-copy table itself is not walked
          if (isPicture(item)) {
            const url = pick(item, 'thumb');   // MODIFIED (version 2.42): the card-size copy
            if (!seen.has(url)) { seen.add(url); fetchList.push({ url: url, level: level }); }
            return;
          }
          walk(item, level);
        });
      };
      walk(data, 3);
      RwsLog.log(FILE, 'Prefetch list ready', { pictures: fetchList.length, slowNetwork: slowNetwork });
      pump();
    };
    ///////////////////////// END prefetch (NEW version 2.41) /////////////////////////

    ///////////////////////// START fresh links (NEW version 2.53) /////////////////////////
    // ---------------------------------------------------------------
    // 7. Fresh links: Notion file links are signed for 1 hour (X-Amz-Date + X-Amz-Expires)
    // ---------------------------------------------------------------
    let held = null;               // the site data in use (prefetch)
    let asking = null;             // one fresh read at a time
    let lastAsk = 0;
    const isSigned = (url) => typeof url === 'string' && url.indexOf('X-Amz-') !== -1;
    // signedAt(): when a link was signed (ms), from X-Amz-Date=20261203T005258Z
    const signedAt = (url) => {
      const found = /X-Amz-Date=(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/.exec(String(url));
      return found ? Date.UTC(+found[1], +found[2] - 1, +found[3], +found[4], +found[5], +found[6]) : 0;
    };
    // refresh(fresh): every signed link in the held data and on the page -> the fresh link of the same file
    const refresh = (fresh) => {
      if (!fresh) return 0;
      const byPath = {};
      const collect = (value) => {
        if (typeof value === 'string') { if (isSigned(value)) byPath[pathOf(value)] = value.split('#')[0]; return; }
        if (!value || typeof value !== 'object') return;
        if (Array.isArray(value)) { value.forEach(collect); return; }
        Object.keys(value).forEach((key) => { if (isSigned(key)) byPath[pathOf(key)] = key; collect(value[key]); });
      };
      collect(fresh);
      const swap = (url) => {
        if (!isSigned(url)) return url;
        const next = byPath[pathOf(url)];
        if (!next) return url;
        const hashAt = url.indexOf('#');
        return next + (hashAt === -1 ? '' : url.slice(hashAt));   // keeps a video's "#t=" start
      };
      // 1. the data in memory (cards / pages / books built later read from it)
      let inData = 0;
      const update = (value) => {
        if (!value || typeof value !== 'object') return;
        Object.keys(value).forEach((key) => {
          const item = value[key];
          if (typeof item === 'string' && isSigned(item)) { const next = swap(item); if (next !== item) { value[key] = next; inData += 1; } return; }
          update(item);
        });
      };
      if (held && held !== fresh) {
        update(held);
        if (fresh.media) { held.media = fresh.media; }
      }
      if (fresh.media) { media = fresh.media; mediaByPath = Object.keys(media).reduce((all, key) => Object.assign(all, { [pathOf(key)]: media[key] }), {}); }
      // 2. the page: pictures, videos, posters, media still waiting in the queue
      let onPageCount = 0;
      document.querySelectorAll('img, video, source').forEach((el) => {
        ['src', 'poster'].forEach((attr) => {
          const now = el.getAttribute(attr);
          if (!isSigned(now)) return;
          const next = swap(now);
          if (next === now) return;
          el.setAttribute(attr, next);
          if (el.tagName === 'VIDEO' && attr === 'src') el.load();
          onPageCount += 1;
        });
        if (isSigned(el.dataset.wsrc)) { const next = swap(el.dataset.wsrc); if (next !== el.dataset.wsrc) { el.dataset.wsrc = next; onPageCount += 1; } }
      });
      RwsLog.log(FILE, 'Fresh links swapped in', { inData: inData, onPage: onPageCount });
      return onPageCount;
    };
    // askFresh(): a fresh read of the data (past the cached copy), at most once a minute
    const askFresh = (why) => {
      if (asking || Date.now() - lastAsk < 60000) return asking;
      lastAsk = Date.now();
      const url = `${(G.data && G.data.url) || '/api/projects'}?fresh=${Math.floor(Date.now() / 300000)}`;   // one fresh read per 5 minutes, shared by every visitor
      RwsLog.log(FILE, `Links expired (${why}) — asking for fresh ones`, url);
      asking = fetch(url, { cache: 'no-store' }).then((response) => (response.ok ? response.json() : null)).then((fresh) => {
        asking = null;
        if (!fresh || !fresh.projects) return;
        try { localStorage.setItem((G.data && G.data.savedKey) || 'wrei:data', JSON.stringify(fresh)); } catch (error) { /* storage full / private mode */ }
        refresh(fresh);
      }).catch((error) => { asking = null; RwsLog.log(FILE, 'Fresh links failed', error.message); });
      return asking;
    };
    // checkAge(): links in the data signed more than ~50 minutes ago -> ask now, before they fail
    const checkAge = () => {
      let oldest = 0;
      const look = (value) => {
        if (oldest) return;
        if (typeof value === 'string') { if (isSigned(value)) oldest = signedAt(value); return; }
        if (value && typeof value === 'object') Object.keys(value).some((key) => { look(value[key]); return Boolean(oldest); });
      };
      look(held && held.projects);
      if (oldest && Date.now() - oldest > 50 * 60 * 1000) askFresh(`signed ${Math.round((Date.now() - oldest) / 60000)} min ago`);
    };
    // a Notion file that fails to load (an expired link answers 403) -> fresh links for the whole page
    window.addEventListener('error', (event) => {
      const el = event.target;
      if (!el || !/^(IMG|VIDEO|SOURCE)$/.test(el.tagName || '')) return;
      if (isSigned(el.currentSrc || el.getAttribute('src'))) askFresh('a file did not load');
    }, true);
    setInterval(checkAge, 5 * 60 * 1000);   // a tab left open keeps working
    ///////////////////////// END fresh links (NEW version 2.53) /////////////////////////

    // the board scale changes on resize: new observers pick up the new tile size
    window.addEventListener('resize', () => {
      observers.forEach((observer) => observer.disconnect());
      observers.clear();
      document.querySelectorAll('[data-wsrc]').forEach((el) => { pending.push(el); });
      if (!pendingTimer) pendingTimer = setTimeout(watchPending, 150);
    });

    wRoader.ready = {
      add: add,
      prefetch: prefetch,
      pick: pick,   // NEW (version 2.42)
      refresh: refresh,   // NEW (version 2.53)
      enabled: true,
      stats: () => ({ loaded: loadedCount, active: active, near: near.size, page: onPage.length, otherPages: fetchList.length, waiting: document.querySelectorAll('[data-wsrc]').length })
    };
    RwsLog.log(FILE, 'wRoader ready', { preloadTiles: settings.preloadTiles, concurrency: settings.concurrency, backgroundConcurrency: settings.backgroundConcurrency, fadeMs: settings.fadeMs });
    return wRoader.ready;
  }
};

window.wRoader = wRoader;
RwsLog.log('components/wRoader.js', 'wRoader component loaded');
///////////////////////// END public/js/components/wRoader.js (NEW FILE — version 2.39) /////////////////////////
