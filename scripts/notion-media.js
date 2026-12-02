///////////////////////// START scripts/notion-media.js (NEW FILE — version 2.37) /////////////////////////
// NEW FILE (version 2.37): scripts/notion-media.js
// Purpose : ONE media column everywhere. Notion has both "Video" and "Media" columns in places;
//           the site reads "Media" for every kind of file (png, jpg, gif, webp, mp4, mov, webm …).
//           This script goes through the Work database, the Book database and every database
//           inside their rows (each brand's cards, each book's pages) and, per database:
//             - only "Video"            -> the column is RENAMED "Media" (files stay where they are)
//             - "Video" AND "Media"     -> every Video file a row's Media does not have yet is copied
//                                          into Media (downloaded from Notion and uploaded again)
//           It never deletes a file or a column. When it is done, every "Video" column it reports
//           holds only copies — delete those columns by hand in Notion (⋯ on the column > Delete).
// Run     : npm run notion:media -- --dry     (list what it would do, change nothing)
//           npm run notion:media              (do it)
// Needs   : notion.config.json (token, databaseId = Work, bookDatabaseId = Book)
// Usage   : RwsNotionMedia.run();

const https = require('https');   // Node built-in: HTTPS requests
const fs = require('fs');         // Node built-in: file system
const path = require('path');     // Node built-in: path helpers

// RwsNotionMedia -> modular object with ONE function: run(config)
const RwsNotionMedia = {
  run(config) {
    // log(): "[notion-media.js:<line>] message"
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[notion-media.js:${lineNumber}] ${message}`);
      else console.log(`[notion-media.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings
    // ---------------------------------------------------------------
    const rootDir = path.join(__dirname, '..');
    const configFile = path.join(rootDir, 'notion.config.json');
    const fileConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
    const settings = Object.assign({
      token: process.env.NOTION_TOKEN || fileConfig.token || '',
      databaseIds: [process.env.NOTION_DATABASE_ID || fileConfig.databaseId, process.env.NOTION_BOOK_DATABASE_ID || fileConfig.bookDatabaseId].filter(Boolean),
      dry: process.argv.includes('--dry'),
      mediaColumn: 'Media',
      videoColumns: ['Video', 'Videos'],
      notionVersion: '2022-06-28',
      requestGapMs: 340,
      maxBytes: 20 * 1024 * 1024    // Notion single-part upload limit
    }, config || {});
    log('Starting', { databases: settings.databaseIds.length, dry: settings.dry });

    // ---------------------------------------------------------------
    // 2. Notion requests (JSON + one-part file upload) and downloads
    // ---------------------------------------------------------------
    let lastCall = 0;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const request = async (method, apiPath, body, upload) => {
      const gap = lastCall + settings.requestGapMs - Date.now();
      if (gap > 0) await wait(gap);
      lastCall = Date.now();
      return new Promise((resolve, reject) => {
        const headers = { Authorization: `Bearer ${settings.token}`, 'Notion-Version': settings.notionVersion };
        let payload = null;
        if (upload) {
          // multipart/form-data built by hand (no libraries): one file
          const boundary = `----rwsmedia${Date.now().toString(16)}`;
          payload = Buffer.concat([
            Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${upload.filename}"\r\nContent-Type: ${upload.contentType}\r\n\r\n`),
            upload.buffer,
            Buffer.from(`\r\n--${boundary}--\r\n`)
          ]);
          headers['Content-Type'] = `multipart/form-data; boundary=${boundary}`;
        } else if (body) {
          payload = Buffer.from(JSON.stringify(body));
          headers['Content-Type'] = 'application/json';
        }
        if (payload) headers['Content-Length'] = payload.length;
        const req = https.request(`https://api.notion.com/v1/${apiPath}`, { method, headers }, (response) => {
          let text = '';
          response.setEncoding('utf8');
          response.on('data', (chunk) => { text += chunk; });
          response.on('end', () => {
            if (response.statusCode === 429) { wait(1000).then(() => request(method, apiPath, body, upload)).then(resolve, reject); return; }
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
        const result = await request('POST', `databases/${databaseId}/query`, Object.assign({ page_size: 100 }, cursor ? { start_cursor: cursor } : {}));
        rows.push(...result.results);
        cursor = result.has_more ? result.next_cursor : null;
      } while (cursor);
      return rows;
    };
    const childrenOf = async (blockId) => {
      const blocks = [];
      let cursor;
      do {
        const result = await request('GET', `blocks/${blockId}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
        blocks.push(...result.results);
        cursor = result.has_more ? result.next_cursor : null;
      } while (cursor);
      return blocks;
    };
    const download = (url, hops) => new Promise((resolve, reject) => {
      https.get(url, (response) => {
        if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location && (hops || 0) < 5) {
          response.resume();
          download(new URL(response.headers.location, url).toString(), (hops || 0) + 1).then(resolve, reject);
          return;
        }
        if (response.statusCode !== 200) { response.resume(); reject(new Error(`download HTTP ${response.statusCode}`)); return; }
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve(Buffer.concat(chunks)));
      }).on('error', reject);
    });
    const fileUrl = (file) => (file.type === 'external' ? file.external.url : file.file && file.file.url);
    const contentTypes = {
      '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
      '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm'
    };
    // keep(): a file object Media can hold — external links are kept as links, Notion files are uploaded again
    const keep = async (file) => {
      if (file.type === 'external') return { type: 'external', name: file.name, external: { url: file.external.url } };
      const buffer = await download(fileUrl(file));
      if (buffer.length > settings.maxBytes) throw new Error(`${file.name} is over 20 MB — move it to Media by hand`);
      const filename = file.name || 'file';
      const contentType = contentTypes[path.extname(filename).toLowerCase()] || 'application/octet-stream';
      const created = await request('POST', 'file_uploads', { filename, content_type: contentType });
      await request('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer });
      return { type: 'file_upload', name: filename, file_upload: { id: created.id } };
    };
    const asIs = (file) => (file.type === 'external'
      ? { type: 'external', name: file.name, external: { url: file.external.url } }
      : { type: 'file', name: file.name, file: { url: file.file.url } });

    // ---------------------------------------------------------------
    // 3. Run: each database, then the databases inside its rows
    // ---------------------------------------------------------------
    const report = { renamed: [], copied: [], alreadyThere: 0, videoColumnsToDelete: [], failed: [] };
    const seen = new Set();
    const fixDatabase = async (databaseId, depth) => {
      if (seen.has(databaseId)) return;
      seen.add(databaseId);
      const db = await request('GET', `databases/${databaseId}`);
      const title = (db.title || []).map((part) => part.plain_text).join('') || databaseId.slice(0, 8);
      const columns = db.properties || {};
      const videoName = Object.keys(columns).find((name) => settings.videoColumns.some((video) => video.toLowerCase() === name.toLowerCase()) && columns[name].type === 'files');
      const mediaName = Object.keys(columns).find((name) => name.toLowerCase() === settings.mediaColumn.toLowerCase() && columns[name].type === 'files');
      const rows = await queryAll(databaseId);
      log(`Database "${title}"`, { rows: rows.length, video: videoName || '-', media: mediaName || '-' });

      if (videoName && !mediaName) {
        // only Video -> rename it Media (nothing moves, nothing is lost)
        log(`  rename "${videoName}" -> "${settings.mediaColumn}"${settings.dry ? ' (dry run)' : ''}`);
        if (!settings.dry) await request('PATCH', `databases/${databaseId}`, { properties: { [videoName]: { name: settings.mediaColumn } } });
        report.renamed.push(title);
      } else if (videoName && mediaName) {
        // both -> copy each Video file the row's Media does not have yet
        for (const row of rows) {
          const videoFiles = (row.properties[videoName] && row.properties[videoName].files) || [];
          if (!videoFiles.length) continue;
          const mediaFiles = (row.properties[mediaName] && row.properties[mediaName].files) || [];
          const have = new Set(mediaFiles.map((file) => file.name));
          const missing = videoFiles.filter((file) => !have.has(file.name));
          const rowTitle = (Object.values(row.properties).find((prop) => prop.type === 'title') || { title: [] }).title.map((part) => part.plain_text).join('') || row.id.slice(0, 8);
          report.alreadyThere += videoFiles.length - missing.length;
          if (!missing.length) continue;
          log(`  ${title} / ${rowTitle}: copy ${missing.map((file) => file.name).join(', ')} into ${mediaName}${settings.dry ? ' (dry run)' : ''}`);
          if (settings.dry) { report.copied.push(`${title} / ${rowTitle} (${missing.length})`); continue; }
          try {
            const added = [];
            for (const file of missing) added.push(await keep(file));
            // MODIFIED (version 2.42): files already in Media are uploaded again too (Notion does not
            // accept its own file links back in a PATCH)
            const kept = [];
            for (const file of mediaFiles) kept.push(await keep(file));
            await request('PATCH', `pages/${row.id}`, { properties: { [mediaName]: { files: kept.concat(added) } } });
            report.copied.push(`${title} / ${rowTitle} (${added.length})`);
          } catch (error) {
            report.failed.push(`${title} / ${rowTitle}: ${error.message.slice(0, 160)}`);
            log('  could not copy', error.message.slice(0, 200));
          }
        }
        report.videoColumnsToDelete.push(`${title} -> "${videoName}"`);
      }

      // databases inside the rows (brand cards, book pages) — one more level
      if (depth > 0) return;
      for (const row of rows) {
        try {
          const blocks = await childrenOf(row.id);
          for (const block of blocks) {
            if (block.type === 'child_database') await fixDatabase(block.id, depth + 1);
            if (block.type === 'child_page') {
              const inner = await childrenOf(block.id);
              for (const item of inner) if (item.type === 'child_database') await fixDatabase(item.id, depth + 1);
            }
          }
        } catch (error) {
          report.failed.push(`${title}: a row could not be read (${error.message.slice(0, 120)})`);
        }
      }
    };

    return (async () => {
      if (!settings.token || !settings.databaseIds.length) throw new Error('notion.config.json needs "token" and "databaseId" (+ "bookDatabaseId")');
      for (const databaseId of settings.databaseIds) await fixDatabase(databaseId, 0);
      log('Done', report);
      if (report.videoColumnsToDelete.length && !settings.dry) log('Every Video file is now also in Media. Delete these Video columns by hand in Notion:', report.videoColumnsToDelete);
      return report;
    })().catch((error) => {
      log('Stopped', error.message);
      process.exitCode = 1;
    });
  }
};

module.exports = RwsNotionMedia;
if (require.main === module) RwsNotionMedia.run();
///////////////////////// END scripts/notion-media.js (NEW FILE — version 2.37) /////////////////////////
