///////////////////////// START server.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.25): each Notion sync also reads the "Book" database (notion.config.json bookDatabaseId,
//   written by npm run notion:books) -> the Books page step pictures
// MODIFIED (version 2.2): Notion CMS — when NOTION_TOKEN + NOTION_DATABASE_ID are set (env or
//   notion.config.json), GET /api/projects serves projects.json merged with your Notion "Book"
//   database (scripts/rwsNotion.js — NEW FILE). It syncs at start, every refreshMinutes, and on
//   GET /api/notion/refresh. The last good sync is kept in public/data/notion-cache.json so the
//   site answers instantly and keeps working if Notion is unreachable.
// MODIFIED: sendFile() answers HTTP Range requests (206) so hover videos play and seek,
//           including Safari, which refuses to play video without range support.
//           Added .mov to the MIME map.
// Purpose : Zero-dependency Node.js server for files.reiwatanabe.com (v04 build).
//           - Serves everything inside /public as static files
//           - Exposes GET /api/projects which returns /public/data/projects.json
// Run     : node server.js            (defaults to http://localhost:3000)
//           PORT=8080 node server.js  (custom port)

const http = require('http'); // Node built-in: HTTP server
const fs = require('fs');     // Node built-in: file system
const path = require('path'); // Node built-in: safe path joining
const RwsNotion = require('./scripts/rwsNotion.js'); // NEW (version 2.2): Notion CMS sync

// RwsServer -> modular object with ONE function: start(config)
const RwsServer = {
  start(config) {
    // ---------------------------------------------------------------
    // log(): prints "[server.js:<line>] message" using the call stack
    // so every console line tells you exactly where it came from.
    // ---------------------------------------------------------------
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[server.js:${lineNumber}] ${message}`);
      else console.log(`[server.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // Settings (merged with any overrides passed into start())
    // ---------------------------------------------------------------
    const settings = Object.assign(
      {
        port: Number(process.env.PORT) || 3000,
        publicDir: path.join(__dirname, 'public'),
        projectsFile: path.join(__dirname, 'public', 'data', 'projects.json'),
        notionCacheFile: path.join(__dirname, 'public', 'data', 'notion-cache.json'),   // NEW (version 2.2)
        notionConfigFile: path.join(__dirname, 'notion.config.json')                    // NEW (version 2.2)
      },
      config || {}
    );
    log('Starting RwsServer with settings', settings);

    ///////////////////////// START notion cms (NEW version 2.2) /////////////////////////
    const notionFile = fs.existsSync(settings.notionConfigFile) ? JSON.parse(fs.readFileSync(settings.notionConfigFile, 'utf8')) : {};
    const notion = {
      token: process.env.NOTION_TOKEN || notionFile.token || '',
      databaseId: process.env.NOTION_DATABASE_ID || notionFile.databaseId || '',
      refreshMinutes: Number(process.env.NOTION_REFRESH_MINUTES || notionFile.refreshMinutes || 2),   // MODIFIED (version 2.17): 2 min (was 5) — new Notion cards show up sooner
      data: null,          // last good merged data
      syncing: null        // running sync (promise)
    };
    const notionOn = Boolean(notion.token && notion.databaseId);
    if (notionOn && fs.existsSync(settings.notionCacheFile)) {
      try {
        notion.data = JSON.parse(fs.readFileSync(settings.notionCacheFile, 'utf8'));
        log('Notion cache loaded', { syncedAt: notion.data._notion && notion.data._notion.syncedAt });
      } catch (error) {
        log('Notion cache unreadable — waiting for the first sync', error.message);
      }
    }
    const syncNotion = () => {
      if (!notionOn) return Promise.resolve(null);
      if (notion.syncing) return notion.syncing;
      log('Notion sync started');
      ///////////////////////// START cards database (NEW version 2.19) /////////////////////////
      // notion.config.json "cardsDatabaseId" (written by npm run notion:cards) is re-read on every
      // sync, so the Cards database is picked up without restarting the server
      const liveConfig = fs.existsSync(settings.notionConfigFile) ? JSON.parse(fs.readFileSync(settings.notionConfigFile, 'utf8')) : {};
      const cardsDatabaseId = process.env.NOTION_CARDS_DATABASE_ID || liveConfig.cardsDatabaseId || '';
      const bookDatabaseId = process.env.NOTION_BOOK_DATABASE_ID || liveConfig.bookDatabaseId || '';   // NEW (version 2.25): "Book" database (npm run notion:books)
      ///////////////////////// END cards database (NEW version 2.19) /////////////////////////
      notion.syncing = RwsNotion.load({ token: notion.token, databaseId: notion.databaseId, cardsDatabaseId: cardsDatabaseId, bookDatabaseId: bookDatabaseId, publicDir: settings.publicDir })   // MODIFIED (version 2.19): + cardsDatabaseId — (version 2.25): + bookDatabaseId
        .then((merged) => {
          notion.data = merged;
          fs.writeFileSync(settings.notionCacheFile, JSON.stringify(merged, null, 2));
          log('Notion sync saved', merged._notion);
          return merged;
        })
        .catch((error) => {
          log('Notion sync failed — still serving the last good data', error.message);
          return null;
        })
        .finally(() => { notion.syncing = null; });
      return notion.syncing;
    };
    if (notionOn) {
      syncNotion();
      setInterval(syncNotion, notion.refreshMinutes * 60 * 1000);
      log(`Notion CMS on (refresh every ${notion.refreshMinutes} min, or open /api/notion/refresh)`);
    } else {
      log('Notion CMS off — set NOTION_TOKEN and NOTION_DATABASE_ID (or notion.config.json) to turn it on');
    }
    ///////////////////////// END notion cms (NEW version 2.2) /////////////////////////

    // ---------------------------------------------------------------
    // MIME map: tells the browser how to read each file type
    // ---------------------------------------------------------------
    const mimeTypes = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.mov': 'video/quicktime',
      '.ico': 'image/x-icon'
    };

    // ---------------------------------------------------------------
    // sendFile(): streams one file back to the browser
    // ---------------------------------------------------------------
    ///////////////////////// START sendFile with Range support (MODIFIED) /////////////////////////
    // Plain request  -> 200 with the whole file
    // Range request  -> 206 with just the requested bytes (needed for <video>)
    const sendFile = (req, res, filePath, stats) => {
      const ext = path.extname(filePath).toLowerCase();
      const contentType = mimeTypes[ext] || 'application/octet-stream';
      const range = req.headers.range;

      if (range) {
        const match = range.match(/bytes=(\d*)-(\d*)/);
        let start = match && match[1] ? parseInt(match[1], 10) : 0;
        let end = match && match[2] ? parseInt(match[2], 10) : stats.size - 1;
        if (match && !match[1] && match[2]) {           // "bytes=-500" = last 500 bytes
          start = Math.max(0, stats.size - parseInt(match[2], 10));
          end = stats.size - 1;
        }
        if (start >= stats.size || end >= stats.size || start > end) {
          log('416 Range Not Satisfiable', { range, size: stats.size });
          res.writeHead(416, { 'Content-Range': `bytes */${stats.size}` });
          res.end();
          return;
        }
        log('206 Partial Content', { file: path.basename(filePath), start, end, size: stats.size });
        res.writeHead(206, {
          'Content-Type': contentType,
          'Content-Range': `bytes ${start}-${end}/${stats.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stats.size,
        'Accept-Ranges': 'bytes'
      });
      fs.createReadStream(filePath).pipe(res);
    };
    ///////////////////////// END sendFile with Range support (MODIFIED) /////////////////////////

    // ---------------------------------------------------------------
    // sendNotFound(): plain 404 response
    // ---------------------------------------------------------------
    const sendNotFound = (res, urlPath) => {
      log('404 Not Found', urlPath);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    };

    // ---------------------------------------------------------------
    // Request handler: API route first, then static files
    // ---------------------------------------------------------------
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      log(`${req.method} ${urlPath}`);

      ///////////////////////// START notion routes (NEW version 2.2) /////////////////////////
      if (urlPath === '/api/notion/refresh') {
        if (!notionOn) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Notion CMS is off (no NOTION_TOKEN / NOTION_DATABASE_ID)' }));
          return;
        }
        syncNotion().then((merged) => {
          res.writeHead(merged ? 200 : 502, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(merged ? merged._notion : { error: 'Notion sync failed — see the server console' }, null, 2));
        });
        return;
      }
      if (urlPath === '/api/projects' && notion.data) {
        const json = JSON.stringify(notion.data);
        log('Serving projects merged with Notion', `${json.length} bytes`);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(json);
        return;
      }
      ///////////////////////// END notion routes (NEW version 2.2) /////////////////////////

      ///////////////////////// START figma pages route (NEW version 2.66) /////////////////////////
      // GET /api/figma-pages?key=<file key> -> the same function Vercel runs (api/figma-pages.js).
      // Locally the token comes from FIGMA_TOKEN or the git-ignored .figma-token file.
      if (urlPath === '/api/figma-pages') {
        if (!process.env.FIGMA_TOKEN) {
          try { process.env.FIGMA_TOKEN = fs.readFileSync(path.join(__dirname, '.figma-token'), 'utf8').trim(); } catch (error) { /* no token file: the page uses data/figma-covers.json */ }
        }
        log('[server.js:216] Figma pages asked', (req.url || '').split('?')[1] || '');
        require('./api/figma-pages.js')(req, res);
        return;
      }
      ///////////////////////// END figma pages route (NEW version 2.66) /////////////////////////

      // ---- API: GET /api/projects ----
      if (urlPath === '/api/projects') {
        fs.readFile(settings.projectsFile, 'utf8', (error, json) => {
          if (error) {
            log('Could not read projects.json', error.message);
            res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'projects.json could not be read' }));
            return;
          }
          log('Serving projects.json', `${json.length} bytes`);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(json);
        });
        return;
      }

      // ---- Static: map "/" to index.html and block "../" escapes ----
      const relativePath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const filePath = path.normalize(path.join(settings.publicDir, relativePath));
      if (!filePath.startsWith(settings.publicDir)) {
        sendNotFound(res, urlPath);
        return;
      }

      fs.stat(filePath, (error, stats) => {
        if (error || !stats.isFile()) {
          sendNotFound(res, urlPath);
          return;
        }
        sendFile(req, res, filePath, stats);
      });
    });

    // ---------------------------------------------------------------
    // Boot
    // ---------------------------------------------------------------
    server.listen(settings.port, () => {
      log(`RwsServer running at http://localhost:${settings.port}`);
    });

    return server;
  }
};

RwsServer.start();
///////////////////////// END server.js (MODIFIED) /////////////////////////
