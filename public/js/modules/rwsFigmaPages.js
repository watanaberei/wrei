///////////////////////// START public/js/modules/rwsFigmaPages.js (NEW FILE — version 2.72) /////////////////////////
// NEW FILE (version 2.72): public/js/modules/rwsFigmaPages.js
// Purpose : ONE place that knows a Figma file's page list (Cover / UX / Visual / System ...), used by
//           the small Preview on a project page (rwsModal.js) AND the full-window view
//           (#/file/<id>, templates/rwsFile.js), so both show the same page switcher top-left.
//           Sources, read once per visit:
//             1. data/figma-covers.json (G.file.coversUrl) — saved by the wRei Sync plugin
//             2. /api/figma-pages?key=<file key> (G.file.pagesUrl) — the file as it is NOW in Figma;
//                a one-file-per-project file's live page list replaces the saved one
// Usage   : RwsFigmaPages.load(figmaLink).then((map) => map.files[key] ...)
//           (the same { files: { <key>: { name, pageList, width, height, pages } } } shape as
//           figma-covers.json, so rwsModal.js coverOf() reads it unchanged)

// RwsFigmaPages -> modular object with ONE function: load(link)
const RwsFigmaPages = {
  covers: null,   // promise of figma-covers.json (once per visit)
  live: {},       // file key -> promise of the /api/figma-pages answer (once per file per visit)
  load(link) {
    const FILE = 'modules/rwsFigmaPages.js';
    const G = RwsGlobal.values;
    const log = (line, message, data) => RwsLog.log(`${FILE}:${line}`, message, data);
    const key = (String(link || '').match(new RegExp(G.figmaThumb.keyPattern)) || [])[1] || '';
    // 1. saved covers (once)
    if (!RwsFigmaPages.covers) {
      RwsFigmaPages.covers = fetch(G.file.coversUrl, { cache: 'no-cache' })
        .then((response) => (response.ok ? response.json() : null))
        .catch((error) => { log(27, 'Figma covers could not be read', error.message); return null; });
    }
    // 2. live pages for this file (once per file)
    if (key && G.file.pagesUrl && !RwsFigmaPages.live[key]) {
      RwsFigmaPages.live[key] = fetch(`${G.file.pagesUrl}?key=${encodeURIComponent(key)}`)
        .then((response) => (response.ok ? response.json() : null))
        .catch((error) => { log(33, `Live Figma pages could not be read for ${key}`, error.message); return null; });
    }
    const live = key && RwsFigmaPages.live[key] ? RwsFigmaPages.live[key] : Promise.resolve(null);
    return Promise.all([RwsFigmaPages.covers, live]).then(([map, fresh]) => {
      if (!fresh || !fresh.ok || fresh.multi || !Array.isArray(fresh.pageList) || !fresh.pageList.length) {
        log(38, `Pages for ${key || '(no file key)'}: saved list`, fresh ? { ok: fresh.ok, multi: fresh.multi } : 'no live answer');
        return map || { files: {} };
      }
      const files = Object.assign({}, map && map.files);
      const saved = files[key] || {};
      files[key] = Object.assign({}, saved, { name: fresh.name || saved.name, pageList: fresh.pageList, width: fresh.width || saved.width || 0, height: fresh.height || saved.height || 0 });
      log(44, `Pages for ${key}: live (checked ${fresh.checkedAt})`, fresh.pageList.map((item) => item.name));
      return Object.assign({}, map, { files: files });
    });
  }
};
///////////////////////// END public/js/modules/rwsFigmaPages.js (NEW FILE — version 2.72) /////////////////////////
