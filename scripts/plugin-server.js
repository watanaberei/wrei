///////////////////////// START scripts/plugin-server.js (NEW FILE — version 2.46) /////////////////////////
// NEW FILE (version 2.46): scripts/plugin-server.js
// MODIFIED (version 2.64): /covers also keeps a project file's page list (Preview page menu)
// MODIFIED (version 2.61): /covers also saves the Cover picture + its link spots
// MODIFIED (version 2.60): POST /covers keeps public/data/figma-covers.json ("Cover" frame per Figma page)
// MODIFIED (version 2.53): a browser at / gets a short note, debugger probes (/json/version) are not logged, accepted plugin calls are logged
// MODIFIED (version 2.52): /tables also lists the row's child pages; /sync takes the table name and makes
//           the card row when it does not exist yet (the plugin's + / Copy on a table = a NEW row)
// MODIFIED (version 2.49): + POST /sync (one picture into its exact place: brand / card row / column / index),
//           /variants takes { only, force } — the plugin's Binder (Copy / Add / Sync Update) uses these
// Purpose : The local bridge between the "wRei Sync" Figma plugin (figma-plugin/wrei-sync) and Notion.
//           Figma plugins cannot call Notion themselves (Notion sends no CORS headers), and the Notion
//           key must never sit inside a plugin — so this small server runs on your Mac, holds the key
//           (notion.config.json, same file as every notion:* script) and does the Notion work.
//           Same idea as the Spaces proxy (spaces-plugin/server/server.js), built for wrei.work's
//           Notion layout:
//             Work table (top)  -> one row per brand  -> "<Brand> Works" table inside -> one row per card
//             Book table (top)  -> one row per book   -> pages table inside           -> one row per page
// Security: listens on 127.0.0.1 only (not reachable from other computers). Every request must send
//           the pairing key (header x-plugin-key) — made once and saved as "pluginKey" in
//           notion.config.json (git-ignored). The Notion key never leaves this server.
//           Never deletes or archives anything in Notion; files already in a row are kept.
// Run     : npm run plugin            (then open the plugin in Figma desktop)
// Usage   : RwsPluginServer.start();
// Endpoints (all JSON, header x-plugin-key):
//   GET  /health                         -> { ok, version, databases: { work, book } }
//   GET  /brands?db=work|book            -> { rows: [ { id, name, status, figma, url } ] }
//   GET  /tables?row=<brand row id>      -> { tables: [ { id, title, columns: { name: type }, rows: [...] } ] }
//   POST /push                           -> creates / updates one brand row, its inside table and one card row
//   POST /sync                           -> one picture into  #Work/<brand>/<card row>/<column>/<index>  (NEW 2.49)
//   POST /variants   { only, force }     -> runs scripts/notion-variants.js --only=<only> [--force] (sized copies)
//   GET  /asset?url=<notion file url>    -> the file's bytes (Notion-hosted files only), for Pull

const http = require('http');                  // Node built-in: the local server
const https = require('https');                // Node built-in: Notion requests
const fs = require('fs');                      // Node built-in: notion.config.json
const path = require('path');                  // Node built-in: paths
const crypto = require('crypto');              // Node built-in: the pairing key
const { spawn } = require('child_process');    // Node built-in: runs notion-variants.js

// RwsPluginServer -> modular object with ONE function: start(config)
const RwsPluginServer = {
  start(config) {
    // log(): "[plugin-server.js:<line>] message"
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[plugin-server.js:${lineNumber}] ${message}`);
      else console.log(`[plugin-server.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings (notion.config.json, same file the notion:* scripts use)
    // ---------------------------------------------------------------
    const rootDir = path.join(__dirname, '..');
    const configFile = path.join(rootDir, 'notion.config.json');
    const fileConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
    const settings = Object.assign({
      version: '2.64.0',
      host: '127.0.0.1',                                   // this Mac only
      port: Number(process.env.PLUGIN_PORT) || 3100,       // Spaces uses 3000, so 3100 here
      token: process.env.NOTION_TOKEN || fileConfig.token || '',
      databases: {
        work: process.env.NOTION_DATABASE_ID || fileConfig.databaseId || '',
        book: process.env.NOTION_BOOK_DATABASE_ID || fileConfig.bookDatabaseId || ''
      },
      notionApi: process.env.NOTION_API_BASE || 'https://api.notion.com/v1',   // a stub server can stand in (tests)
      notionVersion: '2022-06-28',
      requestGapMs: 340,                                   // Notion allows ~3 requests a second
      maxBodyBytes: 80 * 1024 * 1024,                      // pushed pictures arrive as base64
      singleMaxBytes: 20 * 1024 * 1024,                    // bigger files go up in parts
      partBytes: 10 * 1024 * 1024,
      // Notion-hosted file addresses /asset will fetch (nothing else — no open proxy)
      assetHosts: [/\.amazonaws\.com$/i, /(^|\.)notion\.so$/i, /(^|\.)notion\.com$/i, /(^|\.)notion-static\.com$/i, /(^|\.)notionusercontent\.com$/i],
      // columns a NEW inside table gets (same as "Avis Works"); the first existing inside table wins when there is one
      newTableColumns: {
        Name: { title: {} },
        Status: { select: { options: [{ name: 'Published', color: 'green' }, { name: 'Drafts', color: 'gray' }] } },
        'Aspect Ratio': { select: { options: ['3x2', '2x3', '1x1', '5x3', '3x5'].map((name) => ({ name })) } },
        Media: { files: {} },
        Description: { rich_text: {} },
        Order: { number: {} },
        Summary: { rich_text: {} }
      }
    }, config || {});

    // the pairing key: made once, saved in notion.config.json (git-ignored), printed in YOUR terminal only
    if (!fileConfig.pluginKey) {
      fileConfig.pluginKey = crypto.randomBytes(18).toString('base64url');
      fs.writeFileSync(configFile, `${JSON.stringify(fileConfig, null, 2)}\n`);
      log('Made a pairing key and saved it in notion.config.json ("pluginKey")');
    }
    const pluginKey = fileConfig.pluginKey;
    if (!settings.token) { log('Stopped — notion.config.json needs "token" (the same one the notion:* scripts use)'); process.exitCode = 1; return null; }

    // ---------------------------------------------------------------
    // 2. Notion requests (JSON + file uploads), one at a time with a small gap
    // ---------------------------------------------------------------
    let lastCall = 0;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const notion = async (method, apiPath, body, upload) => {
      const gap = lastCall + settings.requestGapMs - Date.now();
      if (gap > 0) await wait(gap);
      lastCall = Date.now();
      const target = new URL(`${settings.notionApi}/${apiPath}`);
      const client = target.protocol === 'http:' ? http : https;
      return new Promise((resolve, reject) => {
        const headers = { Authorization: `Bearer ${settings.token}`, 'Notion-Version': settings.notionVersion };
        let payload = null;
        if (upload) {
          // multipart/form-data built by hand (no libraries), same as notion-variants.js
          const boundary = `----wreisync${Date.now().toString(16)}`;
          const parts = [];
          if (upload.partNumber) parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="part_number"\r\n\r\n${upload.partNumber}\r\n`));
          parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${upload.filename}"\r\nContent-Type: ${upload.contentType}\r\n\r\n`));
          parts.push(upload.buffer);
          parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));
          payload = Buffer.concat(parts);
          headers['Content-Type'] = `multipart/form-data; boundary=${boundary}`;
        } else if (body) {
          payload = Buffer.from(JSON.stringify(body));
          headers['Content-Type'] = 'application/json';
        }
        if (payload) headers['Content-Length'] = payload.length;
        const req = client.request(target, { method, headers }, (response) => {
          let text = '';
          response.setEncoding('utf8');
          response.on('data', (chunk) => { text += chunk; });
          response.on('end', () => {
            if (response.statusCode === 429) { wait(1500).then(() => notion(method, apiPath, body, upload)).then(resolve, reject); return; }
            if (response.statusCode < 200 || response.statusCode >= 300) return reject(new Error(`Notion ${method} ${apiPath.split('?')[0]} -> HTTP ${response.statusCode} ${text.slice(0, 240)}`));
            try { resolve(text ? JSON.parse(text) : {}); } catch (error) { reject(error); }
          });
        });
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
      });
    };
    const queryAll = async (databaseId) => {
      const rows = [];
      let cursor;
      do {
        const result = await notion('POST', `databases/${databaseId}/query`, Object.assign({ page_size: 100 }, cursor ? { start_cursor: cursor } : {}));
        rows.push(...(result.results || []));
        cursor = result.has_more ? result.next_cursor : null;
      } while (cursor);
      return rows;
    };
    const childrenOf = async (blockId) => {
      const blocks = [];
      let cursor;
      do {
        const result = await notion('GET', `blocks/${blockId}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
        blocks.push(...(result.results || []));
        cursor = result.has_more ? result.next_cursor : null;
      } while (cursor);
      return blocks;
    };
    // download(): a file's bytes (follows redirects)
    const download = (url, hops) => new Promise((resolve, reject) => {
      const client = url.startsWith('http:') ? http : https;
      client.get(url, (response) => {
        if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location && (hops || 0) < 5) {
          response.resume();
          download(new URL(response.headers.location, url).toString(), (hops || 0) + 1).then(resolve, reject);
          return;
        }
        if (response.statusCode !== 200) { response.resume(); reject(new Error(`download HTTP ${response.statusCode}`)); return; }
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve({ buffer: Buffer.concat(chunks), contentType: response.headers['content-type'] || 'application/octet-stream' }));
        response.on('error', reject);
      }).on('error', reject);
    });
    const contentTypes = {
      '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
      '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm'
    };
    // uploadBuffer(): bytes -> a Notion file object (one part up to 20 MB, else 10 MB parts)
    const uploadBuffer = async (buffer, filename) => {
      const contentType = contentTypes[path.extname(filename).toLowerCase()] || 'application/octet-stream';
      if (buffer.length <= settings.singleMaxBytes) {
        const created = await notion('POST', 'file_uploads', { filename, content_type: contentType });
        await notion('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer });
        return { type: 'file_upload', name: filename, file_upload: { id: created.id } };
      }
      const count = Math.ceil(buffer.length / settings.partBytes);
      const created = await notion('POST', 'file_uploads', { filename, content_type: contentType, mode: 'multi_part', number_of_parts: count });
      for (let part = 0; part < count; part += 1) {
        await notion('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer: buffer.subarray(part * settings.partBytes, Math.min(buffer.length, (part + 1) * settings.partBytes)), partNumber: part + 1 });
      }
      await notion('POST', `file_uploads/${created.id}/complete`, {});
      return { type: 'file_upload', name: filename, file_upload: { id: created.id } };
    };
    // keepFile(): a file already in a row as a NEW file object, so it stays when a file is added
    // (a link stays a link; a file stored in Notion is downloaded and uploaded again — Notion does not
    // accept its own file links back). This is how the originals are never lost.
    const keepFile = async (file) => {
      if (file.type === 'external') return { type: 'external', name: file.name, external: { url: file.external.url } };
      const got = await download(file.file.url);
      return uploadBuffer(got.buffer, file.name || 'file');
    };

    // ---------------------------------------------------------------
    // 3. Reading / writing Notion values by column type
    // ---------------------------------------------------------------
    const plain = (parts) => (parts || []).map((part) => part.plain_text || (part.text && part.text.content) || '').join('');
    const titleOf = (page) => plain((Object.values(page.properties || {}).find((prop) => prop.type === 'title') || {}).title);
    const readValue = (prop) => {
      if (!prop) return null;
      switch (prop.type) {
        case 'title': return plain(prop.title);
        case 'rich_text': return plain(prop.rich_text);
        case 'select': return prop.select ? prop.select.name : '';
        case 'status': return prop.status ? prop.status.name : '';
        case 'multi_select': return (prop.multi_select || []).map((item) => item.name);
        case 'number': return prop.number;
        case 'url': return prop.url || '';
        case 'checkbox': return prop.checkbox;
        case 'date': return prop.date ? prop.date.start : '';
        case 'files': return (prop.files || []).map((file) => ({ name: file.name, url: file.type === 'external' ? file.external.url : file.file.url }));
        default: return null;
      }
    };
    // findColumn(): a column by name (any letter case), e.g. "aspect ratio" -> "Aspect Ratio"
    const findColumn = (columns, name) => Object.keys(columns || {}).find((key) => key.toLowerCase() === String(name || '').toLowerCase().trim());
    // writeValue(): a plain value -> the Notion shape for that column's type (null = leave it out)
    const writeValue = (type, value) => {
      if (value === undefined || value === null || value === '') return null;
      const text = String(value).slice(0, 1900);
      switch (type) {
        case 'title': return { title: [{ type: 'text', text: { content: text } }] };
        case 'rich_text': return { rich_text: [{ type: 'text', text: { content: text } }] };
        case 'select': return { select: { name: text.replace(/,/g, ' ') } };
        case 'status': return { status: { name: text } };
        case 'multi_select': return { multi_select: String(value).split(',').map((name) => ({ name: name.trim() })).filter((item) => item.name) };
        case 'number': return Number.isFinite(Number(value)) ? { number: Number(value) } : null;
        case 'url': return { url: text };
        case 'checkbox': return { checkbox: value === true || value === 'true' };
        case 'date': return { date: { start: text } };
        default: return null;
      }
    };
    const rowSummary = (row, columns) => {
      const out = { id: row.id, url: row.url, name: titleOf(row), values: {} };
      Object.keys(columns).forEach((name) => { const value = readValue(row.properties[name]); if (value !== null) out.values[name] = value; });
      return out;
    };
    // insideTables(): the databases inside a row (directly, or one page deeper), like rwsNotion.js
    const insideTables = async (rowId) => {
      const found = [];
      const blocks = await childrenOf(rowId);
      for (const block of blocks) {
        if (block.type === 'child_database') found.push({ id: block.id, title: block.child_database.title });
        if (block.type === 'child_page') {
          const inner = await childrenOf(block.id);
          inner.filter((item) => item.type === 'child_database').forEach((item) => found.push({ id: item.id, title: item.child_database.title }));
        }
      }
      return found;
    };

    // ---------------------------------------------------------------
    // 4. Handlers
    // ---------------------------------------------------------------
    const dbIdFor = (name) => settings.databases[name === 'book' ? 'book' : 'work'];

    // GET /brands?db=work|book -> the top table's rows
    const handleBrands = async (query) => {
      const databaseId = dbIdFor(query.get('db'));
      if (!databaseId) throw new Error(`notion.config.json has no ${query.get('db') === 'book' ? 'bookDatabaseId' : 'databaseId'}`);
      const db = await notion('GET', `databases/${databaseId}`);
      const rows = await queryAll(databaseId);
      log(`/brands ${query.get('db') || 'work'}`, { rows: rows.length });
      return { database: { id: databaseId, title: plain(db.title), columns: Object.keys(db.properties || {}).reduce((all, name) => Object.assign(all, { [name]: db.properties[name].type }), {}) }, rows: rows.map((row) => rowSummary(row, db.properties || {})).sort((one, two) => one.name.localeCompare(two.name)) };
    };

    // GET /tables?row=<id> -> the tables inside a brand / book row, with their rows
    const handleTables = async (query) => {
      const rowId = query.get('row');
      if (!rowId) throw new Error('row is missing');
      const tables = [];
      for (const table of await insideTables(rowId)) {
        const db = await notion('GET', `databases/${table.id}`);
        const rows = await queryAll(table.id);
        const columns = db.properties || {};
        tables.push({ id: table.id, title: table.title || plain(db.title), columns: Object.keys(columns).reduce((all, name) => Object.assign(all, { [name]: columns[name].type }), {}), rows: rows.map((row) => rowSummary(row, columns)) });
      }
      // NEW (version 2.52): the child pages of the row (Content > Page in the plugin)
      const pages = (await childrenOf(rowId)).filter((block) => block.type === 'child_page').map((block) => ({ id: block.id, title: block.child_page.title, url: `https://www.notion.so/${block.id.replace(/-/g, '')}` }));
      log(`/tables ${rowId.slice(0, 8)}`, tables.map((table) => `${table.title}: ${table.rows.length} rows`).concat(pages.length ? [`${pages.length} page(s)`] : []));
      return { tables, pages };
    };

    // POST /push -> one card into Notion
    //   { db: 'work'|'book',
    //     brand: { id } | { name },                 // existing row, or a NEW top row with this name
    //     brandValues: { "Figma": "https://..." },  // optional values for the top row (column name -> value)
    //     table: { id } | { title },                // existing inside table, or a NEW one with this title
    //     row: { id } | { match: { column, value } } | {},   // existing card row, found by a column, or NEW
    //     values: { "Name": "...", "Summary": "...", "Status": "Drafts", "Aspect Ratio": "3x2", "Order": "{next}" },
    //     onlyEmpty: ["Status", "Order"],           // these columns are only written when the row has no value
    //     files: { "Media": [ { name, base64 } ] }  // ADDED to the column; files already there are kept
    //                                               // (same name = an update: the new file goes first)
    //   }
    const handlePush = async (body) => {
      const steps = [];
      const databaseId = dbIdFor(body.db);
      if (!databaseId) throw new Error('no database id for this database in notion.config.json');
      // 4a. the top row (brand / book)
      const topDb = await notion('GET', `databases/${databaseId}`);
      const topTitle = Object.keys(topDb.properties).find((name) => topDb.properties[name].type === 'title');
      let brandRow = null;
      if (body.brand && body.brand.id) brandRow = await notion('GET', `pages/${body.brand.id}`);
      else if (body.brand && body.brand.name) {
        const rows = await queryAll(databaseId);
        brandRow = rows.find((row) => titleOf(row).trim().toLowerCase() === body.brand.name.trim().toLowerCase()) || null;
        if (!brandRow) {
          brandRow = await notion('POST', 'pages', { parent: { database_id: databaseId }, properties: { [topTitle]: writeValue('title', body.brand.name) } });
          steps.push(`new row "${body.brand.name}" in ${plain(topDb.title)}`);
        }
      }
      if (!brandRow) throw new Error('pick a brand / book, or give a new name');
      // optional top-row values (e.g. the Figma link) — only into columns that exist
      const topProps = {};
      Object.keys(body.brandValues || {}).forEach((name) => {
        const column = findColumn(topDb.properties, name);
        if (!column) return;
        const current = readValue(brandRow.properties[column]);
        if (current && (!Array.isArray(current) || current.length) && body.brandOverwrite !== true) return;   // never replaces what you typed
        const value = writeValue(topDb.properties[column].type, body.brandValues[name]);
        if (value) topProps[column] = value;
      });
      if (Object.keys(topProps).length) { await notion('PATCH', `pages/${brandRow.id}`, { properties: topProps }); steps.push(`${titleOf(brandRow)}: ${Object.keys(topProps).join(', ')}`); }

      // 4b. the inside table
      let tableId = body.table && body.table.id;
      const tables = await insideTables(brandRow.id);
      if (!tableId && body.table && body.table.title) {
        const same = tables.find((table) => String(table.title).trim().toLowerCase() === body.table.title.trim().toLowerCase());
        tableId = same ? same.id : null;
      }
      if (!tableId && tables.length && !(body.table && body.table.title)) tableId = tables[0].id;
      if (!tableId) {
        // a NEW inside table, with the same columns as an existing one (first brand that has one)
        let columns = settings.newTableColumns;
        for (const row of (await queryAll(databaseId)).slice(0, 12)) {
          const found = row.id === brandRow.id ? [] : await insideTables(row.id);
          if (found.length) {
            const template = await notion('GET', `databases/${found[0].id}`);
            columns = Object.keys(template.properties).reduce((all, name) => {
              const prop = template.properties[name];
              if (prop.type === 'status') return Object.assign(all, { [name]: { select: { options: ((prop.status && prop.status.options) || []).map((option) => ({ name: option.name, color: option.color })) } } });   // the API cannot make status columns; a select with the same choices
              if (['title', 'rich_text', 'number', 'files', 'url', 'checkbox', 'date'].includes(prop.type)) return Object.assign(all, { [name]: { [prop.type]: {} } });
              if (['select', 'multi_select'].includes(prop.type)) return Object.assign(all, { [name]: { [prop.type]: { options: (prop[prop.type].options || []).map((option) => ({ name: option.name, color: option.color })) } } });
              return all;   // relations / formulas / rollups are not copied
            }, {});
            break;
          }
        }
        const title = (body.table && body.table.title) || `${titleOf(brandRow)} Works`;
        const made = await notion('POST', 'databases', { parent: { type: 'page_id', page_id: brandRow.id }, is_inline: true, title: [{ type: 'text', text: { content: title } }], properties: columns });
        tableId = made.id;
        steps.push(`new table "${title}" inside ${titleOf(brandRow)}`);
      }
      const table = await notion('GET', `databases/${tableId}`);
      const columns = table.properties || {};
      const titleColumn = Object.keys(columns).find((name) => columns[name].type === 'title');

      // 4c. the card row
      let row = null;
      if (body.row && body.row.id) row = await notion('GET', `pages/${body.row.id}`);
      else if (body.row && body.row.match && body.row.match.value) {
        const column = findColumn(columns, body.row.match.column) || titleColumn;
        const want = String(body.row.match.value).trim().toLowerCase();
        row = (await queryAll(tableId)).find((item) => String(readValue(item.properties[column]) || '').trim().toLowerCase() === want) || null;
      }
      const isNew = !row;
      // "{next}" in a number column = the highest number in this table + 1 (e.g. Order)
      const tableRows = Object.values(body.values || {}).includes('{next}') ? await queryAll(tableId) : [];
      Object.keys(body.values || {}).forEach((name) => {
        if (body.values[name] !== '{next}') return;
        const column = findColumn(columns, name);
        const numbers = column ? tableRows.map((item) => Number(readValue(item.properties[column]))).filter(Number.isFinite) : [];
        body.values[name] = numbers.length ? Math.max(...numbers) + 1 : 1;
      });
      // values -> properties (unknown columns are reported, not created)
      const props = {};
      const skipped = [];
      Object.keys(body.values || {}).forEach((name) => {
        const column = findColumn(columns, name);
        if (!column) { skipped.push(name); return; }
        if (!isNew && (body.onlyEmpty || []).map((item) => item.toLowerCase()).includes(column.toLowerCase())) {
          const current = readValue(row.properties[column]);
          if (current !== null && current !== '' && !(Array.isArray(current) && !current.length)) return;
        }
        const value = writeValue(columns[column].type, body.values[name]);
        if (value) props[column] = value;
      });
      // files: the new ones are ADDED; what is already in the column is kept (re-uploaded)
      const fileReport = [];
      for (const name of Object.keys(body.files || {})) {
        const column = findColumn(columns, name);
        if (!column || columns[column].type !== 'files') { skipped.push(name); continue; }
        // A file with the SAME name as one already there = an updated export: the new one goes FIRST
        // (the site shows the first picture) and the old one stays after it. Nothing is removed.
        const pushedNames = (body.files[name] || []).map((item) => String(item.name).toLowerCase());
        const existing = isNew ? [] : (row.properties[column].files || []);
        const isUpdate = existing.some((file) => pushedNames.includes(String(file.name).toLowerCase()));
        const keep = [];
        for (const file of existing) keep.push(await keepFile(file));
        const added = [];
        for (const item of body.files[name] || []) {
          const buffer = Buffer.from(item.base64, 'base64');
          added.push(await uploadBuffer(buffer, item.name));
          fileReport.push(`${column}: + ${item.name} (${Math.round(buffer.length / 1024)} KB)${isUpdate ? ' — put first, the earlier one is kept after it' : ''}`);
        }
        props[column] = { files: isUpdate ? added.concat(keep) : keep.concat(added) };
      }
      if (isNew) row = await notion('POST', 'pages', { parent: { database_id: tableId }, properties: props });
      else if (Object.keys(props).length) row = await notion('PATCH', `pages/${row.id}`, { properties: props });
      steps.push(`${isNew ? 'new' : 'updated'} row "${titleOf(row) || '(no name)'}" in ${plain(table.title)}`);
      log('/push', { steps, files: fileReport, skipped });
      return { ok: true, brand: { id: brandRow.id, name: titleOf(brandRow), url: brandRow.url }, table: { id: tableId, title: plain(table.title) }, row: { id: row.id, url: row.url, name: titleOf(row), isNew }, steps, files: fileReport, skipped };
    };

    ///////////////////////// START sync (NEW version 2.49) /////////////////////////
    // POST /sync -> one picture into its exact place (the plugin's layer id):
    //   { db: 'work'|'book', brand: 'Avis', row: 'Luxury Car Rental', column: 'Media', index: 2,
    //     file: { name, base64 } }
    //   index <= files in the cell -> that file is REPLACED by the new one; the old file is kept in the
    //                                 row's "Previous" column (made when missing) — nothing is lost
    //   index >  files in the cell -> the new file is ADDED at the end (its real index comes back)
    // The card row is found in the brand's inside tables by its name (title column).
    const handleSync = async (body) => {
      const databaseId = dbIdFor(body.db);
      if (!databaseId) throw new Error('no database id for this collection in notion.config.json');
      const want = (text) => String(text || '').trim().toLowerCase();
      const brandRow = (await queryAll(databaseId)).find((row) => want(titleOf(row)) === want(body.brand));
      if (!brandRow) throw new Error(`no row "${body.brand}" in the ${body.db === 'book' ? 'Book' : 'Work'} table`);
      let found = null;
      // MODIFIED (version 2.52): body.table (its name) narrows the search; a missing row is MADE in that table
      const tables = await insideTables(brandRow.id);
      const pickTables = body.table ? tables.filter((table) => want(table.title) === want(body.table)) : tables;
      if (body.table && !pickTables.length) throw new Error(`no table "${body.table}" inside ${titleOf(brandRow)}`);
      for (const table of pickTables) {
        const row = (await queryAll(table.id)).find((item) => want(titleOf(item)) === want(body.row));
        if (row) { found = { table, row }; break; }
      }
      if (!found && body.table && body.row) {
        const target = pickTables[0];
        const schema = await notion('GET', `databases/${target.id}`);
        const titleColumn = Object.keys(schema.properties).find((name) => schema.properties[name].type === 'title');
        const made = await notion('POST', 'pages', { parent: { database_id: target.id }, properties: { [titleColumn]: writeValue('title', body.row) } });
        found = { table: target, row: made, isNew: true };
        log(`/sync new row "${body.row}" in ${target.title}`);
      }
      if (!found) throw new Error(`no row "${body.row}" inside ${titleOf(brandRow)}`);
      const db = await notion('GET', `databases/${found.table.id}`);
      const columns = db.properties || {};
      const column = findColumn(columns, body.column || 'Media');
      if (!column || columns[column].type !== 'files') throw new Error(`"${body.column}" is not a files column in ${found.table.title}`);
      const files = found.row.properties[column].files || [];
      const index = Math.max(1, Number(body.index) || files.length + 1);
      const buffer = Buffer.from(body.file.base64, 'base64');
      const fresh = await uploadBuffer(buffer, body.file.name);
      const kept = [];
      for (const file of files) kept.push(await keepFile(file));   // every file already there stays
      const props = {};
      let replaced = null;
      let at = kept.length + 1;
      if (index <= kept.length) {
        replaced = kept[index - 1];
        kept[index - 1] = fresh;
        at = index;
        // the replaced file goes to "Previous" (kept, never deleted)
        if (!columns.Previous) await notion('PATCH', `databases/${found.table.id}`, { properties: { Previous: { files: {} } } });
        const previous = [];
        for (const file of (found.row.properties.Previous && found.row.properties.Previous.files) || []) previous.push(await keepFile(file));
        props.Previous = { files: previous.concat(replaced) };
      } else {
        kept.push(fresh);
      }
      props[column] = { files: kept };
      await notion('PATCH', `pages/${found.row.id}`, { properties: props });
      const result = { ok: true, brand: titleOf(brandRow), table: found.table.title, row: titleOf(found.row), rowId: found.row.id, rowIsNew: Boolean(found.isNew), column, index: at, replaced: replaced ? replaced.name : null, kb: Math.round(buffer.length / 1024) };   // MODIFIED (version 2.52): + rowIsNew
      log('/sync', result);
      return result;
    };
    ///////////////////////// END sync (NEW version 2.49) /////////////////////////

    // POST /variants { only } -> scripts/notion-variants.js --only=<only> (its log comes back)
    let variantsRunning = false;
    const handleVariants = (body) => new Promise((resolve) => {
      if (variantsRunning) { resolve({ ok: false, log: ['sized copies are already being made — wait for that run to finish'] }); return; }
      variantsRunning = true;
      const only = String(body.only || '').replace(/[^\w\s/&().-]/g, '').trim();
      const args = [path.join(__dirname, 'notion-variants.js')].concat(only ? [`--only=${only}`] : [], body.force ? ['--force'] : []);   // MODIFIED (version 2.49): + --force (a replaced picture keeps the same file count)
      log('/variants', { only: only || '(all)' });
      const child = spawn(process.execPath, args, { cwd: rootDir });
      const lines = [];
      const take = (chunk) => String(chunk).split('\n').filter(Boolean).forEach((line) => { lines.push(line); console.log(line); });
      child.stdout.on('data', take);
      child.stderr.on('data', take);
      child.on('close', (code) => { variantsRunning = false; resolve({ ok: code === 0, log: lines.slice(-60) }); });
    });

    ///////////////////////// START covers (NEW version 2.60) /////////////////////////
    // POST /covers { fileKey, fileName, items: [{ pageId, page, cover, width, height }] }
    // -> public/data/figma-covers.json (files.<key>.pages.<page id>). Only ids, names and sizes are
    // kept (checked against strict patterns); the file is rewritten only when something changed.
    const coversFile = path.join(rootDir, 'public', 'data', 'figma-covers.json');
    const handleCovers = (body) => {
      const key = String(body.fileKey || '');
      if (!/^[A-Za-z0-9]{10,64}$/.test(key)) throw new Error('covers: no valid file key');
      const idOk = (id) => /^\d+:\d+$/.test(String(id || ''));
      const clean = (text) => String(text || '').replace(/[^\w\s.&()'-]/g, '').slice(0, 80);
      const current = fs.existsSync(coversFile) ? JSON.parse(fs.readFileSync(coversFile, 'utf8')) : { files: {} };
      current.files = current.files || {};
      const pages = {};
      ///////////////////////// START cover picture + links (NEW version 2.61) /////////////////////////
      // item.image (base64 JPG) -> public/assets/figma-covers/<file key>-<cover id>.jpg (written only
      // when the bytes changed); item.links -> [{ label, node | url, x, y, w, h }] (0-1 of the Cover)
      const imageDir = path.join(rootDir, 'public', 'assets', 'figma-covers');
      const fraction = (value) => Math.max(0, Math.min(1, Math.round(Number(value) * 10000) / 10000 || 0));
      let images = 0;
      (Array.isArray(body.items) ? body.items : []).forEach((item) => {
        if (!idOk(item.pageId) || !idOk(item.cover)) return;
        const entry = { page: clean(item.page), cover: item.cover, width: Math.round(Number(item.width) || 0), height: Math.round(Number(item.height) || 0) };
        const bytes = typeof item.image === 'string' ? Buffer.from(item.image, 'base64') : null;
        if (bytes && bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) {
          const name = `${key}-${item.cover.replace(':', '-')}.jpg`;
          const file = path.join(imageDir, name);
          fs.mkdirSync(imageDir, { recursive: true });
          if (!fs.existsSync(file) || !fs.readFileSync(file).equals(bytes)) { fs.writeFileSync(file, bytes); images += 1; }
          entry.image = `assets/figma-covers/${name}`;
        }
        entry.links = (Array.isArray(item.links) ? item.links : []).map((link) => {
          const url = /^https:\/\/[^\s"'<>]+$/.test(String(link.url || '')) ? String(link.url).slice(0, 400) : '';
          return { label: clean(link.label), node: idOk(link.node) ? link.node : '', url, x: fraction(link.x), y: fraction(link.y), w: fraction(link.w), h: fraction(link.h) };
        }).filter((link) => (link.node || link.url) && link.w > 0 && link.h > 0).slice(0, 60);
        pages[item.pageId] = entry;
      });
      log('/covers pictures', { written: images });
      ///////////////////////// END cover picture + links (NEW version 2.61) /////////////////////////
      const next = { name: clean(body.fileName), pages };
      ///////////////////////// START project file pages (NEW version 2.64) /////////////////////////
      // one file per project: its page list (Cover / UX / Visual / System ...) for the Preview menu
      const pageList = (Array.isArray(body.pageList) ? body.pageList : [])
        .filter((item) => idOk(item.id))
        .map((item) => ({ id: item.id, name: clean(item.name), node: idOk(item.node) ? item.node : '' }))
        .slice(0, 40);
      if (pageList.length) {
        next.pageList = pageList.map((item) => (item.node ? item : { id: item.id, name: item.name }));
        if (body.coverSize) { next.width = Math.round(Number(body.coverSize.width) || 0); next.height = Math.round(Number(body.coverSize.height) || 0); }
      }
      ///////////////////////// END project file pages (NEW version 2.64) /////////////////////////
      const changed = JSON.stringify(current.files[key] || null) !== JSON.stringify(next);
      if (changed) {
        current.files[key] = next;
        fs.writeFileSync(coversFile, `${JSON.stringify(current, null, 2)}\n`);
      }
      log('/covers', { file: next.name, covers: Object.keys(pages).length, changed });
      return { ok: true, file: next.name, covers: Object.keys(pages).length, changed, note: changed ? 'public/data/figma-covers.json updated — commit + push to put it live' : 'no change' };
    };
    ///////////////////////// END covers (NEW version 2.60) /////////////////////////

    // GET /asset?url= -> bytes of a Notion-hosted file (for Pull); anything else is refused
    const handleAsset = async (query, res) => {
      const url = query.get('url') || '';
      let host = '';
      try { const parsed = new URL(url); host = parsed.protocol === 'https:' ? parsed.hostname : ''; } catch (error) { host = ''; }
      if (!host || !settings.assetHosts.some((pattern) => pattern.test(host))) throw new Error('only Notion-hosted files can be fetched');
      const got = await download(url);
      res.writeHead(200, Object.assign(corsHeaders(), { 'Content-Type': got.contentType, 'Content-Length': got.buffer.length }));
      res.end(got.buffer);
    };

    // ---------------------------------------------------------------
    // 5. The server (127.0.0.1 only, pairing key on every request)
    // ---------------------------------------------------------------
    // Figma's plugin window has the origin "null", so any origin may call — the pairing key is the lock
    const corsHeaders = () => ({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, x-plugin-key', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'x-plugin-server': settings.version });
    const sendJson = (res, status, data) => {
      const text = JSON.stringify(data);
      res.writeHead(status, Object.assign(corsHeaders(), { 'Content-Type': 'application/json; charset=utf-8' }));
      res.end(text);
    };
    const readBody = (req) => new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > settings.maxBodyBytes) { reject(new Error('request too big (a picture over ~60 MB?)')); req.destroy(); return; }
        chunks.push(chunk);
      });
      req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (error) { reject(new Error('the request was not JSON')); } });
      req.on('error', reject);
    });
    const keyMatches = (sent) => {
      const one = Buffer.from(String(sent || ''));
      const two = Buffer.from(pluginKey);
      return one.length === two.length && crypto.timingSafeEqual(one, two);
    };

    const server = http.createServer(async (req, res) => {
      const parsed = new URL(req.url, `http://${settings.host}`);
      if (req.method === 'OPTIONS') { res.writeHead(204, corsHeaders()); res.end(); return; }
      ///////////////////////// START visitors without the key (NEW version 2.53) /////////////////////////
      // - a browser opening http://localhost:3100 gets a short plain note (no Notion data, no key)
      // - developer-tool probes (/json/version, /json/list, /favicon.ico ... from Chrome / VS Code /
      //   Figma looking for a debugger on this port) get a silent 404 instead of a "refused" line
      // - everything else without the right key is still refused and logged
      const hasKey = keyMatches(req.headers['x-plugin-key']);
      if (!hasKey && req.method === 'GET' && parsed.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
        res.end(`wRei Sync server ${settings.version} is running.\nOpen the wRei Sync plugin in Figma (Plugins > Development > wRei Sync) and paste the pairing key from this terminal into its Connect tab.\n`);
        log('Browser visit to / — this page is only for the Figma plugin (answered with a short note)');
        return;
      }
      if (!hasKey && req.method === 'GET' && /^\/(json(\/.*)?|favicon\.ico|robots\.txt)$/.test(parsed.pathname)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('not found');
        return;
      }
      ///////////////////////// END visitors without the key (NEW version 2.53) /////////////////////////
      if (!hasKey) { log(`refused ${req.method} ${parsed.pathname} (wrong or missing pairing key)`); sendJson(res, 401, { error: 'Wrong pairing key — copy "pluginKey" from notion.config.json into the plugin' }); return; }
      log(`plugin ${req.method} ${parsed.pathname}${parsed.search ? ` ${parsed.search.slice(0, 80)}` : ''}`);   // NEW (version 2.53): shows the plugin is connected
      try {
        if (req.method === 'GET' && parsed.pathname === '/health') return sendJson(res, 200, { ok: true, version: settings.version, databases: { work: Boolean(settings.databases.work), book: Boolean(settings.databases.book) } });
        if (req.method === 'GET' && parsed.pathname === '/brands') return sendJson(res, 200, await handleBrands(parsed.searchParams));
        if (req.method === 'GET' && parsed.pathname === '/tables') return sendJson(res, 200, await handleTables(parsed.searchParams));
        if (req.method === 'POST' && parsed.pathname === '/push') return sendJson(res, 200, await handlePush(await readBody(req)));
        if (req.method === 'POST' && parsed.pathname === '/sync') return sendJson(res, 200, await handleSync(await readBody(req)));   // NEW (version 2.49)
        if (req.method === 'POST' && parsed.pathname === '/variants') return sendJson(res, 200, await handleVariants(await readBody(req)));
        if (req.method === 'GET' && parsed.pathname === '/asset') return await handleAsset(parsed.searchParams, res);
        if (req.method === 'POST' && parsed.pathname === '/covers') return sendJson(res, 200, handleCovers(await readBody(req)));   // NEW (version 2.60)
        sendJson(res, 404, { error: `no ${req.method} ${parsed.pathname}` });
      } catch (error) {
        log(`${req.method} ${parsed.pathname} failed`, error.message.slice(0, 300));
        sendJson(res, 500, { error: error.message.slice(0, 400) });
      }
    });
    server.listen(settings.port, settings.host, () => {
      log(`wRei Sync server ${settings.version} on http://localhost:${settings.port} (this Mac only)`);
      log('Pairing key for the plugin (Connect tab):', pluginKey);
      log('Databases', { work: settings.databases.work ? 'set' : 'missing', book: settings.databases.book ? 'set' : 'missing' });
    });
    return server;
  }
};

module.exports = RwsPluginServer;
if (require.main === module) RwsPluginServer.start();
///////////////////////// END scripts/plugin-server.js (NEW FILE — version 2.46) /////////////////////////
