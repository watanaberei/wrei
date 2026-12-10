///////////////////////// START figma-plugin/wrei-sync/code.js (NEW FILE — version 2.46) /////////////////////////
// NEW FILE (version 2.46): figma-plugin/wrei-sync/code.js
// MODIFIED (version 2.50): a layer that moves (video fill or animation) and is a top-level frame is exported
//           as an MP4 (Figma's video export) instead of a still; a moving layer inside a frame says so
// MODIFIED (version 2.49): Binder (Spaces-style) — layers named with their Notion id
//           "#Work/<brand>/<card row>/<column>/<index>" are found on the page (scan-tags), each with a small
//           picture fingerprint so the window can tell Synced (unchanged since the last sync) from Ready
//           (new or changed). tag-node renames a layer to its id; mark-synced stores the fingerprint.
// Purpose : The Figma side of "wRei Sync" (the canvas work). Figma runs this file in its sandbox: it can
//           read and change layers but has no network. Everything that talks to Notion happens in
//           ui.html -> the local server (scripts/plugin-server.js). Same split as the Spaces plugin.
//           Kept separate from Spaces until it is ready to move in (WreiSyncPlugin keeps its own names).
// Usage   : WreiSyncPlugin.run();
//
// Messages ui.html -> code.js                         code.js -> ui.html
//   { type: 'load-settings' }                           { type: 'settings', payload }
//   { type: 'save-settings', payload }                  { type: 'file', payload: { fileKey, fileName, pageName } }
//   { type: 'read-selection', payload: { exp } }        { type: 'selection', payload: { items } }   (on every selection change, no pictures)
//   { type: 'export-nodes', payload: { ids, exp } }     { type: 'exported', payload: { items } }    (with picture bytes)
//   { type: 'link-node', payload: { nodeId, link } }    { type: 'linked', payload: { nodeId, link } }
//   { type: 'select-node', payload: { nodeId } }        { type: 'linked-nodes', payload: { items } }
//   { type: 'find-linked' }                             { type: 'placed', payload: { nodeId, name } }
//   { type: 'place-image', payload: { bytes, name, link, width, height } }
//   { type: 'rename-node', payload: { nodeId, name } }  { type: 'renamed', payload: { nodeId, name } }
//   { type: 'scan-tags' }                               { type: 'tags', payload: { items } }        (NEW 2.49)
//   { type: 'tag-node', payload: { nodeId, tag } }      { type: 'tagged', payload: { nodeId, name } } (NEW 2.49)
//   { type: 'mark-synced', payload: { nodeId, print } } { type: 'selection', ... } after each change
//   { type: 'notify', payload: { message, error } }     { type: 'command', payload: { command } }
//                                                       { type: 'error', payload: { message } }

// WreiSyncPlugin -> modular object with ONE function: run()
const WreiSyncPlugin = {
  run() {
    // log(): "[wrei-sync/code.js:<step>] message" (Figma's sandbox gives no reliable line numbers, so each
    // log names its step; the step names match the section titles below)
    const log = (step, message, data) => {
      if (data === undefined) console.log(`[wrei-sync/code.js:${step}] ${message}`);
      else console.log(`[wrei-sync/code.js:${step}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings
    // ---------------------------------------------------------------
    const CONFIG = {
      storageKey: 'wrei-sync-settings',     // figma.clientStorage (this computer only)
      linkKey: 'wrei',                      // pluginData on a layer: { db, brandId, tableId, rowId, rowName }
      printKey: 'wrei-print',               // NEW (version 2.49): pluginData = picture fingerprint at the last sync
      tagPattern: /^#(work|book)\//i,      // NEW (version 2.49): layer names that are Notion ids
      ui: { width: 375, height: 560, themeColors: false },   // MODIFIED (version 2.49): Spaces size (750 x 1000 @2x design, taller)
      ratios: { '3x2': 3 / 2, '2x3': 2 / 3, '1x1': 1, '5x3': 5 / 3, '3x5': 3 / 5 }   // the site's card shapes
    };

    figma.showUI(__html__, CONFIG.ui);
    log('1 settings', 'window open', { command: figma.command || 'open' });

    // ---------------------------------------------------------------
    // 2. Helpers
    // ---------------------------------------------------------------
    const post = (type, payload) => figma.ui.postMessage({ type, payload });
    const readLink = (node) => {
      try { const text = node.getPluginData(CONFIG.linkKey); return text ? JSON.parse(text) : null; } catch (error) { return null; }
    };
    // topOf(): the top-level frame / section the layer sits in (its "parent" for naming)
    const topOf = (node) => {
      let item = node;
      while (item.parent && item.parent.type !== 'PAGE') item = item.parent;
      return item;
    };
    const pageOf = (node) => {
      let item = node;
      while (item && item.type !== 'PAGE') item = item.parent;
      return item;
    };
    // ratioOf(): nearest card shape for the layer's width / height
    const ratioOf = (width, height) => {
      const value = height ? width / height : 1;
      return Object.keys(CONFIG.ratios).reduce((best, key) => (Math.abs(CONFIG.ratios[key] - value) < Math.abs(CONFIG.ratios[best] - value) ? key : best), '1x1');
    };
    const describe = (node) => {
      const top = topOf(node);
      const page = pageOf(node);
      const fills = 'fills' in node && Array.isArray(node.fills) ? node.fills : [];
      return {
        id: node.id,
        name: node.name,
        type: node.type,
        parentName: top && top !== node ? top.name : '',
        pageName: page ? page.name : '',
        pageId: page ? page.id : '',
        width: Math.round(node.width || 0),
        height: Math.round(node.height || 0),
        ratio: ratioOf(node.width || 1, node.height || 1),
        hasVideo: fills.some((fill) => fill.type === 'VIDEO'),
        canExport: typeof node.exportAsync === 'function',
        link: readLink(node)
      };
    };
    const fileInfo = () => ({
      fileKey: figma.fileKey || '',                 // needs "enablePrivatePluginApi" (manifest); else set the file link in Connect
      fileName: figma.root.name,
      pageName: figma.currentPage.name
    });

    // ---------------------------------------------------------------
    // 3. Selection (sent on every change, without pictures — fast)
    // ---------------------------------------------------------------
    const sendSelection = () => {
      const items = figma.currentPage.selection.slice(0, 40).map(describe);
      post('selection', { items });
      post('file', fileInfo());
    };
    figma.on('selectionchange', sendSelection);
    figma.on('currentpagechange', sendSelection);

    // ---------------------------------------------------------------
    // 4. Export (the pictures that go to Notion)
    //    exp = { format: 'PNG' | 'JPG', scale: 1 | 2 }
    //    A layer whose fill is one picture sends that picture's own bytes (no re-render), like Spaces.
    // ---------------------------------------------------------------
    ///////////////////////// START video export (NEW version 2.50) /////////////////////////
    // movesOf(): does the layer (or anything inside it) play — a video fill or keyframes / animation styles?
    const movesOf = (node) => {
      const own = (item) => {
        try {
          const fills = 'fills' in item && Array.isArray(item.fills) ? item.fills : [];
          if (fills.some((fill) => fill.type === 'VIDEO' && fill.visible !== false)) return true;
          if (item.manualKeyframeTracks && Object.keys(item.manualKeyframeTracks).length) return true;
          if (item.animationStyles && item.animationStyles.length) return true;
        } catch (error) { return false; }   // motion APIs not available -> fills only
        return false;
      };
      if (own(node)) return true;
      return 'findOne' in node ? Boolean(node.findOne((child) => own(child))) : false;
    };
    // MP4 export needs a TOP-LEVEL frame (a frame placed directly on the page) — Figma's rule
    const exportVideo = async (node, exp) => {
      const isTop = node.parent && node.parent.type === 'PAGE' && (node.type === 'FRAME' || node.type === 'COMPONENT' || node.type === 'INSTANCE');
      if (!isTop) return { note: 'moves, but only a top-level frame can be exported as video — a still was sent (put it in its own frame on the page)' };
      const bytes = await node.exportAsync({ format: 'MP4', fps: Number(exp.fps) || 30, quality: 'HIGH' });
      return { bytes, ext: 'mp4', original: false };
    };
    ///////////////////////// END video export (NEW version 2.50) /////////////////////////
    const exportNode = async (node, exp) => {
      // NEW (version 2.50): moving layers -> MP4 (falls back to a still when Figma cannot encode it)
      let videoNote = '';
      if (exp.video !== false && movesOf(node)) {
        try {
          const video = await exportVideo(node, exp);
          if (video.bytes) { log('4 export', `${node.name}: MP4 ${Math.round(video.bytes.length / 1024)} KB`); return video; }
          videoNote = video.note;
        } catch (error) {
          videoNote = `video export failed (${error.message}) — a still was sent`;
        }
        log('4 export', `${node.name}: ${videoNote}`);
      }
      const fills = 'fills' in node && Array.isArray(node.fills) ? node.fills.filter((fill) => fill.visible !== false) : [];
      if (exp.useOriginal && fills.length === 1 && fills[0].type === 'IMAGE' && fills[0].imageHash && (!('children' in node) || !node.children.length)) {
        const image = figma.getImageByHash(fills[0].imageHash);
        const bytes = image ? await image.getBytesAsync() : null;
        if (bytes) return { bytes, ext: bytes[0] === 0x89 ? 'png' : bytes[0] === 0x47 ? 'gif' : 'jpg', original: true };
      }
      const format = exp.format === 'JPG' ? 'JPG' : 'PNG';
      const bytes = await node.exportAsync({ format, constraint: { type: 'SCALE', value: Number(exp.scale) || 2 } });
      return { bytes, ext: format === 'JPG' ? 'jpg' : 'png', original: false, note: videoNote || undefined };   // MODIFIED (version 2.50): + note
    };

    ///////////////////////// START fingerprint (NEW version 2.49) /////////////////////////
    // printOf(): a small export (1/5 size) hashed (FNV-1a) — changes whenever the picture changes
    const printOf = async (node) => {
      const bytes = await node.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: 0.2 } });
      let hash = 2166136261;
      for (let index = 0; index < bytes.length; index += 1) { hash ^= bytes[index]; hash = Math.imul(hash, 16777619) >>> 0; }
      return `${bytes.length}-${hash.toString(16)}`;
    };
    // scanTags(): every layer on this page named "#Work/..." / "#Book/..." with Synced / Ready
    const scanTags = async () => {
      await figma.currentPage.loadAsync();
      const nodes = figma.currentPage.findAll((node) => CONFIG.tagPattern.test(node.name) && typeof node.exportAsync === 'function');
      const items = [];
      for (const node of nodes) {
        let print = '';
        try { print = await printOf(node); } catch (error) { print = ''; }
        const saved = node.getPluginData(CONFIG.printKey);
        items.push({ id: node.id, name: node.name, tag: node.name.trim(), print, synced: Boolean(print) && saved === print });
      }
      log('5 messages', `tagged layers on "${figma.currentPage.name}"`, { all: items.length, synced: items.filter((item) => item.synced).length });
      return items;
    };
    ///////////////////////// END fingerprint (NEW version 2.49) /////////////////////////

    // ---------------------------------------------------------------
    // 5. Messages from ui.html
    // ---------------------------------------------------------------
    figma.ui.onmessage = async (message) => {
      const payload = message.payload || {};
      try {
        switch (message.type) {
          case 'load-settings': {
            const saved = await figma.clientStorage.getAsync(CONFIG.storageKey);
            log('5 messages', 'settings loaded', { saved: Boolean(saved) });
            post('settings', saved || null);
            post('command', { command: figma.command || 'open' });
            sendSelection();
            break;
          }
          case 'save-settings': {
            await figma.clientStorage.setAsync(CONFIG.storageKey, payload);
            log('5 messages', 'settings saved');
            break;
          }
          case 'read-selection': sendSelection(); break;
          case 'export-nodes': {
            const items = [];
            for (const id of payload.ids || []) {
              const node = await figma.getNodeByIdAsync(id);
              if (!node || typeof node.exportAsync !== 'function') { items.push({ id, error: 'layer not found or cannot be exported' }); continue; }
              const info = describe(node);
              try {
                const exported = await exportNode(node, payload.exp || {});
                items.push(Object.assign(info, { bytes: exported.bytes, ext: exported.ext, original: exported.original, note: exported.note }));   // MODIFIED (version 2.50): + note
                log('4 export', `${node.name}: ${Math.round(exported.bytes.length / 1024)} KB ${exported.ext}${exported.original ? ' (original picture)' : ''}`);
              } catch (error) {
                items.push(Object.assign(info, { error: `export failed: ${error.message}` }));
              }
            }
            post('exported', { items });
            break;
          }
          case 'link-node': {
            const node = await figma.getNodeByIdAsync(payload.nodeId);
            if (!node) throw new Error('layer not found');
            node.setPluginData(CONFIG.linkKey, payload.link ? JSON.stringify(payload.link) : '');
            if (payload.link) node.setRelaunchData({ push: `Notion: ${payload.link.tableTitle || ''} / ${payload.link.rowName || ''}` });
            log('5 messages', `${node.name} ${payload.link ? 'linked to' : 'unlinked from'} Notion`, payload.link || '');
            post('linked', { nodeId: node.id, link: payload.link || null });
            sendSelection();
            break;
          }
          case 'find-linked': {
            // every linked layer on the current page (for Pull)
            await figma.currentPage.loadAsync();
            const items = figma.currentPage.findAll((node) => Boolean(node.getPluginData(CONFIG.linkKey))).map((node) => ({ id: node.id, name: node.name, link: readLink(node) }));
            log('5 messages', 'linked layers on this page', items.length);
            post('linked-nodes', { items });
            break;
          }
          case 'select-node': {
            const node = await figma.getNodeByIdAsync(payload.nodeId);
            if (!node) throw new Error('that layer is gone (deleted or in another file)');
            const page = pageOf(node);
            if (page && page !== figma.currentPage) await figma.setCurrentPageAsync(page);
            figma.currentPage.selection = [node];
            figma.viewport.scrollAndZoomIntoView([node]);
            break;
          }
          case 'rename-node': {
            const node = await figma.getNodeByIdAsync(payload.nodeId);
            if (!node) throw new Error('layer not found');
            const before = node.name;
            node.name = String(payload.name || before);
            log('5 messages', `renamed "${before}" -> "${node.name}"`);
            post('renamed', { nodeId: node.id, name: node.name });
            break;
          }
          case 'place-image': {
            // a Notion picture onto the canvas: a frame (its size, scaled to fit 1200 px) filled with it
            const image = figma.createImage(new Uint8Array(payload.bytes));
            const size = await image.getSizeAsync();
            const scale = Math.min(1, 1200 / Math.max(size.width, size.height));
            const frame = figma.createFrame();
            frame.name = payload.name || 'Notion picture';
            frame.resize(Math.round(size.width * scale), Math.round(size.height * scale));
            frame.fills = [{ type: 'IMAGE', imageHash: image.hash, scaleMode: 'FILL' }];
            const center = figma.viewport.center;
            frame.x = Math.round(center.x - frame.width / 2);
            frame.y = Math.round(center.y - frame.height / 2);
            if (payload.link) frame.setPluginData(CONFIG.linkKey, JSON.stringify(payload.link));
            figma.currentPage.appendChild(frame);
            figma.currentPage.selection = [frame];
            figma.viewport.scrollAndZoomIntoView([frame]);
            log('5 messages', `placed "${frame.name}"`, { width: frame.width, height: frame.height });
            post('placed', { nodeId: frame.id, name: frame.name });
            break;
          }
          ///////////////////////// START binder messages (NEW version 2.49) /////////////////////////
          case 'scan-tags': post('tags', { items: await scanTags() }); break;
          ///////////////////////// START scan covers (NEW version 2.60) /////////////////////////
          // every page's top-level frame named "Cover" -> ui.html sends the list to the server, which
          // keeps public/data/figma-covers.json up to date (the site's Preview opens at that frame)
          case 'scan-covers': {
            const items = [];
            for (const page of figma.root.children) {
              await page.loadAsync();
              const coverNode = page.children.find((child) => String(child.name).trim().toLowerCase() === 'cover');
              if (!coverNode) continue;
              ///////////////////////// START cover picture + links (NEW version 2.61) /////////////////////////
              // the Cover as a picture (JPG, 2x) for the site's Preview card, plus every text with a
              // link to a layer ("Homepage" -> that section) as a spot on the picture (0-1 of the
              // Cover's width / height). The spot covers the text's row (text + arrow) when the
              // text sits in a small row; else the text itself.
              const box = coverNode.absoluteBoundingBox || { x: 0, y: 0, width: coverNode.width, height: coverNode.height };
              const links = [];
              coverNode.findAllWithCriteria({ types: ['TEXT'] }).forEach((text) => {
                let target = text.hyperlink;
                if (target === figma.mixed) {
                  const segments = text.getStyledTextSegments(['hyperlink']).filter((segment) => segment.hyperlink);
                  target = segments.length ? segments[0].hyperlink : null;
                }
                if (!target || !text.visible || !text.absoluteBoundingBox) return;
                const row = text.parent && text.parent !== coverNode && text.parent.absoluteBoundingBox && text.parent.absoluteBoundingBox.width < box.width * 0.6 ? text.parent : text;
                const spot = row.absoluteBoundingBox;
                links.push({
                  label: text.characters.slice(0, 60),
                  node: target.type === 'NODE' ? target.value : '',
                  url: target.type === 'URL' ? target.value : '',
                  x: (spot.x - box.x) / box.width,
                  y: (spot.y - box.y) / box.height,
                  w: spot.width / box.width,
                  h: spot.height / box.height
                });
              });
              const bytes = await coverNode.exportAsync({ format: 'JPG', constraint: { type: 'SCALE', value: 2 } });
              items.push({ pageId: page.id, page: page.name, cover: coverNode.id, width: Math.round(coverNode.width), height: Math.round(coverNode.height), image: figma.base64Encode(bytes), links });
              ///////////////////////// END cover picture + links (NEW version 2.61) /////////////////////////
            }
            ///////////////////////// START project file pages (NEW version 2.64) /////////////////////////
            // one Figma file per project (fewer than 2 pages with a "Cover" frame): every page in file
            // order — divider pages ("—") left out — and the FIRST page is the Cover (its first frame)
            let pageList = [];
            let coverSize = null;
            if (items.length < 2) {
              const isDivider = (name) => /^[\s\u2014\u2013\-_.·•]*$/.test(String(name));
              figma.root.children.filter((page) => !isDivider(page.name)).forEach((page, index) => {
                if (index === 0) {
                  const firstFrame = page.children.find((child) => child.type === 'FRAME') || null;
                  if (firstFrame) coverSize = { width: Math.round(firstFrame.width), height: Math.round(firstFrame.height) };
                  pageList.push({ id: page.id, name: 'Cover', node: firstFrame ? firstFrame.id : '' });
                } else {
                  ///////////////////////// START fit box (NEW version 2.65) /////////////////////////
                  // an invisible, locked frame (MODIFIED version 2.73: was a rectangle) "wrei-fit" at the back of the page, as big as all
                  // its sections together — the site opens the page AT it, so the Preview shows every
                  // section (zoomed to fit) instead of an empty part of the canvas
                  let fit = page.children.find((child) => child.name === 'wrei-fit');
                  const parts = page.children.filter((child) => child !== fit && child.visible && child.absoluteBoundingBox);
                  if (parts.length) {
                    let left = Infinity; let top = Infinity; let right = -Infinity; let bottom = -Infinity;
                    parts.forEach((part) => {
                      const box = part.absoluteBoundingBox;
                      left = Math.min(left, box.x); top = Math.min(top, box.y);
                      right = Math.max(right, box.x + box.width); bottom = Math.max(bottom, box.y + box.height);
                    });
                    // MODIFIED (version 2.73): the fit box is a transparent FRAME — a Figma link to a rectangle
                    // opens at 100% (empty canvas), a link to a frame zooms to fit it. An old rectangle is replaced.
                    if (fit && fit.type !== 'FRAME') { fit.locked = false; fit.remove(); fit = null; }
                    if (!fit) { fit = figma.createFrame(); fit.name = 'wrei-fit'; fit.clipsContent = false; page.insertChild(0, fit); }
                    fit.locked = false;
                    fit.fills = [];
                    fit.strokes = [];
                    fit.x = left;
                    fit.y = top;
                    fit.resize(Math.max(1, right - left), Math.max(1, bottom - top));
                    fit.locked = true;
                    log('5 messages', 'fit box', { page: page.name, w: Math.round(right - left), h: Math.round(bottom - top) });
                  }
                  pageList.push({ id: page.id, name: page.name, node: fit ? fit.id : '' });
                  ///////////////////////// END fit box (NEW version 2.65) /////////////////////////
                }
              });
            }
            ///////////////////////// END project file pages (NEW version 2.64) /////////////////////////
            log('5 messages', 'covers found', { file: figma.root.name, pages: figma.root.children.length, covers: items.length, links: items.reduce((sum, item) => sum + item.links.length, 0), pageList: pageList.map((item) => item.name) });
            post('covers', Object.assign(fileInfo(), { items, pageList, coverSize }));   // MODIFIED (version 2.64): + pageList, coverSize
            break;
          }
          ///////////////////////// END scan covers (NEW version 2.60) /////////////////////////
          case 'tag-node': {
            // Copy: the layer's name becomes its Notion id (it syncs on Sync Update)
            const node = await figma.getNodeByIdAsync(payload.nodeId);
            if (!node) throw new Error('layer not found');
            const before = node.name;
            node.name = String(payload.tag);
            node.setPluginData(CONFIG.printKey, '');   // not synced yet = Ready
            node.setRelaunchData({ push: `Notion: ${payload.tag}` });
            log('5 messages', `"${before}" -> "${node.name}"`);
            post('tagged', { nodeId: node.id, name: node.name });
            post('tags', { items: await scanTags() });
            sendSelection();
            break;
          }
          case 'mark-synced': {
            const node = await figma.getNodeByIdAsync(payload.nodeId);
            if (!node) break;
            if (payload.tag) node.name = String(payload.tag);   // Add / append: the real index from Notion
            node.setPluginData(CONFIG.printKey, payload.print || await printOf(node));
            break;
          }
          ///////////////////////// END binder messages (NEW version 2.49) /////////////////////////
          case 'notify': figma.notify(String(payload.message || ''), { error: Boolean(payload.error), timeout: 4000 }); break;
          case 'close': figma.closePlugin(); break;
          default: log('5 messages', `unknown message "${message.type}"`);
        }
      } catch (error) {
        log('5 messages', `${message.type} failed`, error.message);
        post('error', { message: `${message.type}: ${error.message}` });
      }
    };
  }
};

WreiSyncPlugin.run();
///////////////////////// END figma-plugin/wrei-sync/code.js (NEW FILE — version 2.46) /////////////////////////
