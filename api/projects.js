///////////////////////// START api/projects.js (NEW FILE — version 2.29) /////////////////////////
// NEW FILE (version 2.29): api/projects.js
// Purpose : Vercel serverless function behind GET /api/projects (the page already asks this url —
//           public/js/global.js data.url). On Vercel there is no long-running server.js, so every
//           call reads Notion live (scripts/rwsNotion.js with remoteFiles: files stay on Notion)
//           and Vercel's CDN keeps the answer:
//             fresh for 5 minutes   -> edits in Notion show up within ~5 minutes
//             then up to 50 more minutes "stale while it refreshes in the background"
//           (Notion file links last about 1 hour, so a cached answer never outlives its pictures).
//           If Notion fails, the built-in public/data/projects.json is served instead.
// Env     : NOTION_TOKEN, NOTION_DATABASE_ID (Work), NOTION_CARDS_DATABASE_ID (optional),
//           NOTION_BOOK_DATABASE_ID (optional) — set in Vercel > Project > Settings > Environment Variables
// Usage   : deployed automatically by Vercel (vercel.json)

const fs = require('fs');                         // Node built-in: file system (fallback data)
const path = require('path');                     // Node built-in: path helpers
const RwsNotion = require('../scripts/rwsNotion.js');

// RwsApiProjects -> modular object with ONE function: handle(req, res)
const RwsApiProjects = {
  async handle(req, res) {
    const FILE = 'api/projects.js';
    const startedAt = Date.now();
    const log = (message, data) => console.log(`[${FILE}] ${message}`, data === undefined ? '' : data);
    const publicDir = path.join(__dirname, '..', 'public');
    ///////////////////////// START security (NEW version 2.29) /////////////////////////
    // - read-only: only GET / HEAD are answered (405 otherwise), no body is read
    // - the Notion token lives ONLY in Vercel's environment variables; it is never sent to the browser
    // - query strings are redirected away, so nobody can skip the CDN cache (and hammer Notion) with ?x=1
    // - errors are logged on Vercel only; visitors get no internal details
    // - no CORS headers: other websites cannot read this data from their pages
    const security = {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Cross-Origin-Resource-Policy': 'same-origin'
    };
    Object.entries(security).forEach(([name, value]) => res.setHeader(name, value));
    if (req.method && !['GET', 'HEAD'].includes(req.method)) {
      res.statusCode = 405;
      res.setHeader('Allow', 'GET, HEAD');
      return res.end('Method Not Allowed');
    }
    if (req.url && req.url.indexOf('?') !== -1) {
      res.statusCode = 308;
      res.setHeader('Location', '/api/projects');
      return res.end();
    }
    ///////////////////////// END security (NEW version 2.29) /////////////////////////
    const sendJson = (status, body, cache) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', cache);
      res.end(req.method === 'HEAD' ? '' : JSON.stringify(body));
    };
    const fallback = (why) => {
      log('Serving the built-in projects.json', why);   // detail stays in the Vercel log
      const base = JSON.parse(fs.readFileSync(path.join(publicDir, 'data', 'projects.json'), 'utf8'));
      base._notion = { source: 'fallback', servedAt: new Date().toISOString() };   // no error text to visitors
      sendJson(200, base, 'public, s-maxage=60, stale-while-revalidate=300');   // retry Notion in a minute
    };
    if (!process.env.NOTION_TOKEN || !process.env.NOTION_DATABASE_ID) return fallback('NOTION_TOKEN / NOTION_DATABASE_ID not set in Vercel');
    try {
      const data = await RwsNotion.load({
        token: process.env.NOTION_TOKEN,
        databaseId: process.env.NOTION_DATABASE_ID,
        cardsDatabaseId: process.env.NOTION_CARDS_DATABASE_ID || '',
        bookDatabaseId: process.env.NOTION_BOOK_DATABASE_ID || '',
        publicDir: publicDir,
        remoteFiles: true,
        requestGapMs: Number(process.env.NOTION_REQUEST_GAP_MS || 150)
      });
      log('Notion read', { ms: Date.now() - startedAt, projects: (data.projects || []).length });
      return sendJson(200, data, 'public, s-maxage=300, stale-while-revalidate=3000');
    } catch (error) {
      return fallback(error.message);
    }
  }
};

module.exports = (req, res) => RwsApiProjects.handle(req, res);
///////////////////////// END api/projects.js (NEW FILE — version 2.29) /////////////////////////
