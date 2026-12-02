///////////////////////// START scripts/notion-variants.js (NEW FILE — version 2.42) /////////////////////////
// NEW FILE (version 2.42): scripts/notion-variants.js
// MODIFIED (version 2.43): works without WebP in ffmpeg — cwebp / gif2webp (brew install webp), else JPEG / PNG / GIF
// Purpose : Resized + compressed copies of EVERY picture / video in Notion, stored back in Notion as
//           new columns next to "Media" (one file per Media file, same order):
//             Original           the Media file, unchanged (a copy)
//             Large Full         desktop, full screen      Large Thumbnail    desktop card
//             Medium Full        tablet, full screen       Medium Thumbnail   tablet card
//             Small Full         mobile, full screen       Small Thumbnail    mobile card
//           Pictures -> WebP (an animated GIF -> animated WebP). Videos -> MP4 (H.264, starts playing
//           while it downloads); thumbnail videos have no sound. Nothing is ever made bigger than the
//           original. The site (scripts/rwsNotion.js + components/wRoader.js) then serves the size that
//           fits the screen: thumbnails on cards, full sizes on project pages and books.
//           Databases covered: Work, Book, and every database inside their rows (brand cards, book pages).
//           Never deletes anything; rows that already have all their variants are skipped (--force redoes).
// Needs   : ffmpeg on your Mac (once: brew install ffmpeg) and notion.config.json
// Run     : npm run notion:variants -- --dry        (list what it would make, change nothing)
//           npm run notion:variants                 (make + upload)
//           npm run notion:variants -- --only=avis  (rows whose name contains "avis")
//           npm run notion:variants -- --force      (redo rows that already have variants)
//           npm run notion:variants -- --pictures   (pictures only, skip videos)
// Usage   : RwsNotionVariants.run();

const https = require('https');                 // Node built-in: HTTPS requests
const fs = require('fs');                       // Node built-in: file system
const path = require('path');                   // Node built-in: path helpers
const os = require('os');                       // Node built-in: temp folder
const { spawnSync } = require('child_process'); // Node built-in: runs ffmpeg

// RwsNotionVariants -> modular object with ONE function: run(config)
const RwsNotionVariants = {
  run(config) {
    // log(): "[notion-variants.js:<line>] message"
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[notion-variants.js:${lineNumber}] ${message}`);
      else console.log(`[notion-variants.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // 1. Settings
    // ---------------------------------------------------------------
    const rootDir = path.join(__dirname, '..');
    const configFile = path.join(rootDir, 'notion.config.json');
    const fileConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
    const argOf = (name) => { const hit = process.argv.find((arg) => arg.startsWith(`--${name}=`)); return hit ? hit.slice(name.length + 3) : ''; };
    const settings = Object.assign({
      token: process.env.NOTION_TOKEN || fileConfig.token || '',
      databaseIds: [process.env.NOTION_DATABASE_ID || fileConfig.databaseId, process.env.NOTION_BOOK_DATABASE_ID || fileConfig.bookDatabaseId].filter(Boolean),
      dry: process.argv.includes('--dry'),
      force: process.argv.includes('--force'),
      picturesOnly: process.argv.includes('--pictures'),
      only: argOf('only').toLowerCase(),
      mediaColumn: 'Media',
      workDir: path.join(os.tmpdir(), 'rws-variants'),
      notionVersion: '2022-06-28',
      requestGapMs: 340,
      partBytes: 10 * 1024 * 1024,      // files over 20 MB go up in 10 MB parts
      singleMaxBytes: 20 * 1024 * 1024,
      // the six sizes: longest side in px (never upscaled), WebP quality / H.264 CRF, sound
      variants: [
        { column: 'Large Full', picture: { max: 2560, quality: 82 }, video: { max: 1920, crf: 23, audio: true } },
        { column: 'Large Thumbnail', picture: { max: 1280, quality: 78 }, video: { max: 1280, crf: 27, audio: false } },
        { column: 'Medium Full', picture: { max: 1600, quality: 80 }, video: { max: 1280, crf: 24, audio: true } },
        { column: 'Medium Thumbnail', picture: { max: 800, quality: 76 }, video: { max: 854, crf: 28, audio: false } },
        { column: 'Small Full', picture: { max: 1200, quality: 78 }, video: { max: 1080, crf: 25, audio: true } },
        { column: 'Small Thumbnail', picture: { max: 600, quality: 74 }, video: { max: 640, crf: 29, audio: false } }
      ],
      originalColumn: 'Original'
    }, config || {});
    const allColumns = [settings.originalColumn].concat(settings.variants.map((variant) => variant.column));
    log('Starting', { databases: settings.databaseIds.length, dry: settings.dry, force: settings.force, picturesOnly: settings.picturesOnly, only: settings.only || '(all rows)' });

    // ---------------------------------------------------------------
    // 2. ffmpeg check
    // ---------------------------------------------------------------
    const ffmpeg = spawnSync('ffmpeg', ['-hide_banner', '-version'], { encoding: 'utf8' });
    if (ffmpeg.error || ffmpeg.status !== 0) {
      log('Stopped — ffmpeg is not installed. On your Mac run: brew install ffmpeg   (then run this again)');
      process.exitCode = 1;
      return Promise.resolve(null);
    }
    const encoders = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout || '';
    const hasWebp = /libwebp/.test(encoders);
    const hasWebpAnim = /libwebp_anim/.test(encoders);
    const hasX264 = /libx264/.test(encoders);
    ///////////////////////// START webp tools (NEW version 2.43) /////////////////////////
    // Homebrew's ffmpeg no longer always includes WebP. Then Google's own WebP tools are used
    // (once: brew install webp -> cwebp + gif2webp); without those, pictures fall back to JPEG
    // (PNG when the picture has see-through parts, e.g. the book pages) and GIFs to smaller GIFs.
    const hasTool = (name) => { const found = spawnSync(name, ['-version'], { encoding: 'utf8' }); return !found.error; };
    const hasCwebp = hasTool('cwebp');
    const hasGif2webp = hasTool('gif2webp');
    const pictureFormat = hasWebp || hasCwebp ? 'webp' : 'jpg/png';
    log('ffmpeg found', { webp: hasWebp, animatedWebp: hasWebpAnim, h264: hasX264, cwebp: hasCwebp, gif2webp: hasGif2webp, pictures: pictureFormat });
    if (!hasWebp && !hasCwebp) log('No WebP encoder — pictures are saved as JPEG / PNG instead. For WebP (smaller files) run once: brew install webp   then: npm run notion:variants -- --force');
    // hasAlpha(): does the picture have see-through parts (rgba / yuva / pal8 with transparency)?
    const hasAlpha = (file) => {
      const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=pix_fmt', '-of', 'csv=p=0', file], { encoding: 'utf8' });
      const pixFmt = String(probe.stdout || '').trim();
      return /^(rgba|bgra|argb|abgr|ya|yuva|gbrap|pal8)/.test(pixFmt);   // formats that can hold transparency
    };
    ///////////////////////// END webp tools (NEW version 2.43) /////////////////////////
    fs.mkdirSync(settings.workDir, { recursive: true });

    // ---------------------------------------------------------------
    // 3. Notion requests (JSON + file uploads, one part or several) and downloads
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
          // multipart/form-data built by hand (no libraries): the file (+ part_number for big files)
          const boundary = `----rwsvariants${Date.now().toString(16)}`;
          const parts = [];
          if (upload.partNumber) parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="part_number"\r\n\r\n${upload.partNumber}\r\n`));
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
            if (response.statusCode === 429) { wait(1500).then(() => request(method, apiPath, body, upload)).then(resolve, reject); return; }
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
    const download = (url, file, hops) => new Promise((resolve, reject) => {
      https.get(url, (response) => {
        if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location && (hops || 0) < 5) {
          response.resume();
          download(new URL(response.headers.location, url).toString(), file, (hops || 0) + 1).then(resolve, reject);
          return;
        }
        if (response.statusCode !== 200) { response.resume(); reject(new Error(`download HTTP ${response.statusCode}`)); return; }
        const out = fs.createWriteStream(file);
        response.pipe(out);
        out.on('finish', () => out.close(() => resolve(file)));
        out.on('error', reject);
      }).on('error', reject);
    });
    const contentTypes = {
      '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
      '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm'
    };
    // uploadFile(): a local file -> a Notion file object (one part up to 20 MB, else 10 MB parts)
    const uploadFile = async (file, filename) => {
      const buffer = fs.readFileSync(file);
      const contentType = contentTypes[path.extname(filename).toLowerCase()] || 'application/octet-stream';
      if (buffer.length <= settings.singleMaxBytes) {
        const created = await request('POST', 'file_uploads', { filename, content_type: contentType });
        await request('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer });
        return { type: 'file_upload', name: filename, file_upload: { id: created.id } };
      }
      const count = Math.ceil(buffer.length / settings.partBytes);
      const created = await request('POST', 'file_uploads', { filename, content_type: contentType, mode: 'multi_part', number_of_parts: count });
      for (let part = 0; part < count; part += 1) {
        const slice = buffer.subarray(part * settings.partBytes, Math.min(buffer.length, (part + 1) * settings.partBytes));
        await request('POST', `file_uploads/${created.id}/send`, null, { filename, contentType, buffer: slice, partNumber: part + 1 });
      }
      await request('POST', `file_uploads/${created.id}/complete`, {});
      return { type: 'file_upload', name: filename, file_upload: { id: created.id } };
    };
    // keepFile(): an existing Notion file as a NEW file object — a link stays a link; a file stored in
    // Notion is downloaded and uploaded again (Notion does not accept its own file links back)
    const keepFile = async (file, base, sourcePath) => {
      if (file.type === 'external') return { type: 'external', name: file.name, external: { url: file.external.url } };
      const local = sourcePath && fs.existsSync(sourcePath) ? sourcePath : await download(file.file.url, path.join(settings.workDir, `${base}-original${path.extname(file.name || '') || '.bin'}`));
      return uploadFile(local, file.name || `${base}${path.extname(local)}`);
    };

    // ---------------------------------------------------------------
    // 4. ffmpeg: one source file -> one variant file
    // ---------------------------------------------------------------
    const kindOf = (name) => {
      const ext = path.extname(name || '').toLowerCase();
      if (ext === '.gif') return 'gif';
      if (['.mp4', '.m4v', '.mov', '.webm'].includes(ext)) return 'video';
      if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) return 'picture';
      return 'other';   // svg and anything else: only the Original copy
    };
    const scaleFilter = (max) => `scale='if(gte(iw,ih),min(${max},iw),-2)':'if(gte(iw,ih),-2,min(${max},ih))'`;
    const runFfmpeg = (args) => {
      const result = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { encoding: 'utf8', maxBuffer: 1024 * 1024 * 20 });
      if (result.status !== 0) throw new Error(`ffmpeg: ${(result.stderr || '').trim().split('\n').slice(-2).join(' ').slice(0, 240)}`);
    };
    const makeVariant = (source, kind, variant, outBase) => {
      ///////////////////////// START pictures (MODIFIED version 2.43) /////////////////////////
      if (kind === 'picture') {
        if (hasWebp) {
          const out = `${outBase}.webp`;
          runFfmpeg(['-i', source, '-vf', scaleFilter(variant.picture.max), '-c:v', 'libwebp', '-quality', String(variant.picture.quality), '-compression_level', '6', '-frames:v', '1', out]);
          return out;
        }
        // ffmpeg resizes to a lossless PNG, then cwebp / JPEG / PNG compresses it
        const scaled = `${outBase}-scaled.png`;
        runFfmpeg(['-i', source, '-vf', scaleFilter(variant.picture.max), '-frames:v', '1', scaled]);
        try {
          if (hasCwebp) {
            const out = `${outBase}.webp`;
            const cwebp = spawnSync('cwebp', ['-quiet', '-q', String(variant.picture.quality), '-m', '6', '-alpha_q', '90', scaled, '-o', out], { encoding: 'utf8' });
            if (cwebp.status !== 0) throw new Error(`cwebp: ${(cwebp.stderr || '').trim().slice(0, 200)}`);
            return out;
          }
          if (hasAlpha(source)) {
            const out = `${outBase}.png`;
            runFfmpeg(['-i', scaled, '-compression_level', '9', '-pred', 'mixed', out]);
            return out;
          }
          const out = `${outBase}.jpg`;
          // JPEG quality 2 (best) .. 31: about 3 for full sizes, 4 for thumbnails
          runFfmpeg(['-i', scaled, '-q:v', variant.picture.quality >= 80 ? '3' : '4', out]);
          return out;
        } finally {
          if (fs.existsSync(scaled)) fs.unlinkSync(scaled);
        }
      }
      if (kind === 'gif') {
        if (hasWebpAnim) {
          const out = `${outBase}.webp`;
          runFfmpeg(['-i', source, '-vf', scaleFilter(variant.picture.max), '-c:v', 'libwebp_anim', '-quality', String(variant.picture.quality), '-loop', '0', out]);
          return out;
        }
        const scaledGif = `${outBase}-scaled.gif`;
        // a resized GIF with its own colour palette
        runFfmpeg(['-i', source, '-vf', `${scaleFilter(variant.picture.max)},split[a][b];[a]palettegen[p];[b][p]paletteuse`, '-loop', '0', scaledGif]);
        if (hasGif2webp) {
          const out = `${outBase}.webp`;
          const gif2webp = spawnSync('gif2webp', ['-quiet', '-lossy', '-q', String(variant.picture.quality), '-m', '6', scaledGif, '-o', out], { encoding: 'utf8' });
          fs.unlinkSync(scaledGif);
          if (gif2webp.status !== 0) throw new Error(`gif2webp: ${(gif2webp.stderr || '').trim().slice(0, 200)}`);
          return out;
        }
        return scaledGif;
      }
      ///////////////////////// END pictures (MODIFIED version 2.43) /////////////////////////
      if (kind === 'video') {
        if (!hasX264) throw new Error('this ffmpeg has no H.264 encoder (brew reinstall ffmpeg)');
        const out = `${outBase}.mp4`;
        const audio = variant.video.audio ? ['-c:a', 'aac', '-b:a', '128k'] : ['-an'];
        runFfmpeg(['-i', source, '-vf', scaleFilter(variant.video.max), '-c:v', 'libx264', '-preset', 'medium', '-crf', String(variant.video.crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart'].concat(audio, [out]));
        return out;
      }
      return null;
    };

    // ---------------------------------------------------------------
    // 5. Run: each database, then the databases inside its rows
    // ---------------------------------------------------------------
    const report = { rowsDone: [], rowsSkipped: 0, filesMade: 0, columnsAdded: [], failed: [] };
    const seen = new Set();
    const slug = (text) => String(text || 'file').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'file';
    const fixDatabase = async (databaseId, depth) => {
      if (seen.has(databaseId)) return;
      seen.add(databaseId);
      const db = await request('GET', `databases/${databaseId}`);
      const title = (db.title || []).map((part) => part.plain_text).join('') || databaseId.slice(0, 8);
      const columns = db.properties || {};
      const mediaName = Object.keys(columns).find((name) => name.toLowerCase() === settings.mediaColumn.toLowerCase() && columns[name].type === 'files');
      const rows = await queryAll(databaseId);
      log(`Database "${title}"`, { rows: rows.length, media: mediaName || '-' });

      if (mediaName) {
        // the seven columns (files) — added when missing
        const missing = allColumns.filter((name) => !columns[name]);
        if (missing.length) {
          log(`  add columns ${missing.join(', ')}${settings.dry ? ' (dry run)' : ''}`);
          if (!settings.dry) await request('PATCH', `databases/${databaseId}`, { properties: missing.reduce((all, name) => Object.assign(all, { [name]: { files: {} } }), {}) });
          report.columnsAdded.push(`${title}: ${missing.length}`);
        }
        for (const row of rows) {
          const rowTitle = (Object.values(row.properties).find((prop) => prop.type === 'title') || { title: [] }).title.map((part) => part.plain_text).join('') || row.id.slice(0, 8);
          if (settings.only && rowTitle.toLowerCase().indexOf(settings.only) === -1) continue;
          const media = (row.properties[mediaName] && row.properties[mediaName].files) || [];
          if (!media.length) continue;
          const done = (row.properties['Large Full'] && row.properties['Large Full'].files) || [];
          if (done.length === media.length && !settings.force) { report.rowsSkipped += 1; continue; }
          log(`  ${title} / ${rowTitle}: ${media.length} file(s)${settings.dry ? ' (dry run)' : ''}`, media.map((file) => `${file.name} (${kindOf(file.name)})`));
          if (settings.dry) { report.rowsDone.push(`${title} / ${rowTitle}`); continue; }
          try {
            const out = allColumns.reduce((all, name) => Object.assign(all, { [name]: [] }), {});
            for (let index = 0; index < media.length; index += 1) {
              const file = media[index];
              const kind = kindOf(file.name);
              const base = `${slug(rowTitle)}-${index + 1}-${slug(path.parse(file.name || 'file').name)}`;
              const source = path.join(settings.workDir, `${base}${path.extname(file.name || '') || '.bin'}`);
              await download(file.type === 'external' ? file.external.url : file.file.url, source);
              // Original: the file itself, unchanged
              const original = await keepFile(file, base, source);
              out[settings.originalColumn].push(original);
              const skipVideo = kind === 'video' && settings.picturesOnly;
              if (kind === 'other' || skipVideo) {
                // svg / skipped videos: the same file in every size (uploaded once per column)
                for (const variant of settings.variants) out[variant.column].push(await keepFile(file, base, source));
                fs.unlinkSync(source);
                continue;
              }
              for (const variant of settings.variants) {
                const outBase = path.join(settings.workDir, `${base}-${slug(variant.column)}`);
                const made = makeVariant(source, kind, variant, outBase);
                const uploaded = await uploadFile(made, `${base}-${slug(variant.column)}${path.extname(made)}`);
                out[variant.column].push(uploaded);
                report.filesMade += 1;
                log(`    ${variant.column}: ${path.basename(made)} (${Math.round(fs.statSync(made).size / 1024)} KB)`);
                fs.unlinkSync(made);
              }
              fs.unlinkSync(source);
            }
            await request('PATCH', `pages/${row.id}`, { properties: allColumns.reduce((all, name) => Object.assign(all, { [name]: { files: out[name] } }), {}) });
            report.rowsDone.push(`${title} / ${rowTitle}`);
          } catch (error) {
            report.failed.push(`${title} / ${rowTitle}: ${error.message.slice(0, 200)}`);
            log('  failed (the row keeps what it had)', error.message.slice(0, 240));
          }
        }
      }

      // databases inside the rows (brand cards, book pages) — one more level
      if (depth > 0) return;
      for (const row of rows) {
        try {
          const blocks = await childrenOf(row.id);
          for (const block of blocks) {
            if (block.type === 'child_database') await fixDatabase(block.id, depth + 1);
            if (block.type === 'child_page') {
              const inner = await childrenOf(block.id);
              for (const item of inner) if (item.type === 'child_database') await fixDatabase(item.id, depth + 1);
            }
          }
        } catch (error) {
          report.failed.push(`${title}: a row could not be read (${error.message.slice(0, 120)})`);
        }
      }
    };

    return (async () => {
      if (!settings.token || !settings.databaseIds.length) throw new Error('notion.config.json needs "token" and "databaseId" (+ "bookDatabaseId")');
      for (const databaseId of settings.databaseIds) await fixDatabase(databaseId, 0);
      log('Done', { rowsDone: report.rowsDone.length, rowsSkipped: report.rowsSkipped, filesMade: report.filesMade, columnsAdded: report.columnsAdded, failed: report.failed });
      return report;
    })().catch((error) => {
      log('Stopped', error.message);
      process.exitCode = 1;
    });
  }
};

module.exports = RwsNotionVariants;
if (require.main === module) RwsNotionVariants.run();
///////////////////////// END scripts/notion-variants.js (NEW FILE — version 2.42) /////////////////////////
