///////////////////////// START figma-plugin/wrei-sync/code.js (NEW FILE — version 2.46) /////////////////////////
// NEW FILE (version 2.46): figma-plugin/wrei-sync/code.js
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
      ui: { width: 400, height: 660, themeColors: true },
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
    const exportNode = async (node, exp) => {
      const fills = 'fills' in node && Array.isArray(node.fills) ? node.fills.filter((fill) => fill.visible !== false) : [];
      if (exp.useOriginal && fills.length === 1 && fills[0].type === 'IMAGE' && fills[0].imageHash && (!('children' in node) || !node.children.length)) {
        const image = figma.getImageByHash(fills[0].imageHash);
        const bytes = image ? await image.getBytesAsync() : null;
        if (bytes) return { bytes, ext: bytes[0] === 0x89 ? 'png' : bytes[0] === 0x47 ? 'gif' : 'jpg', original: true };
      }
      const format = exp.format === 'JPG' ? 'JPG' : 'PNG';
      const bytes = await node.exportAsync({ format, constraint: { type: 'SCALE', value: Number(exp.scale) || 2 } });
      return { bytes, ext: format === 'JPG' ? 'jpg' : 'png', original: false };
    };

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
                items.push(Object.assign(info, { bytes: exported.bytes, ext: exported.ext, original: exported.original }));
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
