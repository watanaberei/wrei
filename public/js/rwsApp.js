///////////////////////// START public/js/rwsApp.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.53): live data after a backup copy -> fresh links swapped in place when no reload
// MODIFIED (version 2.41): wRoader prefetches the pictures of every page in the background
// MODIFIED (version 2.40): never blank — slow live data -> saved copy / built-in projects.json, then one quiet swap
// MODIFIED (version 2.39): starts wRoader (lazy media loader)
// MODIFIED (version 2.27): starts the cursor label (RwsCursorTip.init)
// MODIFIED (version 2): NEW route '#/info' -> RwsInfo (templates/rwsInfo.js)
// MODIFIED (v8): the page itself is no longer scaled. Only the card board scales to the window
//   (rwsCanvas.js applies `scale` to #rws-board), so every font, pill, tab and drawer keeps the
//   same size on every screen and device. --rws-scale on :root is always 1; the board's scale
//   is written to --rws-board-scale (text inside the board divides by it to stay fixed).
// MODIFIED (v7): phones held sideways stay mobile (coarse pointer + short side <= breakpoint);
//   NEW route '#/search/<tag>' -> RwsSearch (templates/rwsSearch.js); <html> gets
//   rws-is-portrait / rws-is-landscape for the book "Flip Phone" screen
// MODIFIED (v6): phones (window width <= RwsGlobal.values.mobile.breakpoint) skip the 1920px
//   stage scaling and get <html class="rws-is-mobile">; the shell / canvas read isMobile()
//   for the single-column layout. "Projects" route is now '#/work' (old links still work).
// MODIFIED (v5): applyScale() also writes --rws-scale so UI text can stay 12px on screen
// MODIFIED (v4): adds #/books and #/file/<projectId> (Figma preview); #/works still works
// MODIFIED (v3): builds the shared screen shell once (templates/rwsShell.js) and routes
//   between pages with the URL hash: #/works -> RwsLanding, #/clients -> RwsClients.
//   Back / forward buttons and shared links work.
// MODIFIED (v2):
//   - Reads every value from RwsGlobal.values (global.js) and calls RwsGlobal.apply() first
//   - Screen wiring moved into templates/rwsLanding.js; this file only boots
// Purpose : Boots the site.
//           1. Applies global values to CSS
//           2. Scales the 1920px design stage to the browser window
//           3. Loads projects.json (from /api/projects, falls back to the static file)
//           4. Builds the shell and renders the page for the current URL hash
// Usage   : RwsApp.init();   // optional overrides: { dataUrl, fallbackDataUrl }

// RwsApp -> modular object with ONE function: init(config)
const RwsApp = {
  async init(config) {
    const FILE = 'rwsApp.js';

    // ---------------------------------------------------------------
    // 1. Global values -> CSS custom properties
    // ---------------------------------------------------------------
    RwsGlobal.apply();
    const G = RwsGlobal.values;
    const settings = Object.assign(
      {
        dataUrl: G.data.url,
        fallbackDataUrl: G.data.fallbackUrl,
        designWidth: G.design.width,
        minScale: G.design.minScale
      },
      config || {}
    );
    RwsLog.log(FILE, 'Booting app', settings);

    const stageEl = document.getElementById(G.dom.stage);

    // ---------------------------------------------------------------
    // 2. Stage scaling: 1 CSS px inside the stage = 1 Figma px
    // ---------------------------------------------------------------
    let scale = 1;
    let isMobile = false;                     // NEW (v6)
    const applyScale = () => {
      ///////////////////////// START mobile switch (NEW v6) /////////////////////////
      // Phones: 1 CSS px = 1 screen px (the Figma mobile frames are drawn at 402px wide)
      const wasMobile = isMobile;
      // MODIFIED (v7): narrow window, or a touch phone on its side (874 x 402)
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      const shortSide = Math.min(window.innerWidth, window.innerHeight);
      isMobile = window.innerWidth <= G.mobile.breakpoint || (coarse && shortSide <= G.mobile.breakpoint);
      const portrait = window.innerHeight >= window.innerWidth;
      document.documentElement.classList.toggle('rws-is-portrait', portrait);     // NEW (v7)
      document.documentElement.classList.toggle('rws-is-landscape', !portrait);   // NEW (v7)
      document.documentElement.classList.toggle('rws-is-mobile', isMobile);
      if (wasMobile !== isMobile) RwsLog.log(FILE, `Layout mode -> ${isMobile ? 'mobile' : 'desktop'}`, { width: window.innerWidth });
      ///////////////////////// END mobile switch (NEW v6) /////////////////////////
      ///////////////////////// START board scale (MODIFIED v8) /////////////////////////
      // `scale` now only sizes the card board; the stage stays 1:1 with the window
      // MODIFIED (version 2.13): G.design.fixedScale -> always 1 (card size never follows the window width)
      scale = (isMobile || G.design.fixedScale) ? 1 : Math.max(window.innerWidth / settings.designWidth, settings.minScale);
      stageEl.style.width = `${window.innerWidth}px`;
      stageEl.style.height = `${window.innerHeight}px`;
      stageEl.style.transform = 'none';
      document.documentElement.style.setProperty('--rws-scale', '1');
      document.documentElement.style.setProperty('--rws-board-scale', G.text.scaleWithLayout ? '1' : String(scale));
      ///////////////////////// END board scale (MODIFIED v8) /////////////////////////
      RwsLog.log(FILE, 'Board scaled (page stays 1:1)', {
        boardScale: Number(scale.toFixed(4)),
        width: window.innerWidth,
        height: window.innerHeight,
        mobile: isMobile      // NEW (v6)
      });
    };
    applyScale();
    window.addEventListener('resize', applyScale);

    // ---------------------------------------------------------------
    // 3. Load data (API first, static JSON second)
    // ---------------------------------------------------------------
    const loadJson = async (url) => {
      const response = await fetch(url, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
      return response.json();
    };

    ///////////////////////// START never blank (MODIFIED version 2.40) /////////////////////////
    // The page NEVER waits for a slow Notion read (30-60s when the CDN copy is cold):
    //   1. ask /api/projects
    //   2. if it has not answered after G.data.waitMs: show this browser's last copy (localStorage),
    //      else the built-in projects.json — the site is on screen right away
    //   3. when the live data arrives it is saved for next time; if the page showed an older copy and
    //      the visitor has not touched anything yet, the page reloads once (the CDN copy is warm now)
    //   4. if nothing at all can be loaded, a short message with a Reload button (never a blank page)
    const waitMs = Number(G.data.waitMs) || 2500;
    const readSaved = () => {
      try { const saved = JSON.parse(localStorage.getItem(G.data.savedKey) || 'null'); return saved && saved.projects ? saved : null; } catch (error) { return null; }
    };
    const save = (fresh) => {
      try { localStorage.setItem(G.data.savedKey, JSON.stringify(fresh)); } catch (error) { RwsLog.log(FILE, 'Could not save a copy of the data (storage full / private mode)', error.message); }
    };
    let touched = false;
    ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach((name) => window.addEventListener(name, () => { touched = true; }, { once: true, passive: true }));
    const live = loadJson(settings.dataUrl).then((fresh) => { save(fresh); return fresh; });
    live.catch(() => {});   // handled below
    const slow = new Promise((resolve) => setTimeout(() => resolve('slow'), waitMs));

    let data = null;
    let fromBackup = '';
    try {
      const first = await Promise.race([live, slow]);
      if (first !== 'slow') {
        data = first;
        RwsLog.log(FILE, `Data loaded from ${settings.dataUrl}`);
      }
    } catch (apiError) {
      RwsLog.log(FILE, `API unavailable (${apiError.message}) — using a backup copy`);
    }
    if (!data) {
      data = readSaved();
      fromBackup = data ? 'saved copy' : '';
      if (!data) {
        try {
          data = await loadJson(settings.fallbackDataUrl);
          fromBackup = settings.fallbackDataUrl;
        } catch (fileError) {
          RwsLog.log(FILE, 'Could not load the built-in data either', fileError.message);
        }
      }
      if (data) RwsLog.log(FILE, `Live data is slow — showing the ${fromBackup} now`, { waitedMs: waitMs });
      // swap to the live data when it arrives (once, only if the visitor has not started using the page)
      live.then(() => {
        let swapped = false;
        try { swapped = sessionStorage.getItem('wrei:swapped') === '1'; } catch (error) { swapped = true; }
        if (G.data.swapWhenReady && !touched && !swapped && !document.body.classList.contains('rws-modal-open')) {
          try { sessionStorage.setItem('wrei:swapped', '1'); } catch (error) { /* ignore */ }
          RwsLog.log(FILE, 'Live data ready — reloading once to show it');
          window.location.reload();
        } else {
          // MODIFIED (version 2.53): no reload -> the fresh Notion links are swapped in place (an older
          // copy's links expire after 1 hour, which left tiles blank)
          live.then((fresh) => { if (window.wRoader) wRoader.init().refresh(fresh); });
          RwsLog.log(FILE, 'Live data ready — fresh links swapped in, saved for the next visit', { touched: touched });
        }
      }).catch((error) => RwsLog.log(FILE, 'Live data failed — keeping the backup copy', error.message));
    }
    if (!data) {
      const notice = document.createElement('div');
      notice.className = 'rws-load-notice';
      notice.innerHTML = '<p>The site is taking longer than usual to load.</p><button type="button">Reload</button>';
      notice.querySelector('button').addEventListener('click', () => window.location.reload());
      document.body.appendChild(notice);
      RwsLog.log(FILE, 'No data at all — showing the reload notice');
      return;
    }
    ///////////////////////// END never blank (MODIFIED version 2.40) /////////////////////////

    ///////////////////////// START figma logos (NEW version 2.72, Figma logo_set 322:47181) /////////////////////////
    // Every brand logo on the site comes from the Figma logo set (public/assets/logos, listed in
    // data/logos.json): tags, card pills, brand cells, details, About. A brand that is not in the
    // set keeps the logo it had (Notion "Brand" column / assets/clients).
    try {
      const logoSet = G.file.logosUrl ? await loadJson(G.file.logosUrl) : null;
      const logos = (logoSet && logoSet.logos) || {};
      const keyOf = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const pick = (name) => logos[keyOf(name)] || null;
      let swapped = 0;
      ((data.filters && data.filters.clients) || []).forEach((client) => {
        const file = pick(client.label || client.name);
        if (file) { client.icon = file; swapped += 1; }
      });
      [].concat(data.projects || [], data.books || []).forEach((item) => {
        const clientFile = pick((item.clients && item.clients[0]) || item.brand);
        if (clientFile) item.clientIcon = clientFile;
        const brandFile = pick(item.brand);
        if (brandFile) item.brandIcon = brandFile;
      });
      RwsLog.log(FILE, `Figma logos applied (${Object.keys(logos).length} in the set, ${swapped} tags)`);
    } catch (error) {
      RwsLog.log(FILE, 'Figma logos could not be read — keeping the data logos', error.message);
    }
    ///////////////////////// END figma logos (NEW version 2.72) /////////////////////////

    ///////////////////////// START routing (MODIFIED v4) /////////////////////////
    // ---------------------------------------------------------------
    // 4. Shell + hash routing
    //    #/work -> RwsLanding (MODIFIED v6, was #/projects)   #/clients -> RwsClients   #/books -> RwsBooks
    //    #/info -> RwsInfo (NEW version 2)
    //    #/file/<projectId> -> RwsFile over the current page (NEW v4)
    //    #/works (v3) and #/projects (v4/v5) links still open Work
    // ---------------------------------------------------------------
    ///////////////////////// START media loader (MOVED version 2.42) /////////////////////////
    // wRoader must know the sized copies (data.media) before the first card is built
    if (window.wRoader) wRoader.init();   // NEW (version 2.39): lazy media loader
    // NEW (version 2.41): every picture of the other pages (Agency, Books, Info …) loads in the
    // background at a steady pace, after what is on screen — pages open already loaded
    if (window.wRoader) wRoader.init().prefetch(data);
    ///////////////////////// END media loader (MOVED version 2.42) /////////////////////////
    const shell = RwsShell.create({
      data: data,
      getScale: () => scale,
      isMobile: () => isMobile,               // NEW (v6)
      onNavigate: (pageId, param) => {
        const target = G.routes[pageId];
        if (!target) return;
        window.location.hash = param ? `${target}${encodeURIComponent(param)}` : target;
      }
    });

    ///////////////////////// START cursor label (NEW version 2.27) /////////////////////////
    // Figma 322:47174: the work / book subtitle follows the cursor on hover (components/rwsCursorTip.js)
    if (window.RwsCursorTip) RwsCursorTip.init();
    // MOVED (version 2.42): wRoader starts before the shell builds any card (see "media loader" above)
    ///////////////////////// END cursor label (NEW version 2.27) /////////////////////////

    const templates = {
      works: RwsLanding,
      clients: RwsClients,
      brands: RwsBrands,                      // NEW (version 2.10): templates/rwsBrands.js
      books: RwsBooks,
      info: RwsInfo                           // NEW (version 2): templates/rwsInfo.js
    };

    let currentRoute = null;
    let lastPageHash = G.routes.works;
    const route = () => {
      const hash = window.location.hash;

      ///////////////////////// START search route (NEW v7) /////////////////////////
      if (hash.indexOf(G.routes.search) === 0) {
        const term = decodeURIComponent(hash.slice(G.routes.search.length));
        RwsFile.render(null);
        const searchRoute = `search:${term}`;
        if (searchRoute === currentRoute) return;
        currentRoute = searchRoute;
        lastPageHash = hash;
        RwsLog.log(FILE, `Route -> search "${term}"`);
        RwsSearch.render({ data: data, shell: shell, term: term });
        return;
      }
      ///////////////////////// END search route (NEW v7) /////////////////////////

      // File preview page sits on top of whatever page was open
      if (hash.indexOf(G.routes.file) === 0) {
        const projectId = decodeURIComponent(hash.slice(G.routes.file.length));
        RwsLog.log(FILE, `Route -> file "${projectId}"`);
        if (!currentRoute) {
          currentRoute = 'works';
          templates.works.render({ data: data, shell: shell });
        }
        RwsFile.render({
          data: data,
          projectId: projectId,
          onBack: () => {
            if (window.history.length > 1) window.history.back();
            else window.location.hash = lastPageHash;
          }
        });
        return;
      }
      RwsFile.render(null);

      const pageId = Object.keys(templates).find((id) => G.routes[id] === hash)
        || G.legacyRoutes[hash]
        || 'works';
      ///////////////////////// START hidden pages (NEW version 2.18) /////////////////////////
      // #/brands while the Brands page is switched off -> Agency (#/clients)
      if (pageId === 'brands' && !G.features.brandsPage) {
        RwsLog.log(FILE, 'Brands page is switched off (G.features.brandsPage) -> Agency');
        window.location.hash = G.routes.clients;
        return;
      }
      ///////////////////////// START info page off (NEW version 2.59) /////////////////////////
      // #/info while the Info page is switched off -> Work (#/work)
      if (pageId === 'info' && !G.features.infoPage) {
        RwsLog.log(FILE, 'Info page is switched off (G.features.infoPage) -> Work');
        window.location.hash = G.routes.works;
        return;
      }
      ///////////////////////// END info page off (NEW version 2.59) /////////////////////////
      ///////////////////////// END hidden pages (NEW version 2.18) /////////////////////////
      lastPageHash = G.routes[pageId];
      if (pageId === currentRoute) return;
      currentRoute = pageId;
      RwsLog.log(FILE, `Route -> "${pageId}"`, { hash: hash || '(none)' });
      templates[pageId].render({ data: data, shell: shell });
    };

    window.addEventListener('hashchange', route);
    route();
    ///////////////////////// END routing (MODIFIED v4) /////////////////////////

    RwsLog.log(FILE, 'App ready');
  }
};

window.RwsApp = RwsApp;
RwsLog.log('rwsApp.js', 'RwsApp module loaded');
///////////////////////// END public/js/rwsApp.js (MODIFIED) /////////////////////////
