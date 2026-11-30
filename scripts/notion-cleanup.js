///////////////////////// START scripts/notion-cleanup.js (NEW FILE — version 2.5.2) /////////////////////////
// NEW FILE (version 2.5.2): scripts/notion-cleanup.js
// Purpose : Removes ONLY the extra per-card rows that `npm run notion:assets` (version 2.3) added
//           to your Book database, so each brand has one row again (Figma annotation: "all cards
//           with the same brand has the same details page").
// Safety  : - Your ORIGINAL rows (scripts/notion-originals.json — ids from your Notion export) are
//             NEVER touched, whatever their title
//           - A row is only a candidate when it is NOT an original, WAS created by this
//             integration, and has the same brand as an original row
//           - Default is a DRY RUN: it only lists what it would do. Add --confirm to act.
//           - "Act" = move to the Notion Trash (restorable for 30 days), never a permanent delete
// Run     : npm run notion:cleanup                 (dry run — lists the rows)
//           npm run notion:cleanup -- --confirm    (moves those rows to the Trash)
// Usage   : RwsNotionCleanup.run();

const https = require('https');   // Node built-in: HTTPS requests
const fs = require('fs');         // Node built-in: file system
const path = require('path');     // Node built-in: path helpers

// RwsNotionCleanup -> modular object with ONE function: run(config)
const RwsNotionCleanup = {
  run(config) {
    // log(): "[notion-cleanup.js:<line>] message"
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[notion-cleanup.js:${lineNumber}] ${message}`);
      else console.log(`[notion-cleanup.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings
    // ---------------------------------------------------------------
    const rootDir = path.join(__dirname, '..');
    const configFile = path.join(rootDir, 'notion.config.json');
    const fileConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
    const settings = Object.assign({
      token: process.env.NOTION_TOKEN || fileConfig.token || '',
      databaseId: process.env.NOTION_DATABASE_ID || fileConfig.databaseId || '',
      confirm: process.argv.includes('--confirm'),
      originalsFile: path.join(__dirname, 'notion-originals.json'),
      notionVersion: '2022-06-28'
    }, config || {});
    const originals = JSON.parse(fs.readFileSync(settings.originalsFile, 'utf8')).rows;
    const isOriginal = (id) => Boolean(originals[String(id).replace(/-/g, '')]);
    log('Starting', { mode: settings.confirm ? 'CONFIRM — rows will be moved to the Notion Trash' : 'DRY RUN — nothing changes', originals: Object.keys(originals).length });

    // ---------------------------------------------------------------
    // 2. Notion request (JSON)
    // ---------------------------------------------------------------
    const request = (method, apiPath, body) => new Promise((resolve, reject) => {
      const payload = body ? Buffer.from(JSON.stringify(body)) : null;
      const headers = { Authorization: `Bearer ${settings.token}`, 'Notion-Version': settings.notionVersion };
      if (payload) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = payload.length; }
      const req = https.request(`https://api.notion.com/v1/${apiPath}`, { method, headers }, (response) => {
        let text = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => { text += chunk; });
        response.on('end', () => {
          if (response.statusCode < 200 || response.statusCode >= 300) return reject(new Error(`HTTP ${response.statusCode} ${text.slice(0, 200)}`));
          try { resolve(JSON.parse(text)); } catch (error) { reject(error); }
        });
      });
      req.on('error', reject);
      if (payload) req.write(payload);
      req.end();
    });
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const norm = (text) => String(text || '').toLowerCase().replace(/\(\d+\)/g, '').replace(/[^a-z0-9]/g, '');
    const plain = (rich) => (rich || []).map((part) => part.plain_text || '').join('').trim();
    const titleOf = (page) => {
      const key = Object.keys(page.properties || {}).find((name) => page.properties[name].type === 'title');
      return key ? plain(page.properties[key].title) : '';
    };

    // ---------------------------------------------------------------
    // 3. Run
    // ---------------------------------------------------------------
    const runAll = async () => {
      if (!settings.token || !settings.databaseId) throw new Error('Missing Notion token / databaseId (notion.config.json)');
      const me = await request('GET', 'users/me');
      const pages = [];
      let cursor;
      do {
        const result = await request('POST', `databases/${settings.databaseId}/query`, Object.assign({ page_size: 100 }, cursor ? { start_cursor: cursor } : {}));
        pages.push(...result.results);
        cursor = result.has_more ? result.next_cursor : null;
      } while (cursor);

      // brands that have an original row ("Taco Bell (1)" -> tacobell); La Cultura is a Basic card
      const originalBrands = new Set(pages.filter((page) => isOriginal(page.id)).map((page) => norm(titleOf(page))));
      originalBrands.add('basic');
      const keep = [];
      const extra = [];
      pages.forEach((page) => {
        const title = titleOf(page);
        if (isOriginal(page.id)) { keep.push(`${title} (original)`); return; }
        const madeByScript = page.created_by && page.created_by.id === me.id;
        if (madeByScript && originalBrands.has(norm(title))) extra.push(page);
        else keep.push(`${title} (not an original, but kept: ${madeByScript ? 'brand has no original row' : 'you made it'})`);
      });
      log(`Rows in the database: ${pages.length}`, { keep: keep.length, extraRowsMadeByTheScript: extra.length });
      extra.forEach((page) => log(`EXTRA row: "${titleOf(page)}" created ${page.created_time}`));
      keep.filter((label) => !/\(original\)$/.test(label)).forEach((label) => log(`kept: ${label}`));

      if (!settings.confirm) {
        log('Dry run only. If the EXTRA list above is right, run:  npm run notion:cleanup -- --confirm');
        return;
      }
      for (const page of extra) {
        if (isOriginal(page.id)) continue;   // belt and braces: never an original
        await request('PATCH', `pages/${page.id}`, { archived: true });
        log(`Moved to Trash: "${titleOf(page)}"`);
        await wait(340);
      }
      log('Done. Restore anything from Notion > Trash, or run: npm run notion:revert -- --all');
    };

    return runAll().catch((error) => {
      log('Stopped', error.message);
      process.exitCode = 1;
    });
  }
};

module.exports = RwsNotionCleanup;
if (require.main === module) RwsNotionCleanup.run();
///////////////////////// END scripts/notion-cleanup.js (NEW FILE — version 2.5.2) /////////////////////////
