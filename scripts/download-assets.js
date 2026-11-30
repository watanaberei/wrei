///////////////////////// START scripts/download-assets.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.4): NEW entry { figma: { node, format } } renders one layer (client logos come
//   from the _assets page logo_set 322:47181)
// MODIFIED (version 2.10): NEW Figma file thumbnails (assets/figma-thumbs/<key>.png) for every Figma link on the site
// MODIFIED (version 2.3): exported (module.exports) and only auto-runs from the command line;
//   run() resolves with { saved, skipped, failed, failures }; NEW setting 'quiet'
// MODIFIED (version 2.1): images AND videos, links that never expire
//   - Why v2.0 failed: every link in asset-manifest.json was a short-lived Figma MCP export
//     link (about 7 days). After that Figma answers HTTP 404 for all of them — images, logos
//     and icons alike. Videos were never in the manifest at all.
//   - NOW the manifest stores WHERE an asset lives in Figma, not a link. Each run asks the
//     Figma REST API for fresh links (needs a personal access token, see "Token" below):
//       { "figma": { "set", "variant", "fill": "image" } }  card picture (image fill)
//       { "figma": { "set", "variant", "fill": "video" } }  card video (video fill, .mp4)
//         "fallback": "render" -> no image fill (video-only card): a PNG render of the
//         card's media layer is saved instead, so every card has a still picture
//       { "figma": { "logoSet", "brand" } }                client logo rendered as SVG
//       { "from": "~/Downloads/clip.mp4" }                 copy a file from your computer
//       "https://..." or { "url", "crop" }                 plain link (kept from v6)
//   - The Content-Type of every download is checked: a video saved under an image name (or
//     the other way round) is logged so you know which file to rename
//   - "legacy" manifest entries (expired v04 links: Nike page, books, tools, icons) only run
//     with --legacy
//   - NEW flags: --only=<text> (download only paths containing <text>), --legacy
// MODIFIED (v6): manifest entries may be { url, crop: [x, y, w, h] } — after an SVG downloads,
//   its root <svg> is re-framed to that box (used to cut the 20px tool icons out of the
//   Figma tool-chip exports).
// NEW FILE: scripts/download-assets.js
// Purpose : Downloads every image / video / icon listed in scripts/asset-manifest.json into /public.
// Run     : FIGMA_TOKEN=xxxx npm run assets         (or put the token in a file named .figma-token)
// Token   : Figma > Settings > Security > Personal access tokens > "Generate new token",
//           scope "File content: Read only". Never commit it (.figma-token is in .gitignore).
// Usage   : RwsAssetDownloader.run();   // optional overrides: { manifestFile, publicDir, overwrite, token }

const https = require('https'); // Node built-in: HTTPS requests
const fs = require('fs');       // Node built-in: file system
const os = require('os');       // NEW (version 2.1): "~" in "from" paths
const path = require('path');   // Node built-in: path helpers

// RwsAssetDownloader -> modular object with ONE function: run(config)
const RwsAssetDownloader = {
  run(config) {
    // ---------------------------------------------------------------
    // log(): "[download-assets.js:<line>] message"
    // ---------------------------------------------------------------
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[download-assets.js:${lineNumber}] ${message}`);
      else console.log(`[download-assets.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // Settings
    // ---------------------------------------------------------------
    ///////////////////////// START settings (MODIFIED version 2.1) /////////////////////////
    const rootDir = path.join(__dirname, '..');
    const tokenFile = path.join(rootDir, '.figma-token');
    const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
    const settings = Object.assign(
      {
        manifestFile: path.join(__dirname, 'asset-manifest.json'),
        publicDir: path.join(rootDir, 'public'),
        overwrite: process.argv.includes('--force'),   // pass --force to re-download existing files
        legacy: process.argv.includes('--legacy'),     // NEW (version 2.1): also try the expired v04 links
        only: onlyArg ? onlyArg.slice('--only='.length) : '', // NEW (version 2.1)
        token: process.env.FIGMA_TOKEN || (fs.existsSync(tokenFile) ? fs.readFileSync(tokenFile, 'utf8').trim() : ''),
        quiet: false      // NEW (version 2.3): no per-file SKIP lines (used by notion-assets.js)
      },
      config || {}
    );
    log('Starting asset download with settings', Object.assign({}, settings, { token: settings.token ? '(set)' : '(missing)' }));
    ///////////////////////// END settings (MODIFIED version 2.1) /////////////////////////

    // ---------------------------------------------------------------
    // Read the manifest (local path -> where to get it)
    // ---------------------------------------------------------------
    const manifest = JSON.parse(fs.readFileSync(settings.manifestFile, 'utf8'));
    const fileKey = manifest.figmaFile;   // NEW (version 2.1)
    let entries = Object.entries(manifest.assets || {});
    if (settings.legacy) entries = entries.concat(Object.entries(manifest.legacy || {}));   // NEW (version 2.1)
    ///////////////////////// START figma file thumbnails (NEW version 2.10) /////////////////////////
    // Every Figma link on the site (projects[].figma.url, books[].prototype / figma.url, the
    // Notion "Figma" column in notion-cache.json) -> that file's own thumbnail, saved as
    // public/assets/figma-thumbs/<file key>.png. Books show it as their top card and the
    // Details "Explore the full project" card shows the same picture.
    // Download only these: npm run assets -- --only=figma-thumbs
    const figmaKeyOf = (url) => ((String(url || '').match(/figma\.com\/(?:design|file|proto|board|slides|deck)\/([A-Za-z0-9]{10,})/) || [])[1] || '');
    const thumbKeys = new Set();
    ['projects.json', 'notion-cache.json'].forEach((name) => {
      const dataFile = path.join(settings.publicDir, 'data', name);
      if (!fs.existsSync(dataFile)) return;
      try {
        const siteData = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
        [].concat(siteData.projects || [], siteData.books || []).forEach((item) => {
          [item.prototype, item.figma && item.figma.url].forEach((url) => { const key = figmaKeyOf(url); if (key) thumbKeys.add(key); });
        });
      } catch (error) {
        log(`Could not read ${name} for Figma links`, error.message);
      }
    });
    thumbKeys.forEach((key) => entries.push([`assets/figma-thumbs/${key}.png`, { figma: { fileThumb: key } }]));
    log(`Figma file thumbnails to fetch: ${thumbKeys.size}`, Array.from(thumbKeys));
    ///////////////////////// END figma file thumbnails (NEW version 2.10) /////////////////////////
    if (settings.only) entries = entries.filter(([localPath]) => localPath.includes(settings.only));   // NEW (version 2.1)
    log(`Manifest loaded: ${entries.length} assets`, { figmaFile: fileKey, legacy: settings.legacy, only: settings.only || '(all)' });

    ///////////////////////// START content types (NEW version 2.1) /////////////////////////
    // What a file extension should hold, and the extension a Content-Type maps to
    const kindOfExt = (file) => {
      const ext = path.extname(file).toLowerCase();
      if (['.mp4', '.mov', '.webm', '.m4v'].includes(ext)) return 'video';
      if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.avif'].includes(ext)) return 'image';
      return 'other';
    };
    const extOfType = (contentType) => {
      const type = String(contentType || '').split(';')[0].trim().toLowerCase();
      return {
        'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm',
        'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/svg+xml': '.svg'
      }[type] || '';
    };
    ///////////////////////// END content types (NEW version 2.1) /////////////////////////

    // ---------------------------------------------------------------
    // downloadOne(): GET a URL (following redirects) and write to disk
    // MODIFIED (version 2.1): optional headers (Figma token) + resolves with the Content-Type
    // ---------------------------------------------------------------
    const downloadOne = (url, destination, redirectsLeft, headers) =>
      new Promise((resolve, reject) => {
        https
          .get(url, { headers: headers || {} }, (response) => {
            // Follow 3xx redirects (Figma assets often redirect to a CDN)
            if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
              response.resume();
              if (redirectsLeft <= 0) return reject(new Error('Too many redirects'));
              const nextUrl = new URL(response.headers.location, url).toString();
              return resolve(downloadOne(nextUrl, destination, redirectsLeft - 1));   // no token on the CDN hop
            }
            if (response.statusCode !== 200) {
              response.resume();
              return reject(new Error(`HTTP ${response.statusCode}`));
            }
            fs.mkdirSync(path.dirname(destination), { recursive: true });
            const fileStream = fs.createWriteStream(destination);
            response.pipe(fileStream);
            fileStream.on('finish', () => fileStream.close(() => resolve({ destination, contentType: response.headers['content-type'] || '' })));
            fileStream.on('error', reject);
          })
          .on('error', reject);
      });

    ///////////////////////// START figma api (NEW version 2.1) /////////////////////////
    // figmaGet(): JSON from the Figma REST API (https://api.figma.com/v1/...)
    const figmaGet = (apiPath) =>
      new Promise((resolve, reject) => {
        if (!settings.token) return reject(new Error('No Figma token — set FIGMA_TOKEN or create .figma-token'));
        https
          .get(`https://api.figma.com/v1/${apiPath}`, { headers: { 'X-Figma-Token': settings.token } }, (response) => {
            let body = '';
            response.setEncoding('utf8');
            response.on('data', (chunk) => { body += chunk; });
            response.on('end', () => {
              if (response.statusCode !== 200) return reject(new Error(`Figma API ${apiPath.split('?')[0]} -> HTTP ${response.statusCode} ${body.slice(0, 160)}`));
              try { resolve(JSON.parse(body)); } catch (error) { reject(error); }
            });
          })
          .on('error', reject);
      });

    // walk(): every node under a Figma document node
    const walk = (node, visit) => {
      if (!node) return;
      visit(node);
      (node.children || []).forEach((child) => walk(child, visit));
    };
    const norm = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    // Caches: one API call per component set, one for every image / video link
    const setCache = {};
    let fillLinks = null;
    const loadSet = async (setId) => {
      if (!setCache[setId]) {
        const json = await figmaGet(`files/${fileKey}/nodes?ids=${encodeURIComponent(setId)}`);
        const doc = json.nodes && json.nodes[setId] && json.nodes[setId].document;
        if (!doc) throw new Error(`Component set ${setId} not found in ${fileKey}`);
        setCache[setId] = doc;
        log(`Figma set ${setId} "${doc.name}" loaded`, { variants: (doc.children || []).length });
      }
      return setCache[setId];
    };
    const loadFillLinks = async () => {
      if (!fillLinks) {
        const json = await figmaGet(`files/${fileKey}/images`);
        fillLinks = (json.meta && json.meta.images) || json.images || {};
        log(`Figma fill links loaded: ${Object.keys(fillLinks).length}`);
      }
      return fillLinks;
    };
    const renderNode = async (nodeId, format) => {
      const json = await figmaGet(`images/${fileKey}?ids=${encodeURIComponent(nodeId)}&format=${format}&scale=1${format === 'svg' ? '&svg_outline_text=true' : ''}`);
      const link = json.images && json.images[nodeId];
      if (!link) throw new Error(`Figma could not render ${nodeId} as ${format}`);
      return link;
    };

    // findVariant(): "Brand=Avis, Type=Luxury Car Rental" matches the variant whose name starts with it
    const findVariant = (setDoc, wanted) => (setDoc.children || []).find((child) => norm(child.name).indexOf(norm(wanted)) === 0);

    // largestFill(): biggest visible IMAGE or VIDEO fill under a variant -> { node, paint }
    const largestFill = (variant, type) => {
      let best = null;
      walk(variant, (node) => {
        if (node.visible === false || !Array.isArray(node.fills)) return;
        node.fills.forEach((paint) => {
          if (paint.type !== type || paint.visible === false) return;
          const box = node.absoluteBoundingBox || { width: 0, height: 0 };
          const area = box.width * box.height;
          if (!best || area > best.area) best = { node, paint, area };
        });
      });
      return best;
    };

    // resolveFigma(): manifest { figma: {...} } -> a fresh download link
    const resolveFigma = async (spec, localPath) => {
      ///////////////////////// START file thumbnail (NEW version 2.10) /////////////////////////
      // { figma: { fileThumb: "<file key>" } } -> the file's thumbnail (what Figma shows in its file browser)
      if (spec.fileThumb) {
        const json = await figmaGet(`files/${spec.fileThumb}?depth=1`);
        if (!json.thumbnailUrl) throw new Error(`Figma file ${spec.fileThumb} has no thumbnail`);
        log(`Thumbnail of Figma file "${json.name}" -> ${localPath}`);
        return { url: json.thumbnailUrl, expect: 'image' };
      }
      ///////////////////////// END file thumbnail (NEW version 2.10) /////////////////////////
      ///////////////////////// START node render (NEW version 2.4) /////////////////////////
      // { figma: { node: "322:47182", format: "svg" } } -> render that layer (logo_set on _assets)
      if (spec.node) {
        log(`Render ${spec.node} as ${spec.format || 'svg'} -> ${localPath}`);
        return { url: await renderNode(spec.node, spec.format || 'svg'), expect: 'image' };
      }
      ///////////////////////// END node render (NEW version 2.4) /////////////////////////
      if (spec.logoSet) {
        const setDoc = await loadSet(spec.logoSet);
        const variant = (setDoc.children || []).find((child) => {
          const brand = (child.name.match(/Brand=([^,]+)/) || [])[1] || '';
          return norm(brand) === norm(spec.brand) && /State=Active/.test(child.name);
        }) || (setDoc.children || []).find((child) => norm(child.name).includes(norm(spec.brand)));
        if (!variant) throw new Error(`No "${spec.brand}" in the Clients set`);
        // the logo layer: an instance / frame / vector named after the brand, else the pill's logo slot
        let logo = null;
        walk(variant, (node) => {
          if (logo || node === variant) return;
          if (['INSTANCE', 'FRAME', 'GROUP', 'VECTOR', 'COMPONENT', 'BOOLEAN_OPERATION'].includes(node.type)
            && (norm(node.name) === norm(spec.brand) || String(node.id).endsWith(';75:58537'))) logo = node;
        });
        if (!logo) throw new Error(`Logo layer for "${spec.brand}" not found (variant ${variant.id})`);
        log(`Logo "${spec.brand}" -> layer ${logo.id} "${logo.name}"`);
        return { url: await renderNode(logo.id, 'svg'), expect: 'image' };
      }

      const setDoc = await loadSet(spec.set);
      const variant = findVariant(setDoc, spec.variant);
      if (!variant) throw new Error(`Variant "${spec.variant}" not found in set ${spec.set}`);
      const links = await loadFillLinks();

      if (spec.fill === 'video') {
        const found = largestFill(variant, 'VIDEO');
        if (!found) throw new Error(`"${spec.variant}" has no video fill`);
        const ref = found.paint.videoRef || found.paint.videoHash || found.paint.imageRef;
        const link = ref && links[ref];
        if (!link) {
          throw new Error(`Figma's API does not hand out the video file for "${spec.variant}" (layer ${found.node.id}). ` +
            `Add the original clip instead: "${localPath}": { "from": "~/path/to/clip.mp4" } in asset-manifest.json`);
        }
        return { url: link, expect: 'video' };
      }

      const found = largestFill(variant, 'IMAGE');
      if (found && links[found.paint.imageRef]) return { url: links[found.paint.imageRef], expect: 'image' };
      if (spec.fallback === 'render') {
        // Video-only card: render the media layer (the video's still frame) as the thumbnail
        const media = largestFill(variant, 'VIDEO');
        const target = media ? media.node.id : variant.id;
        log(`No image fill for "${spec.variant}" -> rendering ${media ? 'its video layer' : 'the whole card'} (${target}) as PNG`);
        return { url: await renderNode(target, 'png'), expect: 'image' };
      }
      throw new Error(`"${spec.variant}" has no image fill`);
    };
    ///////////////////////// END figma api (NEW version 2.1) /////////////////////////

    // ---------------------------------------------------------------
    // Download sequentially so the console output stays readable
    // ---------------------------------------------------------------
    const runAll = async () => {
      let saved = 0;
      let skipped = 0;
      let failed = 0;
      const failures = [];   // NEW (version 2.1): summary at the end

      for (const [localPath, entry] of entries) {
        const destination = path.join(settings.publicDir, localPath);

        if (!settings.overwrite && fs.existsSync(destination)) {
          skipped += 1;
          if (!settings.quiet) log(`SKIP (already exists) ${localPath}`);
          continue;
        }

        try {
          ///////////////////////// START local copy (NEW version 2.1) /////////////////////////
          if (entry && typeof entry === 'object' && entry.from) {
            const source = entry.from.replace(/^~(?=$|\/)/, os.homedir());
            if (!fs.existsSync(source)) throw new Error(`Local file not found: ${source}`);
            fs.mkdirSync(path.dirname(destination), { recursive: true });
            fs.copyFileSync(source, destination);
            saved += 1;
            log(`COPIED ${localPath}`, source);
            continue;
          }
          ///////////////////////// END local copy (NEW version 2.1) /////////////////////////

          // MODIFIED (v6): entry is a URL string or { url, crop }
          // MODIFIED (version 2.1): or { figma: {...} } resolved to a fresh link right now
          let remoteUrl = typeof entry === 'string' ? entry : entry.url;
          let expect = kindOfExt(localPath);
          if (entry && typeof entry === 'object' && entry.figma) {
            const resolved = await resolveFigma(entry.figma, localPath);
            remoteUrl = resolved.url;
            expect = resolved.expect;
          }
          const crop = typeof entry === 'object' && Array.isArray(entry.crop) ? entry.crop : null;

          const result = await downloadOne(remoteUrl, destination, 5);

          ///////////////////////// START type check (NEW version 2.1) /////////////////////////
          const gotExt = extOfType(result.contentType);
          const gotKind = gotExt ? kindOfExt(`x${gotExt}`) : 'other';
          if (gotKind !== 'other' && gotKind !== kindOfExt(localPath)) {
            log(`WARNING ${localPath} received a ${gotKind} (${result.contentType}) — rename it to *${gotExt} and update projects.json`);
          } else if (expect !== kindOfExt(localPath) && kindOfExt(localPath) !== 'other') {
            log(`WARNING ${localPath} expected a ${expect}`, result.contentType);
          }
          ///////////////////////// END type check (NEW version 2.1) /////////////////////////

          ///////////////////////// START svg crop (NEW v6) /////////////////////////
          if (crop && destination.endsWith('.svg')) {
            const [x, y, w, h] = crop;
            const svg = fs.readFileSync(destination, 'utf8').replace(/<svg\b[^>]*>/, (tag) =>
              tag
                .replace(/\s(width|height|viewBox)="[^"]*"/g, '')
                .replace('<svg', `<svg width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}"`));
            fs.writeFileSync(destination, svg);
            log(`CROPPED ${localPath} to ${x} ${y} ${w} ${h}`);
          }
          ///////////////////////// END svg crop (NEW v6) /////////////////////////

          // NEW (v6): Figma exports carry preserveAspectRatio="none", which stretches a
          // wide logo inside a square box — drop it so logos keep their shape
          if (destination.endsWith('.svg')) {
            const svgText = fs.readFileSync(destination, 'utf8');
            if (svgText.includes('preserveAspectRatio="none"')) {
              fs.writeFileSync(destination, svgText.replace(' preserveAspectRatio="none"', ''));
              log(`KEEP-RATIO ${localPath}`);
            }
          }

          saved += 1;
          log(`SAVED ${localPath}`, `${result.contentType} ${fs.statSync(destination).size} bytes`);
        } catch (error) {
          failed += 1;
          failures.push(localPath);
          log(`FAILED ${localPath}`, error.message);
          if (/No Figma token/.test(error.message)) {
            log('Stopping: every Figma asset needs the token. Run: FIGMA_TOKEN=<your token> npm run assets');
            break;
          }
        }
      }

      log('Download finished', { saved, skipped, failed, total: entries.length });
      const summary = { saved, skipped, failed, failures };   // NEW (version 2.3): returned to callers
      if (failed > 0) {
        log('Failed paths', failures);
        log('Figma links are fetched fresh on every run. A video the API cannot hand out needs a { "from": "~/path/clip.mp4" } entry in asset-manifest.json.');
      }
      return summary;   // NEW (version 2.3)
    };

    return runAll();
  }
};

///////////////////////// START export (MODIFIED version 2.3) /////////////////////////
// Runs by itself with `npm run assets`; scripts/notion-assets.js can also require() it
module.exports = RwsAssetDownloader;
if (require.main === module) RwsAssetDownloader.run();
///////////////////////// END export (MODIFIED version 2.3) /////////////////////////
///////////////////////// END scripts/download-assets.js (MODIFIED) /////////////////////////
