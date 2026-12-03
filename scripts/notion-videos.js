///////////////////////// START scripts/notion-videos.js (NEW FILE — version 2.48) /////////////////////////
// NEW FILE (version 2.48): scripts/notion-videos.js
// Purpose : Gets EVERY card video into the place notion:variants compresses it — the card's own row in
//           the brand's inside table ("<Brand> Works"). Some cards still play a video that lives in the
//           top Work row's Media, or one bundled with the site (public/assets/videos); those never got
//           compressed copies, so they downloaded at full size.
//           For each such card it COPIES the video into the card row's Media (files already there are
//           kept). Nothing is deleted or moved: the top row and the bundled files stay as they are.
//           Then run npm run notion:variants — it makes the compressed sizes (Large / Medium / Small,
//           Full + Thumbnail) and the site plays those.
// How a card row is found: the brand's inside table, the row whose Summary (or Name) is the card's
//           subtext (the same rule scripts/rwsNotion.js uses).
// Run     : npm run notion:videos -- --dry   (list what it would copy, change nothing)
//           npm run notion:videos            (copy)
//           npm run notion:variants          (then: the compressed copies)
//           --only=chase                     (cards whose id contains "chase")
// Usage   : RwsNotionVideos.run();

const https = require('https');   // Node built-in: Notion + the live site
const fs = require('fs');         // Node built-in: files
const path = require('path');     // Node built-in: paths

// RwsNotionVideos -> modular object with ONE function: run(config)
const RwsNotionVideos = {
  run(config) {
    // log(): "[notion-videos.js:<line>] message"
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[notion-videos.js:${lineNumber}] ${message}`);
      else console.log(`[notion-videos.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings
    // ---------------------------------------------------------------
    const rootDir = path.join(__dirname, '..');
    const configFile = path.join(rootDir, 'notion.config.json');
    const fileConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
    const argOf = (name) => { const hit = process.argv.find((arg) => arg.startsWith(`--${name}=`)); return hit ? hit.slice(name.length + 3) : ''; };
    const settings = Object.assign({
      token: process.env.NOTION_TOKEN || fileConfig.token || '',
      siteData: 'https://wrei.work/api/projects',   // the live site: which card plays which video
      publicDir: path.join(rootDir, 'public'),      // bundled videos (assets/videos/...)
      dry: process.argv.includes('--dry'),
      only: argOf('only').toLowerCase(),
      notionVersion: '2022-06-28',
      requestGapMs: 340,
      singleMaxBytes: 20 * 1024 * 1024,
      partBytes: 10 * 1024 * 1024
    }, config || {});
    log('Starting', { dry: settings.dry, only: settings.only || '(all cards)' });

    // ---------------------------------------------------------------
    // 2. Requests (same as notion-variants.js)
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
          const boundary = `----rwsvideos${Date.now().toString(16)}`;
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
        const req = https.request(`https://api.notion.com/v1/${apiPath}`, { method, headers }, (response) => {
          let text = '';
          response.setEncoding('utf8');
          response.on('data', (chunk) => { text += chunk; });
          response.on('end', () => {
            if (response.statusCode === 429) { wait(1500).then(() => request(method, apiPath, body, upload)).then(resolve, reject); return; }
            if (response.statusCode < 200 || response.statusCode >= 300) return reject(new Error(`Notion ${method} ${apiPath.split('?')[0]} -> HTTP ${response.statusCode} ${text.slice(0, 240)}`));
            try { resolve(text ? JSON.parse(text) : {}); } catch (error) { reject(error); }
          });
        });
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
      });
    };
    const getBytes = (url, hops) => new Promise((resolve, reject) => {
      https.get(url, (response) => {
        if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location && (hops || 0) < 5) {
          response.resume();
          getBytes(new URL(response.headers.location, url).toString(), (hops || 0) + 1).then(resolve, reject);
          return;
        }
        if (response.statusCode !== 200) { response.resume(); reject(new Error(`download HTTP ${response.statusCode}`)); return; }
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve(Buffer.concat(chunks)));
        response.on('error', reject);
      }).on('error', reject);
    });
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
    const contentTypes = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.gif': 'image/gif' };
    const upload = async (buffer, filename) => {
      const contentType = contentTypes[path.extname(filename).toLowerCase()] || 'application/octet-stream';
      if (buffer.length <= settings.singleMaxBytes) {
        const created = await request('POST', 'file_uploads', { filename, content_type: contentType });
        await request('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer });
        return { type: 'file_upload', name: filename, file_upload: { id: created.id } };
      }
      const count = Math.ceil(buffer.length / settings.partBytes);
      const created = await request('POST', 'file_uploads', { filename, content_type: contentType, mode: 'multi_part', number_of_parts: count });
      for (let part = 0; part < count; part += 1) {
        await request('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer: buffer.subarray(part * settings.partBytes, Math.min(buffer.length, (part + 1) * settings.partBytes)), partNumber: part + 1 });
      }
      await request('POST', `file_uploads/${created.id}/complete`, {});
      return { type: 'file_upload', name: filename, file_upload: { id: created.id } };
    };
    // keep(): a file already in the row as a NEW file object (Notion does not take its own links back)
    const keep = async (file) => {
      if (file.type === 'external') return { type: 'external', name: file.name, external: { url: file.external.url } };
      return upload(await getBytes(file.file.url), file.name || 'file');
    };
    const plain = (parts) => (parts || []).map((part) => part.plain_text || '').join('');
    const textOf = (row, names) => {
      for (const name of names) {
        const key = Object.keys(row.properties).find((item) => item.toLowerCase() === name.toLowerCase());
        const prop = key && row.properties[key];
        if (!prop) continue;
        const value = prop.type === 'title' ? plain(prop.title) : prop.type === 'rich_text' ? plain(prop.rich_text) : '';
        if (value.trim()) return value.trim();
      }
      return '';
    };
    const norm = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    const isVideo = (name) => /\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(String(name || ''));
    const fileName = (src) => decodeURIComponent(String(src || '').split('#')[0].split('?')[0].split('/').pop());

    // ---------------------------------------------------------------
    // 3. Run
    // ---------------------------------------------------------------
    return (async () => {
      if (!settings.token) throw new Error('notion.config.json needs "token"');
      log('Reading the live site data', settings.siteData);
      const data = JSON.parse((await getBytes(settings.siteData)).toString('utf8'));
      const sized = data.media || {};
      // cards whose video has NO compressed copies yet
      const todo = (data.projects || []).filter((project) => {
        const src = project.video && project.video.src;
        if (!src || !isVideo(src) || !project.notionId) return false;
        if (settings.only && project.id.toLowerCase().indexOf(settings.only) === -1) return false;
        return !sized[String(src).split('#')[0]];
      });
      log(`Cards playing a video without compressed copies: ${todo.length}`, todo.map((project) => `${project.id}: ${fileName(project.video.src)}`));
      const report = { copied: [], skipped: [], failed: [] };
      const tablesOf = {};
      for (const project of todo) {
        const label = `${project.id} (${project.brand} — ${project.subtitle || 'no subtext'})`;
        try {
          // the brand's inside table(s) (cached per brand row)
          if (!tablesOf[project.notionId]) {
            const found = [];
            for (const block of await childrenOf(project.notionId)) {
              if (block.type === 'child_database') found.push(block.id);
              if (block.type === 'child_page') (await childrenOf(block.id)).filter((item) => item.type === 'child_database').forEach((item) => found.push(item.id));
            }
            const rows = [];
            for (const id of found) rows.push(...(await queryAll(id)));
            tablesOf[project.notionId] = rows;
          }
          const rows = tablesOf[project.notionId];
          if (!rows.length) { report.skipped.push(`${label}: no inside table`); continue; }
          // the card row: Summary (or Name) = the card subtext
          const want = norm(project.subtitle);
          const row = want && rows.find((item) => norm(textOf(item, ['Summary', 'Card', 'Subtext'])) === want || norm(textOf(item, ['Name', 'Title'])) === want);
          if (!row) { report.skipped.push(`${label}: no row whose Summary / Name is "${project.subtitle}" — add the video to its row by hand`); continue; }
          const mediaKey = Object.keys(row.properties).find((name) => name.toLowerCase() === 'media' && row.properties[name].type === 'files');
          if (!mediaKey) { report.skipped.push(`${label}: its row has no Media column`); continue; }
          const media = row.properties[mediaKey].files || [];
          const name = fileName(project.video.src);
          if (media.some((file) => isVideo(file.name))) { report.skipped.push(`${label}: its row already has a video (${media.filter((file) => isVideo(file.name)).map((file) => file.name).join(', ')}) — run notion:variants`); continue; }
          // the video: a bundled file (public/assets/...) or the Notion file the site plays
          const src = String(project.video.src).split('#')[0];
          const local = /^(\/)?assets\//.test(src) ? path.join(settings.publicDir, src.replace(/^\//, '')) : null;
          if (local && !fs.existsSync(local)) { report.skipped.push(`${label}: bundled file ${src} not found`); continue; }
          log(`  ${label}: copy ${name} -> row "${textOf(row, ['Name', 'Title']) || row.id.slice(0, 8)}"${settings.dry ? ' (dry run)' : ''}`);
          if (settings.dry) { report.copied.push(`${label}: ${name}`); continue; }
          const bytes = local ? fs.readFileSync(local) : await getBytes(src);
          const kept = [];
          for (const file of media) kept.push(await keep(file));   // what is there stays
          const added = await upload(bytes, name);
          await request('PATCH', `pages/${row.id}`, { properties: { [mediaKey]: { files: kept.concat(added) } } });
          report.copied.push(`${label}: ${name} (${Math.round(bytes.length / 1024 / 1024 * 10) / 10} MB)`);
        } catch (error) {
          report.failed.push(`${label}: ${error.message.slice(0, 200)}`);
          log(`  ${label} failed (nothing changed in that row)`, error.message.slice(0, 200));
        }
      }
      log('Done', report);
      if (report.copied.length && !settings.dry) log('Next: npm run notion:variants   (makes the compressed copies of these videos)');
      return report;
    })().catch((error) => {
      log('Stopped', error.message);
      process.exitCode = 1;
    });
  }
};

module.exports = RwsNotionVideos;
if (require.main === module) RwsNotionVideos.run();
///////////////////////// END scripts/notion-videos.js (NEW FILE — version 2.48) /////////////////////////
