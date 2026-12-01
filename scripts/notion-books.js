///////////////////////// START scripts/notion-books.js (NEW FILE — version 2.25) /////////////////////////
// MODIFIED (version 2.34): one level — a book's pages database sits right in its Book row (e.g. Book -> AT&T -> "AT&T");
//   any database in the row is found; --two-level makes the old "<Book> Pages" sub-page instead
// MODIFIED (version 2.32): --book=<link> fills a Book database you made yourself (saved to notion.config.json);
//   Notion Status columns (status type) are filled with their Published option
// MODIFIED (version 2.31): when Work's parent page cannot be read, the script lists the shared pages
//   (ready-to-run --parent lines) before it stops
// NEW FILE (version 2.25): scripts/notion-books.js
// Purpose : Notion "Book" database = the data for the Books page, built the same way as Work
//           (Figma 485:69261 book_assets, Notion layout from Figma 448:339584):
//             1. Renames your current brand database "Book" -> "Work" (title only — same database,
//                same rows, same id; notion.config.json databaseId keeps working)
//             2. Makes a NEW database "Book" next to it (same parent page) with the SAME columns as
//                Work (copied from it), plus Site ID / Status / Prototype if Work has none
//             3. One row per book that has step pictures (projects.json books[].steps — now only
//                AT&T "Midfunnel Cases"):
//                  Book row "AT&T"  ->  page "AT&T Pages"  ->  heading "Page"  ->  database "AT&T Pages"
//                    one row per step picture (Figma ATT/Book/Pages 485:65025, Step=01 ... Step=13):
//                      Name         "01 Front cover" / "02 Spread" ... / "13 Back cover"
//                      Status       Published / Drafts (Drafts = left out of the book)
//                      Summary      short label
//                      Description  your notes
//                      Media        the step picture (uploaded from public/assets/books/<book id>/)
//                      Order        the page order (1 = front cover)
//                Site ID on the Book row = the book's id on the site; Prototype = the Figma prototype
//                that opens when the book is clicked
//             4. Saves the new database id as "bookDatabaseId" in notion.config.json, so the server
//                (and npm run notion) read it on the next sync
//           Safe to run again: an existing Book database, book row, Pages database and step rows
//           (same Order) are reused — only what is missing is added. Never deletes or trashes anything.
// Run     : npm run notion:books -- --dry              (list what it would do, change nothing)
//           npm run notion:books                       (do it)
//           npm run notion:books -- --no-rename        (leave the database title "Book")
//           npm run notion:books -- --no-media         (rows without uploading the pictures)
//           npm run notion:books -- --only=att         (books whose id / brand contains "att")
//           npm run notion:books -- --parent=<page link or id>   (put "Book" under this page instead)
//           npm run notion:books -- --book=<Book database link> --no-rename   (NEW version 2.32: fill YOUR Book database)
// Needs   : notion.config.json (token + databaseId). The integration needs Read + Insert + Update content.
// Usage   : RwsNotionBooks.run();

const https = require('https');   // Node built-in: HTTPS requests
const fs = require('fs');         // Node built-in: file system
const path = require('path');     // Node built-in: path helpers

// RwsNotionBooks -> modular object with ONE function: run(config)
const RwsNotionBooks = {
  run(config) {
    // log(): "[notion-books.js:<line>] message"
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[notion-books.js:${lineNumber}] ${message}`);
      else console.log(`[notion-books.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings
    // ---------------------------------------------------------------
    const rootDir = path.join(__dirname, '..');
    const configFile = path.join(rootDir, 'notion.config.json');
    const fileConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
    const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
    const parentArg = process.argv.find((arg) => arg.startsWith('--parent='));
    const bookArg = process.argv.find((arg) => arg.startsWith('--book='));   // NEW (version 2.32): your own Book database
    const settings = Object.assign({
      token: process.env.NOTION_TOKEN || fileConfig.token || '',
      databaseId: process.env.NOTION_DATABASE_ID || fileConfig.databaseId || '',            // the brand database (-> "Work")
      // MODIFIED (version 2.32): --book=<link> (a Book database you made yourself) wins over the saved id
      bookDatabaseId: (bookArg ? bookArg.slice('--book='.length) : '') || process.env.NOTION_BOOK_DATABASE_ID || fileConfig.bookDatabaseId || '',
      bookFromArg: Boolean(bookArg),
      parentPageId: parentArg ? parentArg.slice('--parent='.length) : '',
      publicDir: path.join(rootDir, 'public'),
      only: onlyArg ? onlyArg.slice('--only='.length).toLowerCase() : '',
      dry: process.argv.includes('--dry'),
      rename: !process.argv.includes('--no-rename'),
      media: !process.argv.includes('--no-media'),
      oneLevel: !process.argv.includes('--two-level'),   // NEW (version 2.34): pages database right in the book row
      workTitle: 'Work',
      bookTitle: 'Book',
      notionVersion: '2022-06-28',
      requestGapMs: 340,                 // Notion: ~3 requests per second
      singleMaxBytes: 20 * 1024 * 1024,  // bigger files go up in parts
      partBytes: 10 * 1024 * 1024,
      // column types Notion lets an integration create (the rest are listed and skipped)
      copyTypes: ['title', 'rich_text', 'number', 'select', 'multi_select', 'date', 'people', 'files', 'checkbox', 'url', 'email', 'phone_number']
    }, config || {});
    log('Starting', {
      work: settings.databaseId ? `${settings.databaseId.slice(0, 6)}…` : '(missing)',
      book: settings.bookDatabaseId ? `${settings.bookDatabaseId.slice(0, 6)}…` : '(new)',
      only: settings.only || '(all books with steps)', dry: settings.dry, rename: settings.rename, media: settings.media
    });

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
          const boundary = `----rwsbooks${Date.now().toString(16)}`;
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
                : response.statusCode === 404 ? ' -> share the Work database (and its parent page) with your integration' : '';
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
    const plain = (rich) => (rich || []).map((part) => part.plain_text || '').join('').trim();
    const textOf = (page, column) => {
      const prop = (page.properties || {})[column];
      if (!prop) return '';
      if (prop.type === 'title') return plain(prop.title);
      if (prop.type === 'rich_text') return plain(prop.rich_text);
      if (prop.type === 'number') return prop.number === null || prop.number === undefined ? '' : String(prop.number);
      return '';
    };
    const text = (value) => ({ rich_text: [{ text: { content: String(value || '').slice(0, 1900) } }] });
    const titleText = (value) => [{ type: 'text', text: { content: String(value || '') } }];
    const idFrom = (value) => {
      const hit = String(value || '').split('?')[0].replace(/-/g, '').match(/([0-9a-f]{32})$/i);
      return hit ? hit[1] : String(value || '');
    };
    // stepLabel(): Figma Step=01 closed cover, Step=02..12 open spreads, the last one the back cover
    const stepLabel = (index, total) => {
      if (index === 0) return 'Front cover';
      if (index === total - 1) return 'Back cover';
      return `Spread ${String(index).padStart(2, '0')}`;
    };

    // The "<Book> Pages" database (same layout as "<Brand> Works", minus Aspect Ratio / Site ID)
    const pagesProperties = {
      Name: { title: {} },
      Status: { select: { options: [{ name: 'Published', color: 'green' }, { name: 'Drafts', color: 'gray' }] } },
      Summary: { rich_text: {} },
      Description: { rich_text: {} },
      Media: { files: {} },
      Order: { number: {} }
    };

    // ---------------------------------------------------------------
    // 4. Run
    // ---------------------------------------------------------------
    const runAll = async () => {
      if (!settings.token || !settings.databaseId) throw new Error('Missing Notion token / databaseId (notion.config.json)');
      await request('GET', 'users/me');   // token check first
      const report = { renamed: false, bookDatabase: '', columnsCopied: [], columnsSkipped: [], booksMade: [], booksReused: [], pagesMade: [], stepsAdded: [], stepsAlreadyThere: 0, failed: [] };

      // 4a. The brand database -> "Work"
      const work = await request('GET', `databases/${settings.databaseId}`);
      const workTitle = plain(work.title);
      log('Brand database', { title: workTitle, columns: Object.keys(work.properties || {}).length });
      if (settings.rename && workTitle !== settings.workTitle) {
        log(`  rename "${workTitle}" -> "${settings.workTitle}"${settings.dry ? ' (dry run)' : ''}`);
        if (!settings.dry) await request('PATCH', `databases/${settings.databaseId}`, { title: titleText(settings.workTitle) });
        report.renamed = true;
      }

      // 4b. The "Book" database: reuse (notion.config.json bookDatabaseId) or make it next to Work
      let bookDb = null;
      if (settings.bookDatabaseId) {
        try {
          bookDb = await request('GET', `databases/${idFrom(settings.bookDatabaseId)}`);
          log('Book database found (bookDatabaseId)', plain(bookDb.title));
          ///////////////////////// START save --book (NEW version 2.32) /////////////////////////
          // remember the Book database given with --book= (server.js + Vercel read bookDatabaseId)
          if (settings.bookFromArg && fileConfig.bookDatabaseId !== bookDb.id) {
            if (settings.dry) log('  would save bookDatabaseId in notion.config.json (dry run)', bookDb.id);
            else {
              fs.writeFileSync(configFile, `${JSON.stringify(Object.assign({}, fileConfig, { bookDatabaseId: bookDb.id }), null, 2)}\n`);
              log('  saved bookDatabaseId in notion.config.json — also add it to Vercel as NOTION_BOOK_DATABASE_ID', bookDb.id);
            }
          }
          ///////////////////////// END save --book (NEW version 2.32) /////////////////////////
        } catch (error) {
          // MODIFIED (version 2.32): a Book database given with --book must open — never make a second one
          if (settings.bookFromArg) throw new Error(`The Book database from --book could not be opened. In Notion: open Book, ⋯ > Connections > add your integration, then run again. (${error.message.slice(0, 120)})`);
          log('bookDatabaseId in notion.config.json could not be opened — a new Book database will be made', error.message.slice(0, 160));
        }
      }
      // same columns as Work (types an integration may create), plus Site ID / Status / Prototype
      const bookProperties = {};
      Object.entries(work.properties || {}).forEach(([name, prop]) => {
        if (!settings.copyTypes.includes(prop.type)) { report.columnsSkipped.push(`${name} (${prop.type})`); return; }
        const conf = {};
        if (prop.type === 'select' || prop.type === 'multi_select') conf.options = (prop[prop.type].options || []).map((option) => ({ name: option.name, color: option.color }));
        if (prop.type === 'number') conf.format = (prop.number && prop.number.format) || 'number';
        bookProperties[name] = { [prop.type]: conf };
        report.columnsCopied.push(name);
      });
      const hasName = (pattern) => Object.keys(bookProperties).find((name) => pattern.test(name));
      if (!hasName(/^site ?id$/i)) bookProperties['Site ID'] = { rich_text: {} };
      if (!hasName(/^(status|publish)$/i)) bookProperties.Status = { select: { options: [{ name: 'Published', color: 'green' }, { name: 'Drafts', color: 'gray' }] } };
      if (!Object.keys(bookProperties).find((name) => /prototype|figma|link/i.test(name) && bookProperties[name].url)) bookProperties.Prototype = { url: {} };
      if (report.columnsSkipped.length) log('Work columns Notion does not let an integration copy (add them by hand if you want them)', report.columnsSkipped);

      if (!bookDb) {
        // find the page Work lives on (walk up through blocks), or --parent
        let parentPageId = settings.parentPageId ? idFrom(settings.parentPageId) : '';
        let parent = work.parent || {};
        for (let hops = 0; !parentPageId && hops < 5; hops += 1) {
          if (parent.type === 'page_id') { parentPageId = parent.page_id; break; }
          if (parent.type !== 'block_id') break;
          try {
            const block = await request('GET', `blocks/${parent.block_id}`);
            parent = block.parent || {};
          } catch (error) {
            log('  could not read the parent block', error.message.slice(0, 160));
            break;
          }
        }
        ///////////////////////// START parent help (NEW version 2.31) /////////////////////////
        // Work sits inside a block (a column, toggle or synced block) on a page that is not shared
        // with the integration, so Notion answers 404. List the pages the integration CAN use so the
        // --parent value can be copied straight from the console.
        if (!parentPageId) {
          try {
            const found = await request('POST', 'search', { filter: { property: 'object', value: 'page' }, page_size: 50 });
            const pages = (found.results || [])
              .filter((page) => page.parent && page.parent.type !== 'database_id')   // skip database rows
              .map((page) => {
                const titleProp = Object.values(page.properties || {}).find((prop) => prop.type === 'title');
                return { title: titleProp ? plain(titleProp.title) || '(untitled)' : '(untitled)', parent: `npm run notion:books -- --parent=${page.id.replace(/-/g, '')}` };
              });
            log(pages.length
              ? 'Pages this integration can use — pick the one that should hold "Book" and run its line:'
              : 'This integration cannot see any page yet (only databases). Share a page with it first.', pages);
          } catch (error) {
            log('  could not list the shared pages', error.message.slice(0, 160));
          }
        }
        ///////////////////////// END parent help (NEW version 2.31) /////////////////////////
        if (!parentPageId) {
          throw new Error(`The Work database's parent (${parent.type || 'unknown'}) is not a page this integration can use. In Notion: open the page that holds Work, ⋯ > Connections > add your integration, copy its link, then run: npm run notion:books -- --parent=<that link>`);
        }
        log(`Creating database "${settings.bookTitle}"${settings.dry ? ' (dry run)' : ''}`, { columns: Object.keys(bookProperties) });
        if (!settings.dry) {
          bookDb = await request('POST', 'databases', {
            parent: { type: 'page_id', page_id: parentPageId },
            title: titleText(settings.bookTitle),
            is_inline: Boolean(work.is_inline),
            properties: bookProperties
          });
          // remember it for the server / npm run notion (other keys in the file are kept as they are)
          const nextConfig = Object.assign({}, fileConfig, { bookDatabaseId: bookDb.id });
          fs.writeFileSync(configFile, `${JSON.stringify(nextConfig, null, 2)}\n`);
          log('Saved bookDatabaseId in notion.config.json');
        }
      } else {
        // bring an existing Book database up to date (adds missing columns only)
        const missing = {};
        Object.entries(bookProperties).forEach(([name, conf]) => { if (!bookDb.properties[name] && !conf.title) missing[name] = conf; });
        if (Object.keys(missing).length) {
          log('Book database: adding missing columns', Object.keys(missing));
          if (!settings.dry) await request('PATCH', `databases/${bookDb.id}`, { properties: missing });
        }
      }
      report.bookDatabase = bookDb ? bookDb.id : '(dry run — not made)';
      const bookColumns = bookDb ? bookDb.properties : bookProperties;
      const titleColumn = Object.keys(bookColumns).find((name) => (bookColumns[name].type || Object.keys(bookColumns[name])[0]) === 'title') || 'Name';
      const siteIdColumn = Object.keys(bookColumns).find((name) => /^site ?id$/i.test(name)) || 'Site ID';
      const statusColumn = Object.keys(bookColumns).find((name) => /^(status|publish)$/i.test(name)) || 'Status';
      const linkColumn = Object.keys(bookColumns).find((name) => /prototype|figma|link/i.test(name) && (bookColumns[name].type === 'url' || bookColumns[name].url)) || 'Prototype';

      // 4c. The books to add: projects.json books[] with step pictures
      const data = JSON.parse(fs.readFileSync(path.join(settings.publicDir, 'data', 'projects.json'), 'utf8'));
      const books = (data.books || []).filter((book) => Array.isArray(book.steps) && book.steps.length)
        .filter((book) => !settings.only || `${book.id} ${book.brand}`.toLowerCase().indexOf(settings.only) !== -1);
      log(`Books with step pictures: ${books.length}`, books.map((book) => `${book.id} (${book.steps.length} steps)`));
      const existingRows = bookDb ? await queryAll(bookDb.id) : [];

      for (const book of books) {
        const rowName = book.brand;
        try {
          // the book row (matched by Site ID, else by title)
          let row = existingRows.find((item) => textOf(item, siteIdColumn) === book.id)
            || existingRows.find((item) => !textOf(item, siteIdColumn) && textOf(item, titleColumn) === rowName);
          const prototype = String(book.prototype || '').replace('://embed.figma.com/', '://www.figma.com/');
          if (row) {
            report.booksReused.push(rowName);
            log(`${rowName}: book row found`);
          } else {
            log(`${rowName}: new book row (Site ID ${book.id})${settings.dry ? ' (dry run)' : ''}`);
            if (settings.dry) { report.booksMade.push(rowName); log(`  would make page "${rowName} Pages" + its database + ${book.steps.length} step row(s)`); continue; }
            const properties = { [titleColumn]: { title: titleText(rowName) }, [siteIdColumn]: text(book.id) };
            const statusType = bookColumns[statusColumn] && (bookColumns[statusColumn].type || Object.keys(bookColumns[statusColumn])[0]);
            if (statusType === 'select') properties[statusColumn] = { select: { name: 'Published' } };
            ///////////////////////// START status column (NEW version 2.32) /////////////////////////
            // a Notion "Status" column (status type) only takes an option it already has
            if (statusType === 'status') {
              const options = ((bookColumns[statusColumn].status || {}).options || []).map((option) => option.name);
              const pick = options.find((name) => /^published$/i.test(name)) || options.find((name) => /done|live|complete/i.test(name));
              if (pick) properties[statusColumn] = { status: { name: pick } };
              else log(`  "${statusColumn}" has no Published option — left empty`, options);
            }
            ///////////////////////// END status column (NEW version 2.32) /////////////////////////
            if (prototype && bookColumns[linkColumn]) properties[linkColumn] = { url: prototype };
            row = await request('POST', 'pages', { parent: { database_id: bookDb.id }, properties: properties });
            report.booksMade.push(rowName);
          }

          // the "<Book> Pages" database (in the row, or inside a "... Pages" page)
          let pagesDbId = null;
          let pagesPageId = null;
          const rowBlocks = await childrenOf(row.id);
          // MODIFIED (version 2.34): any database right in the row is the book's pages (one level, e.g. "AT&T")
          const inRow = rowBlocks.find((block) => block.type === 'child_database');
          if (inRow) pagesDbId = inRow.id;
          const pagesPage = rowBlocks.find((block) => block.type === 'child_page' && /pages$/i.test(block.child_page.title || ''));
          if (!pagesDbId && pagesPage) {
            pagesPageId = pagesPage.id;
            const inPage = (await childrenOf(pagesPage.id)).find((block) => block.type === 'child_database');
            if (inPage) pagesDbId = inPage.id;
          }
          if (!pagesDbId) {
            if (settings.dry) { log(`  would make page "${rowName} Pages" + its database + ${book.steps.length} step row(s)`); continue; }
            ///////////////////////// START one level (MODIFIED version 2.34) /////////////////////////
            // new books: the pages database goes straight into the book row, named after the book
            // (Book -> AT&T -> database "AT&T"); no "<Book> Pages" sub-page any more
            if (!pagesPageId && settings.oneLevel) {
              const db = await request('POST', 'databases', {
                parent: { type: 'page_id', page_id: row.id },
                title: titleText(rowName),
                is_inline: true,
                properties: pagesProperties
              });
              pagesDbId = db.id;
              log(`  database "${rowName}" made in the book row`);
            }
            ///////////////////////// END one level (MODIFIED version 2.34) /////////////////////////
            if (!pagesDbId && !pagesPageId) {
              const page = await request('POST', 'pages', {
                parent: { page_id: row.id },
                properties: { title: { title: titleText(`${rowName} Pages`) } },
                children: [{ object: 'block', type: 'heading_2', heading_2: { rich_text: [{ type: 'text', text: { content: 'Page' } }] } }]
              });
              pagesPageId = page.id;
              report.pagesMade.push(`${rowName} Pages`);
              log(`  page "${rowName} Pages" made`);
            }
            if (!pagesDbId) {
            const db = await request('POST', 'databases', {
              parent: { type: 'page_id', page_id: pagesPageId },
              title: titleText(`${rowName} Pages`),
              is_inline: true,
              properties: pagesProperties
            });
            pagesDbId = db.id;
            log(`  database "${rowName} Pages" made`);
            }
          }

          // one row per step picture (Order already there -> skipped)
          const have = new Set(settings.dry && !pagesDbId ? [] : (await queryAll(pagesDbId)).map((item) => textOf(item, 'Order')).filter(Boolean));
          for (let index = 0; index < book.steps.length; index += 1) {
            const order = index + 1;
            if (have.has(String(order))) { report.stepsAlreadyThere += 1; continue; }
            const src = typeof book.steps[index] === 'string' ? book.steps[index] : book.steps[index].src;
            const label = stepLabel(index, book.steps.length);
            const file = path.join(settings.publicDir, src);
            log(`  step ${String(order).padStart(2, '0')} "${label}"`, fs.existsSync(file) ? src : `${src} (file missing)`);
            if (settings.dry) continue;
            const properties = {
              Name: { title: titleText(`${String(order).padStart(2, '0')} ${label}`) },
              Status: { select: { name: 'Published' } },
              Summary: text(label),
              Order: { number: order }
            };
            try {
              if (settings.media && fs.existsSync(file)) {
                const name = `${book.id}-step-${String(order).padStart(2, '0')}${path.extname(file)}`;
                properties.Media = { files: [{ type: 'file_upload', file_upload: { id: await uploadFile(file, name) }, name: name }] };
              }
              await request('POST', 'pages', { parent: { database_id: pagesDbId }, properties: properties });
              report.stepsAdded.push(`${book.id} #${order}`);
            } catch (error) {
              report.failed.push(`${book.id} step ${order}: ${error.message.slice(0, 160)}`);
              log(`  FAILED step ${order}`, error.message.slice(0, 200));
              if (/HTTP 401/.test(error.message)) throw error;
            }
          }
        } catch (error) {
          report.failed.push(`${rowName}: ${error.message.slice(0, 160)}`);
          log(`FAILED ${rowName}`, error.message.slice(0, 220));
          if (/HTTP 401/.test(error.message)) break;
        }
      }

      log('Done', {
        renamedToWork: report.renamed, bookDatabase: report.bookDatabase, columnsCopied: report.columnsCopied.length, columnsSkipped: report.columnsSkipped,
        booksMade: report.booksMade, booksReused: report.booksReused, pagesMade: report.pagesMade.length,
        stepRowsAdded: report.stepsAdded.length, stepRowsAlreadyThere: report.stepsAlreadyThere, failed: report.failed
      });
      if (!settings.dry) log('In Notion: Book -> AT&T -> "AT&T Pages" -> click a page. Then open http://localhost:3000/api/notion/refresh');
      return report;
    };

    return runAll().catch((error) => {
      log('Stopped', error.message);
      process.exitCode = 1;
    });
  }
};

module.exports = RwsNotionBooks;
if (require.main === module) RwsNotionBooks.run();
///////////////////////// END scripts/notion-books.js (NEW FILE — version 2.25) /////////////////////////
