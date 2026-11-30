///////////////////////// START scripts/notion-cards.js (NEW FILE — version 2.19) /////////////////////////
// MODIFIED (version 2.23, Figma 448:339584): the template is now "<Brand> Works" — Name · Status (Published /
//   Drafts) · Summary (card subtext) · Aspect Ratio · Description · Media; older Cards databases are
//   renamed to it in place (nothing deleted)
// MODIFIED (version 2.22): --merge [--confirm] folds the "<brand>-thumbnail" duplicate rows into their real card
// MODIFIED (version 2.21): TEMPLATE first, then pages from it — the script defines ONE card template
//   (Card · Image · Aspect Ratio · Description · Video · Publish · Site ID · Order), makes a "Cards"
//   database from it INSIDE each brand row (no extra page to share), then creates one card page per
//   picture in that brand's Card / Media columns and fills it in. Old shared database: --single
// NEW FILE (version 2.19): scripts/notion-cards.js
// Purpose : Sets up the Notion "Cards" database — ONE row per card on the site, so editing a card is:
//             open the card row in Notion -> its property table:
//               Card          (title)    the card subtext, e.g. "Dreamforce 2025"
//               Brand         (relation) the brand row in your Book database = the Details page
//               Image         (files)    the card picture (drop a new one to change it)
//               Video         (files)    optional video (plays on the card)
//               Aspect Ratio  (select)   3x2 · 2x3 · 1x1 · 5x3 · 3x5
//               Description   (text)     image description, bottom-left of the Details page hero
//               Site ID       (text)     the card it edits (leave EMPTY on a new row = a NEW card)
//               Order         (number)   order of new cards
//               Publish       (select)   Published / Hidden
//           What it does (never deletes or trashes anything):
//             1. Creates the "Cards" database next to your Book database (same parent page) and
//                links it to Book (a "Cards" column appears on every brand row), unless
//                notion.config.json already has "cardsDatabaseId"
//             2. Saves "cardsDatabaseId" in notion.config.json (server.js reads it on every sync)
//             3. MODIFIED (version 2.20): ONE card row per PICTURE in each brand row's Card / Media
//                column (linked to that brand), picture + same-name video copied in (skip with
//                --no-images). Rows whose Site ID already exists are left alone.
// Run     : npm run notion:cards                    (create + fill)
//           npm run notion:cards -- --dry           (show what would happen, change nothing)
//           npm run notion:cards -- --parent=<page id>  (create the database under this page — use
//                                                    when the Book database's parent page is not
//                                                    shared with the integration)
//           npm run notion:cards -- --no-images     (rows without pictures)
// Usage   : RwsNotionCards.run();

const https = require('https');   // Node built-in: HTTPS requests
const fs = require('fs');         // Node built-in: file system
const path = require('path');     // Node built-in: path helpers

// RwsNotionCards -> modular object with ONE function: run(config)
const RwsNotionCards = {
  run(config) {
    // log(): "[notion-cards.js:<line>] message"
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[notion-cards.js:${lineNumber}] ${message}`);
      else console.log(`[notion-cards.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings
    // ---------------------------------------------------------------
    const rootDir = path.join(__dirname, '..');
    const configFile = path.join(rootDir, 'notion.config.json');
    const fileConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
    const parentArg = process.argv.find((arg) => arg.startsWith('--parent='));
    const settings = Object.assign({
      token: process.env.NOTION_TOKEN || fileConfig.token || '',
      databaseId: process.env.NOTION_DATABASE_ID || fileConfig.databaseId || '',
      cardsDatabaseId: process.env.NOTION_CARDS_DATABASE_ID || fileConfig.cardsDatabaseId || '',
      parentPageId: parentArg ? parentArg.slice('--parent='.length) : '',
      dry: process.argv.includes('--dry'),
      single: process.argv.includes('--single'),   // NEW (version 2.21): one shared Cards database (needs a parent page)
      merge: process.argv.includes('--merge'),     // NEW (version 2.22): fold "<brand>-thumbnail" duplicates into their real card
      confirm: process.argv.includes('--confirm'), // NEW (version 2.22): --merge only changes Notion with --confirm
      images: !process.argv.includes('--no-images'),
      publicDir: path.join(rootDir, 'public'),
      notionVersion: '2022-06-28',
      requestGapMs: 340,
      ratios: ['3x2', '2x3', '1x1', '5x3', '3x5'],
      // site card shape -> Aspect Ratio option (Figma img-thumbnail: 540x405 · 405x540 · 450 · 625x375 · 375x625)
      layoutRatio: { landscape: '3x2', portrait: '2x3', square: '1x1', wide: '5x3', hero: '5x3', tall: '3x5' }
    }, config || {});
    log('Starting', { book: settings.databaseId ? `${settings.databaseId.slice(0, 6)}…` : '(missing)', cards: settings.cardsDatabaseId || '(will be created)', dry: settings.dry, images: settings.images });

    // ---------------------------------------------------------------
    // 2. Notion requests (JSON + one-part file upload)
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
          const boundary = `----rwscards${Date.now().toString(16)}`;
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
            if (response.statusCode === 429) {
              wait(1000).then(() => request(method, apiPath, body, upload)).then(resolve, reject);
              return;
            }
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
    const contentTypes = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
    // UNUSED since version 2.20 (pictures are now copied from the brand rows by reupload() below) — kept
    const uploadPicture = async (filePath) => {
      const buffer = fs.readFileSync(filePath);
      if (buffer.length > 20 * 1024 * 1024) throw new Error('picture over 20 MB — add it by hand in Notion');
      const filename = path.basename(filePath);
      const contentType = contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
      const created = await request('POST', 'file_uploads', { filename, content_type: contentType });
      await request('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer });
      return created.id;
    };

    // ---------------------------------------------------------------
    // 3. Small readers
    // ---------------------------------------------------------------
    const norm = (text) => String(text || '').toLowerCase().replace(/\(\d+\)/g, '').replace(/[^a-z0-9]/g, '');
    const plain = (rich) => (rich || []).map((part) => part.plain_text || '').join('').trim();
    const textOf = (page, column) => {
      const prop = (page.properties || {})[column];
      if (!prop) return '';
      if (prop.type === 'title') return plain(prop.title);
      if (prop.type === 'rich_text') return plain(prop.rich_text);
      return '';
    };
    const titleKeyOf = (props) => Object.keys(props).find((name) => props[name].type === 'title');
    const text = (value) => ({ rich_text: [{ text: { content: String(value || '') } }] });

    // ---------------------------------------------------------------
    // 4. Run
    // ---------------------------------------------------------------
    const runAll = async () => {
      if (!settings.token || !settings.databaseId) throw new Error('Missing Notion token / databaseId (notion.config.json)');

      ///////////////////////// START card template (NEW version 2.21) /////////////////////////
      // The TEMPLATE every brand's "Cards" database is made from (one schema, used for every brand):
      // opening a card = its property table: Image · Aspect Ratio · Card (subtext) · Description
      ///////////////////////// START works template (MODIFIED version 2.23) /////////////////////////
      // Figma 448:339584 "Avis Works": Name · Status · Summary · Aspect Ratio · Description · Media
      const cardTemplate = {
        title: 'Works',                                                                 // shown as "<Brand> Works"
        properties: {
          Name: { title: {} },                                                          // your label ("Avis Homepage")
          Status: { select: { options: [{ name: 'Published', color: 'green' }, { name: 'Drafts', color: 'gray' }] } },   // Published = on the site
          Summary: { rich_text: {} },                                                   // the card subtext ("Luxury Car Rental")
          'Aspect Ratio': { select: { options: settings.ratios.map((name) => ({ name })) } },   // 3x2 · 2x3 · 1x1 · 5x3 · 3x5
          Description: { rich_text: {} },                                               // bottom-left of the Details hero
          Media: { files: {} },                                                         // the picture (+ a video)
          'Site ID': { rich_text: {} },                                                 // filled by this script
          Order: { number: {} }
        },
        defaults: { Status: { select: { name: 'Published' } } }
      };
      // migrateDb(): a "Cards" database made by version 2.21-2.22 -> the Works layout (renames only,
      // nothing deleted): Card -> Name, Image -> Media, Publish -> Status (+ Drafts), + Summary
      const migrateDb = async (dbId, brandTitle) => {
        const db = await request('GET', `databases/${dbId}`);
        const props = db.properties || {};
        if (!props.Card && !props.Image && !props.Publish && props.Summary) return false;
        const patch = {};
        if (props.Card && props.Card.type === 'title') patch.Card = { name: 'Name' };
        if (props.Image) patch.Image = { name: 'Media' };
        if (props.Publish) patch.Publish = { name: 'Status', select: { options: (props.Publish.select.options || []).map((option) => ({ name: option.name })).concat([{ name: 'Drafts', color: 'gray' }]) } };
        if (!props.Summary) patch.Summary = { rich_text: {} };
        log(`  ${brandTitle}: updating its database to the Works layout`, Object.keys(patch));
        if (settings.dry) return true;
        await request('PATCH', `databases/${dbId}`, { title: [{ type: 'text', text: { content: `${brandTitle} ${cardTemplate.title}` } }], properties: patch });
        for (const row of await queryAll(dbId)) {
          const titleProp = Object.keys(row.properties).find((name) => row.properties[name].type === 'title');
          const label = titleProp ? plain(row.properties[titleProp].title) : '';
          const status = ((row.properties.Status || {}).select || {}).name || '';
          const rowPatch = {};
          if (label && !plain(((row.properties.Summary || {}).rich_text) || [])) rowPatch.Summary = text(label);
          if (/hidden/i.test(status)) rowPatch.Status = { select: { name: 'Drafts' } };
          if (Object.keys(rowPatch).length) await request('PATCH', `pages/${row.id}`, { properties: rowPatch });
        }
        return true;
      };
      ///////////////////////// END works template (MODIFIED version 2.23) /////////////////////////
      log('Card template', { database: cardTemplate.title, columns: Object.keys(cardTemplate.properties), mode: settings.single ? 'one shared Cards database (--single)' : 'a Cards database INSIDE each brand row' });
      // brandCardsDb(): the "Cards" database inside a brand row page — made from the template when missing
      const brandCardsDb = async (bookRow, brandTitle) => {
        let cursor;
        do {
          const result = await request('GET', `blocks/${bookRow.id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
          const found = result.results.find((block) => block.type === 'child_database' && /^cards$|works$/i.test((block.child_database && block.child_database.title) || ''));   // MODIFIED (version 2.23): + "<Brand> Works"
          if (found) {
            await migrateDb(found.id, brandTitle);   // NEW (version 2.23)
            return { id: found.id, created: false };
          }
          cursor = result.has_more ? result.next_cursor : null;
        } while (cursor);
        log(`  ${brandTitle}: creating its Works database from the template`);
        if (settings.dry) return { id: null, created: true };
        const created = await request('POST', 'databases', {
          parent: { type: 'page_id', page_id: bookRow.id },
          title: [{ type: 'text', text: { content: `${brandTitle} ${cardTemplate.title}` } }],   // MODIFIED (version 2.23): "<Brand> Works"
          is_inline: true,
          properties: cardTemplate.properties
        });
        return { id: created.id, created: true };
      };
      ///////////////////////// END card template (NEW version 2.21) /////////////////////////

      // 4a. The Cards database (create once)
      // MODIFIED (version 2.21): only with --single (one shared database). Default = one Cards
      // database INSIDE each brand row (the brand rows are pages this integration can always use)
      if (settings.single && !settings.cardsDatabaseId) {
        const book = await request('GET', `databases/${settings.databaseId}`);
        ///////////////////////// START find parent page (MODIFIED version 2.19.1) /////////////////////////
        // The Book database can sit right in a page (page_id), INSIDE a block of a page (an inline
        // database: block_id -> walk up to its page), or at the workspace top level (no page)
        let parentPageId = settings.parentPageId;
        let parent = book.parent || {};
        log('Book database parent', { type: parent.type || '(none)' });
        for (let hops = 0; !parentPageId && hops < 5; hops += 1) {
          if (parent.type === 'page_id') { parentPageId = parent.page_id; break; }
          if (parent.type !== 'block_id') break;
          try {
            const block = await request('GET', `blocks/${parent.block_id}`);
            parent = block.parent || {};
            log('  inside a block -> its parent', { type: parent.type || '(none)' });
          } catch (error) {
            log('  could not read the parent block', error.message.slice(0, 160));
            break;
          }
        }
        if (!parentPageId) {
          throw new Error(`The Book database's parent (${parent.type || 'unknown'}) is not a page this integration can use. In Notion: open (or create) a page, ⋯ > Connections > add your integration, copy the page link, then run: npm run notion:cards -- --parent=<the 32-character id at the end of the link>`);
        }
        // a pasted link ("notion.so/Name-<id>?v=...") or a dashed id works too: keep the last 32-hex id
        const idMatch = String(parentPageId).split('?')[0].replace(/-/g, '').match(/([0-9a-f]{32})$/i);
        if (idMatch) parentPageId = idMatch[1];
        ///////////////////////// END find parent page (MODIFIED version 2.19.1) /////////////////////////
        const properties = {
          Card: { title: {} },
          Brand: { relation: { database_id: settings.databaseId, type: 'dual_property', dual_property: {} } },   // brand rows get a linked "Cards" column
          Image: { files: {} },
          Video: { files: {} },
          'Aspect Ratio': { select: { options: settings.ratios.map((name) => ({ name })) } },
          Description: { rich_text: {} },
          'Site ID': { rich_text: {} },
          Order: { number: {} },
          Publish: { select: { options: [{ name: 'Published', color: 'green' }, { name: 'Hidden', color: 'gray' }] } }
        };
        log('Creating the Cards database', { parent: parentPageId, columns: Object.keys(properties) });
        if (settings.dry) {
          log('Dry run: the database is not created, so no rows can be listed either.');
          return;
        }
        const created = await request('POST', 'databases', {
          parent: { type: 'page_id', page_id: parentPageId },
          title: [{ type: 'text', text: { content: 'Cards' } }],
          is_inline: false,
          properties: properties
        });
        settings.cardsDatabaseId = created.id;
        const saved = Object.assign({}, fileConfig, { cardsDatabaseId: created.id });
        fs.writeFileSync(configFile, JSON.stringify(saved, null, 2));
        log('Cards database created + saved in notion.config.json', { cardsDatabaseId: created.id, url: created.url });
      }

      ///////////////////////// START one card per file (MODIFIED version 2.20) /////////////////////////
      // 4b. Brand rows + existing card rows
      // MODIFIED (version 2.20): the cards come from the FILES on each brand row — every picture in
      // the brand's "Card" / "Media" column becomes its OWN card row (2 pictures = 2 cards), linked
      // to that brand. A video with the same file name goes in the same card's Video column.
      const bookRows = await queryAll(settings.databaseId);
      const bookTitleKey = bookRows[0] ? titleKeyOf(bookRows[0].properties) : 'Projects';
      const cardRows = settings.single ? await queryAll(settings.cardsDatabaseId) : [];   // MODIFIED (version 2.21)
      const haveIds = new Set(cardRows.map((row) => textOf(row, 'Site ID')).filter(Boolean));
      const cache = path.join(settings.publicDir, 'data', 'notion-cache.json');
      const site = JSON.parse(fs.readFileSync(fs.existsSync(cache) ? cache : path.join(settings.publicDir, 'data', 'projects.json'), 'utf8'));
      log(`Book rows: ${bookRows.length} · card rows already there: ${cardRows.length} · site cards: ${(site.projects || []).length}`);
      const filesOf = (row, names) => names.reduce((all, name) => all.concat(((row.properties[name] || {}).files) || []), []);
      const fileUrl = (file) => (file.type === 'external' ? file.external.url : file.file && file.file.url);
      const isVideo = (name) => /\.(mp4|mov|webm|m4v)$/i.test(name || '');
      const slugOf = (value) => String(value || '').toLowerCase().replace(/\(\d+\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      // download(): a file stored in Notion (signed link) -> Buffer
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
      // reupload(): Notion file -> new file_upload id (Notion only lets the API attach new uploads)
      const reupload = async (file) => {
        const buffer = await download(fileUrl(file));
        if (buffer.length > 20 * 1024 * 1024) throw new Error(`${file.name} is over 20 MB — add it to the card by hand`);
        const filename = file.name || 'file';
        const ext = path.extname(filename).toLowerCase();
        const contentType = contentTypes[ext] || ({ '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.m4v': 'video/mp4' })[ext] || 'application/octet-stream';
        const created = await request('POST', 'file_uploads', { filename, content_type: contentType });
        await request('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer });
        return created.id;
      };

      ///////////////////////// START merge duplicates (NEW version 2.22) /////////////////////////
      // npm run notion:cards -- --merge            -> lists the plan, changes nothing
      // npm run notion:cards -- --merge --confirm  -> applies it
      // A card row whose Site ID is NOT a card of the site (e.g. "ourrs-thumbnail") is the picture
      // you added for one of the brand's real cards. It is folded into that card:
      //   - the real card's row gets this picture (Image, + Video) — or, when the real card has no
      //     row yet, this row BECOMES the real card's row (Site ID / Card / Aspect Ratio set)
      //   - the duplicate row is set to Publish = Hidden and renamed "(merged) …" — nothing deleted
      // Which real card? the one whose id / title shares the most words with the file name
      // (nightmode -> Night Mode, wireless -> Reimagined: Wireless, pdp -> Product Display Flow),
      // otherwise the brand's first card that has not received a picture yet.
      if (settings.merge) {
        const baseData = JSON.parse(fs.readFileSync(path.join(settings.publicDir, 'data', 'projects.json'), 'utf8'));
        const realIds = new Set((baseData.projects || []).map((project) => project.id));
        const tokens = (value) => slugOf(value).split('-').filter((word) => word && !['thumbnail', 'thumb', 'card'].includes(word));
        const initials = (value) => tokens(value).map((word) => word[0]).join('');
        const score = (fileWords, card) => {
          const cardWords = tokens(`${card.id} ${card.subtitle || ''}`);
          let points = 0;
          fileWords.forEach((word) => {
            const common = (a, b) => { let n = 0; while (n < Math.min(a.length, b.length) && a[n] === b[n]) n += 1; return n; };
            if (cardWords.some((other) => other === word || (word.length >= 3 && other.length >= 3 && (other.indexOf(word) === 0 || word.indexOf(other) === 0)) || common(word, other) >= 6)) points += 2;   // personalized ~ personalizing
          });
          const fileInitials = fileWords.join('');
          const cardInitials = initials(card.subtitle || '');
          let prefix = 0;
          while (prefix < Math.min(fileInitials.length, cardInitials.length) && fileInitials[prefix] === cardInitials[prefix]) prefix += 1;
          if (prefix >= 2) points += 1;
          return points;
        };
        const plan = [];
        for (const bookRow of bookRows) {
          const brandTitle = textOf(bookRow, bookTitleKey);
          const brandSlug = slugOf(brandTitle);
          const listedIds = textOf(bookRow, 'Site ID').split(',').map((id) => id.trim()).filter(Boolean);
          const realCards = (baseData.projects || []).filter((project) => slugOf(project.brand) === brandSlug || listedIds.includes(project.id));
          if (!realCards.length) continue;
          let dbId = null;
          let cursor;
          do {
            const result = await request('GET', `blocks/${bookRow.id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
            const found = result.results.find((block) => block.type === 'child_database' && /^cards$|works$/i.test((block.child_database && block.child_database.title) || ''));   // version 2.23: + Works
            if (found) dbId = found.id;
            cursor = !dbId && result.has_more ? result.next_cursor : null;
          } while (cursor);
          if (!dbId) continue;
          const rows = await queryAll(dbId);
          const isHiddenRow = (row) => /hidden|draft/i.test(((row.properties.Publish || row.properties.Status || {}).select || {}).name || '');   // version 2.23: + Status / Drafts
          const realRows = rows.filter((row) => realIds.has(textOf(row, 'Site ID')));
          const extraRows = rows.filter((row) => !realIds.has(textOf(row, 'Site ID')) && !isHiddenRow(row));
          const given = new Set();
          const brandCompact = brandSlug.replace(/-/g, '');
          // pass 1: rows whose name shares words with a card (best match, an unused card wins a tie)
          // pass 2: the rest go to the brand's cards that have not received a picture yet, in order
          const scored = extraRows.map((row) => {
            const siteId = textOf(row, 'Site ID');
            const fileWords = tokens(siteId).filter((word) => !brandSlug.split('-').includes(word) && !(word.length >= 4 && (brandCompact.indexOf(word) === 0 || word.indexOf(brandCompact) === 0)));
            const ranked = realCards.map((card, index) => ({ card, index, points: score(fileWords, card) }));
            return { row, siteId, ranked, best: Math.max(0, ...ranked.map((item) => item.points)) };
          });
          const assign = (item, target) => {
            if (target) given.add(target.id);
            plan.push({ brand: brandTitle, row: item.row, siteId: item.siteId, target: target || null, targetRow: target ? realRows.find((one) => textOf(one, 'Site ID') === target.id) || null : null });
          };
          scored.filter((item) => item.best > 0).sort((a, b) => b.best - a.best).forEach((item) => {
            const pick = item.ranked.filter((one) => one.points === item.best).sort((a, b) => (given.has(a.card.id) - given.has(b.card.id)) || a.index - b.index)[0];
            assign(item, pick.card);
          });
          scored.filter((item) => item.best === 0).forEach((item) => assign(item, realCards.find((card) => !given.has(card.id)) || null));
        }
        plan.forEach((item) => log(item.target
          ? `MERGE ${item.brand}: "${item.siteId}" -> ${item.target.id} "${item.target.subtitle}"${item.targetRow ? ' (picture goes into its row)' : ' (this row becomes its row)'}`
          : `KEEP  ${item.brand}: "${item.siteId}" stays a new card (every real card already has a picture)`));
        if (!settings.confirm) {
          log(`Merge plan: ${plan.filter((item) => item.target).length} duplicates. Nothing changed. If the list is right run: npm run notion:cards -- --merge --confirm`);
          return { plan: plan.length };
        }
        let merged = 0;
        for (const item of plan) {
          if (!item.target) continue;
          try {
            const images = ((item.row.properties.Image || item.row.properties.Media || {}).files) || [];   // version 2.23: + Media
            const videos = ((item.row.properties.Video || {}).files) || [];
            if (item.targetRow) {
              const patch = {};
              if (images.length) patch[item.row.properties.Media ? 'Media' : 'Image'] = { files: [{ type: 'file_upload', file_upload: { id: await reupload(images[0]) }, name: images[0].name }] };
              if (videos.length) patch.Video = { files: [{ type: 'file_upload', file_upload: { id: await reupload(videos[0]) }, name: videos[0].name }] };
              if (Object.keys(patch).length) await request('PATCH', `pages/${item.targetRow.id}`, { properties: patch });
              await request('PATCH', `pages/${item.row.id}`, { properties: {
                [item.row.properties.Status ? 'Status' : 'Publish']: { select: { name: item.row.properties.Status ? 'Drafts' : 'Hidden' } },   // version 2.23: Works layout aware
                [item.row.properties.Name ? 'Name' : 'Card']: { title: [{ text: { content: `(merged) ${textOf(item.row, item.row.properties.Name ? 'Name' : 'Card')}` } }] }
              } });
            } else {
              const patch = { 'Site ID': text(item.target.id), [item.row.properties.Summary ? 'Summary' : 'Card']: item.row.properties.Summary ? text(item.target.subtitle || item.target.brand) : { title: [{ text: { content: item.target.subtitle || item.target.brand } }] } };   // version 2.23
              const ratio = settings.layoutRatio[item.target.layout];
              if (ratio) patch['Aspect Ratio'] = { select: { name: ratio } };
              await request('PATCH', `pages/${item.row.id}`, { properties: patch });
            }
            merged += 1;
            log(`Merged ${item.siteId} -> ${item.target.id}`);
          } catch (error) {
            log(`FAILED merging ${item.siteId}`, error.message.slice(0, 200));
          }
        }
        log('Merge done', { merged: merged, keptAsNewCards: plan.filter((item) => !item.target).length });
        return { merged: merged };
      }
      ///////////////////////// END merge duplicates (NEW version 2.22) /////////////////////////

      // 4c. One card row per picture (per video when it has no picture)
      const report = { added: [], kept: 0, failed: [] };
      let order = cardRows.length;
      for (const bookRow of bookRows) {
        const brandTitle = textOf(bookRow, bookTitleKey);
        const brandSlug = slugOf(brandTitle);
        const siteCards = (site.projects || []).filter((project) => slugOf(project.brand) === brandSlug || textOf(bookRow, 'Site ID').split(',').map((id) => id.trim()).includes(project.id));
        const files = filesOf(bookRow, ['Card', 'Media', 'Video']);
        const seen = new Set();
        ///////////////////////// START brand database (NEW version 2.21) /////////////////////////
        let targetDb = settings.cardsDatabaseId;
        let haveHere = haveIds;
        if (!settings.single) {
          if (!files.length) { log(`${brandTitle}: no pictures — skipped`); continue; }
          const db = await brandCardsDb(bookRow, brandTitle);
          targetDb = db.id;
          haveHere = new Set(db.id && !db.created ? (await queryAll(db.id)).map((row) => textOf(row, 'Site ID')).filter(Boolean) : []);
        }
        ///////////////////////// END brand database (NEW version 2.21) /////////////////////////
        const groups = [];
        files.forEach((file) => {
          const base = slugOf(path.parse(file.name || '').name);
          if (!base) return;
          let group = groups.find((item) => item.base === base);
          if (!group) { group = { base: base }; groups.push(group); }
          if (isVideo(file.name)) { if (!group.video) group.video = file; }
          else if (!group.picture) group.picture = file;
        });
        for (const group of groups) {
          // which site card is this? (file named after the card id, else a new card id from the file)
          const match = siteCards.find((project) => slugOf(project.id) === group.base) || null;
          const cardId = match ? match.id : (group.base.indexOf(`${brandSlug}-`) === 0 ? group.base : `${brandSlug}-${group.base}`);
          if (haveHere.has(cardId) || seen.has(cardId)) { report.kept += 1; continue; }   // MODIFIED (version 2.21): per brand
          seen.add(cardId);
          const subtext = match ? (match.subtitle || match.brand) : group.base.replace(new RegExp(`^${brandSlug}-`), '').replace(/-?thumbnail$/, '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) || brandTitle;
          // MODIFIED (version 2.21): a new page made from the card template, filled with this picture's info
          const properties = Object.assign({}, cardTemplate.defaults, {
            Name: { title: [{ text: { content: `${brandTitle} ${subtext}` } }] },   // MODIFIED (version 2.23): Works layout
            Summary: text(subtext),
            'Site ID': text(cardId),
            Order: { number: (order += 1) }
          });
          if (settings.single) properties.Brand = { relation: [{ id: bookRow.id }] };   // shared database only
          const ratio = match ? settings.layoutRatio[match.layout] : '';
          if (ratio) properties['Aspect Ratio'] = { select: { name: ratio } };
          if (match && match.caption) properties.Description = text(match.caption);
          log(`Card row: ${brandTitle} / ${cardId} "${subtext}"${ratio ? ` ${ratio}` : ''}${group.picture ? ` · ${group.picture.name}` : ''}${group.video ? ` · ${group.video.name}` : ''}`);
          if (settings.dry) continue;
          try {
            if (settings.images && group.picture) properties.Media = { files: [{ type: 'file_upload', file_upload: { id: await reupload(group.picture) }, name: group.picture.name }] };
            if (settings.images && group.video) {
              try {
                // MODIFIED (version 2.23): the video goes into Media next to the picture
                properties.Media = { files: ((properties.Media || {}).files || []).concat([{ type: 'file_upload', file_upload: { id: await reupload(group.video) }, name: group.video.name }]) };
              } catch (error) {
                log(`  video not copied (${error.message.slice(0, 120)})`);
              }
            }
            await request('POST', 'pages', { parent: { database_id: targetDb }, properties: properties });   // MODIFIED (version 2.21): the brand's own Cards database
            report.added.push(cardId);
          } catch (error) {
            report.failed.push(`${cardId}: ${error.message.slice(0, 160)}`);
            log(`FAILED ${cardId}`, error.message);
            if (/HTTP 401/.test(error.message)) break;
          }
        }
      }
      log('Done', { cardRowsAdded: report.added.length, alreadyThere: report.kept, failed: report.failed });
      log('Open a brand row -> its "Cards" column lists one page per picture: click one to change Image, Aspect Ratio, Card (subtext), Description. New card: add a row in Cards (Card, Brand, Image) — Site ID empty. Then open http://localhost:3000/api/notion/refresh');
      ///////////////////////// END one card per file (MODIFIED version 2.20) /////////////////////////
      return report;
    };

    return runAll().catch((error) => {
      log('Stopped', error.message);
      process.exitCode = 1;
    });
  }
};

module.exports = RwsNotionCards;
if (require.main === module) RwsNotionCards.run();
///////////////////////// END scripts/notion-cards.js (NEW FILE — version 2.19) /////////////////////////
