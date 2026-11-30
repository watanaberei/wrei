///////////////////////// START scripts/unpack-assets.js (NEW FILE) /////////////////////////
// NEW FILE (v6): scripts/unpack-assets.js
// Purpose : Backup route for the Figma assets. Unpacks "rws-assets-bundle.bin" (one file
//           holding every logo / image, saved to your Downloads folder during the v6 build)
//           into /public — use it if the Figma links in asset-manifest.json have expired.
//           Bundle layout: 16-digit header length, JSON header { "path": [offset, length] },
//           then the raw file bytes back to back.
// Run     : node scripts/unpack-assets.js ~/Downloads/rws-assets-bundle.bin [--force]

const fs = require('fs');       // Node built-in: file system
const path = require('path');   // Node built-in: path helpers
const os = require('os');       // Node built-in: home folder for "~"

// RwsAssetUnpacker -> modular object with ONE function: run(config)
const RwsAssetUnpacker = {
  run(config) {
    // log(): "[unpack-assets.js:<line>] message"
    const log = (message, data) => {
      const stackLines = (new Error().stack || '').split('\n');
      const callerLine = stackLines.find((line, index) => index > 1 && /:\d+:\d+/.test(line)) || '';
      const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
      const lineNumber = match ? match[1] : '?';
      if (data === undefined) console.log(`[unpack-assets.js:${lineNumber}] ${message}`);
      else console.log(`[unpack-assets.js:${lineNumber}] ${message}`, data);
    };

    // ---------------------------------------------------------------
    // Settings
    // ---------------------------------------------------------------
    const argPath = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
    const settings = Object.assign(
      {
        bundleFile: (argPath || path.join(os.homedir(), 'Downloads', 'rws-assets-bundle.bin')).replace(/^~(?=$|\/)/, os.homedir()),
        publicDir: path.join(__dirname, '..', 'public'),
        manifestFile: path.join(__dirname, 'asset-manifest.json'),
        overwrite: process.argv.includes('--force')
      },
      config || {}
    );
    log('Unpacking asset bundle', settings);

    if (!fs.existsSync(settings.bundleFile)) {
      log(`Bundle not found at ${settings.bundleFile} — use: node scripts/download-assets.js --force`);
      return;
    }

    // ---------------------------------------------------------------
    // Read header + index
    // ---------------------------------------------------------------
    const bundle = fs.readFileSync(settings.bundleFile);
    const headerLength = parseInt(bundle.slice(0, 16).toString('utf8'), 10);
    const index = JSON.parse(bundle.slice(16, 16 + headerLength).toString('utf8'));
    const dataStart = 16 + headerLength;
    log(`Bundle holds ${Object.keys(index).length} files`);

    // Crops from the manifest (tool chips -> 20px icons); bundle names end in "-chip.svg"
    const manifest = fs.existsSync(settings.manifestFile) ? JSON.parse(fs.readFileSync(settings.manifestFile, 'utf8')).assets || {} : {};

    // ---------------------------------------------------------------
    // Write every file
    // ---------------------------------------------------------------
    let saved = 0;
    let skipped = 0;
    Object.entries(index).forEach(([bundlePath, [offset, length]]) => {
      const localPath = bundlePath.replace(/-chip\.svg$/, '.svg');
      const destination = path.join(settings.publicDir, localPath);
      if (!settings.overwrite && fs.existsSync(destination)) {
        skipped += 1;
        log(`SKIP (already exists) ${localPath}`);
        return;
      }
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      let bytes = bundle.slice(dataStart + offset, dataStart + offset + length);
      const entry = manifest[localPath];
      if (entry && typeof entry === 'object' && Array.isArray(entry.crop) && localPath.endsWith('.svg')) {
        const [x, y, w, h] = entry.crop;
        bytes = Buffer.from(bytes.toString('utf8').replace(/<svg\b[^>]*>/, (tag) =>
          tag
            .replace(/\s(width|height|viewBox)="[^"]*"/g, '')
            .replace('<svg', `<svg width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}"`)));
        log(`CROPPED ${localPath} to ${x} ${y} ${w} ${h}`);
      }
      // Figma exports carry preserveAspectRatio="none" (stretches wide logos) — drop it
      if (localPath.endsWith('.svg')) bytes = Buffer.from(bytes.toString('utf8').replace(' preserveAspectRatio="none"', ''));
      fs.writeFileSync(destination, bytes);
      saved += 1;
      log(`SAVED ${localPath}`, `${Math.round(length / 1024)} KB`);
    });

    log('Unpack finished', { saved, skipped });
  }
};

RwsAssetUnpacker.run();
///////////////////////// END scripts/unpack-assets.js (NEW FILE) /////////////////////////
