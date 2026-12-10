///////////////////////// START api/figma-pages.js (NEW FILE — version 2.66) /////////////////////////
// NEW FILE (version 2.66): api/figma-pages.js
// Copyright (c) Rei Watanabe — MIT License (see LICENSE; code only, portfolio content all rights reserved)
// Purpose : Vercel serverless function behind GET /api/figma-pages?key=<Figma file key>.
//           Reads a project's Figma file LIVE (Figma REST API, pages + their top-level layers only)
//           and answers the Preview's page list, so EVERY project file gets the Cover / UX / Visual /
//           System toggle without opening the wRei Sync plugin:
//             { ok, name, multi, pageList: [{ id, name, node }], width, height, checkedAt }
//           - the first page (dividers "—" left out) is the Cover; node = its frame named "Cover",
//             else its first frame
//           - every other page: node = the layer the Preview zooms to (fitNode below; MODIFIED version 2.73:
//             a FRAME wrei-fit, else the only / biggest section or frame), picked fresh
//             on every read, so live edits in Figma need nothing from you
//           - a file with 2+ pages that have a "Cover" frame is the shared multi-project file
//             (wrei_files): multi = true and no pageList (the Preview keeps its per-page Cover)
//           Vercel's CDN keeps each answer 60 s, then serves it while it refreshes in the background
//           -> Figma edits show up on the site within about a minute.
// Env     : FIGMA_TOKEN — a Figma personal access token (scope: File content, read-only).
//           Set it in Vercel > Project > Settings > Environment Variables. It never reaches the browser.
// Usage   : deployed automatically by Vercel; server.js uses the same function for local runs.

const RwsApiFigmaPages = {
  async handle(req, res) {
    const FILE = 'api/figma-pages.js';
    const startedAt = Date.now();
    const log = (line, message, data) => console.log(`[${FILE}:${line}] ${message}`, data === undefined ? '' : data);
    ///////////////////////// START security /////////////////////////
    // - read-only: only GET / HEAD (405 otherwise), no body is read
    // - the Figma token lives ONLY in the server environment; it is never sent to the browser
    // - the one allowed query value is ?key= and it must look like a Figma file key (letters and
    //   digits); any other query is refused, so nobody can skip the CDN cache and hammer Figma
    // - visitors get no error details (they stay in the server log); no CORS headers
    const security = {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Cross-Origin-Resource-Policy': 'same-origin'
    };
    Object.entries(security).forEach(([name, value]) => res.setHeader(name, value));
    const sendJson = (status, body, cache) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', cache);
      res.end(req.method === 'HEAD' ? '' : JSON.stringify(body));
    };
    if (req.method && !['GET', 'HEAD'].includes(req.method)) {
      res.statusCode = 405;
      res.setHeader('Allow', 'GET, HEAD');
      return res.end('Method Not Allowed');
    }
    const query = new URL(req.url || '/', 'http://local').searchParams;
    const key = String(query.get('key') || '');
    if ([...query.keys()].some((name) => name !== 'key') || !/^[A-Za-z0-9]{10,128}$/.test(key)) {
      log(54, 'Refused: bad query', req.url);
      return sendJson(400, { ok: false }, 'public, max-age=3600');
    }
    ///////////////////////// END security /////////////////////////
    // no token / Figma unreachable -> ok:false; the page then uses data/figma-covers.json as before
    const unavailable = (why) => {
      log(60, `No live pages for ${key}`, why);
      return sendJson(200, { ok: false, checkedAt: new Date().toISOString() }, 'public, s-maxage=60, stale-while-revalidate=600');
    };
    const token = process.env.FIGMA_TOKEN || '';
    if (!token) return unavailable('FIGMA_TOKEN is not set');
    try {
      // depth=2: pages + the layers sitting right on each page (frames, sections ...) — nothing deeper
      const response = await fetch(`https://api.figma.com/v1/files/${key}?depth=2`, { headers: { 'X-Figma-Token': token } });
      if (!response.ok) return unavailable(`Figma answered ${response.status}`);
      const file = await response.json();
      const pages = (file.document && file.document.children) || [];
      const isDivider = (name) => /^[\s—–\-_.·•]*$/.test(String(name));   // same rule as the wRei Sync plugin
      const isCover = (node) => node.type === 'FRAME' && String(node.name).trim().toLowerCase() === 'cover';
      const boxOf = (node) => node.absoluteBoundingBox || null;
      const area = (box) => (box ? box.width * box.height : 0);
      // 2+ pages with a "Cover" frame = the shared file with one page per project (wrei_files)
      const coverPages = pages.filter((page) => (page.children || []).some(isCover)).length;
      if (coverPages >= 2) {
        log(78, `${file.name}: ${coverPages} Cover pages -> multi-project file, no page list`);
        return sendJson(200, { ok: true, multi: true, name: file.name, checkedAt: new Date().toISOString() }, 'public, s-maxage=60, stale-while-revalidate=86400');
      }
      ///////////////////////// START fitNode /////////////////////////
      // the layer a page opens AT, zoomed to fit (the Figma embed fits the node it is given):
      //   1. "wrei-fit" (the plugin's invisible box) when it still matches all the layers on the page
      //   2. the page's only layer (a page holding one Section / frame fits exactly)
      //   3. else the biggest layer, so the page never opens on empty canvas
      const fitNode = (page) => {
        const layers = (page.children || []).filter((node) => node.visible !== false && boxOf(node));
        // MODIFIED (version 2.73): only a FRAME wrei-fit counts — a Figma link to a rectangle opens at
        // 100% on empty canvas, a link to a frame / section zooms to fit it. Old rectangles are ignored.
        const fit = layers.find((node) => node.name === 'wrei-fit' && node.type === 'FRAME');
        const parts = layers.filter((node) => node.name !== 'wrei-fit');
        if (!parts.length) return { node: '', how: 'empty page' };
        const all = parts.reduce((sum, node) => {
          const box = boxOf(node);
          return {
            left: Math.min(sum.left, box.x), top: Math.min(sum.top, box.y),
            right: Math.max(sum.right, box.x + box.width), bottom: Math.max(sum.bottom, box.y + box.height)
          };
        }, { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
        const allArea = (all.right - all.left) * (all.bottom - all.top);
        if (fit) {
          const box = boxOf(fit);
          const overlapW = Math.max(0, Math.min(all.right, box.x + box.width) - Math.max(all.left, box.x));
          const overlapH = Math.max(0, Math.min(all.bottom, box.y + box.height) - Math.max(all.top, box.y));
          const covered = allArea ? (overlapW * overlapH) / allArea : 0;
          // still covers 90%+ of the layers and is not more than 1.5x their size -> keep it
          if (covered >= 0.9 && area(box) <= allArea * 1.5) return { node: fit.id, how: 'wrei-fit' };
        }
        if (parts.length === 1) return { node: parts[0].id, how: 'only layer' };
        const biggest = parts.slice().sort((a, b) => area(boxOf(b)) - area(boxOf(a)))[0];
        return { node: biggest.id, how: 'biggest layer' };
      };
      ///////////////////////// END fitNode /////////////////////////
      const pageList = [];
      let width = 0;
      let height = 0;
      pages.filter((page) => !isDivider(page.name)).forEach((page, index) => {
        if (index === 0) {
          const children = page.children || [];
          const cover = children.find(isCover) || children.find((node) => node.type === 'FRAME') || null;
          const box = cover ? boxOf(cover) : null;
          if (box) { width = Math.round(box.width); height = Math.round(box.height); }
          pageList.push({ id: page.id, name: 'Cover', node: cover ? cover.id : '' });
          return;
        }
        const picked = fitNode(page);
        if (!picked.node) { log(127, `page "${page.name}" left out (nothing on it)`); return; }   // an empty page would open blank
        pageList.push({ id: page.id, name: page.name, node: picked.node });
        log(129, `page "${page.name}" opens at ${picked.node || 'the page'} (${picked.how})`);
      });
      log(131, `${file.name}: ${pageList.length} pages`, { ms: Date.now() - startedAt });
      return sendJson(200, { ok: true, multi: false, name: file.name, pageList, width, height, checkedAt: new Date().toISOString() }, 'public, s-maxage=60, stale-while-revalidate=86400');
    } catch (error) {
      return unavailable(error.message);
    }
  }
};

module.exports = (req, res) => RwsApiFigmaPages.handle(req, res);
///////////////////////// END api/figma-pages.js (NEW FILE — version 2.66) /////////////////////////
