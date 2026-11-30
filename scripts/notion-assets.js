///////////////////////// START scripts/notion-assets.js (NEW FILE — version 2.3) /////////////////////////
// MODIFIED (version 2.8): the "Video" column is now "Media" (your thumbnails + the videos). The
//   script uses Media, never re-creates "Video", and NEVER drops a file you added: only files
//   named <card id> of the same kind (video / picture) are replaced, everything else is kept.
// MODIFIED (version 2.5.1): NEVER trashes or deletes rows (the v2.5 clean-up is removed — see
//   scripts/notion-revert.js to restore what it trashed). The brand row is the oldest (original) row.
// MODIFIED (version 2.5): one Notion row per brand (Figma 322:53559) — Card / Video hold one file per
//   card named <card id>.<ext>; (v2.5 trashed extra rows — removed in 2.5.1)
// MODIFIED (version 2.3.1): preflight checks the Notion token + Figma token before any work
// NEW FILE (version 2.3): scripts/notion-assets.js
// Purpose : Puts every work's card picture + hover video INTO your Notion "Book" database, so
//           Notion holds the assets and the site (scripts/rwsNotion.js) fetches them from there.
//             1. Makes sure the files exist locally — anything missing is fetched from Figma with
//                scripts/download-assets.js (needs FIGMA_TOKEN or .figma-token)
//             2. Adds the columns it needs to the database if they are missing:
//                  Card (files) · Media (files, was Video — version 2.8) · Site ID (text)
//                (version 2.5.1: rows are never moved to the trash or deleted)
//             3. Finds the Notion page for each of the works in projects.json:
//                  Site ID first, then the page named after the brand (first free one);
//                  works with no page get a NEW page (title = brand, Text = subtitle, Site ID = id)
//                and writes the work id into "Site ID" so the match never changes again
//             4. Uploads the picture into "Card" and the video into "Video" (Notion File Upload
//                API; files over 20 MB are sent in 10 MB parts). Pages that already have a file in
//                that column are left alone unless you pass --force.
// Run     : npm run notion:assets                 (all works)
//           npm run notion:assets -- --only=avis   (works whose id contains "avis")
//           npm run notion:assets -- --force       (replace files already in Notion)
//           npm run notion:assets -- --dry         (show what would happen, change nothing)
// Needs   : notion.config.json (or NOTION_TOKEN + NOTION_DATABASE_ID). The integration needs
//           "Insert content" + "Update content" capabilities. Notion's free plan limits uploads
//           to 5 MB per file — bigger videos need a paid workspace.
// Usage   : RwsNotionAssets.run();   // optional overrides: { token, databaseId, publicDir, only, force, dry }

const https = require('https');   // Node built-in: HTTPS requests
const fs = require('fs');         // Node built-in: file system
const path = require('path');     // Node built-in: path helpers
const os = require('os');         // NEW (version 2.8): Node built-in — temp folder for files kept in Notion

// RwsNotionAssets -> modular object with ONE function: run(config)
const RwsNotionAssets = {
  run(config) {
    // ---------------------------------------------------------------
    // log(): "[notion-assets.js:<line>] message"
    // ---------------------------------------------------------------
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[notion-assets.js:${lineNumber}] ${message}`);
      else console.log(`[notion-assets.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings
    // ---------------------------------------------------------------
    const rootDir = path.join(__dirname, '..');
    const configFile = path.join(rootDir, 'notion.config.json');
    const fileConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
    const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
    const settings = Object.assign({
      token: process.env.NOTION_TOKEN || fileConfig.token || '',
      databaseId: process.env.NOTION_DATABASE_ID || fileConfig.databaseId || '',
      publicDir: path.join(rootDir, 'public'),
      only: onlyArg ? onlyArg.slice('--only='.length) : '',
      force: process.argv.includes('--force'),
      dry: process.argv.includes('--dry'),
      notionVersion: '2022-06-28',
      requestGapMs: 340,            // ~3 requests per second
      partBytes: 10 * 1024 * 1024,  // multi-part chunk size
      singleMaxBytes: 20 * 1024 * 1024,
      columns: { card: 'Card', video: 'Video', siteId: 'Site ID', text: 'Text' }
    }, config || {});
    log('Starting', { databaseId: settings.databaseId ? `${settings.databaseId.slice(0, 6)}…` : '(missing)', token: settings.token ? '(set)' : '(missing)', only: settings.only || '(all)', force: settings.force, dry: settings.dry });

    // ---------------------------------------------------------------
    // 2. Notion API helpers (JSON + multipart file upload)
    // ---------------------------------------------------------------
    let lastCall = 0;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const request = async (method, apiPath, body, multipart) => {
      const gap = lastCall + settings.requestGapMs - Date.now();
      if (gap > 0) await wait(gap);
      lastCall = Date.now();
      return new Promise((resolve, reject) => {
        let payload = null;
        const headers = { Authorization: `Bearer ${settings.token}`, 'Notion-Version': settings.notionVersion };
        if (multipart) {
          // multipart/form-data built by hand (no libraries): optional text fields + one file
          const boundary = `----rws${Date.now().toString(16)}`;
          const parts = [];
          Object.entries(multipart.fields || {}).forEach(([name, value]) => {
            parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
          });
          parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${multipart.filename}"\r\nContent-Type: ${multipart.contentType}\r\n\r\n`));
          parts.push(multipart.buffer);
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
            if (response.statusCode === 429) {
              log('Rate limited — retrying in 1s', apiPath);
              wait(1000).then(() => request(method, apiPath, body, multipart)).then(resolve, reject);
              return;
            }
            if (response.statusCode < 200 || response.statusCode >= 300) {
              const hint = response.statusCode === 401
                ? ' -> the token is wrong. Use the "Internal Integration Secret" from notion.so/my-integrations > your integration > Configuration (not an OAuth client secret).'
                : response.statusCode === 404 ? ' -> share the database with your integration (⋯ > Connections) and check databaseId.' : '';
              reject(new Error(`Notion ${method} ${apiPath.split('?')[0]} -> HTTP ${response.statusCode} ${text.slice(0, 220)}${hint}`));
              return;
            }
            try { resolve(text ? JSON.parse(text) : {}); } catch (error) { reject(error); }
          });
        });
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
      });
    };

    const contentTypes = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm' };

    // uploadFile(): local file -> Notion file_upload id (single part up to 20 MB, else multi-part)
    // MODIFIED (version 2.8): optional uploadName (keeps the name of a file you added in Notion)
    const uploadFile = async (filePath, uploadName) => {
      const buffer = fs.readFileSync(filePath);
      const filename = uploadName || path.basename(filePath);
      const contentType = contentTypes[path.extname(filename).toLowerCase()] || contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
      if (buffer.length <= settings.singleMaxBytes) {
        const created = await request('POST', 'file_uploads', { filename, content_type: contentType });
        await request('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer });
        return created.id;
      }
      const partCount = Math.ceil(buffer.length / settings.partBytes);
      log(`Large file (${(buffer.length / 1048576).toFixed(1)} MB) -> ${partCount} parts`, filename);
      const created = await request('POST', 'file_uploads', { mode: 'multi_part', number_of_parts: partCount, filename, content_type: contentType });
      for (let part = 1; part <= partCount; part += 1) {
        const chunk = buffer.subarray((part - 1) * settings.partBytes, part * settings.partBytes);
        await request('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer: chunk, fields: { part_number: String(part) } });
        log(`  part ${part}/${partCount} sent`);
      }
      await request('POST', `file_uploads/${created.id}/complete`, {});
      return created.id;
    };

    ///////////////////////// START downloadTo (NEW version 2.8) /////////////////////////
    // downloadTo(): a file stored in Notion (signed link) -> local file (follows redirects)
    const downloadTo = (url, target, hops) => new Promise((resolve, reject) => {
      https.get(url, (response) => {
        if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location && (hops || 0) < 5) {
          response.resume();
          downloadTo(new URL(response.headers.location, url).toString(), target, (hops || 0) + 1).then(resolve, reject);
          return;
        }
        if (response.statusCode !== 200) { response.resume(); reject(new Error(`download HTTP ${response.statusCode}`)); return; }
        const out = fs.createWriteStream(target);
        response.pipe(out);
        out.on('finish', () => out.close(() => resolve(target)));
        out.on('error', reject);
      }).on('error', reject);
    });
    ///////////////////////// END downloadTo (NEW version 2.8) /////////////////////////

    // ---------------------------------------------------------------
    // 3. Small readers (same rules as scripts/rwsNotion.js)
    // ---------------------------------------------------------------
    const norm = (text) => String(text || '').toLowerCase().replace(/\(\d+\)/g, '').replace(/[^a-z0-9]/g, '');
    const plain = (rich) => (rich || []).map((part) => part.plain_text || '').join('').trim();
    const titleKeyOf = (props) => Object.keys(props).find((name) => props[name].type === 'title');
    const textOf = (page, column) => {
      const prop = page.properties[column];
      if (!prop) return '';
      if (prop.type === 'title') return plain(prop.title);
      if (prop.type === 'rich_text') return plain(prop.rich_text);
      return '';
    };
    const filesOf = (page, column) => ((page.properties[column] || {}).files || []);

    // ---------------------------------------------------------------
    // 4. Run
    // ---------------------------------------------------------------
    const runAll = async () => {
      if (!settings.token || !settings.databaseId) throw new Error('Missing Notion token / databaseId (notion.config.json)');
      ///////////////////////// START preflight (NEW version 2.3.1) /////////////////////////
      // Check BOTH tokens before doing any work, so the console says exactly what to fix
      const figmaTokenFile = path.join(rootDir, '.figma-token');
      const hasFigmaToken = Boolean(process.env.FIGMA_TOKEN || (fs.existsSync(figmaTokenFile) && fs.readFileSync(figmaTokenFile, 'utf8').trim()));
      let notionOk = true;
      try {
        await request('GET', 'users/me');
      } catch (error) {
        notionOk = false;
        log('CHECK 1 — Notion token rejected', error.message);
      }
      log('Preflight', {
        notionToken: notionOk ? 'OK' : 'INVALID — paste the Internal Integration Secret into notion.config.json',
        figmaToken: hasFigmaToken ? 'found' : 'MISSING — create .figma-token (any file type, images AND videos, needs it)'
      });
      if (!notionOk) throw new Error('Fix the Notion token first (see CHECK 1 above)');
      ///////////////////////// END preflight (NEW version 2.3.1) /////////////////////////
      const data = JSON.parse(fs.readFileSync(path.join(settings.publicDir, 'data', 'projects.json'), 'utf8'));
      let works = (data.projects || []).filter((project) => !settings.only || project.id.includes(settings.only));
      log(`Works to process: ${works.length}`);

      // 4a. Local files — fetch the missing ones from Figma first
      const missing = works.some((project) => {
        const thumb = project.thumbnail && project.thumbnail.src;
        const video = project.video && project.video.src;
        return (thumb && !fs.existsSync(path.join(settings.publicDir, thumb))) || (video && !fs.existsSync(path.join(settings.publicDir, video)));
      });
      if (missing) {
        log('Some files are not on this computer yet -> fetching them from Figma (scripts/download-assets.js)');
        try {
          const RwsAssetDownloader = require('./download-assets.js');
          await RwsAssetDownloader.run({ overwrite: false, quiet: true, only: settings.only ? settings.only : '', publicDir: settings.publicDir });
        } catch (error) {
          log('Figma download step failed — continuing with the files that exist', error.message);
        }
      }

      // 4b. Database columns
      const database = await request('GET', `databases/${settings.databaseId}`);
      const props = database.properties || {};
      ///////////////////////// START media column (NEW version 2.8) /////////////////////////
      // version 2.8: you renamed "Video" to "Media" (it now also holds your thumbnails).
      // Use "Media" when it exists, else an old "Video" column; only when neither exists is a
      // "Media" column added. A "Video" column is NEVER re-created next to "Media".
      settings.columns.video = props.Media ? 'Media' : (props[settings.columns.video] ? settings.columns.video : 'Media');
      log('Motion files go into column', settings.columns.video);
      ///////////////////////// END media column (NEW version 2.8) /////////////////////////
      const needed = {};
      if (!props[settings.columns.card]) needed[settings.columns.card] = { files: {} };
      if (!props[settings.columns.video]) needed[settings.columns.video] = { files: {} };
      if (!props[settings.columns.siteId]) needed[settings.columns.siteId] = { rich_text: {} };
      if (Object.keys(needed).length) {
        log('Adding database columns', Object.keys(needed));
        if (!settings.dry) await request('PATCH', `databases/${settings.databaseId}`, { properties: needed });
      }
      const titleKey = titleKeyOf(props) || 'Projects';
      const hasText = props[settings.columns.text] && props[settings.columns.text].type === 'rich_text';

      // 4c. Pages
      const pages = [];
      let cursor;
      do {
        const result = await request('POST', `databases/${settings.databaseId}/query`, Object.assign({ page_size: 100 }, cursor ? { start_cursor: cursor } : {}));
        pages.push(...result.results);
        cursor = result.has_more ? result.next_cursor : null;
      } while (cursor);
      log(`Notion pages: ${pages.length}`);

      ///////////////////////// START brand rows (MODIFIED version 2.5) /////////////////////////
      // Figma annotation (details 322:53559): "all cards with the same brand has the same details
      // page" -> ONE Notion row per brand. Its Card / Video columns hold one file per card, named
      // after the card id (avis-web.png, avis-plp.png ...). Extra rows this integration created
      // in version 2.3 are only LISTED (version 2.5.1: never trashed).
      const me = await request('GET', 'users/me');
      const byBrand = {};
      (data.projects || []).forEach((project) => {
        const key = norm(project.brand);
        (byBrand[key] = byBrand[key] || []).push(project);
      });
      const siteIdsOf = (page) => textOf(page, settings.columns.siteId).split(',').map((id) => id.trim()).filter(Boolean);
      const madeByUs = (page) => page.created_by && page.created_by.id === me.id;
      const report = { created: [], linked: [], trashed: [], cards: [], videos: [], kept: [], keptFiles: [], noFile: [], failed: [] };   // keptFiles NEW (version 2.8)
      const brandKeys = Object.keys(byBrand).filter((key) => byBrand[key].some((project) => works.includes(project)));

      for (const key of brandKeys) {
        const cards = byBrand[key];
        const brand = cards[0].brand;
        try {
          // every page that belongs to this brand (title, or a Site ID of one of its cards)
          const candidates = pages.filter((page) => norm(textOf(page, titleKey)) === key
            || siteIdsOf(page).some((id) => cards.some((card) => card.id === id))
            || cards.some((card) => norm(textOf(page, titleKey)) === norm(card.subtitle)));
          // MODIFIED (version 2.5.1): the brand row = the OLDEST row (your original). NOTHING is ever
          // moved to the trash or deleted any more — other rows of the brand are only listed.
          // MODIFIED (version 2.5.2): an ORIGINAL row (scripts/notion-originals.json) always wins
          const originalIds = JSON.parse(fs.readFileSync(path.join(__dirname, 'notion-originals.json'), 'utf8')).rows;
          const isOriginal = (page) => Boolean(originalIds[String(page.id).replace(/-/g, '')]);
          const byAge = candidates.slice().sort((a, b) => (isOriginal(b) - isOriginal(a)) || String(a.created_time).localeCompare(String(b.created_time)));
          const owner = byAge[0] || null;
          byAge.slice(1).forEach((extra) => {
            log(`Other row for ${brand} left untouched: "${textOf(extra, titleKey)}" (${siteIdsOf(extra).join(', ') || 'no Site ID'}) — delete it by hand in Notion if you do not want it`);
            report.trashed.push(`${textOf(extra, titleKey)} ${siteIdsOf(extra).join(', ')}`);
          });

          // 2. the brand row (new only when Notion has none)
          let page = owner;
          const ids = cards.map((card) => card.id).join(', ');
          if (!page) {
            const properties = {};
            properties[titleKey] = { title: [{ text: { content: brand } }] };
            properties[settings.columns.siteId] = { rich_text: [{ text: { content: ids } }] };
            log(`New brand row "${brand}"`, ids);
            report.created.push(brand);
            if (settings.dry) continue;
            page = await request('POST', 'pages', { parent: { database_id: settings.databaseId }, properties });
          } else if (siteIdsOf(page).join(', ') !== ids) {
            log(`Brand row "${textOf(page, titleKey)}" -> Site ID ${ids}`);
            report.linked.push(`${textOf(page, titleKey)} -> ${ids}`);
            if (!settings.dry) await request('PATCH', `pages/${page.id}`, { properties: { [settings.columns.siteId]: { rich_text: [{ text: { content: ids } }] } } });
          }

          // 3. files: one per card, named <card id>.<ext>
          const patch = {};
          for (const column of [settings.columns.card, settings.columns.video]) {
            const isVideo = column === settings.columns.video;
            const existing = (page.properties && page.properties[column] && page.properties[column].files) || [];
            const wanted = cards.map((card) => {
              const src = isVideo ? card.video && card.video.src : card.thumbnail && card.thumbnail.src;
              if (!src) return null;
              const filePath = path.join(settings.publicDir, src);
              if (!fs.existsSync(filePath)) { report.noFile.push(src); return null; }
              return { card, filePath, name: `${card.id}${path.extname(filePath)}` };
            }).filter(Boolean);
            ///////////////////////// START keep your files (MODIFIED version 2.8) /////////////////////////
            // A Notion file is "the script's copy" of a card only when its name is <card id> AND it
            // is the same kind (video vs picture). So a thumbnail you added to Media as
            // "avis-web.png" never counts as the avis-web video, and is never replaced.
            const isMotionName = (name) => /\.(mp4|mov|webm|m4v)$/i.test(String(name || ''));
            const sameKind = (file, item) => isMotionName(file.name) === isMotionName(item.name);
            const isScriptCopy = (file) => wanted.some((item) => path.parse(file.name || '').name === item.card.id && sameKind(file, item));
            const missingInNotion = wanted.filter((item) => !existing.some((file) => path.parse(file.name || '').name === item.card.id && sameKind(file, item)));
            if (!missingInNotion.length && !settings.force) {
              if (wanted.length) report.kept.push(`${brand} ${column}`);
              continue;
            }
            // Without --force only the MISSING card files are sent; with --force every card file is re-sent
            const toSend = settings.force ? wanted : missingInNotion;
            const replacing = (file) => toSend.some((item) => path.parse(file.name || '').name === item.card.id && sameKind(file, item));
            // EVERY other file already in the column is kept (your thumbnails, links, anything you
            // added by hand). Notion only lets the API re-attach links or new uploads, so a file
            // stored in Notion is downloaded and uploaded again under its same name.
            const files = [];
            for (const file of existing) {
              if (replacing(file)) continue;
              if (file.type === 'external') {
                files.push({ type: 'external', name: file.name, external: { url: file.external.url } });
                continue;
              }
              const fileUrl = file.file && file.file.url;
              if (!fileUrl) continue;
              log(`Keeping your file "${file.name}" in "${column}" of ${brand}${isScriptCopy(file) ? '' : ' (added by you)'}`);
              if (settings.dry) continue;
              const tempPath = path.join(os.tmpdir(), `rws-keep-${Date.now()}-${path.basename(file.name || 'file').replace(/[^\w.-]/g, '_')}`);
              await downloadTo(fileUrl, tempPath);
              const keptId = await uploadFile(tempPath, file.name);
              fs.unlinkSync(tempPath);
              files.push({ type: 'file_upload', file_upload: { id: keptId }, name: file.name });
              report.keptFiles.push(`${brand}: ${file.name}`);
            }
            ///////////////////////// END keep your files (MODIFIED version 2.8) /////////////////////////
            for (const item of toSend) {
              log(`Uploading ${path.relative(settings.publicDir, item.filePath)} -> "${column}" of ${brand} as ${item.name}`);
              if (settings.dry) continue;
              const uploadId = await uploadFile(item.filePath);
              files.push({ type: 'file_upload', file_upload: { id: uploadId }, name: item.name });
              (isVideo ? report.videos : report.cards).push(item.card.id);
            }
            if (!settings.dry) patch[column] = { files: files };
          }
          if (Object.keys(patch).length && !settings.dry) await request('PATCH', `pages/${page.id}`, { properties: patch });
        } catch (error) {
          report.failed.push(brand);
          log(`FAILED ${brand}`, error.message);
          if (/HTTP 401/.test(error.message)) break;
        }
      }
      ///////////////////////// END brand rows (MODIFIED version 2.5) /////////////////////////

      log('Finished', {
        newBrandRows: report.created.length, siteIdsUpdated: report.linked.length, otherRowsLeftAlone: report.trashed.length,
        cardsUploaded: report.cards.length, videosUploaded: report.videos.length,
        alreadyInNotion: report.kept.length, yourFilesKept: report.keptFiles.length, missingLocally: report.noFile, failed: report.failed
      });
      if (report.cards.length || report.videos.length) log('Done — open http://localhost:3000/api/notion/refresh (or restart npm start) to pull them into the site.');
      return report;
    };

    return runAll().catch((error) => {
      log('Stopped', error.message);
      process.exitCode = 1;
    });
  }
};

module.exports = RwsNotionAssets;
if (require.main === module) RwsNotionAssets.run();
///////////////////////// END scripts/notion-assets.js (NEW FILE — version 2.3) /////////////////////////
