///////////////////////// START scripts/notion-revert.js (NEW FILE — version 2.5.1) /////////////////////////
// NEW FILE (version 2.5.1): scripts/notion-revert.js
// Purpose : UNDO the clean-up that `npm run notion:assets` (version 2.5) did — it moved rows to the
//           Notion trash. This brings them back. Nothing is ever deleted or moved to the trash here.
//             - Always restores your 26 ORIGINAL Book rows (ids from your Notion export) and their
//               child pages (ATT/ATT, Avis/Assets, Nike/Card, Nike/Project)
//             - With --all it also restores every other row the site has seen
//               (ids in public/data/notion-cache.json, e.g. the per-card rows made in version 2.3)
//           A row that is not in the trash is left exactly as it is.
// Run     : npm run notion:revert            (originals)
//           npm run notion:revert -- --all   (originals + every other row the site knew)
// Usage   : RwsNotionRevert.run();

const https = require('https');   // Node built-in: HTTPS requests
const fs = require('fs');         // Node built-in: file system
const path = require('path');     // Node built-in: path helpers

// RwsNotionRevert -> modular object with ONE function: run(config)
const RwsNotionRevert = {
  run(config) {
    // log(): "[notion-revert.js:<line>] message"
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[notion-revert.js:${lineNumber}] ${message}`);
      else console.log(`[notion-revert.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings + the ORIGINAL rows (from your Notion export, Book database)
    // ---------------------------------------------------------------
    const rootDir = path.join(__dirname, '..');
    const configFile = path.join(rootDir, 'notion.config.json');
    const fileConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
    const settings = Object.assign({
      token: process.env.NOTION_TOKEN || fileConfig.token || '',
      all: process.argv.includes('--all'),
      cacheFile: path.join(rootDir, 'public', 'data', 'notion-cache.json'),
      notionVersion: '2022-06-28'
    }, config || {});
    const originals = {
      '4bd154d1892582a4b270015b07fb0c17': 'ATT',
      'e24154d189258266b4ec010105b1147d': 'Avis',
      '161154d1892582dcb5bd81cd54dfb1a5': 'Budget',
      'd57154d18925832db63c016395b58242': 'Canoo',
      '64d154d189258280a35801f1ccc3fd3f': 'Dreamforce 2026',
      '2ad154d1892582aa9f40810f84cb768a': 'FF01',
      'eb0154d1892582b19c4e8173c3f80d1c': 'FIFA x DF',
      '13c154d189258297b9c481ff2e148801': 'FedEx',
      'a3c154d189258343988301d13f7f84dc': 'Four Seasons',
      '09d154d1892582cbaedc01980c29c6f6': 'Google',
      'f27154d18925839c8069012da7b3df12': 'La Cultura',
      'df0154d1892583bca9ee014cb64e6a16': 'Medialink',
      'd0f154d1892582adb37e01720481febc': 'Neumad',
      'a23154d1892582f8b3f8018de876bbf8': 'Nike',
      '62f154d18925831fac5981741b15f413': 'Noblr',
      '5a8154d189258201bbc88112728f6742': 'Ourrs',
      '024154d189258321bff20194a0283ab3': 'Qualcomm',
      'ff4154d18925838d98fe01d98646e3c9': 'Robovac',
      '4c4154d1892583c4942481622b305574': 'Salesforce',
      'd3d154d18925832f93898181379a1dd4': 'Samsung (1)',
      '160154d189258267bb3581668920d9cb': 'San Diego Zoo',
      'c2b154d18925829b8d7401a69fab312f': 'ServiceNow (1)',
      '54a154d1892582e19c5c016d298bb842': 'Spaces',
      '819154d1892583c992c7015dd6741158': 'Taco Bell (1)',
      'f36154d189258316a144810aa72f3858': 'UCI (1)',
      '285154d1892583d4807381c4102dded5': 'Wemaste (1)',
      '370154d1892582d0b49e013deeec88af': 'ATT / ATT (child page)',
      '2e6154d18925824588a601fc5c1ee0e2': 'Avis / Assets (child page)',
      'fe3154d1892583c9b06881a2de09c536': 'Nike / Card (child page)',
      '39d154d1892583e2b6ed019626b4dde5': 'Nike / Project (child page)'
    };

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

    // ---------------------------------------------------------------
    // 3. Restore
    // ---------------------------------------------------------------
    const runAll = async () => {
      if (!settings.token) throw new Error('No Notion token (notion.config.json)');
      const ids = Object.assign({}, originals);
      if (settings.all && fs.existsSync(settings.cacheFile)) {
        const cache = JSON.parse(fs.readFileSync(settings.cacheFile, 'utf8'));
        (cache.projects || []).forEach((project) => {
          const id = String(project.notionId || '').replace(/-/g, '');
          if (id && !ids[id]) ids[id] = `${project.brand} (row seen by the site, ${project.id})`;
        });
      }
      log(`Checking ${Object.keys(ids).length} rows`, { originals: Object.keys(originals).length, all: settings.all });
      const report = { restored: [], alreadyFine: [], failed: [] };
      for (const [id, label] of Object.entries(ids)) {
        try {
          const page = await request('GET', `pages/${id}`);
          if (page.archived || page.in_trash) {
            await request('PATCH', `pages/${id}`, { archived: false });
            report.restored.push(label);
            log(`RESTORED from trash: ${label}`);
          } else {
            report.alreadyFine.push(label);
          }
        } catch (error) {
          report.failed.push(`${label}: ${error.message.slice(0, 120)}`);
          log(`Could not check ${label}`, error.message.slice(0, 160));
        }
        await wait(340);   // Notion: ~3 requests per second
      }
      log('Done', { restored: report.restored, alreadyFine: report.alreadyFine.length, failed: report.failed });
      if (report.failed.length) log('Anything that failed can be restored by hand: Notion sidebar > Trash > Restore.');
      return report;
    };

    return runAll().catch((error) => {
      log('Stopped', error.message);
      process.exitCode = 1;
    });
  }
};

module.exports = RwsNotionRevert;
if (require.main === module) RwsNotionRevert.run();
///////////////////////// END scripts/notion-revert.js (NEW FILE — version 2.5.1) /////////////////////////
