///////////////////////// START scripts/notion-figma.js (NEW FILE — version 2.33) /////////////////////////
// MODIFIED (version 2.35): + Bloqu page, aliases (Google -> ChromeOS page)
// NEW FILE (version 2.33): scripts/notion-figma.js
// Purpose : Points every Work row's "Figma" link at ITS OWN PAGE of one Figma file (wrei_figma):
//             Work row "Avis"  ->  https://www.figma.com/design/<file>/wrei_figma?node-id=2-143928&p=f
//           The Details page "Explore File" viewer opens exactly that page (the page selector is
//           off in public/js/global.js file.designParams), so every project shows only its own page.
//           How a row finds its page: the row title (or its Brand / Site ID) matched to the page
//           name, ignoring spaces / case / symbols ("Four Seasons" -> "FourSeasons",
//           "Taco Bell" -> "TacoBell"). Rows with no matching page are listed and left as they are.
//           The page list is read live from Figma (needs .figma-token or FIGMA_TOKEN), so a new page
//           in wrei_figma needs no code change; without a token the built-in list below is used.
//           Never deletes anything. Old links are saved first in scripts/notion-figma-backup.json.
// Run     : npm run notion:figma -- --dry          (show old -> new for every row, change nothing)
//           npm run notion:figma                   (fill rows whose Figma cell is EMPTY)
//           npm run notion:figma -- --overwrite    (also replace links that point somewhere else)
//           npm run notion:figma -- --only=avis    (rows whose name contains "avis")
//           npm run notion:figma -- --file=<Figma file link>   (another Figma file)
// Needs   : notion.config.json (token + databaseId = the Work database)
// Usage   : RwsNotionFigma.run();

const https = require('https');   // Node built-in: HTTPS requests
const fs = require('fs');         // Node built-in: file system
const path = require('path');     // Node built-in: path helpers

// RwsNotionFigma -> modular object with ONE function: run(config)
const RwsNotionFigma = {
  run(config) {
    // log(): "[notion-figma.js:<line>] message"
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[notion-figma.js:${lineNumber}] ${message}`);
      else console.log(`[notion-figma.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings
    // ---------------------------------------------------------------
    const rootDir = path.join(__dirname, '..');
    const configFile = path.join(rootDir, 'notion.config.json');
    const fileConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
    const tokenFile = path.join(rootDir, '.figma-token');
    const argOf = (name) => { const hit = process.argv.find((arg) => arg.startsWith(`--${name}=`)); return hit ? hit.slice(name.length + 3) : ''; };
    const settings = Object.assign({
      token: process.env.NOTION_TOKEN || fileConfig.token || '',
      databaseId: process.env.NOTION_DATABASE_ID || fileConfig.databaseId || '',
      figmaToken: process.env.FIGMA_TOKEN || (fs.existsSync(tokenFile) ? fs.readFileSync(tokenFile, 'utf8').trim() : ''),
      fileLink: argOf('file') || 'https://www.figma.com/design/olXPg7fHrMRQbFAR7NYvCz/wrei_figma',
      only: argOf('only').toLowerCase(),
      dry: process.argv.includes('--dry'),
      overwrite: process.argv.includes('--overwrite'),
      column: 'Figma',
      notionVersion: '2022-06-28',
      requestGapMs: 340,
      backupFile: path.join(__dirname, 'notion-figma-backup.json'),
      // NEW (version 2.35): row name -> Figma page name when they differ (lower-case, letters + numbers)
      aliases: { google: 'ChromeOS', googlechromeos: 'ChromeOS', fifaxdf: 'FiFA' },
      // wrei_figma pages (read 2026-12-01, + Bloqu 2026-12-02) — used only when Figma cannot be asked (no token)
      knownPages: [
        ['49:27651', 'Wrei'], ['1:120175', 'Aeir'], ['0:1', 'ABG'], ['2:141972', 'AMI'], ['2:143927', 'ATT'],
        ['2:143928', 'Avis'], ['2:116276', 'Budget'], ['2022:125454', 'Bloqu'], ['2:202082', 'Canoo'], ['1:171063', 'Chase'],
        ['2:59760', 'ChromeOS'], ['2:202083', 'Dreamforce2025'], ['2:202084', 'Dreamforce2026'], ['13:270573', 'Feeld'],
        ['2:202086', 'FF01'], ['2:202087', 'FiFA'], ['2:202088', 'FourSeasons'], ['2:202103', 'RWS'],
        ['2:202089', 'LaCultura'], ['2:202085', 'FedEx'], ['2:202090', 'Medialink'], ['2:202091', 'Neumad'],
        ['2:202093', 'Nike'], ['2:202094', 'Noblr'], ['2:202095', 'Ourrs'], ['2:202096', 'Qualcomm'],
        ['2:202097', 'Robovac'], ['2:202098', 'Salesforce'], ['2:202099', 'Samsung'], ['2:202100', 'SanDiegoZoo'],
        ['2:202101', 'ServiceNow'], ['2:202102', 'Spaces'], ['2:202104', 'TacoBell'], ['2:202105', 'UCI'],
        ['2:202106', 'UFC'], ['2:202107', 'Wemaste']
      ]
    }, config || {});
    const fileKey = (settings.fileLink.match(/figma\.com\/(?:design|file)\/([A-Za-z0-9]{10,})/) || [])[1] || '';
    const fileBase = settings.fileLink.split('?')[0];
    log('Starting', { file: fileKey, dry: settings.dry, overwrite: settings.overwrite, only: settings.only || '(all rows)', figmaToken: settings.figmaToken ? '(set)' : '(none — built-in page list)' });

    // ---------------------------------------------------------------
    // 2. Requests (Notion JSON + Figma page list)
    // ---------------------------------------------------------------
    const norm = (text) => String(text || '').toLowerCase().replace(/&/g, '').replace(/[^a-z0-9]/g, '');
    const plain = (rich) => (rich || []).map((part) => part.plain_text || '').join('').trim();
    let lastCall = 0;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const getJson = (url, headers, method, body) => new Promise((resolve, reject) => {
      const payload = body ? Buffer.from(JSON.stringify(body)) : null;
      const allHeaders = Object.assign({}, headers, payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {});
      const req = https.request(url, { method: method || 'GET', headers: allHeaders }, (response) => {
        let text = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => { text += chunk; });
        response.on('end', () => {
          if (response.statusCode < 200 || response.statusCode >= 300) { reject(new Error(`${method || 'GET'} ${url.split('?')[0]} -> HTTP ${response.statusCode} ${text.slice(0, 200)}`)); return; }
          try { resolve(text ? JSON.parse(text) : {}); } catch (error) { reject(error); }
        });
      });
      req.on('error', reject);
      if (payload) req.write(payload);
      req.end();
    });
    const notion = async (method, apiPath, body) => {
      const gap = settings.requestGapMs - (Date.now() - lastCall);
      if (gap > 0) await wait(gap);
      lastCall = Date.now();
      return getJson(`https://api.notion.com/v1/${apiPath}`, { Authorization: `Bearer ${settings.token}`, 'Notion-Version': settings.notionVersion }, method, body);
    };

    // ---------------------------------------------------------------
    // 3. Run
    // ---------------------------------------------------------------
    return (async () => {
      if (!settings.token || !settings.databaseId) throw new Error('notion.config.json needs "token" and "databaseId" (the Work database)');
      if (!fileKey) throw new Error(`--file is not a Figma design link: ${settings.fileLink}`);

      // 3a. the pages of the Figma file
      let pages = settings.knownPages.map(([id, name]) => ({ id, name }));
      if (settings.figmaToken) {
        try {
          const file = await getJson(`https://api.figma.com/v1/files/${fileKey}?depth=1`, { 'X-Figma-Token': settings.figmaToken });
          pages = ((file.document && file.document.children) || []).map((page) => ({ id: page.id, name: page.name }));
          log(`Figma pages read live: ${pages.length}`);
        } catch (error) {
          log('Figma page list could not be read — using the built-in list', error.message.slice(0, 160));
        }
      }
      const linkOf = (page) => `${fileBase}?node-id=${page.id.replace(':', '-')}&p=f`;

      // 3b. the Work rows
      const work = await notion('GET', `databases/${settings.databaseId}`);
      const columnName = Object.keys(work.properties).find((name) => norm(name) === norm(settings.column))
        || Object.keys(work.properties).find((name) => /figma/i.test(name) && work.properties[name].type === 'url');
      if (!columnName) {
        log(`Work has no "${settings.column}" url column — adding it${settings.dry ? ' (dry run)' : ''}`);
        if (!settings.dry) await notion('PATCH', `databases/${settings.databaseId}`, { properties: { [settings.column]: { url: {} } } });
      }
      const column = columnName || settings.column;
      if (columnName && work.properties[columnName].type !== 'url') throw new Error(`"${columnName}" is a ${work.properties[columnName].type} column — make it a URL column in Notion first`);
      const rows = [];
      let cursor;
      do {
        const result = await notion('POST', `databases/${settings.databaseId}/query`, Object.assign({ page_size: 100 }, cursor ? { start_cursor: cursor } : {}));
        rows.push(...result.results);
        cursor = result.has_more ? result.next_cursor : null;
      } while (cursor);
      log(`Work rows: ${rows.length}`);

      // 3c. match, back up, write
      const report = { set: [], kept: [], noPage: [] };
      const backup = fs.existsSync(settings.backupFile) ? JSON.parse(fs.readFileSync(settings.backupFile, 'utf8')) : {};
      for (const row of rows) {
        const titleKey = Object.keys(row.properties).find((name) => row.properties[name].type === 'title');
        const title = titleKey ? plain(row.properties[titleKey].title) : '';
        if (!title || (settings.only && title.toLowerCase().indexOf(settings.only) === -1)) continue;
        const brandProp = Object.keys(row.properties).find((name) => /^brand$/i.test(name));
        const brand = brandProp ? (row.properties[brandProp].select ? row.properties[brandProp].select.name : plain(row.properties[brandProp].rich_text)) : '';
        // "Avis: Luxury Car Rental" -> "Avis"; also tries the full title and the Brand column
        const candidates = [title, title.split(/[:|–-]/)[0], brand].map(norm).filter(Boolean);
        const aliasName = candidates.map((name) => settings.aliases[name]).find(Boolean);   // NEW (version 2.35)
        const page = (aliasName && pages.find((item) => norm(item.name) === norm(aliasName)))
          || pages.find((item) => candidates.includes(norm(item.name)))
          || pages.find((item) => candidates.some((name) => name.indexOf(norm(item.name)) === 0 && norm(item.name).length > 2));
        const old = (row.properties[column] && row.properties[column].url) || '';
        if (!page) { report.noPage.push(title); continue; }
        const link = linkOf(page);
        if (old === link) { report.kept.push(`${title} (already ${page.name})`); continue; }
        if (old && !settings.overwrite) { report.kept.push(`${title}: has a link — add --overwrite to point it at "${page.name}"`); continue; }
        log(`${title} -> page "${page.name}"${settings.dry ? ' (dry run)' : ''}`, old ? { old: old } : undefined);
        if (settings.dry) { report.set.push(`${title} -> ${page.name}`); continue; }
        if (old) { backup[row.id] = { title: title, old: old, savedAt: new Date().toISOString() }; fs.writeFileSync(settings.backupFile, `${JSON.stringify(backup, null, 2)}\n`); }
        await notion('PATCH', `pages/${row.id}`, { properties: { [column]: { url: link } } });
        report.set.push(`${title} -> ${page.name}`);
      }
      log('Done', report);
      if (report.noPage.length) log('No page with that name in the Figma file — rename the row or the page, or paste the link by hand', report.noPage);
      return report;
    })().catch((error) => {
      log('Stopped', error.message);
      process.exitCode = 1;
    });
  }
};

module.exports = RwsNotionFigma;
if (require.main === module) RwsNotionFigma.run();
///////////////////////// END scripts/notion-figma.js (NEW FILE — version 2.33) /////////////////////////
