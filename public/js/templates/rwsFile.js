///////////////////////// START public/js/templates/rwsFile.js (NEW FILE) /////////////////////////
// MODIFIED (version 2.72): + the Preview's top-left page switcher (modules/rwsFigmaPages.js); canvas at 1.1x
// MODIFIED (version 2.16): uses Figma's file viewer embed (embed.figma.com/design — page picker, zoom, scroll)
// MODIFIED (version 2.15): full-tab mode (G.file.newTab) — the Explore card opens this page in a new
//   tab; the embed fills the tab with Figma's file viewer (pages, zoom, scroll)
// NEW FILE (v4): public/js/templates/rwsFile.js
// Purpose : "Explore File" page (#/file/<projectId>). Full-screen page that previews the
//           project's Figma file / prototype through Figma's official embed, with:
//           - right-click, text selection and drag blocked on the page
//           - Cmd/Ctrl + S / P / C / U blocked (RwsGlobal.values.file.blockShortcuts)
//           - no link out to Figma and no download / copy buttons of our own
//           What happens INSIDE the embed is controlled by the Figma file's own share
//           settings: turn OFF "Viewers can copy, share, and export" in Figma, or
//           visitors could still copy from the embedded viewer.
// Usage   : RwsFile.render({ data, projectId, onBack });   // RwsFile.render(null) hides it

// RwsFile -> modular object with ONE function: render(config)
const RwsFile = {
  render(config) {
    const FILE = 'templates/rwsFile.js';
    const G = RwsGlobal.values;
    const rootEl = document.getElementById(G.dom.file);
    if (!rootEl) {
      RwsLog.log(FILE, 'File page shell (#rws-file) missing from index.html');
      return;
    }

    // ---------------------------------------------------------------
    // 0. Hide (called when leaving #/file/...)
    // ---------------------------------------------------------------
    if (!config) {
      if (!rootEl.classList.contains('is-open')) return;
      rootEl.classList.remove('is-open');
      rootEl.setAttribute('aria-hidden', 'true');
      if (RwsFile.cleanup) RwsFile.cleanup();
      RwsFile.cleanup = null;
      setTimeout(() => { if (!rootEl.classList.contains('is-open')) rootEl.innerHTML = ''; }, G.motion.modalMs);
      RwsLog.log(FILE, 'File page closed');
      return;
    }

    const project = (config.data.projects || []).concat(config.data.books || [])
      .find((item) => item.id === config.projectId);
    RwsLog.log(FILE, `Opening file page for "${config.projectId}"`, project ? project.figma : 'project not found');

    // ---------------------------------------------------------------
    // 1. Header: back button + file pill
    // ---------------------------------------------------------------
    rootEl.innerHTML = '';
    ///////////////////////// START full tab (NEW version 2.15) /////////////////////////
    // Opened in its own tab from the Explore card (G.file.newTab): the Figma viewer fills the whole
    // tab — Figma's own page picker, zoom, full-screen button and mouse scrolling (no header of ours)
    rootEl.classList.toggle('rws-file--full', Boolean(G.file.newTab));
    ///////////////////////// END full tab (NEW version 2.15) /////////////////////////
    const header = document.createElement('header');
    header.className = 'rws-file__header';

    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'rws-file__back';
    back.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20" fill="none" aria-hidden="true"><path d="M12 4L6 10L12 16" stroke="currentColor" stroke-width="1.6"/></svg><span>Back</span>';
    back.addEventListener('click', () => {
      RwsLog.log(FILE, 'Back pressed');
      config.onBack();
    });

    const pill = document.createElement('div');
    pill.className = 'rws-explore__pill rws-file__pill';
    // MODIFIED (version 2.15): a book has no figma block -> its prototype link
    const figma = (project && project.figma) || (project && project.prototype ? { url: project.prototype, name: project.subtitle } : {});
    if (figma.icon) {
      const icon = document.createElement('img');
      icon.className = 'rws-explore__pill-icon';
      icon.src = figma.icon;
      icon.alt = '';
      icon.addEventListener('error', () => icon.remove());
      pill.appendChild(icon);
    }
    const name = document.createElement('span');
    name.textContent = figma.name || (project ? `${project.brand}.fig` : 'File');
    pill.appendChild(name);

    header.appendChild(back);
    header.appendChild(pill);
    rootEl.appendChild(header);

    // ---------------------------------------------------------------
    // 2. Viewer: Figma embed, or a message when no url is set yet
    // ---------------------------------------------------------------
    const viewer = document.createElement('div');
    viewer.className = 'rws-file__viewer';

    if (project && figma.url) {
      const iframe = document.createElement('iframe');
      iframe.className = 'rws-file__frame';
      iframe.title = `${figma.name || project.brand} — Figma preview`;
      ///////////////////////// START design embed (MODIFIED version 2.16) /////////////////////////
      // Figma's own file viewer (as on figma.com Community previews): page picker + zoom + scroll.
      // Works for design / file / proto links (same file key). Unknown link -> old embed.
      const fileKey = (String(figma.url).match(new RegExp(G.figmaThumb.keyPattern)) || [])[1] || '';
      if (fileKey) {
        const embed = new URL(`${G.file.designEmbed}${fileKey}`);
        Object.entries(G.file.designParams).forEach(([key, value]) => embed.searchParams.set(key, value));
        let nodeId = '';
        try { nodeId = new URL(figma.url).searchParams.get('node-id') || ''; } catch (error) { nodeId = ''; }
        if (nodeId && !/\/proto\//.test(figma.url)) embed.searchParams.set('node-id', nodeId.replace(':', '-'));   // open on the linked page
        iframe.src = embed.toString();
      } else {
        iframe.src = G.file.embedBase + encodeURIComponent(figma.url);
      }
      RwsLog.log(FILE, 'Figma file viewer', { fileKey: fileKey || '(none — old embed)', src: iframe.src });
      ///////////////////////// END design embed (MODIFIED version 2.16) /////////////////////////
      iframe.setAttribute('allowfullscreen', '');
      iframe.setAttribute('referrerpolicy', 'no-referrer');
      iframe.loading = 'eager';
      iframe.addEventListener('load', () => RwsLog.log(FILE, 'Figma embed loaded', iframe.src));
      viewer.appendChild(iframe);
      ///////////////////////// START page switcher (NEW version 2.72) /////////////////////////
      // The same top-left page list as the small Preview (Cover / UX / Visual / System), from
      // modules/rwsFigmaPages.js. The file opens on the linked page (else the Cover); pressing a page
      // reloads the embed on that page (its zoom-to-fit layer: item.node).
      if (fileKey && typeof RwsFigmaPages !== 'undefined') {
        RwsFigmaPages.load(figma.url).then((map) => {
          const entry = map && map.files ? map.files[fileKey] : null;
          if (!entry || !Array.isArray(entry.pageList) || !entry.pageList.length) { RwsLog.log(FILE, 'No page list for this file — Figma opens as linked', fileKey); return; }
          let linked = '';
          try { linked = (new URL(figma.url).searchParams.get('node-id') || '').replace('-', ':'); } catch (error) { linked = ''; }
          const start = entry.pageList.find((item) => item.id === linked || item.node === linked) || entry.pageList[0];
          const menu = document.createElement('nav');
          menu.className = 'rws-explore__pages rws-file__pages';
          menu.setAttribute('aria-label', 'Figma pages');
          const show = (item, first) => {
            menu.querySelectorAll('.rws-explore__page').forEach((el) => el.classList.toggle('is-active', el.dataset.page === item.id));
            const url = new URL(iframe.src);
            url.searchParams.set('node-id', String(item.node || item.id).replace(':', '-'));
            if (!first || url.toString() !== iframe.src) iframe.src = url.toString();
            RwsLog.log(FILE, `Full view page "${item.name}"`, item.node || item.id);
          };
          entry.pageList.forEach((item) => {
            const el = document.createElement('button');
            el.type = 'button';
            el.className = 'rws-explore__page';
            el.dataset.page = item.id;
            el.textContent = item.name;
            el.addEventListener('click', (event) => { event.preventDefault(); show(item, false); });
            menu.appendChild(el);
          });
          viewer.appendChild(menu);
          show(start, true);
          RwsLog.log(FILE, 'Full view page list', entry.pageList.map((item) => item.name));
        });
      }
      ///////////////////////// END page switcher (NEW version 2.72) /////////////////////////
    } else {
      const empty = document.createElement('div');
      empty.className = 'rws-file__empty';
      empty.textContent = project
        ? 'This file isn’t published yet.'
        : 'Project not found.';
      viewer.appendChild(empty);
      RwsLog.log(FILE, project
        ? `No figma.url for "${project.id}" — add it in public/data/projects.json`
        : `Unknown project id "${config.projectId}"`);
    }
    rootEl.appendChild(viewer);

    // ---------------------------------------------------------------
    // 3. Copy / download guards for this page
    // ---------------------------------------------------------------
    const onContextMenu = (event) => {
      if (!G.file.blockContextMenu) return;
      event.preventDefault();
      RwsLog.log(FILE, 'Right-click blocked on file page');
    };
    const onKeydown = (event) => {
      const key = (event.key || '').toLowerCase();
      if ((event.metaKey || event.ctrlKey) && G.file.blockShortcuts.includes(key)) {
        event.preventDefault();
        RwsLog.log(FILE, `Shortcut blocked on file page: ${event.metaKey ? 'Cmd' : 'Ctrl'}+${key.toUpperCase()}`);
      }
      if (key === 'escape') config.onBack();
    };
    const onDragStart = (event) => event.preventDefault();
    const onCopy = (event) => {
      event.preventDefault();
      RwsLog.log(FILE, 'Copy blocked on file page');
    };
    rootEl.addEventListener('contextmenu', onContextMenu);
    rootEl.addEventListener('dragstart', onDragStart);
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('copy', onCopy);
    RwsFile.cleanup = () => {
      rootEl.removeEventListener('contextmenu', onContextMenu);
      rootEl.removeEventListener('dragstart', onDragStart);
      document.removeEventListener('keydown', onKeydown);
      document.removeEventListener('copy', onCopy);
    };

    // ---------------------------------------------------------------
    // 4. Show
    // ---------------------------------------------------------------
    rootEl.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      rootEl.classList.add('is-open');
      back.focus({ preventScroll: true });
      RwsLog.log(FILE, 'File page open');
    });
  }
};

RwsFile.cleanup = null; // listeners of the currently open file page
window.RwsFile = RwsFile;
RwsLog.log('templates/rwsFile.js', 'RwsFile template loaded');
///////////////////////// END public/js/templates/rwsFile.js (NEW FILE) /////////////////////////
