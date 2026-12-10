///////////////////////// START scripts/rwsNotion.js (NEW FILE — version 2.2) /////////////////////////
// MODIFIED (version 2.70): a Cards row with its own picture but no video drops the card's old built-in placeholder video (Notion owns the media)
// MODIFIED (version 2.57): Book "Brand" column (SVG logo) = that brand's logo everywhere (books + works), stored as a data: link
// MODIFIED (version 2.55): book pages order themselves top to bottom: Order, else the name's number, else the name, else when made
// MODIFIED (version 2.54): a Book row with no pages is left off the Books page (it showed as an empty first book)
// MODIFIED (version 2.42): data.media = the sized copies made by scripts/notion-variants.js
// MODIFIED (version 2.39): card Order column -> project.order (Work page order; no Order = shuffled)
// MODIFIED (version 2.38): Site ID optional — cards match by brand + work name; new card id = <brand>-<work name>
// MODIFIED (version 2.37): book pages read Media (any file type, video pages too), then old Video / Image columns;
//   any database in a brand row = its cards; Site IDs copied from another brand are ignored; _notion.cards
// MODIFIED (version 2.35): default Explore card colour (Color column), _notion.books
// MODIFIED (version 2.34): a book's pages database sits directly in its Book row (one level); Status + Publish both checked
// MODIFIED (version 2.33): Book database = the whole Books page (new rows = new books, no code change);
//   Work "Thumbnail" (files) column = the Explore File card picture on the Details page
// MODIFIED (version 2.29): remoteFiles option (Vercel: Notion file links, nothing written to disk)
// MODIFIED (version 2.25): the brand database is now called "Work" in Notion (same id, databaseId);
//   NEW bookDatabaseId ("Book" database, npm run notion:books) -> books[].steps + books[].prototype
// MODIFIED (version 2.5, Figma _assets "details" 322:53559 annotation: "all cards with the same
//   brand has the same details page. information defined in notion"):
//   - ONE Notion row per BRAND. Its content goes to EVERY card of that brand (Site ID lists them)
//   - Card titles stay the Figma names; Notion "Text" is the Explore file name
//   - Card / Video columns may hold several files: a file named after a card (its id or its
//     Figma name, e.g. "night-mode.mp4") goes to that card, the rest fill the brand's cards in order
//   - NEW "Figma" (url) column -> Explore section (file pill + brand logo, opens the file page)
//   - Pages that are duplicates (same brand, created by the integration) are ignored here;
//     npm run notion:assets moves them to the Notion trash
// NEW FILE (version 2.2): scripts/rwsNotion.js
// Purpose : Notion is the CMS. Reads your Notion "Book" database (one page per project) and
//           merges it into public/data/projects.json, so copy, tags, details, credits,
//           thumbnails, videos and gallery images can be added / edited / removed in Notion
//           without touching the source code.
//             - projects.json keeps the LAYOUT (Figma card sizes, order, agency stacks, books, info)
//             - Notion wins for CONTENT whenever a Notion field is filled in
//           Zero dependencies (Node built-ins only). Used two ways:
//             1. server.js calls RwsNotion.load() in the background and serves the result at
//                GET /api/projects (refreshes every few minutes, GET /api/notion/refresh = now)
//             2. CLI snapshot for static hosting:  npm run notion          -> public/data/notion-cache.json
//                                                  npm run notion -- --bake -> also overwrites projects.json
// Setup   : see README.md "Notion CMS". Needs NOTION_TOKEN + NOTION_DATABASE_ID (env or notion.config.json).
//
// Notion columns read (names are not case sensitive; every column is optional):
//   Projects (title)  -> matched to a work by brand name ("Taco Bell (1)" -> Taco Bell)
//   Site ID           -> comma list of work ids to update instead of matching by name
//   Text              -> card subtitle          Pitch       -> headline on the work page
//   Description       -> description            Expertise   -> tags (card chips + search)
//   Industry          -> industry chips         Clients     -> clients (brand stays first)
//   Role / Contribution / Delivery / Outcome    -> Details rows
//   NEW (version 2.19) — "Cards" database (npm run notion:cards): one row per card with Image,
//     Aspect Ratio (3x2 / 2x3 / 1x1 / 5x3 / 3x5), card subtext and image Description
//   NEW (version 2.17) — Notion is the CMS for cards too:
//   - every Media file NOT named after an existing card = a NEW work card for that brand (same
//     Details page). Picture + video with the same file name = one card. Shape from the picture.
//     To REPLACE a card's picture instead, name the file after the card id (avis-web.png).
//   - a NEW row (brand not on the site) = new cards from its Media, added unless Publish is
//     Hidden / Archived / Draft. Optional columns: "Logo" (files) -> brand logo, "Sector" -> chips
//   Year (date)       -> NEW (version 2.10): project.year ("2022") + yearDate — Info year sections,
//                        Info year chips and the card order on Info / Brands (newest first)
//   Tools (+ Skills)  -> Tools chips            Credits     -> "Name/Company/Role, Name/Company/Role"
//   Type              -> badge + book type      Agency      -> agency stack on Clients
//   Size              -> tall | wide | portrait | landscape | square (new works)
//   Publish           -> "Hidden" / "Archived" removes the work; a page that matches no work
//                        is ADDED to the Work grid only when Publish = "Published"
//   Media (files)     -> MODIFIED (version 2.8, was "Video"): card thumbnails (pictures) AND
//                        card motion (.mp4 / .mov / .webm / .gif), sorted by file type
//   Card / Thumbnail / Cover (files) or a child page named "Card" -> card picture (only when
//                        Media has no pictures)
//   Video (files)     -> hover video (old name)  Page body images (+ child page "Project")
//                                                  -> work page gallery, image caption = caption box
// Usage   : const data = await RwsNotion.load({ token, databaseId, base, publicDir });

const https = require('https');   // Node built-in: HTTPS requests
const fs = require('fs');         // Node built-in: file system
const path = require('path');     // Node built-in: path helpers
const crypto = require('crypto'); // Node built-in: stable file names for downloaded Notion files

// RwsNotion -> modular object with ONE function: load(config)
const RwsNotion = {
  load(config) {
    // ---------------------------------------------------------------
    // log(): "[rwsNotion.js:<line>] message"
    // ---------------------------------------------------------------
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[rwsNotion.js:${lineNumber}] ${message}`);
      else console.log(`[rwsNotion.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings
    // ---------------------------------------------------------------
    const rootDir = path.join(__dirname, '..');
    const settings = Object.assign({
      token: process.env.NOTION_TOKEN || '',
      databaseId: process.env.NOTION_DATABASE_ID || '',
      cardsDatabaseId: process.env.NOTION_CARDS_DATABASE_ID || '',   // NEW (version 2.19): "Cards" database (npm run notion:cards)
      bookDatabaseId: process.env.NOTION_BOOK_DATABASE_ID || '',     // NEW (version 2.25): "Book" database (npm run notion:books)
      remoteFiles: false,                       // NEW (version 2.29): true = keep Notion file links (no downloads; api/projects.js on Vercel)
      publicDir: path.join(rootDir, 'public'),
      assetsPath: 'assets/notion',              // downloaded Notion files land in public/assets/notion
      base: null,                               // projects.json object (layout); read from disk when null
      notionVersion: '2022-06-28',
      requestGapMs: 340,                        // Notion allows ~3 requests per second
      hiddenValues: ['hidden', 'archived', 'archive', 'remove', 'removed', 'unpublished'],
      addValues: ['published', 'live', 'public'],
      ///////////////////////// START cms settings (NEW version 2.17) /////////////////////////
      addUnlessHidden: true,                    // NEW (version 2.17): a NEW Notion row becomes a work even with Publish empty
      draftValues: ['draft', 'drafts', 'wip', 'notready'],//   ...except these (and hiddenValues) — version 2.23: + 'Drafts' (Figma Works Status)
      newCardsFromMedia: true,                  // NEW (version 2.17): every Media file not named after an existing card = a NEW card
      ///////////////////////// END cms settings (NEW version 2.17) /////////////////////////
      api: null                                 // tests / offline import: { query(), children(id), download(url, file) }
    }, config || {});
    const base = settings.base || JSON.parse(fs.readFileSync(path.join(settings.publicDir, 'data', 'projects.json'), 'utf8'));
    const data = JSON.parse(JSON.stringify(base));   // never change the caller's object
    log('Notion sync starting', { databaseId: settings.databaseId ? `${settings.databaseId.slice(0, 6)}…` : '(missing)', token: settings.token ? '(set)' : '(missing)', offline: Boolean(settings.api) });

    // ---------------------------------------------------------------
    // 2. Notion API (rate limited, sequential)
    // ---------------------------------------------------------------
    let lastCall = 0;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const notion = async (method, apiPath, body) => {
      const gap = lastCall + settings.requestGapMs - Date.now();
      if (gap > 0) await wait(gap);
      lastCall = Date.now();
      return new Promise((resolve, reject) => {
        const payload = body ? JSON.stringify(body) : null;
        const request = https.request(`https://api.notion.com/v1/${apiPath}`, {
          method: method,
          headers: Object.assign({
            Authorization: `Bearer ${settings.token}`,
            'Notion-Version': settings.notionVersion,
            'Content-Type': 'application/json'
          }, payload ? { 'Content-Length': Buffer.byteLength(payload) } : {})
        }, (response) => {
          let text = '';
          response.setEncoding('utf8');
          response.on('data', (chunk) => { text += chunk; });
          response.on('end', () => {
            if (response.statusCode === 429) {
              log('Notion rate limit hit — retrying in 1s', apiPath);
              wait(1000).then(() => notion(method, apiPath, body)).then(resolve, reject);
              return;
            }
            if (response.statusCode !== 200) return reject(new Error(`Notion ${apiPath.split('?')[0]} -> HTTP ${response.statusCode} ${text.slice(0, 200)}`));
            try { resolve(JSON.parse(text)); } catch (error) { reject(error); }
          });
        });
        request.on('error', reject);
        if (payload) request.write(payload);
        request.end();
      });
    };
    const api = settings.api || {
      ///////////////////////// START query any database (NEW version 2.19) /////////////////////////
      queryDb: async (databaseId) => {
        const rows = [];
        let cursor;
        do {
          const result = await notion('POST', `databases/${databaseId}/query`, Object.assign({ page_size: 100 }, cursor ? { start_cursor: cursor } : {}));
          rows.push(...result.results);
          cursor = result.has_more ? result.next_cursor : null;
        } while (cursor);
        return rows;
      },
      ///////////////////////// END query any database (NEW version 2.19) /////////////////////////
      query: async () => {
        const pages = [];
        let cursor;
        do {
          const result = await notion('POST', `databases/${settings.databaseId}/query`, Object.assign({ page_size: 100 }, cursor ? { start_cursor: cursor } : {}));
          pages.push(...result.results);
          cursor = result.has_more ? result.next_cursor : null;
        } while (cursor);
        return pages;
      },
      children: async (blockId) => {
        const blocks = [];
        let cursor;
        do {
          const result = await notion('GET', `blocks/${blockId}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
          blocks.push(...result.results);
          cursor = result.has_more ? result.next_cursor : null;
        } while (cursor);
        return blocks;
      },
      download: (url, file) => new Promise((resolve, reject) => {
        const get = (link, hops) => https.get(link, (response) => {
          if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location && hops > 0) {
            response.resume();
            get(new URL(response.headers.location, link).toString(), hops - 1);
            return;
          }
          if (response.statusCode !== 200) { response.resume(); reject(new Error(`HTTP ${response.statusCode}`)); return; }
          fs.mkdirSync(path.dirname(file), { recursive: true });
          const out = fs.createWriteStream(file);
          response.pipe(out);
          out.on('finish', () => out.close(() => resolve(file)));
          out.on('error', reject);
        }).on('error', reject);
        get(url, 5);
      })
    };

    // ---------------------------------------------------------------
    // 3. Property readers (any Notion column type -> text / list)
    // ---------------------------------------------------------------
    const norm = (text) => String(text || '').toLowerCase().replace(/\(\d+\)/g, '').replace(/[^a-z0-9]/g, '');
    const slug = (text) => String(text || '').toLowerCase().replace(/\(\d+\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const plain = (rich) => (rich || []).map((part) => part.plain_text || '').join('').trim();
    const readProp = (prop) => {
      if (!prop) return null;
      switch (prop.type) {
        case 'title': return plain(prop.title);
        case 'rich_text': return plain(prop.rich_text);
        case 'select': return prop.select ? prop.select.name : '';
        case 'status': return prop.status ? prop.status.name : '';
        case 'multi_select': return (prop.multi_select || []).map((option) => option.name);
        case 'number': return prop.number;
        case 'checkbox': return prop.checkbox;
        case 'url': return prop.url || '';
        case 'date': return prop.date ? prop.date.start : '';
        case 'people': return (prop.people || []).map((person) => person.name).filter(Boolean);
        case 'files': return (prop.files || []).map((file) => ({ name: file.name, url: file.type === 'external' ? file.external.url : (file.file && file.file.url) })).filter((file) => file.url);
        case 'formula': return prop.formula ? (prop.formula.string || prop.formula.number || '') : '';
        case 'relation': return (prop.relation || []).map((item) => item.id);   // NEW (version 2.19): Cards -> Brand
        default: return null;
      }
    };
    // field(): first column whose name matches one of the aliases (case-insensitive)
    const field = (page, aliases) => {
      const names = Object.keys(page.properties || {});
      for (const alias of aliases) {
        const hit = names.find((name) => norm(name) === norm(alias));
        if (hit) return readProp(page.properties[hit]);
      }
      return null;
    };
    const asArray = (value) => (Array.isArray(value) ? value : []);   // MOVED (version 2.19) from toContent(): any value -> list
    const asText = (value) => (Array.isArray(value) ? value.join(', ') : (value === null || value === undefined ? '' : String(value))).trim();
    const asList = (value) => (Array.isArray(value) ? value : String(value || '').split(',')).map((item) => (typeof item === 'string' ? item.trim() : item)).filter(Boolean);
    const titleOf = (page) => {
      const titleKey = Object.keys(page.properties || {}).find((name) => page.properties[name].type === 'title');
      return titleKey ? plain(page.properties[titleKey].title) : '';
    };

    ///////////////////////// START variants (NEW version 2.42) /////////////////////////
    // scripts/notion-variants.js stores six sized copies of each Media file in Notion columns (same
    // order as Media). noteVariants() reads them for one file and keeps them in data.media, keyed by
    // the file's src — components/wRoader.js picks the size that fits the screen.
    const mediaVariants = {};
    const VARIANT_COLUMNS = {
      large: { full: 'Large Full', thumb: 'Large Thumbnail' },
      medium: { full: 'Medium Full', thumb: 'Medium Thumbnail' },
      small: { full: 'Small Full', thumb: 'Small Thumbnail' }
    };
    const noteVariants = (src, page, file) => {
      if (!src || !page || !file || !settings.remoteFiles) return;   // local mode keeps the downloaded originals
      const media = asArray(field(page, ['Media']));
      let index = media.findIndex((item) => item.url === file.url);
      if (index === -1) index = media.findIndex((item) => item.name === file.name);
      if (index === -1) return;
      const entry = {};
      Object.keys(VARIANT_COLUMNS).forEach((size) => {
        Object.keys(VARIANT_COLUMNS[size]).forEach((kind) => {
          const files = asArray(field(page, [VARIANT_COLUMNS[size][kind]]));
          if (files[index] && files[index].url) {
            entry[size] = entry[size] || {};
            entry[size][kind] = files[index].url;
          }
        });
      });
      if (Object.keys(entry).length) mediaVariants[src] = entry;
    };
    ///////////////////////// END variants (NEW version 2.42) /////////////////////////

    // ---------------------------------------------------------------
    // 4. Files: download once into public/assets/notion (Notion links expire after 1 hour)
    // ---------------------------------------------------------------
    const saveFile = async (url, label) => {
      if (!url) return null;
      ///////////////////////// START remote files (NEW version 2.29) /////////////////////////
      // Hosting without a disk (Vercel, api/projects.js): files stay on Notion — the page uses
      // Notion's own file link (valid ~1 hour; the API answer is cached well under that)
      if (settings.remoteFiles) return url;
      ///////////////////////// END remote files (NEW version 2.29) /////////////////////////
      let pathname = url;
      try { pathname = new URL(url).pathname; } catch (error) { /* local path in offline mode */ }
      const ext = (path.extname(decodeURIComponent(pathname)) || '.png').toLowerCase().split('?')[0];
      const hash = crypto.createHash('md5').update(pathname).digest('hex').slice(0, 10);
      const fileName = `${slug(label) || 'file'}-${hash}${ext}`;
      const target = path.join(settings.publicDir, settings.assetsPath, fileName);
      const publicPath = `${settings.assetsPath}/${fileName}`;
      if (fs.existsSync(target) && fs.statSync(target).size > 0) return publicPath;
      try {
        await api.download(url, target);
        log(`File saved ${publicPath}`);
        return publicPath;
      } catch (error) {
        log(`File could not be saved (${label})`, error.message);
        return null;
      }
    };

    ///////////////////////// START brand logo helper (NEW version 2.59) /////////////////////////
    // useBrandLogo(): ONE place that turns a Notion "Brand" files cell (the SVG logo) into the
    // brand's logo EVERYWHERE — pills, search chips, credits company pills, Preview cards — for
    // works AND books of that brand. Moved out of the Book code (v2.57) so the Work database's
    // brand rows use it too. The logo is stored as the file itself (data: link), so it never
    // expires like Notion's 1-hour file links.
    //   files : the Brand column value (list of { name, url })
    //   names : brand names this logo belongs to (row title, card brand ...)
    //   label : the name used when the brand is new to filters.clients
    // returns the data: link, or null when there is no file / it could not be read
    const useBrandLogo = async (files, names, label) => {
      const file = asArray(files).find((item) => item && item.url);
      if (!file) return null;
      const keys = Array.from(new Set(asArray(names).filter(Boolean).map(norm))).filter(Boolean);
      const tmp = path.join(require('os').tmpdir(), `rws-logo-${slug(label) || 'brand'}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
      await api.download(file.url, tmp);
      const bytes = fs.readFileSync(tmp);
      fs.unlinkSync(tmp);
      const name = String(file.name || '').toLowerCase();
      const isSvg = /\.svg($|\?)/.test(name) || /^\s*(<\?xml|<svg)/.test(bytes.slice(0, 200).toString('utf8'));
      const type = isSvg ? 'image/svg+xml' : (/\.png/.test(name) ? 'image/png' : /\.jpe?g/.test(name) ? 'image/jpeg' : 'image/png');
      const logo = `data:${type};base64,${bytes.toString('base64')}`;
      const matches = (text) => keys.includes(norm(text));
      const clientList = data.filters && Array.isArray(data.filters.clients) ? data.filters.clients : ((data.filters = data.filters || {}).clients = []);
      let replaced = 0;
      clientList.forEach((client) => { if (matches(client.label)) { client.icon = logo; replaced += 1; } });
      if (!replaced) clientList.push({ label: label, icon: logo });
      let works = 0;
      (data.projects || []).forEach((project) => { if (matches(project.brand)) { project.clientIcon = logo; works += 1; } });
      let books = 0;
      (data.books || []).forEach((book) => { if (matches(book.brand)) { book.clientIcon = logo; books += 1; } });
      log(`Brand logo "${label}"`, { kb: Math.round(bytes.length / 1024), type: type, pills: replaced ? 'replaced' : 'new', works: works, books: books });
      return logo;
    };
    ///////////////////////// END brand logo helper (NEW version 2.59) /////////////////////////

    // ---------------------------------------------------------------
    // 5. Page body: gallery images (+ captions), card picture, videos
    // ---------------------------------------------------------------
    const fileUrl = (media) => (media ? (media.type === 'external' ? media.external.url : media.file && media.file.url) : null);
    const readBody = async (pageId, name, depth) => {
      const found = { gallery: [], card: null, videos: [], cardDbs: [] };   // MODIFIED (version 2.21): + cardDbs
      if (depth > 2) return found;
      let blocks = [];
      try { blocks = await api.children(pageId); } catch (error) { log(`Body of "${name}" could not be read`, error.message); return found; }
      for (const block of blocks) {
        if (block.type === 'image') {
          const caption = plain(block.image.caption);
          const src = await saveFile(fileUrl(block.image), `${name}-${caption || 'image'}`);
          if (src) found.gallery.push(Object.assign({ type: 'full', src: src }, caption ? { caption: caption } : {}));
        } else if (block.type === 'video') {
          const src = await saveFile(fileUrl(block.video), `${name}-video`);
          if (src) found.videos.push(src);
        // MODIFIED (version 2.37): ANY database right in the brand row is its cards database (Notion
        // names it after the row, e.g. "Bloqu" / "Dreamforce 2025" — was only "Cards" / "... Works")
        } else if (block.type === 'child_database' && depth === 0) {
          found.cardDbs.push(block.id);   // NEW (version 2.21): the brand's own "Cards" database (version 2.23: or "<Brand> Works")
        } else if (block.type === 'child_page' && depth === 0 && /works$/i.test(block.child_page.title || '')) {
          ///////////////////////// START works page (NEW version 2.23) /////////////////////////
          // Figma 448:339584: brand row -> "Avis Works" page -> its database of cards
          try {
            const inside = await api.children(block.id);
            inside.filter((item) => item.type === 'child_database').forEach((item) => found.cardDbs.push(item.id));
          } catch (error) {
            log(`"${block.child_page.title}" could not be read`, error.message);
          }
          ///////////////////////// END works page (NEW version 2.23) /////////////////////////
        } else if (block.type === 'child_page') {
          const childTitle = block.child_page.title || '';
          if (!/card|thumbnail|cover|project|gallery|images|page/i.test(childTitle)) continue;   // e.g. "Assets" pages are skipped
          const child = await readBody(block.id, `${name}-${childTitle}`, depth + 1);
          if (/card|thumbnail|cover/i.test(childTitle)) {
            found.card = found.card || (child.gallery[0] && child.gallery[0].src) || null;
          } else if (/project|gallery|images|page/i.test(childTitle)) {
            found.gallery.push(...child.gallery);
            found.videos.push(...child.videos);
          }
        }
      }
      return found;
    };

    // ---------------------------------------------------------------
    // 6. Notion page -> content object
    // ---------------------------------------------------------------
    ///////////////////////// START parseCredits (MODIFIED version 2.59) /////////////////////////
    // Figma credits 607:75735: the Notion "Credits" multi-select now holds
    //   "Category/Role/Name/Company"   e.g. "Design/Design Director/Aaron F./Instrument"
    //   "Category/Role/Name"           e.g. "Design/Design Director/Chris F."  (no company pill)
    // and turns into GROUPS for the Details page (rwsDrawer.js buildCredits):
    //   [{ group: 'Design', people: [[role, name, company], ...] }, { group: 'Project Management', ... }]
    // - the group (category) is shown once, on its first row ("Design:")
    // - each row: role | person chip , company pill (logo from filters.clients, e.g. Instrument)
    // - groups and rows keep the Notion order
    // - "Role/Name" (2 parts) or just "Name" go in the "Team" group
    // (was: read as "Name/Company/Role", which put the category in the name and the role in the company)
    const parseCredits = (text) => {
      const groups = [];
      asList(text).forEach((entry) => {
        const parts = entry.split('/').map((part) => (part || '').trim());
        let group = 'Team';
        let role = '';
        let name = '';
        let company = '';
        if (parts.length >= 3) [group, role, name, company] = parts;   // Category/Role/Name(/Company)
        else if (parts.length === 2) [role, name] = parts;             // Role/Name
        else [name] = parts;                                           // Name
        if (!name) {
          log('Credit skipped (no name)', entry);
          return;
        }
        let target = groups.find((item) => item.group === (group || 'Team'));
        if (!target) {
          target = { group: group || 'Team', people: [] };
          groups.push(target);
        }
        target.people.push([role || '', name, company || '']);
      });
      log('Credits parsed', groups.map((item) => `${item.group}: ${item.people.length}`));
      return groups;
    };
    ///////////////////////// END parseCredits (MODIFIED version 2.59) /////////////////////////

    const toContent = async (page) => {
      const name = titleOf(page);
      const content = {
        notionId: page.id,
        name: name,
        siteIds: asList(field(page, ['Site ID', 'SiteID', 'ID', 'Work ID'])),
        subtitle: asText(field(page, ['Text', 'Subtitle'])),
        // MODIFIED (version 2.23, Figma annotation "books>avis: Text"): the Details headline is the
        // brand row's "Text" column (Pitch / Headline still win when filled)
        headline: asText(field(page, ['Pitch', 'Headline'])) || asText(field(page, ['Text'])),
        description: asText(field(page, ['Description'])),
        tags: asList(field(page, ['Expertise', 'Tags'])),
        industries: asList(field(page, ['Industry', 'Industries'])),
        clients: asList(field(page, ['Clients', 'Client'])),
        role: asText(field(page, ['Role'])),
        contribution: asText(field(page, ['Contribution'])),
        delivery: asText(field(page, ['Delivery'])),
        outcome: asText(field(page, ['Outcome'])),
        tools: asList(field(page, ['Tools'])).concat(asList(field(page, ['Skills']))),
        credits: parseCredits(asText(field(page, ['Credits', 'Credit']))),
        type: asText(field(page, ['Type'])),
        agency: asText(field(page, ['Agency'])),
        size: asText(field(page, ['Size', 'Layout'])).toLowerCase(),
        publish: asText(field(page, ['Publish', 'Published'])),
        yearRaw: asText(field(page, ['Year', 'Years', 'Date'])),   // NEW (version 2.10): Notion "Year" (date) column
        sectorsRaw: field(page, ['Sector', 'Sectors']) || [],       // NEW (version 2.17): nav sector chips (Health, Auto ...)
        status: asText(field(page, ['Status']))
      };
      ///////////////////////// START media column (MODIFIED version 2.8) /////////////////////////
      // version 2.8: the Notion column "Video" was renamed "Media" and now holds the card
      // thumbnails too. Every file in Media is sorted by its type:
      //   .mp4 / .mov / .webm / .m4v / .gif -> card motion (video slot; a GIF shows as an animated <img>)
      //   any other picture (.png / .jpg / .webp ...) -> card thumbnail
      // When Media has pictures, they are THE thumbnails (the older "Card" column is only used for
      // brands whose Media column has no pictures). An old "Video" column still works.
      // asArray(): MOVED (version 2.19) up next to asText() so run() can use it too
      const isMotion = (file) => /\.(mp4|mov|webm|m4v|gif)$/i.test(String(file.name || '')) || /\.(mp4|mov|webm|m4v|gif)(\?|$)/i.test(String(file.url || ''));
      const mediaFiles = asArray(field(page, ['Media']));
      const oldVideoFiles = asArray(field(page, ['Video', 'Videos']));
      const mediaPictures = mediaFiles.filter((file) => !isMotion(file));
      // MODIFIED (version 2.33): "Thumbnail" is now the Explore File picture (see figma thumbnail below), not a card picture
      const cardFiles = mediaPictures.length ? mediaPictures : asArray(field(page, ['Works', 'Card', 'Cover']))   /* version 2.23: + Works column */;
      const videoFiles = mediaFiles.filter(isMotion).concat(oldVideoFiles);
      log(`Media column "${name}"`, { mediaFiles: mediaFiles.length, thumbnails: cardFiles.length, thumbnailsFrom: mediaPictures.length ? 'Media' : 'Card', motion: videoFiles.length });
      ///////////////////////// END media column (MODIFIED version 2.8) /////////////////////////
      const body = await readBody(page.id, name, 0);
      const coverUrl = page.cover ? fileUrl(page.cover) : null;
      ///////////////////////// START brand files (MODIFIED version 2.5) /////////////////////////
      // every file in Media / Card is kept with its original name (used to pick the card)
      content.cards = [];
      for (const file of cardFiles) {
        const src = await saveFile(file.url, `${name}-${path.parse(file.name || 'card').name}`);
        noteVariants(src, page, file);   // NEW (version 2.42)
        if (src) content.cards.push({ name: file.name || '', src: src });
      }
      content.videos = [];
      for (const file of videoFiles) {
        const src = await saveFile(file.url, `${name}-${path.parse(file.name || 'video').name}`);
        noteVariants(src, page, file);   // NEW (version 2.42)
        if (src) content.videos.push({ name: file.name || '', src: src });
      }
      body.videos.forEach((src) => content.videos.push({ name: '', src: src }));
      if (!content.cards.length && body.card) content.cards.push({ name: '', src: body.card });
      if (!content.cards.length && coverUrl) {
        const src = await saveFile(coverUrl, `${name}-cover`);
        if (src) content.cards.push({ name: '', src: src });
      }
      content.thumbnail = content.cards[0] ? content.cards[0].src : null;   // kept for older callers
      content.video = content.videos[0] ? content.videos[0].src : null;
      content.figmaUrl = asText(field(page, ['Figma', 'Figma Link', 'Figma URL']));
      ///////////////////////// START figma thumbnail (NEW version 2.33) /////////////////////////
      // "Thumbnail" (files) column = the picture of the Explore File card on the Details page
      const exploreThumbFiles = asArray(field(page, ['Thumbnail', 'Explore Thumbnail', 'Figma Thumbnail']));
      content.figmaThumbnail = exploreThumbFiles.length ? await saveFile(exploreThumbFiles[0].url, `${name}-figma-thumbnail`) : null;
      if (content.figmaThumbnail) log(`Explore thumbnail for "${name}"`, content.figmaThumbnail.slice(0, 80));
      // NEW (version 2.35): "Color" column (e.g. #d4002a) = brand colour of the default Explore File card
      content.brandColor = asText(field(page, ['Color', 'Brand Color', 'Colour']));
      ///////////////////////// END figma thumbnail (NEW version 2.33) /////////////////////////
      ///////////////////////// START logo (NEW version 2.17) /////////////////////////
      // Optional "Logo" (files) column: the brand logo for a brand that is new to the site
      const logoFiles = asArray(field(page, ['Logo', 'Icon', 'Brand Logo']));
      content.logo = logoFiles.length ? await saveFile(logoFiles[0].url, `${name}-logo`) : null;
      ///////////////////////// END logo (NEW version 2.17) /////////////////////////
      content.createdByBot = Boolean(page.created_by && page.created_by.type === 'bot');
      ///////////////////////// END brand files (MODIFIED version 2.5) /////////////////////////
      content.gallery = body.gallery;
      content.cardDbIds = body.cardDbs || [];   // NEW (version 2.21)
      ///////////////////////// START year (NEW version 2.10) /////////////////////////
      // "January 1, 2022" (Notion date) -> year "2022" + sort key "2022-01-01";
      // a text / select value "Present" -> "Present" (sorts first)
      const yearMatch = content.yearRaw.match(/(\d{4})/);
      content.year = /present/i.test(content.yearRaw) ? 'Present' : (yearMatch ? yearMatch[1] : '');
      content.yearDate = content.year === 'Present' ? '9999-12-31' : (content.yearRaw.match(/^\d{4}-\d{2}-\d{2}/) ? content.yearRaw.slice(0, 10) : (content.year ? `${content.year}-01-01` : ''));
      ///////////////////////// END year (NEW version 2.10) /////////////////////////
      return content;
    };

    // ---------------------------------------------------------------
    // 7. Merge one content object into a work
    // ---------------------------------------------------------------
    const SIZES = { tall: [750, 1250], wide: [1250, 750], portrait: [810, 1080], landscape: [1080, 810], square: [900, 900] };
    const applyContent = (project, content) => {
      const set = (key, value) => { if (value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && !value.length)) project[key] = value; };
      // MODIFIED (version 2.5): card titles stay the Figma names; Notion "Text" names the Explore file
      if (content.subtitle) project.notionText = content.subtitle;
      set('headline', content.headline);
      set('description', content.description);
      set('tags', content.tags);
      set('industries', content.industries);
      if (content.clients.length) {
        // the card pill shows clients[0] -> keep the brand first
        const brandFirst = content.clients.slice().sort((a, b) => (norm(b) === norm(project.brand)) - (norm(a) === norm(project.brand)));
        project.clients = brandFirst;
      }
      if (content.type) { project.badge = content.type; if (project.kind === 'book') project.bookTypes = [content.type]; }
      set('agency', content.agency);
      const rows = [];
      if (content.role) rows.push({ label: 'Role', text: content.role });
      if (content.contribution) rows.push({ label: 'Contribution', text: content.contribution });
      if (content.delivery) rows.push({ label: 'Delivery', text: content.delivery });
      if (content.outcome) rows.push({ label: 'Outcome', text: content.outcome });
      if (content.tools.length) rows.push({ label: 'Tools', tools: content.tools });
      ///////////////////////// START credits row (MODIFIED version 2.59) /////////////////////////
      // content.credits is already grouped by category (parseCredits above) — was one "Team" group
      if (content.credits.length) rows.push({ label: 'Credit', credits: content.credits });
      ///////////////////////// END credits row (MODIFIED version 2.59) /////////////////////////
      if (rows.length) {
        // Notion rows replace the same rows from projects.json; others stay
        const replaced = new Set(rows.map((row) => row.label));
        project.properties = (project.properties || []).filter((row) => !replaced.has(row.label)).concat(rows);
        const order = ['Role', 'Contribution', 'Delivery', 'Outcome', 'Tools', 'Credit'];
        project.properties.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
      }
      // MODIFIED (version 2.5): pictures / videos are given per card in run() (pickFiles)
      if (content.gallery.length) project.gallery = content.gallery;
      if (content.figmaUrl) {
        project.figma = Object.assign({}, project.figma || {}, {
          url: content.figmaUrl,
          name: content.subtitle || `${project.brand}.fig`,
          icon: (project.figma && project.figma.icon) || 'assets/icons/figma-file.svg',
          previewLogo: project.clientIcon || (project.figma && project.figma.previewLogo) || null,
          preview: (project.figma && project.figma.preview) || null
        });
      }
      if (project.figma && content.figmaThumbnail) project.figma.thumbnail = content.figmaThumbnail;   // NEW (version 2.33): Notion Thumbnail column
      if (/^#?[0-9a-f]{3,8}$/i.test(content.brandColor || '')) project.brandColor = content.brandColor.charAt(0) === '#' ? content.brandColor : `#${content.brandColor}`;   // NEW (version 2.35)
      ///////////////////////// START year (NEW version 2.10) /////////////////////////
      // Info page sections + card order (rwsShell.js) read project.year / project.yearDate
      if (content.year) { project.year = content.year; project.yearDate = content.yearDate; }
      ///////////////////////// END year (NEW version 2.10) /////////////////////////
      project.notionId = content.notionId;
    };

    ///////////////////////// START media size (NEW version 2.17) /////////////////////////
    // mediaSize(): width + height of a saved picture / video (no libraries — reads the file header)
    //   PNG / GIF / JPEG / WebP pictures, MP4 / MOV videos (the "tkhd" track box)
    const mediaSize = (publicPath) => {
      try {
        const file = path.join(settings.publicDir, publicPath);
        const ext = path.extname(file).toLowerCase();
        if (['.mp4', '.mov', '.m4v'].includes(ext)) {
          const buffer = fs.readFileSync(file);
          let best = null;
          let at = buffer.indexOf('tkhd');
          while (at !== -1) {
            const boxStart = at - 4;
            const boxSize = buffer.readUInt32BE(boxStart);
            const width = buffer.readUInt32BE(boxStart + boxSize - 8) / 65536;
            const height = buffer.readUInt32BE(boxStart + boxSize - 4) / 65536;
            if (width > 0 && height > 0 && (!best || width * height > best.width * best.height)) best = { width, height };
            at = buffer.indexOf('tkhd', at + 4);
          }
          return best;
        }
        const fd = fs.openSync(file, 'r');
        const head = Buffer.alloc(256 * 1024);
        const read = fs.readSync(fd, head, 0, head.length, 0);
        fs.closeSync(fd);
        const b = head.subarray(0, read);
        if (b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };          // PNG
        if (b.toString('ascii', 0, 3) === 'GIF') return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };          // GIF
        if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {                            // WebP
          const kind = b.toString('ascii', 12, 16);
          if (kind === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
          if (kind === 'VP8L') { const bits = b.readUInt32LE(21); return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }; }
          if (kind === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
        }
        if (b[0] === 0xff && b[1] === 0xd8) {                                                                          // JPEG
          let i = 2;
          while (i < b.length - 9) {
            if (b[i] !== 0xff) { i += 1; continue; }
            const marker = b[i + 1];
            if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
            i += 2 + b.readUInt16BE(i + 2);
          }
        }
      } catch (error) {
        log(`Could not read the size of ${publicPath}`, error.message);
      }
      return null;
    };
    // sizeKey(): picture ratio -> the closest card shape (Figma sizes, SIZES below)
    const sizeKey = (size) => {
      if (!size) return 'square';
      const ratio = size.width / size.height;
      if (ratio < 0.7) return 'tall';
      if (ratio < 0.9) return 'portrait';
      if (ratio <= 1.15) return 'square';
      if (ratio < 1.5) return 'landscape';
      return 'wide';
    };
    // titleFromFile(): "fsy-cuisine-thumbnail.png" -> "Fsy Cuisine" (brand name + "thumbnail" dropped)
    const titleFromFile = (fileName, brandName) => {
      const words = path.parse(fileName || '').name.replace(/[_-]+/g, ' ').replace(/\(\d+\)/g, '').split(/\s+/).filter(Boolean)
        .filter((word) => !/^(thumbnail|thumb|card|img|image|copy|final|v\d+)$/i.test(word));
      const brandWords = String(brandName || '').toLowerCase().split(/\s+/);
      while (words.length && brandWords.includes(words[0].toLowerCase())) words.shift();
      if (!words.length || /^\d+$/.test(words.join(''))) return '';
      return words.map((word) => (word.length <= 3 && word === word.toUpperCase() ? word : word.charAt(0).toUpperCase() + word.slice(1))).join(' ');
    };
    ///////////////////////// END media size (NEW version 2.17) /////////////////////////

    // ---------------------------------------------------------------
    // 8. Run
    // ---------------------------------------------------------------
    const run = async () => {
      const pages = await api.query();
      log(`Notion pages found: ${pages.length}`);
      const report = { matched: [], added: [], hidden: [], skipped: [] };
      const hiddenIds = new Set();
      const brandOwner = {};   // NEW (version 2.5): brand -> page that already gave its content

      ///////////////////////// START pickFiles (NEW version 2.5) /////////////////////////
      // pickFiles(): which file of a brand row goes to which card. A file whose name matches the
      // card id or its Figma name wins; the rest go to the remaining cards in order.
      const pickFiles = (files, cards, wants) => {
        const result = {};
        const free = files.slice();
        cards.forEach((card) => {
          const index = free.findIndex((file) => {
            const base = norm(path.parse(file.name || '').name);
            return base && (base === norm(card.id) || base === norm(card.subtitle) || base.includes(norm(card.id)));
          });
          if (index !== -1) result[card.id] = free.splice(index, 1)[0].src;
        });
        // MODIFIED (version 2.17): with settings.newCardsFromMedia, files that are not named after a
        // card are NOT handed out in order any more — they become new cards (makeMediaCards below)
        if (!settings.newCardsFromMedia) {
          cards.filter((card) => !result[card.id] && wants(card)).forEach((card) => {
            if (free.length) result[card.id] = free.shift().src;
          });
        }
        return result;
      };
      ///////////////////////// END pickFiles (NEW version 2.5) /////////////////////////

      ///////////////////////// START media cards (NEW version 2.17) /////////////////////////
      // makeMediaCards(): every Media file of a Notion row that is NOT a card of the site yet becomes
      // a NEW work card: same brand, same Details page content (the row's text, tags, credits,
      // page-body gallery), shape from the picture's own ratio. A picture and a video with the same
      // file name make ONE card (picture = thumbnail, video plays). The card id comes from the file
      // name, so it stays the same on every sync; removing the file in Notion removes the card.
      const makeMediaCards = (content, pictures, videos, existing, brandInfo) => {
        const known = (file) => existing.some((card) => {
          const base = norm(path.parse(file.name || '').name);
          return base && (base === norm(card.id) || base === norm(card.subtitle) || base.includes(norm(card.id)));
        });
        const groups = new Map();
        pictures.filter((file) => !known(file)).forEach((file) => {
          const key = norm(path.parse(file.name || file.src).name);
          groups.set(key, Object.assign(groups.get(key) || {}, { picture: file }));
        });
        videos.filter((file) => !known(file)).forEach((file) => {
          const key = norm(path.parse(file.name || file.src).name);
          groups.set(key, Object.assign(groups.get(key) || {}, { video: file }));
        });
        const made = [];
        groups.forEach((group, key) => {
          const main = group.picture || group.video;
          const isGif = /\.gif$/i.test(main.src);
          const size = SIZES[sizeKey(mediaSize(main.src))];
          const fileSlug = slug(path.parse(main.name || key).name);
          const brandSlug = slug(brandInfo.brand);
          let id = (fileSlug.indexOf(`${brandSlug}-`) === 0 ? fileSlug : `${brandSlug}-${fileSlug}`) || `notion-${content.notionId.slice(0, 8)}-${made.length}`;   // "avis-pdp-thumbnail" stays as is
          while (data.projects.some((project) => project.id === id) || made.some((project) => project.id === id)) id = `${id}-n`;
          const project = Object.assign({
            id: id, kind: 'project', brand: brandInfo.brand,
            subtitle: titleFromFile(main.name, brandInfo.brand) || content.subtitle || brandInfo.subtitle || '',
            layout: Object.keys(SIZES).find((name) => SIZES[name] === size), width: size[0], mediaHeight: size[1], x: 0, y: 0,
            tags: [], sectors: brandInfo.sectors || [], clients: brandInfo.clients || [brandInfo.brand],
            thumbnail: { src: group.picture && !isGif ? group.picture.src : null },
            video: { src: group.video ? group.video.src : (isGif ? main.src : null), poster: null },
            figma: null, description: '', properties: [], agency: brandInfo.agency || null,
            fromNotion: true, notionFile: main.name || ''
          }, brandInfo.extra || {});
          applyContent(project, content);
          made.push(project);
        });
        return made;
      };
      ///////////////////////// END media cards (NEW version 2.17) /////////////////////////

      const contentByPage = {};   // NEW (version 2.19): Notion page id -> its content (Cards rows link to it)
      ///////////////////////// START cards first (NEW version 2.20) /////////////////////////
      // The Cards database is read BEFORE the brand rows: when it has rows it is the one place for
      // cards, so Media / Card files no longer create cards on their own (no doubles)
      let cardRows = [];
      if (settings.cardsDatabaseId && api.queryDb) {
        try {
          cardRows = await api.queryDb(settings.cardsDatabaseId);
        } catch (error) {
          log('Cards database could not be read — cards keep their current settings', error.message);
        }
      }
      const cardsActive = cardRows.length > 0;
      const mediaMakesCards = settings.newCardsFromMedia && !cardsActive;
      log('Card source', { cardsDatabaseRows: cardRows.length, mediaFilesMakeCards: mediaMakesCards });
      ///////////////////////// END cards first (NEW version 2.20) /////////////////////////
      const workBrandLogos = [];   // NEW (version 2.59): Work rows with a "Brand" logo file
      for (const page of pages) {
        const content = await toContent(page);
        contentByPage[String(content.notionId).replace(/-/g, '')] = content;   // NEW (version 2.19)
        ///////////////////////// START work brand logo (NEW version 2.59) /////////////////////////
        // Work database brand row "Brand" column (files: the SVG logo) -> noted here, used after all
        // the cards exist (see "apply work brand logos" before the Book database)
        const brandLogoFiles = asArray(field(page, ['Brand'])).filter((item) => item && item.url);
        if (brandLogoFiles.length) workBrandLogos.push({ files: brandLogoFiles, names: [content.name], label: content.name.replace(/\s*\(\d+\)\s*$/, '') });
        ///////////////////////// END work brand logo (NEW version 2.59) /////////////////////////
        ///////////////////////// START brand cards database (NEW version 2.21) /////////////////////////
        // A brand row with its own "Cards" database inside: those rows are this brand's cards
        content.hasCards = false;
        for (const dbId of content.cardDbIds) {
          try {
            const rows = await api.queryDb(dbId);
            rows.forEach((row) => { row.brandNotionId = content.notionId; cardRows.push(row); });
            content.hasCards = content.hasCards || rows.length > 0;
          } catch (error) {
            log(`Cards database of "${content.name}" could not be read`, error.message);
          }
        }
        ///////////////////////// END brand cards database (NEW version 2.21) /////////////////////////
        const publish = norm(content.publish);
        const isHidden = settings.hiddenValues.map(norm).includes(publish);

        // MODIFIED (version 2.5): which works? Site ID list, else EVERY card of that brand
        // (or the card whose Figma name is the page title, e.g. "La Cultura")
        let targets = content.siteIds.length
          ? data.projects.filter((project) => content.siteIds.includes(project.id))
          : [];
        ///////////////////////// START copied row (NEW version 2.37) /////////////////////////
        // A row duplicated from another brand keeps that brand's Site IDs ("Bloqu" copied from
        // "Budget" still says budget-web, budget-plp) and would rewrite Budget's cards. Site IDs whose
        // cards belong to a brand the row's title does not name are ignored — the row is then a
        // brand of its own (its cards come from the database inside it).
        if (targets.length) {
          const rowKey = norm(content.name);
          const ownTargets = targets.filter((project) => {
            const brandKey = norm(project.brand);
            return brandKey && (rowKey.indexOf(brandKey) === 0 || brandKey.indexOf(rowKey) === 0);
          });
          if (!ownTargets.length) {
            report.skipped.push(`${content.name}: Site ID ${content.siteIds.join(', ')} belongs to ${targets[0].brand} — ignored (copied row?)`);
            targets = [];
          }
        }
        ///////////////////////// END copied row (NEW version 2.37) /////////////////////////
        if (!targets.length) {
          targets = data.projects.filter((project) => norm(project.brand) === norm(content.name));
          if (!targets.length) targets = data.projects.filter((project) => norm(project.subtitle) === norm(content.name));
        }
        // NEW (version 2.59): the logo noted above also belongs to the brand its cards carry
        const noted = workBrandLogos.find((item) => item.names[0] === content.name);
        if (noted && targets.length) noted.names.push(targets[0].brand);
        // one row per brand: a later duplicate made by the integration does not override the owner
        const brandKey = targets.length ? norm(targets[0].brand) : '';
        if (brandKey && brandOwner[brandKey] && content.createdByBot) {
          report.skipped.push(`${content.name} (duplicate row for ${targets[0].brand} — run npm run notion:assets to clean up)`);
          continue;
        }
        if (brandKey && !content.createdByBot) brandOwner[brandKey] = content.notionId;

        if (isHidden) {
          targets.forEach((project) => hiddenIds.add(project.id));
          report.hidden.push(content.name);
          continue;
        }

        if (targets.length) {
          targets.forEach((project) => applyContent(project, content));
          // pictures + videos per card (MODIFIED version 2.5)
          const pictures = pickFiles(content.cards, targets, () => true);
          const videos = pickFiles(content.videos, targets, (card) => Boolean(card.video && card.video.src) || content.videos.length >= targets.length);
          targets.forEach((project) => {
            if (pictures[project.id]) project.thumbnail = { src: pictures[project.id] };
            if (videos[project.id]) project.video = { src: videos[project.id], poster: null };
          });
          report.matched.push(`${content.name} -> ${targets.map((project) => project.id).join(', ')} (pictures ${Object.keys(pictures).length}, videos ${Object.keys(videos).length})`);
          ///////////////////////// START new cards for a brand (NEW version 2.17) /////////////////////////
          // A picture / video added to this brand's Media column = a new work card for the brand
          if (mediaMakesCards && !content.hasCards) {   // MODIFIED (version 2.20/2.21): off while a Cards database has rows
            const used = new Set(Object.values(pictures).concat(Object.values(videos)));
            const first = targets[0];
            // A file named only "<brand>-thumbnail" (nothing else in its name) is the brand's own
            // thumbnail -> the FIRST card; a file whose words match a card's title -> that card
            // (e.g. "dreamforce-2025-thumbnail" -> "Dreamforce 2025"). Everything else = new card.
            const claim = (file, isVideo) => {
              const words = norm(titleFromFile(file.name, first.brand));
              const card = !words ? first : targets.find((item) => {
                const title = norm(item.subtitle);
                return title.length > 3 && words.length > 3 && (title.includes(words) || words.includes(title));
              });
              if (!card) return false;
              if (isVideo) card.video = { src: file.src, poster: null };
              else card.thumbnail = { src: file.src };
              used.add(file.src);
              report.matched.push(`${content.name}: "${file.name}" -> ${isVideo ? 'video' : 'picture'} of ${card.id}`);
              return true;
            };
            content.cards.filter((file) => !used.has(file.src)).forEach((file) => claim(file, false));
            content.videos.filter((file) => !used.has(file.src)).forEach((file) => claim(file, true));
            const newCards = makeMediaCards(content,
              content.cards.filter((file) => !used.has(file.src)),
              content.videos.filter((file) => !used.has(file.src)),
              data.projects.filter((project) => norm(project.brand) === norm(first.brand)),
              { brand: first.brand, subtitle: '', sectors: first.sectors, clients: first.clients, agency: first.agency, extra: first.clientIcon ? { clientIcon: first.clientIcon } : null });
            newCards.forEach((project) => { data.projects.push(project); report.added.push(`${project.id} (new card from ${content.name} / ${project.notionFile})`); });
          }
          ///////////////////////// END new cards for a brand (NEW version 2.17) /////////////////////////
          continue;
        }

        // MODIFIED (version 2.17): a new row is added unless Publish says Hidden / Draft
        // (settings.addUnlessHidden); with it off only "Published" rows are added (v2.2 rule)
        const isDraft = settings.draftValues.map(norm).includes(publish);
        const allowed = settings.addUnlessHidden ? !isDraft : settings.addValues.map(norm).includes(publish);
        if (!allowed) {
          report.skipped.push(`${content.name} (Publish "${content.publish || 'empty'}")`);
          continue;
        }

        ///////////////////////// START new brand row (NEW version 2.17) /////////////////////////
        // A brand that is not on the site yet: one card per Media file (or one card from the page
        // cover / body when Media is empty). Optional "Logo" column -> brand logo (pill + Brands page).
        if (cardsActive || content.hasCards) {   // NEW (version 2.20): a new brand's cards come from the Cards database (2.21: + its own)
          report.skipped.push(`${content.name} (new brand — its cards come from the Cards database)`);
          continue;
        }
        if (mediaMakesCards && (content.cards.length || content.videos.length)) {   // MODIFIED (version 2.20)
          const brandName = content.name.replace(/\s*\(\d+\)\s*$/, '');
          const knownSectors = ((data.filters && data.filters.sector) || []).map(norm);
          const sectors = asList(content.sectorsRaw).concat(content.industries).filter((item) => knownSectors.includes(norm(item)));
          let clientIcon = null;
          if (content.logo) {
            clientIcon = content.logo;
            const clientList = (data.filters && data.filters.clients) || [];
            if (!clientList.some((client) => norm(client.label) === norm(brandName))) clientList.push({ label: brandName, icon: clientIcon });
          }
          const newCards = makeMediaCards(content, content.cards, content.videos, [],
            { brand: brandName, subtitle: content.subtitle, sectors: Array.from(new Set(sectors)), clients: [brandName], agency: content.agency || null, extra: clientIcon ? { clientIcon: clientIcon } : null });
          newCards.forEach((project) => { data.projects.push(project); report.added.push(`${project.id} (new brand ${brandName} / ${project.notionFile})`); });
          continue;
        }
        ///////////////////////// END new brand row (NEW version 2.17) /////////////////////////

        // New work from Notion
        ///////////////////////// START needs a picture (NEW version 2.22) /////////////////////////
        // A row with no picture anywhere (FedEx, Spaces ... placeholder rows) no longer becomes an
        // empty card — add a picture (Media / Card / its Cards database) and it appears
        if (!content.thumbnail && !content.video) {
          report.skipped.push(`${content.name} (no picture yet)`);
          continue;
        }
        ///////////////////////// END needs a picture (NEW version 2.22) /////////////////////////
        const size = SIZES[content.size] || SIZES.square;
        let id = slug(content.name) || `notion-${content.notionId.slice(0, 8)}`;
        while (data.projects.some((project) => project.id === id)) id = `${id}-n`;
        const project = {
          id: id, kind: 'project', brand: content.name.replace(/\s*\(\d+\)\s*$/, ''),
          subtitle: '', layout: Object.keys(SIZES).find((key) => SIZES[key] === size), width: size[0], mediaHeight: size[1], x: 0, y: 0,
          tags: [], sectors: [], clients: [content.name], thumbnail: { src: null }, video: { src: null, poster: null },
          figma: null, description: '', properties: [], agency: null
        };
        applyContent(project, content);
        if (content.thumbnail) project.thumbnail = { src: content.thumbnail };          // NEW (version 2.5)
        if (content.video) project.video = { src: content.video, poster: null };       // NEW (version 2.5)
        if (content.subtitle) project.subtitle = content.subtitle;                      // new works use Text as the card title
        data.projects.push(project);
        report.added.push(id);
      }

      ///////////////////////// START cards database (NEW version 2.19) /////////////////////////
      // The "Cards" database (npm run notion:cards): ONE row per card, linked to its brand row.
      //   Card (title)          -> the card subtext ("Dreamforce 2025")
      //   Brand (relation)      -> brand row = the Details page content
      //   Image / Video (files) -> the card picture / video (empty = keep the current one)
      //   Aspect Ratio (select) -> 3x2 · 2x3 · 1x1 · 5x3 · 3x5 (Figma img-thumbnail sizes)
      //   Description (text)    -> caption, bottom-left of the Details page hero
      //   Site ID (text)        -> the card it edits; empty = a NEW card for the brand
      //   Order (number)        -> order of new cards · Publish (select) Hidden -> card removed
      report.cards = [];
      if (cardRows.length) {   // MODIFIED (version 2.21): shared Cards database and/or the brands' own
        const ratioSizes = { '3x2': 'landscape', '2x3': 'portrait', '1x1': 'square', '5x3': 'wide', '3x5': 'tall' };
        // MOVED (version 2.20): cardRows is read before the brand rows (see "cards first")
        const orderOf = (row) => Number(field(row, ['Order'])) || 0;
        cardRows.sort((a, b) => orderOf(a) - orderOf(b) || String(a.created_time).localeCompare(String(b.created_time)));
        for (const row of cardRows) {
          // MODIFIED (version 2.23, Figma 448:339584 "Avis Works"): Summary = the card subtext;
          // Name is your own label for the work (used only when Summary is empty)
          const title = asText(field(row, ['Summary', 'Card', 'Subtext'])) || asText(field(row, ['Name', 'Title']));
          const siteId = asText(field(row, ['Site ID', 'SiteID', 'ID']));
          const brandIds = asArray(field(row, ['Brand', 'Brands', 'Project'])).concat(row.brandNotionId ? [row.brandNotionId] : []);   // MODIFIED (version 2.21): + the brand the database lives in
          const ratio = asText(field(row, ['Aspect Ratio', 'Aspect', 'Ratio'])).toLowerCase().replace(/[^0-9x]/g, '');
          const description = asText(field(row, ['Description', 'Image Description', 'Caption']));
          const rowPublish = norm(asText(field(row, ['Status', 'Publish'])));   // MODIFIED (version 2.23): Status first (Published / Drafts)
          // MODIFIED (version 2.23): "Media" holds the picture and / or the video (sorted by file type)
          const isMotionFile = (file) => /\.(mp4|mov|webm|m4v)(\?|$)/i.test(String(file.name || '')) || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(String(file.url || ''));
          const mediaFilesRow = asArray(field(row, ['Media']));
          const imageFiles = mediaFilesRow.filter((file) => !isMotionFile(file)).concat(asArray(field(row, ['Image', 'Images', 'Picture'])));
          const videoFiles = mediaFilesRow.filter(isMotionFile).concat(asArray(field(row, ['Video', 'Videos'])));
          const brandContent = brandIds.map((id) => contentByPage[String(id).replace(/-/g, '')]).find(Boolean) || null;
          const label = title || siteId || row.id.slice(0, 8);
          if (settings.hiddenValues.map(norm).includes(rowPublish) || settings.draftValues.map(norm).includes(rowPublish)) {
            if (siteId) hiddenIds.add(siteId);
            report.cards.push(`${label}: hidden`);
            continue;
          }
          let project = siteId ? data.projects.find((item) => item.id === siteId) : null;
          ///////////////////////// START no site id (NEW version 2.38) /////////////////////////
          // Site ID is optional: a row without one finds its card by brand + work name (the card
          // subtext). A card it cannot find is NEW and gets the id "<brand>-<work name>"
          // (e.g. "bloqu-prime-tools-for-designers") — see the new-card branch below.
          if (!project && !siteId && title) {
            const rowBrand = brandIds.map((id) => contentByPage[String(id).replace(/-/g, '')]).find(Boolean);
            const brandCards = rowBrand ? data.projects.filter((item) => item.notionId === rowBrand.notionId || norm(item.brand) === norm(rowBrand.name)) : [];
            project = brandCards.find((item) => norm(item.subtitle) === norm(title)) || null;
            if (project) report.cards.push(`${label}: matched ${project.id} by brand + work name (no Site ID needed)`);
          }
          ///////////////////////// END no site id (NEW version 2.38) /////////////////////////
          const isNew = !project;
          if (isNew) {
            // NEW card for the linked brand (Details page = the brand row)
            const brandProject = brandContent ? data.projects.find((item) => item.notionId === brandContent.notionId) : null;
            const brandName = brandProject ? brandProject.brand : (brandContent ? brandContent.name.replace(/\s*\(\d+\)\s*$/, '') : '');
            if (!brandName || (!imageFiles.length && !videoFiles.length)) {
              report.cards.push(`${label}: skipped (needs a Brand and an Image or Video)`);
              continue;
            }
            const titleSlug = slug(title) || row.id.slice(0, 8);
            // MODIFIED (version 2.20): a Site ID that is not on the site yet becomes the new card's id
            // MODIFIED (version 2.38): the id is ALWAYS "<brand>-<work name>" (a Site ID typed in Notion no
            // longer names a new card; it only points at an existing one)
            let id = titleSlug.indexOf(`${slug(brandName)}-`) === 0 ? titleSlug : `${slug(brandName)}-${titleSlug}`;
            while (data.projects.some((item) => item.id === id)) id = `${id}-n`;
            const size = SIZES.square;
            project = Object.assign({
              id: id, kind: 'project', brand: brandName, subtitle: '', layout: 'square', width: size[0], mediaHeight: size[1], x: 0, y: 0,
              tags: [], sectors: brandProject ? brandProject.sectors : [], clients: brandProject ? brandProject.clients : [brandName],
              thumbnail: { src: null }, video: { src: null, poster: null }, figma: null, description: '', properties: [],
              agency: brandProject ? brandProject.agency : null, fromNotion: true
            }, brandProject && brandProject.clientIcon ? { clientIcon: brandProject.clientIcon } : {});
            if (brandContent) applyContent(project, brandContent);
            data.projects.push(project);
          }
          // apply the row
          if (title) project.subtitle = title;
          ///////////////////////// START notion owns the media (NEW version 2.70) /////////////////////////
          // A row that has its own picture / video decides the card's media alone: the built-in
          // placeholder video from public/data/projects.json (first release, e.g. a Taco Bell clip on
          // avis-display-flow) no longer keeps playing on hover when the row only has a picture.
          // A row with no files at all still keeps the card's current media.
          if ((imageFiles.length || videoFiles.length) && !videoFiles.length && project.video && project.video.src && !/\.gif$/i.test(String(imageFiles[0] && imageFiles[0].name || ''))) {
            report.cards.push(`${label}: old video "${project.video.src}" dropped (the row has a picture only)`);
            console.log(`[scripts/rwsNotion.js:1002] ${label}: old video dropped ->`, project.video.src);
            project.video = { src: null, poster: null };
          }
          ///////////////////////// END notion owns the media (NEW version 2.70) /////////////////////////
          if (imageFiles.length) {
            const src = await saveFile(imageFiles[0].url, `card-${project.id}-${path.parse(imageFiles[0].name || 'image').name}`);
            noteVariants(src, row, imageFiles[0]);   // NEW (version 2.42)
            if (src && /\.gif$/i.test(src)) project.video = { src: src, poster: null };
            else if (src) project.thumbnail = { src: src };
          }
          if (videoFiles.length) {
            const src = await saveFile(videoFiles[0].url, `card-${project.id}-${path.parse(videoFiles[0].name || 'video').name}`);
            noteVariants(src, row, videoFiles[0]);   // NEW (version 2.42)
            if (src) project.video = { src: src, poster: null };
          }
          let shape = ratioSizes[ratio];
          if (!shape && isNew) shape = sizeKey(mediaSize((project.thumbnail && project.thumbnail.src) || (project.video && project.video.src) || ''));
          if (shape) {
            project.layout = shape;
            project.width = SIZES[shape][0];
            project.mediaHeight = SIZES[shape][1];
          }
          if (description) project.caption = description;
          // NEW (version 2.39): the Order number (if any) places the card on the Work page;
          // cards without one are shuffled there (rwsLanding.js)
          if (orderOf(row) > 0) project.order = orderOf(row); else delete project.order;
          report.cards.push(`${label} -> ${project.id}${isNew ? ' (NEW)' : ''}${shape ? ` ${ratio || shape}` : ''}${description ? ' + description' : ''}`);
          if (isNew) report.added.push(`${project.id} (Cards database)`);
        }
        log(`Cards database: ${cardRows.length} rows`, report.cards);
      }
      ///////////////////////// END cards database (NEW version 2.19) /////////////////////////

      ///////////////////////// START apply work brand logos (NEW version 2.59) /////////////////////////
      // Every card exists now (Work rows + Cards databases) -> each Work row's Brand logo goes on its
      // brand's pills / cards / books. Read side by side (small files). The Book "Brand" column
      // runs after this, so a book's own logo still wins for that brand.
      const logoResults = await Promise.all(workBrandLogos.map((item) => useBrandLogo(item.files, item.names, item.label)
        .then((logo) => `${item.label}: ${logo ? 'logo from Notion' : 'no file'}`)
        .catch((error) => `${item.label}: logo could not be read (${error.message})`)));
      log(`Work brand logos: ${workBrandLogos.length}`, logoResults);
      ///////////////////////// END apply work brand logos (NEW version 2.59) /////////////////////////

      ///////////////////////// START book database (NEW version 2.25) /////////////////////////
      // MODIFIED (version 2.33): the Book database is the WHOLE Books page — no code change for a new
      // book. Every Book row = one book:
      //   title (e.g. "AT&T")                 -> book brand (pill)
      //   Subtitle / Summary / Text            -> book subtitle (cursor label)
      //   Type                                 -> book type chip(s)      Tags / Expertise -> tags
      //   Prototype / Figma / Link (url)       -> the Figma prototype the book opens
      //   Cover / Thumbnail (files, optional)  -> cover picture (else the first page picture)
      //   Site ID                              -> links the row to a projects.json book (keeps its
      //                                           stacked sheets); empty = a NEW book "book-<title>"
      //   Status Drafts / Hidden               -> not on the site
      //   inside the row: a database (e.g. "AT&T") -> one row per page picture (Order, Status, Media)
      // As soon as the Book database has one published book, the Books page shows ONLY the Notion
      // books (projects.json books are the fallback when Notion cannot be read).
      if (settings.bookDatabaseId && api.queryDb && api.children) {
        const bookReport = [];
        let bookRows = [];
        let bookDbRead = false;
        try {
          bookRows = await api.queryDb(settings.bookDatabaseId);
          bookDbRead = true;
        } catch (error) {
          log('Book database could not be read — books keep their current steps', error.message);
        }
        const isOff = (value) => settings.hiddenValues.map(norm).includes(norm(value)) || settings.draftValues.map(norm).includes(norm(value));
        const notionBooks = [];
        for (const row of bookRows) {
          const rowName = titleOf(row);
          if (!rowName) { bookReport.push('(untitled row) skipped'); continue; }
          const siteId = asText(field(row, ['Site ID', 'SiteID', 'ID']));
          // MODIFIED (version 2.34): Status AND Publish are both checked (your Book has both columns)
          const rowStatus = [field(row, ['Status']), field(row, ['Publish'])].find((value) => isOff(value));
          if (rowStatus) { bookReport.push(`${rowName}: ${asText(rowStatus)} — not on the site`); continue; }
          // the matching projects.json book (keeps its stacked sheets), else a NEW book
          let book = (data.books || []).find((item) => (siteId && item.id === siteId) || (!siteId && norm(item.brand) === norm(rowName)));
          const isNew = !book;
          if (isNew) {
            const sameBrand = (data.projects || []).find((project) => norm(project.brand) === norm(rowName));
            book = {
              id: siteId || `book-${slug(rowName)}`, kind: 'book', layout: 'square', width: 840, mediaHeight: 840,
              brand: rowName, subtitle: '', bookTypes: [], tags: [], sectors: [], clients: [rowName],
              projects: [], sheets: [], steps: [], thumbnail: { src: null }, prototype: ''
            };
            if (sameBrand && sameBrand.clientIcon) book.clientIcon = sameBrand.clientIcon;
          } else {
            book = Object.assign({}, book);
          }
          // row columns (only the ones that are filled in replace the old value)
          const subtitle = asText(field(row, ['Subtitle', 'Summary', 'Text', 'Headline']));
          if (subtitle) book.subtitle = subtitle;
          const types = asList(field(row, ['Type', 'Book Type']));
          if (types.length) book.bookTypes = types;
          const tags = asList(field(row, ['Tags', 'Expertise', 'Tag']));
          if (tags.length) book.tags = tags;
          const link = asText(field(row, ['Prototype', 'Figma', 'Link', 'URL']));
          if (/^https?:\/\//.test(link)) book.prototype = link;
          const coverFiles = asArray(field(row, ['Cover', 'Thumbnail']));
          if (coverFiles.length) {
            const coverSrc = await saveFile(coverFiles[0].url, `book-${book.id}-cover`);
            if (coverSrc) book.thumbnail = { src: coverSrc };
          }
          ///////////////////////// START brand logo (NEW version 2.57) /////////////////////////
          // Book "Brand" column (a files column with the SVG logo): the logo of this brand EVERYWHERE —
          // pills, search chips, Preview cards — for books AND works of the same brand (it replaces the
          // logo file from assets/clients). Stored in the data as the file itself (data: link), so it
          // never expires like Notion's 1-hour file links.
          // MODIFIED (version 2.59): the work is done by useBrandLogo() (shared with the Work rows)
          const brandFiles = asArray(field(row, ['Brand', 'Logo']));
          if (brandFiles.length && brandFiles[0].url) {
            try {
              const names = Array.from(new Set([book.brand].concat(book.clients || [], rowName).filter(Boolean)));
              const logo = await useBrandLogo(brandFiles, names, book.brand);
              if (logo) book.clientIcon = logo;
              bookReport.push(`${book.brand}: Brand logo from Notion`);
            } catch (error) {
              bookReport.push(`${book.brand}: Brand logo could not be read (${error.message})`);
            }
          }
          ///////////////////////// END brand logo (NEW version 2.57) /////////////////////////
          ///////////////////////// START pages one level (MODIFIED version 2.34) /////////////////////////
          // the book's pages database sits RIGHT IN the row (any name, e.g. "AT&T") — one level;
          // the older two-level layout (a "... Pages" sub-page holding the database) still works
          const pageDbIds = [];
          try {
            const blocks = await api.children(row.id);
            for (const block of blocks) {
              if (block.type === 'child_database') pageDbIds.push(block.id);
          ///////////////////////// END pages one level (MODIFIED version 2.34) /////////////////////////
              if (block.type === 'child_page' && /pages$/i.test(block.child_page.title || '')) {
                (await api.children(block.id)).filter((item) => item.type === 'child_database').forEach((item) => pageDbIds.push(item.id));
              }
            }
          } catch (error) {
            bookReport.push(`${book.id}: page body could not be read (${error.message.slice(0, 80)})`);
          }
          const stepRows = [];
          for (const dbId of pageDbIds) {
            try { stepRows.push(...await api.queryDb(dbId)); } catch (error) { log(`Pages database of "${rowName}" could not be read`, error.message); }
          }
          const published = stepRows
            .filter((stepRow) => !isOff(field(stepRow, ['Status', 'Publish'])))
            // MODIFIED (version 2.37): Media holds any file (png, jpg, gif, webp, mp4, mov, webm); an
            // old Video / Image / Picture column is still read when Media is empty
            .map((stepRow) => ({ row: stepRow, order: Number(field(stepRow, ['Order', 'Step'])) || 0,
              files: [['Media'], ['Video', 'Videos'], ['Image', 'Picture']].map((names) => asArray(field(stepRow, names))).find((list) => list.length) || [] }))
            .filter((item) => item.files.length)
            ///////////////////////// START auto order (MODIFIED version 2.55) /////////////////////////
            // Pages go top to bottom without an Order column:
            //   1. Order (when a row has one)  2. the number the name starts with ("03 Spread 02" -> 3)
            //   3. the name, numbers read as numbers ("Spread 2" before "Spread 10")  4. when the row was made
            .map((item) => Object.assign(item, {
              name: String(titleOf(item.row) || '').trim(),   // the title column, whatever it is called
              made: Date.parse(item.row.created_time || '') || 0
            }))
            .sort((a, b) => {
              if (a.order || b.order) { if (!a.order) return 1; if (!b.order) return -1; if (a.order !== b.order) return a.order - b.order; }
              const lead = (text) => { const hit = /^\s*(\d+)/.exec(text); return hit ? Number(hit[1]) : Infinity; };
              if (lead(a.name) !== lead(b.name)) return lead(a.name) - lead(b.name);
              const byName = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
              return byName || a.made - b.made;
            });
            ///////////////////////// END auto order (MODIFIED version 2.55) /////////////////////////
          const steps = [];
          for (const item of published) {
            const src = await saveFile(item.files[0].url, `book-${book.id}-step-${String(item.order).padStart(2, '0')}`);
            noteVariants(src, item.row, item.files[0]);   // NEW (version 2.42)
            // NEW (version 2.37): a video page is { src, video: true } (rwsCard.js plays it); pictures stay plain paths
            const isVideoStep = /\.(mp4|mov|webm|m4v)(\?|$)/i.test(String(item.files[0].name || '')) || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(String(item.files[0].url || ''));
            if (src) steps.push(isVideoStep ? { src: src, video: true } : src);
          }
          if (steps.length) book.steps = steps;
          // MODIFIED (version 2.37): the cover picture = the first picture page (a video page is skipped)
          const firstPicture = (book.steps || []).find((step) => !(step && step.video));
          if (!book.thumbnail || !book.thumbnail.src) book.thumbnail = { src: firstPicture ? (firstPicture.src || firstPicture) : null };
          ///////////////////////// START empty books (NEW version 2.54) /////////////////////////
          // a Book row with no pages yet (e.g. a row made by mistake, "01 Front cover") is left off the
          // Books page — it was shown first as an empty book and pushed the real ones down
          if (!(book.steps || []).length) { bookReport.push(`${book.id}: left out — no pages with Media yet`); continue; }
          ///////////////////////// END empty books (NEW version 2.54) /////////////////////////
          notionBooks.push(book);
          bookReport.push(`${book.id}${isNew ? ' (NEW)' : ''}: ${steps.length ? `${steps.length} page(s) from Notion` : 'no published pages with Media'}${book.prototype ? ' + prototype' : ''}`);
        }
        if (bookDbRead && notionBooks.length) {
          data.books = notionBooks;   // the Notion table is the Books page
          bookReport.push(`Books page = ${notionBooks.length} Notion book(s)`);
        }
        log(`Book database: ${bookRows.length} row(s)`, bookReport);
        report.books = bookReport;   // NEW (version 2.35): shown in /api/projects _notion.books
      }
      ///////////////////////// END book database (NEW version 2.25) /////////////////////////

      // Remove hidden works everywhere they are referenced
      if (hiddenIds.size) {
        data.projects = data.projects.filter((project) => !hiddenIds.has(project.id));
        (data.agencies || []).forEach((agency) => { agency.stack = (agency.stack || []).filter((entry) => !hiddenIds.has(entry.id)); });
        (data.books || []).forEach((book) => { book.projects = (book.projects || []).filter((id) => !hiddenIds.has(id)); });
      }

      // Expertise chips: keep projects.json order, add new tags from Notion at the end
      const tagSet = new Set();
      data.projects.forEach((project) => (project.tags || []).forEach((tag) => tagSet.add(tag)));
      const known = (data.filters && data.filters.expertise) || [];
      if (data.filters) data.filters.expertise = known.filter((tag) => tagSet.has(tag)).concat(Array.from(tagSet).filter((tag) => !known.includes(tag)));

      data.media = mediaVariants;   // NEW (version 2.42): sized copies per file (wRoader picks one)
      data._notion = { syncedAt: new Date().toISOString(), pages: pages.length, matched: report.matched.length, added: report.added, hidden: report.hidden, skipped: report.skipped, cards: report.cards || [], books: report.books || '(no Book database set)' };   // MODIFIED (version 2.37): + cards (version 2.35: + books)
      log('Notion sync finished', report);
      return data;
    };

    return run();
  }
};

module.exports = RwsNotion;

///////////////////////// START cli (NEW version 2.2) /////////////////////////
// npm run notion            -> public/data/notion-cache.json (server serves it at start)
// npm run notion -- --bake  -> also writes the result into public/data/projects.json
if (require.main === module) {
  const rootDir = path.join(__dirname, '..');
  const configFile = path.join(rootDir, 'notion.config.json');
  const fileConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
  RwsNotion.load({
    token: process.env.NOTION_TOKEN || fileConfig.token || '',
    databaseId: process.env.NOTION_DATABASE_ID || fileConfig.databaseId || '',
    cardsDatabaseId: process.env.NOTION_CARDS_DATABASE_ID || fileConfig.cardsDatabaseId || '',   // NEW (version 2.19)
    bookDatabaseId: process.env.NOTION_BOOK_DATABASE_ID || fileConfig.bookDatabaseId || ''       // NEW (version 2.25)
  }).then((result) => {
    const cacheFile = path.join(rootDir, 'public', 'data', 'notion-cache.json');
    fs.writeFileSync(cacheFile, JSON.stringify(result, null, 2));
    console.log(`[rwsNotion.js] Saved ${cacheFile}`);
    if (process.argv.includes('--bake')) {
      fs.writeFileSync(path.join(rootDir, 'public', 'data', 'projects.json'), JSON.stringify(result, null, 2));
      console.log('[rwsNotion.js] Baked into public/data/projects.json');
    }
  }).catch((error) => {
    console.log('[rwsNotion.js] Notion sync failed', error.message);
    process.exitCode = 1;
  });
}
///////////////////////// END cli (NEW version 2.2) /////////////////////////
///////////////////////// END scripts/rwsNotion.js (NEW FILE — version 2.2) /////////////////////////
