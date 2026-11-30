///////////////////////// START scripts/notion-works.js (NEW FILE — version 2.24) /////////////////////////
// NEW FILE (version 2.24): scripts/notion-works.js
// Purpose : Adds the CARD PAGES to Notion, laid out as in Figma 448:339584:
//             Book row "Avis"  ->  page "Avis Works"  ->  heading "Card"  ->  database "Avis Works"
//               one row (= one card page) per card on the site:
//                 Name          "Avis Luxury Car Rental"   (your label)
//                 Status        Published / Drafts
//                 Summary       "Luxury Car Rental"        (the card subtext)
//                 Aspect Ratio  3x2 · 2x3 · 1x1 · 5x3 · 3x5 (from the card's current shape)
//                 Description   the image description (bottom-left of the Details hero)
//                 Media         the card picture + video   (uploaded from public/assets)
//                 Site ID       the card id (keeps Notion and the site linked — leave it)
//                 Order         position in the brand
//           Source = the REAL cards of the site (public/data/projects.json), so every card gets
//           exactly one page — no duplicates. Safe to run again: a card whose Site ID already has a
//           row is skipped. A brand that already has a "Cards" / "<Brand> Works" database (made by
//           npm run notion:cards) keeps it — it is brought to this layout and only missing cards are added.
//           Never deletes or trashes anything.
// Run     : npm run notion:works                     (every brand)
//           npm run notion:works -- --dry            (list what it would do, change nothing)
//           npm run notion:works -- --only=avis      (brands whose name contains "avis")
//           npm run notion:works -- --no-media       (pages without pictures / videos)
// Needs   : notion.config.json (token + databaseId). The integration needs Read + Insert + Update content.
// Usage   : RwsNotionWorks.run();

const https = require('https');   // Node built-in: HTTPS requests
const fs = require('fs');         // Node built-in: file system
const path = require('path');     // Node built-in: path helpers

// RwsNotionWorks -> modular object with ONE function: run(config)
const RwsNotionWorks = {
  run(config) {
    // log(): "[notion-works.js:<line>] message"
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[notion-works.js:${lineNumber}] ${message}`);
      else console.log(`[notion-works.js:${lineNumber}] ${message}`, data);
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
      only: onlyArg ? onlyArg.slice('--only='.length).toLowerCase() : '',
      dry: process.argv.includes('--dry'),
      media: !process.argv.includes('--no-media'),
      notionVersion: '2022-06-28',
      requestGapMs: 340,                 // Notion: ~3 requests per second
      singleMaxBytes: 20 * 1024 * 1024,  // bigger files go up in parts
      partBytes: 10 * 1024 * 1024,
      ratios: ['3x2', '2x3', '1x1', '5x3', '3x5'],
      // site card shape -> Aspect Ratio (Figma img-thumbnail 540x405 · 405x540 · 450 · 625x375 · 375x625)
      layoutRatio: { landscape: '3x2', portrait: '2x3', square: '1x1', wide: '5x3', hero: '5x3', tall: '3x5' }
    }, config || {});
    log('Starting', { book: settings.databaseId ? `${settings.databaseId.slice(0, 6)}…` : '(missing)', only: settings.only || '(all brands)', dry: settings.dry, media: settings.media });

    // ---------------------------------------------------------------
    // 2. Notion requests (JSON + file upload, single or multi part)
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
          // multipart/form-data built by hand (no libraries): optional text fields + one file
          const boundary = `----rwsworks${Date.now().toString(16)}`;
          const parts = [];
          Object.entries(upload.fields || {}).forEach(([name, value]) => {
            parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
          });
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
            if (response.statusCode === 429) {
              log('Rate limited — retrying in 1s', apiPath.split('?')[0]);
              wait(1000).then(() => request(method, apiPath, body, upload)).then(resolve, reject);
              return;
            }
            if (response.statusCode < 200 || response.statusCode >= 300) {
              const hint = response.statusCode === 401 ? ' -> check the token in notion.config.json'
                : response.statusCode === 404 ? ' -> share the Book database (and its pages) with your integration' : '';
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
    const contentTypes = {
      '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
      '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.m4v': 'video/mp4'
    };
    // uploadFile(): local file -> Notion file_upload id (single part up to 20 MB, else 10 MB parts)
    const uploadFile = async (filePath, uploadName) => {
      const buffer = fs.readFileSync(filePath);
      const filename = uploadName || path.basename(filePath);
      const contentType = contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
      if (buffer.length <= settings.singleMaxBytes) {
        const created = await request('POST', 'file_uploads', { filename, content_type: contentType });
        await request('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer });
        return created.id;
      }
      const partCount = Math.ceil(buffer.length / settings.partBytes);
      log(`  large file (${(buffer.length / 1048576).toFixed(1)} MB) -> ${partCount} parts`, filename);
      const created = await request('POST', 'file_uploads', { mode: 'multi_part', number_of_parts: partCount, filename, content_type: contentType });
      for (let part = 1; part <= partCount; part += 1) {
        const chunk = buffer.subarray((part - 1) * settings.partBytes, part * settings.partBytes);
        await request('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer: chunk, fields: { part_number: String(part) } });
      }
      await request('POST', `file_uploads/${created.id}/complete`, {});
      return created.id;
    };

    // ---------------------------------------------------------------
    // 3. Small helpers
    // ---------------------------------------------------------------
    const slug = (value) => String(value || '').toLowerCase().replace(/\(\d+\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const plain = (rich) => (rich || []).map((part) => part.plain_text || '').join('').trim();
    const textOf = (page, column) => {
      const prop = (page.properties || {})[column];
      if (!prop) return '';
      if (prop.type === 'title') return plain(prop.title);
      if (prop.type === 'rich_text') return plain(prop.rich_text);
      return '';
    };
    const titleOf = (page) => {
      const key = Object.keys(page.properties || {}).find((name) => page.properties[name].type === 'title');
      return key ? plain(page.properties[key].title) : '';
    };
    const text = (value) => ({ rich_text: [{ text: { content: String(value || '').slice(0, 1900) } }] });
    const isWorksDb = (block) => block.type === 'child_database' && /^cards$|works$/i.test((block.child_database && block.child_database.title) || '');

    // The card template (Figma 448:339584 "Avis Works")
    const worksProperties = {
      Name: { title: {} },
      Status: { select: { options: [{ name: 'Published', color: 'green' }, { name: 'Drafts', color: 'gray' }] } },
      Summary: { rich_text: {} },
      'Aspect Ratio': { select: { options: settings.ratios.map((name) => ({ name })) } },
      Description: { rich_text: {} },
      Media: { files: {} },
      'Site ID': { rich_text: {} },
      Order: { number: {} }
    };

    // ---------------------------------------------------------------
    // 4. Run
    // ---------------------------------------------------------------
    const runAll = async () => {
      if (!settings.token || !settings.databaseId) throw new Error('Missing Notion token / databaseId (notion.config.json)');
      await request('GET', 'users/me');   // token check first

      const data = JSON.parse(fs.readFileSync(path.join(settings.publicDir, 'data', 'projects.json'), 'utf8'));
      const cards = (data.projects || []).filter((project) => (project.kind || 'project') === 'project');
      const bookRows = await queryAll(settings.databaseId);
      log(`Book rows: ${bookRows.length} · site cards: ${cards.length}`);
      const report = { pagesMade: [], databasesMade: [], databasesUpdated: [], cardsAdded: [], cardsAlreadyThere: 0, noBrandRow: [], failed: [] };
      const claimed = new Set();

      for (const bookRow of bookRows) {
        const brandTitle = titleOf(bookRow);
        const brandName = brandTitle.replace(/\s*\(\d+\)\s*$/, '');
        if (settings.only && brandName.toLowerCase().indexOf(settings.only) === -1) continue;
        const listed = textOf(bookRow, 'Site ID').split(',').map((id) => id.trim()).filter(Boolean);
        const brandCards = cards.filter((card) => !claimed.has(card.id) && (listed.includes(card.id) || slug(card.brand) === slug(brandName)));
        if (!brandCards.length) continue;
        brandCards.forEach((card) => claimed.add(card.id));
        log(`${brandName}: ${brandCards.length} card(s)`, brandCards.map((card) => card.id));

        try {
          // 4a. Find the brand's Works database (in the row, or in its "<Brand> Works" page)
          let dbId = null;
          let worksPageId = null;
          const rowBlocks = await childrenOf(bookRow.id);
          const inRow = rowBlocks.find(isWorksDb);
          if (inRow) dbId = inRow.id;
          const worksPage = rowBlocks.find((block) => block.type === 'child_page' && /works$/i.test(block.child_page.title || ''));
          if (!dbId && worksPage) {
            worksPageId = worksPage.id;
            const inPage = (await childrenOf(worksPage.id)).find((block) => block.type === 'child_database');
            if (inPage) dbId = inPage.id;
          }

          // 4b. None yet -> "<Brand> Works" page + "Card" heading + the database (Figma layout)
          if (!dbId) {
            if (settings.dry) {
              log(`  would make page "${brandName} Works" + its database, then add ${brandCards.length} card page(s)`);
              continue;
            }
            if (!worksPageId) {
              const page = await request('POST', 'pages', {
                parent: { page_id: bookRow.id },
                properties: { title: { title: [{ text: { content: `${brandName} Works` } }] } },
                children: [{ object: 'block', type: 'heading_2', heading_2: { rich_text: [{ type: 'text', text: { content: 'Card' } }] } }]
              });
              worksPageId = page.id;
              report.pagesMade.push(`${brandName} Works`);
              log(`  page "${brandName} Works" made`);
            }
            const db = await request('POST', 'databases', {
              parent: { type: 'page_id', page_id: worksPageId },
              title: [{ type: 'text', text: { content: `${brandName} Works` } }],
              is_inline: true,
              properties: worksProperties
            });
            dbId = db.id;
            report.databasesMade.push(`${brandName} Works`);
            log(`  database "${brandName} Works" made`);
          } else {
            // 4c. An older "Cards" database -> the Works layout (renames only, nothing deleted)
            const db = await request('GET', `databases/${dbId}`);
            const props = db.properties || {};
            const patch = {};
            if (props.Card && props.Card.type === 'title') patch.Card = { name: 'Name' };
            if (props.Image && !props.Media) patch.Image = { name: 'Media' };
            if (props.Publish && !props.Status) patch.Publish = { name: 'Status', select: { options: (props.Publish.select.options || []).map((option) => ({ name: option.name })).concat([{ name: 'Drafts', color: 'gray' }]) } };
            Object.keys(worksProperties).forEach((name) => {
              const renamedFrom = { Name: 'Card', Media: 'Image', Status: 'Publish' }[name];
              if (!props[name] && !(renamedFrom && patch[renamedFrom]) && worksProperties[name].title === undefined) patch[name] = worksProperties[name];
            });
            if (Object.keys(patch).length) {
              log(`  database brought to the Works layout`, Object.keys(patch));
              if (!settings.dry) await request('PATCH', `databases/${dbId}`, { title: [{ type: 'text', text: { content: `${brandName} Works` } }], properties: patch });
              report.databasesUpdated.push(brandName);
            }
          }

          // 4d. One card page per site card that has no row yet
          const have = new Set(settings.dry && !dbId ? [] : (await queryAll(dbId)).map((row) => textOf(row, 'Site ID')).filter(Boolean));
          let order = 0;
          for (const card of brandCards) {
            order += 1;
            if (have.has(card.id)) { report.cardsAlreadyThere += 1; continue; }
            const summary = card.subtitle || card.brand;
            const properties = {
              Name: { title: [{ text: { content: `${brandName} ${summary}` } }] },
              Status: { select: { name: 'Published' } },
              Summary: text(summary),
              'Site ID': text(card.id),
              Order: { number: order }
            };
            const ratio = settings.layoutRatio[card.layout];
            if (ratio) properties['Aspect Ratio'] = { select: { name: ratio } };
            if (card.caption) properties.Description = text(card.caption);
            const files = [card.thumbnail && card.thumbnail.src, card.video && card.video.src]
              .filter(Boolean)
              .map((src) => path.join(settings.publicDir, src))
              .filter((file) => fs.existsSync(file));
            log(`  card page: ${card.id} "${summary}" ${ratio || ''} · ${files.length} file(s)`);
            if (settings.dry) continue;
            try {
              if (settings.media && files.length) {
                const uploads = [];
                for (const file of files) {
                  const name = `${card.id}${path.extname(file)}`;
                  uploads.push({ type: 'file_upload', file_upload: { id: await uploadFile(file, name) }, name: name });
                }
                properties.Media = { files: uploads };
              }
              await request('POST', 'pages', { parent: { database_id: dbId }, properties: properties });
              report.cardsAdded.push(card.id);
            } catch (error) {
              report.failed.push(`${card.id}: ${error.message.slice(0, 160)}`);
              log(`  FAILED ${card.id}`, error.message.slice(0, 200));
              if (/HTTP 401/.test(error.message)) throw error;
            }
          }
        } catch (error) {
          report.failed.push(`${brandName}: ${error.message.slice(0, 160)}`);
          log(`FAILED ${brandName}`, error.message.slice(0, 220));
          if (/HTTP 401/.test(error.message)) break;
        }
      }

      report.noBrandRow = cards.filter((card) => !claimed.has(card.id) && (!settings.only || card.brand.toLowerCase().indexOf(settings.only) !== -1)).map((card) => `${card.id} (${card.brand})`);
      log('Done', {
        worksPagesMade: report.pagesMade.length, databasesMade: report.databasesMade.length, databasesUpdated: report.databasesUpdated.length,
        cardPagesAdded: report.cardsAdded.length, alreadyThere: report.cardsAlreadyThere, cardsWithoutBrandRow: report.noBrandRow, failed: report.failed
      });
      if (!settings.dry) log('In Notion: Book -> brand row -> "<Brand> Works" -> click a card. Then open http://localhost:3000/api/notion/refresh');
      return report;
    };

    return runAll().catch((error) => {
      log('Stopped', error.message);
      process.exitCode = 1;
    });
  }
};

module.exports = RwsNotionWorks;
if (require.main === module) RwsNotionWorks.run();
///////////////////////// END scripts/notion-works.js (NEW FILE — version 2.24) /////////////////////////
