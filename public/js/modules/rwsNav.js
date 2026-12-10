///////////////////////// START public/js/modules/rwsNav.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.71, Figma About me 682:103906): About = full-width text + e-mail (copies) above the page; opening pushes the page down to its bottom third (1s, slow ease-in); a scroll down (with resistance) or the pill closes it
// MODIFIED (version 2.69, Figma 678:119829 / 678:101241): nav only at the top — "wrei archive" pill left of the tabs (tabs in one light box), tags fold to 3 + "+" / "−"; no bottom row
// MODIFIED (version 2.68, Figma 668:345491 / 143:301660): the archive pill opens the About panel (title + intro); Available is a status pill; every pill fully round
// MODIFIED (version 2.67, Figma 668:345491): bottom row = "WRei Visual Archive, 2026" pill (left) + e-mail pill (copies) + green "Available" pill (right, opens the About panel); About logos are trimmed so every brand has the same spacing
// MODIFIED (version 2.58): tags per page from G.nav.pageChips (Figma Nav03 295:36673); the "Agency" tab reads "Clients" (data/projects.json)
// MODIFIED (v8, Figma Nav02 455:83217 / Search 840:185024):
//   - The searched tag is no longer in the chip row: it sits on its own at the top-left of
//     the screen (dark chip + x); the chip row only lists tags tied to that search
//   - Desktop: no round button after the chips (Nav02 desktop variants)
//   - Mobile: page tabs + a round chevron button along the bottom; the chevron opens a tray
//     with every chip of the page and pushes the whole page up (--rws-nav-push)
// MODIFIED (v7, Figma Search 840:185024 / 840:185222):
//   - NEW setSearch(term): the searched tag leads the chip row as a dark chip with an x
//     (config.onClearSearch); no page tab is active; the bar gets .is-search
//     (mobile: chips move to the top, page tabs to the bottom)
// MODIFIED (v6, Figma 711:73931):
//   - Tabs read "Work / Clients / Books" (labels from data.pages); inactive #f1f2f7,
//     active = page accent (Work yellow, Clients red, Books blue)
//   - NEW round "+" button after the chips: expands the chip row so every chip of the
//     page wraps into view (press again to collapse); it turns into "x" while open
//   - Mobile: tabs + status pill sit at the top, chips + "+" stay at the bottom (nav.css)
// MODIFIED (v5): chips stay on the bar at all times —
//   - no fade while the board scrolls (RwsGlobal.values.nav.fadeOnScroll = false)
//   - filtering no longer removes chips; chips with no match are dimmed instead
//     (nav.hideUnavailableChips = false, nav.dimUnavailableChips = true)
// MODIFIED (v4, Figma Nav02 455:83218):
//   - Bar back at the BOTTOM: page tabs left (Projects / Clients / Books), chips right
//   - Active tab uses that page's accent colour (Projects yellow, Clients red, Books ink)
//   - Tab label regular + count bold ("Projects 23"); no divider
//   - Status pill top-left: "Available for work" + green dot (replaces "Booked until Q2")
// MOVED (v2): public/js/rwsNav.js -> public/js/modules/rwsNav.js (file and object names unchanged)
// MODIFIED (v3, Figma "Landing" 307:23058 — new navigation structure):
//   - Bar moved to the TOP: page tabs (Works / Clients / Visuals / Resources), a divider,
//     then the filter chips for the current page. (Element id "rws-nav-bottom" kept.)
//   - NEW setPage(pageId, groups, counts): swaps the chip set with the stagger motion
//   - NEW setTabCount(pageId, count)
//   - Visuals + Resources are rendered but disabled for now
//   - "Booked until Q2" only renders when RwsGlobal.values.layout.showBooked is true
// Kept from v2: update(), highlight(), setScrolling() (same behaviour).
// Usage   : const nav = RwsNav.init({ mountEl, bookedEl, data, onPage, onToggle, onClear });
//           (v4: data.status drives the top-left pill)
//           await nav.setPage('works', [{ name: 'expertise', items: [...] }], counts);
//           await nav.update({ activeKeys, availableKeys, visibleCount });

// RwsNav -> modular object with ONE function: init(config)
const RwsNav = {
  init(config) {
    const FILE = 'modules/rwsNav.js';
    const G = RwsGlobal.values;
    const data = config.data;
    const onPage = config.onPage || (() => {});
    const onToggle = config.onToggle || (() => {});
    const onClear = config.onClear || (() => {});
    const onClearSearch = config.onClearSearch || (() => {});   // NEW (v7)
    let searchTerm = null;                                       // NEW (v7)
    let navArchiveEl = null;                                     // NEW (version 2.69): the "wrei archive" pill, moved into the top nav below
    RwsLog.log(FILE, 'Initialising nav', { pages: Object.keys(data.pages || {}) });

    ///////////////////////// START status pill (MODIFIED v4) /////////////////////////
    // 1. Top-left status (Figma 332:78317): bold label + regular note + 10px dot
    if (config.bookedEl) {
      config.bookedEl.hidden = !G.layout.showBooked;
      const status = data.status;
      ///////////////////////// START profile badge (NEW version 2.65, Figma 655:104345) /////////////////////////
      // Bottom-left: avatar (green ring) + "Rei Watanabe is Available" + role. Pressing it opens the
      // About panel (black, 25px corners) with the about text and "I have worked with:" lines, where
      // {Brand} is that brand's logo and {Brand|Text} is the logo followed by the text. The panel's
      // round light X, Escape or a press outside closes it. (data.status.name missing -> old pill.)
      if (G.layout.showBooked && status && status.name) {
        const logos = {};
        ((data.filters && data.filters.clients) || []).forEach((client) => { if (client.icon) logos[String(client.label).toLowerCase()] = client.icon; });
        const makeBadge = (tag) => {
          const badge = document.createElement(tag);
          badge.className = 'rws-status rws-status--profile';
          const avatar = document.createElement('span');
          avatar.className = 'rws-status__avatar';
          if (status.avatar) {
            const img = document.createElement('img');
            img.src = status.avatar;
            img.alt = '';
            img.decoding = 'async';
            avatar.appendChild(img);
          }
          const text = document.createElement('span');
          text.className = 'rws-status__text';
          const line = document.createElement('span');
          line.className = 'rws-status__line';
          const name = document.createElement('b');
          name.className = 'rws-status__name';
          name.textContent = status.name;
          const state = document.createElement('span');
          state.className = 'rws-status__state';
          state.textContent = status.state || '';
          line.appendChild(name);
          line.appendChild(state);
          const role = document.createElement('span');
          role.className = 'rws-status__role';
          role.textContent = status.role || '';
          text.appendChild(line);
          text.appendChild(role);
          badge.appendChild(avatar);
          badge.appendChild(text);
          return badge;
        };
        // one "worked" line -> text with inline logos
        const workedLine = (source) => {
          const p = document.createElement('p');
          p.className = 'rws-about__line';
          String(source).split(/(\{[^}]+\})/).forEach((part) => {
            const match = part.match(/^\{([^|}]+)(?:\|([^}]*))?\}$/);
            if (!match) { if (part) p.appendChild(document.createTextNode(part)); return; }
            const icon = logos[match[1].trim().toLowerCase()];
            if (icon) {
              const img = document.createElement('img');
              img.className = 'rws-about__logo';
              if (match[2]) img.classList.add('rws-about__logo--with-text');   // NEW (version 2.67): same gap before its text on every brand
              img.src = icon;
              img.alt = match[2] ? '' : match[1].trim();
              img.decoding = 'async';
              // a logo file that fails: logo-only items fall back to the brand name, others just lose the logo
              img.addEventListener('error', () => {
                RwsLog.log(FILE, 'About logo missing', icon);
                if (match[2]) img.remove(); else img.replaceWith(document.createTextNode(match[1].trim()));
              });
              ///////////////////////// START logo trim (NEW version 2.67) /////////////////////////
              // The brand logo files are 15x15 squares with the mark drawn somewhere inside, so every
              // logo had its own empty margin ("Nike ," / "G ,"). Once loaded, the empty edges are cut
              // off (canvas): every mark then sits at the same height with the same gap around it.
              // A logo the browser will not let us read (another site without CORS) stays as it is.
              img.addEventListener('load', function trim() {
                img.removeEventListener('load', trim);
                try {
                  const size = 240;   // drawn big so the cut logo stays sharp
                  const ratio = (img.naturalWidth || 1) / (img.naturalHeight || 1);
                  const canvas = document.createElement('canvas');
                  canvas.width = Math.round(size * Math.max(1, ratio));
                  canvas.height = Math.round(size / Math.min(1, ratio));
                  const ctx = canvas.getContext('2d');
                  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                  let left = canvas.width; let top = canvas.height; let right = -1; let bottom = -1;
                  for (let y = 0; y < canvas.height; y += 1) {
                    for (let x = 0; x < canvas.width; x += 1) {
                      if (pixels[(y * canvas.width + x) * 4 + 3] > 8) {
                        if (x < left) left = x;
                        if (x > right) right = x;
                        if (y < top) top = y;
                        if (y > bottom) bottom = y;
                      }
                    }
                  }
                  if (right < 0) return;   // nothing drawn: keep the file
                  const cut = document.createElement('canvas');
                  cut.width = right - left + 1;
                  cut.height = bottom - top + 1;
                  cut.getContext('2d').drawImage(canvas, left, top, cut.width, cut.height, 0, 0, cut.width, cut.height);
                  img.src = cut.toDataURL('image/png');
                  img.classList.add('is-trimmed', cut.width / cut.height > 1.6 ? 'rws-about__logo--wide' : 'rws-about__logo--tall');
                  RwsLog.log(FILE, `About logo trimmed: ${match[1].trim()}`, `${cut.width}x${cut.height}`);
                } catch (error) {
                  RwsLog.log(FILE, `About logo kept as is (not readable): ${match[1].trim()}`, error.message);
                }
              });
              ///////////////////////// END logo trim (NEW version 2.67) /////////////////////////
              p.appendChild(img);
            }
            if (match[2]) p.appendChild(document.createTextNode(match[2]));
            else if (!icon) p.appendChild(document.createTextNode(match[1].trim()));
          });
          return p;
        };
        ///////////////////////// START footer pills (NEW version 2.67, Figma 668:345491) /////////////////////////
        // The bottom row: left "WRei Visual Archive, 2026 ↗" (black pill, link: status.archive.url),
        // right the e-mail (light pill — pressing it copies the address) and the green "Available"
        // pill, which opens the About panel. (The profile badge stays at the top of the panel.)
        // MODIFIED (version 2.67): the trigger is the green "Available" pill (was the profile badge,
        //   makeBadge('button')) — the variable keeps its name "pill".
        const iconArrow = '<svg viewBox="0 0 10 10" fill="none" aria-hidden="true"><path d="M2.5 7.5L7.5 2.5M3.5 2.5H7.5V6.5" stroke="currentColor" stroke-width="1.1"/></svg>';
        const iconCopy = '<svg viewBox="0 0 10 10" fill="none" aria-hidden="true"><rect x="1" y="3" width="6" height="6" rx="0.5" stroke="currentColor" stroke-width="1"/><path d="M3 3V1H9V7H7" stroke="currentColor" stroke-width="1"/></svg>';
        const footer = document.createElement('div');
        footer.className = 'rws-footer';
        const archive = status.archive || {};
        // MODIFIED (version 2.68): a button that opens / closes the About panel (was a link to archive.url)
        const archiveEl = document.createElement('button');
        archiveEl.type = 'button';
        archiveEl.className = 'rws-footer__pill rws-footer__archive';
        archiveEl.setAttribute('aria-expanded', 'false');
        archiveEl.innerHTML = `<b class="rws-footer__archive-name"></b><span class="rws-footer__archive-text"></span><span class="rws-footer__icon">${iconArrow}</span>`;
        // NEW (version 2.69, Figma Nav 678:101241): with no bottom row (layout.footerRow false) the pill
        // goes to the top nav, left of the tabs (light, "wrei" + grey "archive" + arrow)
        if (G.layout.footerRow === false) { archiveEl.classList.add('rws-nav-archive'); navArchiveEl = archiveEl; }
        archiveEl.querySelector('.rws-footer__archive-name').textContent = archive.name || 'WRei';
        archiveEl.querySelector('.rws-footer__archive-text').textContent = archive.text || 'Visual Archive, 2026';
        footer.appendChild(archiveEl);
        const right = document.createElement('div');
        right.className = 'rws-footer__right';
        ///////////////////////// START makeEmail (MODIFIED version 2.71: shared by the footer + the About panel) /////////////////////////
        // makeEmail(): the light e-mail pill — pressing it copies the address ("Copied" for a moment)
        const makeEmail = () => {
          const email = document.createElement('button');
          email.type = 'button';
          email.className = 'rws-footer__pill rws-footer__email';
          email.setAttribute('aria-label', `Copy ${status.email}`);
          email.innerHTML = `<span class="rws-footer__email-text"></span><span class="rws-footer__icon">${iconCopy}</span>`;
          const emailText = email.querySelector('.rws-footer__email-text');
          emailText.textContent = status.email;
          email.addEventListener('click', (event) => {
            event.stopPropagation();
            const done = (ok) => {
              emailText.textContent = ok ? (status.emailCopied || 'Copied') : status.email;
              RwsLog.log(FILE, ok ? 'Footer: e-mail copied' : 'Footer: copy refused -> mail app', status.email);
              if (!ok) window.location.href = `mailto:${status.email}`;
              setTimeout(() => { emailText.textContent = status.email; }, 1600);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(status.email).then(() => done(true), () => done(false));
            else done(false);
          });
          return email;
        };
        ///////////////////////// END makeEmail /////////////////////////
        if (status.email) right.appendChild(makeEmail());
        // MODIFIED (version 2.68): "Available" is a status pill only (no press) — the archive pill opens About
        const pill = document.createElement('span');
        pill.className = 'rws-footer__pill rws-footer__available';
        pill.innerHTML = '<span class="rws-footer__dot" aria-hidden="true"></span><b class="rws-footer__available-text"></b>';
        pill.querySelector('.rws-footer__available-text').textContent = status.availableLabel || 'Available';
        right.appendChild(pill);
        footer.appendChild(right);
        config.bookedEl.classList.add(G.layout.footerRow === false ? 'rws-booked--top' : 'rws-booked--footer');   // MODIFIED (version 2.69): + top mode
        ///////////////////////// END footer pills (NEW version 2.67, Figma 668:345491) /////////////////////////
        const panel = document.createElement('section');
        panel.className = 'rws-about';
        panel.hidden = true;
        panel.setAttribute('aria-label', `About ${status.name}`);
        const head = document.createElement('div');
        head.className = 'rws-about__head';
        head.appendChild(makeBadge('div'));
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'rws-about__close';
        close.setAttribute('aria-label', 'Close');
        close.innerHTML = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 3L17 17M17 3L3 17" stroke="currentColor" stroke-width="1.2"/></svg>';
        head.appendChild(close);
        const body = document.createElement('div');
        body.className = 'rws-about__body';
        // NEW (version 2.68): "Multidisciplinary Visual Designer" above the intro (status.aboutTitle)
        if (status.aboutTitle) { const heading = document.createElement('p'); heading.className = 'rws-about__heading'; heading.textContent = status.aboutTitle; body.appendChild(heading); }
        if (status.about) { const about = document.createElement('p'); about.className = 'rws-about__intro'; about.textContent = status.about; body.appendChild(about); }
        const worked = document.createElement('div');
        worked.className = 'rws-about__worked';
        if (status.workedTitle) { const title = document.createElement('p'); title.className = 'rws-about__title'; title.textContent = status.workedTitle; worked.appendChild(title); }
        (status.worked || []).forEach((source) => worked.appendChild(workedLine(source)));
        if (G.layout.aboutWorked !== false) body.appendChild(worked);   // MODIFIED (version 2.68): off for now (global.js layout.aboutWorked)
        if (G.layout.aboutHead !== false) panel.appendChild(head);      // MODIFIED (version 2.68): off for now (global.js layout.aboutHead)
        panel.appendChild(body);
        // NEW (version 2.71, Figma About me 682:103906): the e-mail pill (copies) centred under the text
        if (G.layout.footerRow === false && status.email) {
          const emailRow = document.createElement('div');
          emailRow.className = 'rws-about__email';
          emailRow.appendChild(makeEmail());
          panel.appendChild(emailRow);
        }
        ///////////////////////// START about open / close (MODIFIED version 2.68) /////////////////////////
        // The archive pill opens the panel (bottom-left, right above it) and closes it again; a press
        // anywhere outside, any scroll (wheel / swipe) or Escape closes it too.
        const setOpen = (open) => {
          if (panel.hidden === !open) return;
          panel.hidden = !open;
          config.bookedEl.classList.toggle('is-expanded', open);
          archiveEl.setAttribute('aria-expanded', String(open));
          RwsLog.log(FILE, open ? 'About panel opened' : 'About panel closed');
        };
        ///////////////////////// START about push (NEW version 2.71, Figma About me 682:103906) /////////////////////////
        // Top mode (no bottom row): the panel is a full-width block above the page. Opening it pushes
        // the WHOLE page (nav, cards, indicators) down until only the bottom third shows (1s, slow
        // ease-in — global.css --motion-about). It closes again by pressing the archive pill or by
        // scrolling DOWN: the page first follows the wheel / finger a little (resistance) and only
        // snaps shut after G.layout.aboutPullClose px; let go before that and it settles back.
        const topMode = G.layout.footerRow === false;
        const root = document.documentElement;
        let pull = 0;
        let pullTimer = null;
        const setPush = () => {
          const height = Math.round(window.innerHeight * (G.layout.aboutPush || 2 / 3));
          root.style.setProperty('--rws-about-h', `${height}px`);
          root.style.setProperty('--rws-about-push', panel.hidden ? '0px' : `${height}px`);
        };
        const setPull = (value) => {
          pull = Math.max(0, value);
          root.style.setProperty('--rws-about-pull', `${Math.round(Math.min(pull * (G.layout.aboutPullResist || 0.35), G.layout.aboutPullMax || 90))}px`);
        };
        if (topMode) {
          panel.hidden = true;
          panel.classList.add('rws-about--top');
          setPush();
          window.addEventListener('resize', setPush);
          RwsLog.log(FILE, 'About panel: push mode (top)');
        }
        const setTopOpen = (open) => {
          if (panel.hidden === !open) return;
          clearTimeout(pullTimer);
          setPull(0);
          root.classList.remove('rws-about-pulling');
          if (open) panel.hidden = false;   // shown first, then the page moves (the panel slides in with it)
          if (open) void panel.offsetHeight;   // apply the closed position before the move starts
          if (open) document.dispatchEvent(new CustomEvent('rws:about-open'));   // rwsCanvas.js locks the row you are on to the top
          root.classList.toggle('rws-about-open', open);
          config.bookedEl.classList.toggle('is-expanded', open);
          archiveEl.setAttribute('aria-expanded', String(open));
          requestAnimationFrame(() => {
            const height = Math.round(window.innerHeight * (G.layout.aboutPush || 2 / 3));
            root.style.setProperty('--rws-about-push', open ? `${height}px` : '0px');
          });
          // hidden again once the page is back (keeps it out of the tab order)
          if (!open) setTimeout(() => { if (!root.classList.contains('rws-about-open')) panel.hidden = true; }, G.layout.aboutMs || 1000);
          RwsLog.log(FILE, open ? 'About panel opened (page pushed down)' : 'About panel closed (page back up)');
        };
        // scroll down with resistance: wheel + touch
        const pullBy = (delta, source) => {
          if (panel.hidden || !root.classList.contains('rws-about-open')) return false;
          root.classList.add('rws-about-pulling');
          setPull(delta > 0 ? pull + delta : pull + delta);
          clearTimeout(pullTimer);
          if (pull >= (G.layout.aboutPullClose || 160)) {
            RwsLog.log(FILE, `About panel: pulled past ${G.layout.aboutPullClose || 160}px by ${source} -> close`);
            setTopOpen(false);
            return true;
          }
          pullTimer = setTimeout(() => { root.classList.remove('rws-about-pulling'); setPull(0); RwsLog.log(FILE, 'About panel: let go -> settles back'); }, 180);
          return true;
        };
        if (topMode) {
          window.addEventListener('wheel', (event) => {
            if (panel.hidden || !root.classList.contains('rws-about-open')) return;
            event.preventDefault();
            event.stopPropagation();   // the board must not scroll while the page is pushed down
            if (event.deltaY > 0 || pull > 0) pullBy(event.deltaY, 'wheel');
          }, { passive: false, capture: true });
          let touchY = null;
          window.addEventListener('touchstart', (event) => { touchY = event.touches[0] ? event.touches[0].clientY : null; }, { passive: true, capture: true });
          window.addEventListener('touchmove', (event) => {
            if (touchY === null || panel.hidden || !root.classList.contains('rws-about-open')) return;
            const y = event.touches[0].clientY;
            const delta = touchY - y;   // finger up = scroll down
            touchY = y;
            if (event.cancelable) event.preventDefault();
            event.stopPropagation();
            if (delta > 0 || pull > 0) pullBy(delta * 2, 'swipe');
          }, { passive: false, capture: true });
          window.addEventListener('touchend', () => { touchY = null; }, { passive: true, capture: true });
        }
        ///////////////////////// END about push (NEW version 2.71) /////////////////////////
        archiveEl.addEventListener('click', (event) => { event.stopPropagation(); if (topMode) setTopOpen(panel.hidden); else setOpen(panel.hidden); });   // MODIFIED (version 2.71): top mode pushes the page
        close.addEventListener('click', (event) => { event.stopPropagation(); setOpen(false); archiveEl.focus({ preventScroll: true }); });
        panel.addEventListener('click', (event) => event.stopPropagation());
        // MODIFIED (version 2.71): top mode closes ONLY by the pill or a scroll down (+ Escape for keyboards)
        document.addEventListener('click', () => { if (!panel.hidden && !topMode) setOpen(false); });
        document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !panel.hidden) { if (topMode) setTopOpen(false); else setOpen(false); } });
        // scrolling closes it — but not a scroll INSIDE the panel (its text can scroll on small screens)
        const closeOnScroll = (event) => {
          if (topMode || panel.hidden || panel.contains(event.target)) return;   // MODIFIED (version 2.71): top mode uses the pull above
          RwsLog.log(FILE, `About panel closed by ${event.type}`);
          setOpen(false);
        };
        window.addEventListener('wheel', closeOnScroll, { passive: true, capture: true });
        window.addEventListener('touchmove', closeOnScroll, { passive: true, capture: true });
        ///////////////////////// END about open / close (MODIFIED version 2.68) /////////////////////////
        if (G.layout.footerRow !== false) config.bookedEl.appendChild(footer);   // MODIFIED (version 2.67): the footer row (holds "pill") — was the badge itself; MODIFIED (version 2.69): only when layout.footerRow
        config.bookedEl.appendChild(panel);
        RwsLog.log(FILE, `Profile badge rendered: "${status.name} ${status.state || ''}"`, { worked: (status.worked || []).length });
      } else
      ///////////////////////// END profile badge (NEW version 2.65) /////////////////////////
      if (G.layout.showBooked && status) {
        const pill = document.createElement('div');
        pill.className = 'rws-status';
        const label = document.createElement('span');
        label.className = 'rws-status__label';
        label.textContent = status.label;
        const note = document.createElement('span');
        note.className = 'rws-status__note';
        note.textContent = status.note || '';
        const dot = document.createElement('span');
        dot.className = 'rws-status__dot';
        dot.setAttribute('aria-hidden', 'true');
        pill.appendChild(label);
        pill.appendChild(note);
        pill.appendChild(dot);
        config.bookedEl.appendChild(pill);
        RwsLog.log(FILE, `Status pill rendered: "${status.label} ${status.note || ''}"`);
      } else {
        RwsLog.log(FILE, 'Status pill hidden (layout.showBooked = false or no data.status)');
      }
    }
    ///////////////////////// END status pill (MODIFIED v4) /////////////////////////

    ///////////////////////// START page tabs (NEW) /////////////////////////
    // ---------------------------------------------------------------
    // 2. Bar: [page tabs] | divider | [filter chips]
    // ---------------------------------------------------------------
    const bar = document.createElement('div');
    bar.className = 'rws-nav-bottom__bar';

    const pagesRow = document.createElement('div');
    pagesRow.className = 'rws-nav-bottom__pages';
    pagesRow.setAttribute('role', 'tablist');
    pagesRow.setAttribute('aria-label', 'Pages');

    const tabsById = {};
    Object.entries(data.pages || {}).forEach(([pageId, page]) => {
      ///////////////////////// START hidden pages (NEW version 2.18) /////////////////////////
      // a page switched off in RwsGlobal.values.features (or "hidden": true in projects.json) gets no tab
      // MODIFIED (version 2.59): + Info (RwsGlobal.values.features.infoPage)
      if (page.hidden || (pageId === 'brands' && !RwsGlobal.values.features.brandsPage) || (pageId === 'info' && !RwsGlobal.values.features.infoPage)) {
        RwsLog.log(FILE, `Tab hidden: "${pageId}"`);
        return;
      }
      ///////////////////////// END hidden pages (NEW version 2.18) /////////////////////////
      const tabButton = document.createElement('button');
      tabButton.type = 'button';
      tabButton.className = 'rws-nav-bottom__page';
      tabButton.dataset.page = pageId;
      // NEW (v4): accent colour per page from global.js
      tabButton.style.setProperty('--rws-tab-accent', `var(--rws-accent-${pageId}, var(--rws-ink))`);
      // REMOVED (v9): --rws-tab-accent-ink is no longer set here — nav.css uses --rws-accent-ink (global.css)
      tabButton.setAttribute('role', 'tab');
      tabButton.setAttribute('aria-selected', 'false');
      tabButton.appendChild(RwsTab.create({
        label: page.label,
        note: page.note || undefined,
        count: page.count ? 0 : undefined,
        variant: 'nav'                        // MODIFIED (v4): label regular + count bold
      }));

      if (page.disabled) {
        tabButton.disabled = true;
        tabButton.classList.add('is-disabled');
        tabButton.title = page.note ? `${page.label} ${page.note}` : `${page.label} (not available yet)`;
      } else {
        tabButton.addEventListener('click', () => {
          RwsLog.log(FILE, `Page tab pressed "${pageId}"`);
          onPage(pageId);
        });
      }

      tabsById[pageId] = tabButton;
      pagesRow.appendChild(tabButton);
    });
    ///////////////////////// START archive in nav (NEW version 2.69, Figma Nav 678:101241) /////////////////////////
    // [wrei archive ↗] [ Work | Clients | Books ] — the tabs share one light round box
    const leftRow = document.createElement('div');
    leftRow.className = 'rws-nav-bottom__left';
    if (navArchiveEl) leftRow.appendChild(navArchiveEl);
    leftRow.appendChild(pagesRow);
    bar.appendChild(leftRow);
    RwsLog.log(FILE, navArchiveEl ? 'Archive pill placed in the top nav' : 'Archive pill not in the nav (bottom row on / no status)');
    ///////////////////////// END archive in nav (NEW version 2.69) /////////////////////////

    // REMOVED (v4): the divider between tabs and chips is gone from the Figma nav
    ///////////////////////// END page tabs (NEW) /////////////////////////

    const tagsRow = document.createElement('div');
    tagsRow.className = 'rws-nav-bottom__tags';
    bar.appendChild(tagsRow);

    ///////////////////////// START more button (NEW v6) /////////////////////////
    // Figma: 50px round "+" after the chips. Expands / collapses the chip row.
    const moreButton = document.createElement('button');
    moreButton.type = 'button';
    moreButton.className = 'rws-nav-bottom__more';
    moreButton.setAttribute('aria-expanded', 'false');
    moreButton.setAttribute('aria-label', 'Show all tags');
    // MODIFIED (v8): chevron (Figma Frame 2147226044); the "+" only showed on v6 desktop
    // MODIFIED (version 2.59, Figma Nav04 628:74294): a 13px "+" again (turns into "x" when open)
    moreButton.innerHTML =
      '<svg viewBox="0 0 14 14" fill="none" aria-hidden="true">' +
      '<path class="rws-nav-bottom__more-v" d="M7 0.5V13.5" stroke="currentColor" stroke-width="1"/><path d="M0.5 7H13.5" stroke="currentColor" stroke-width="1"/></svg>';   // MODIFIED (version 2.69): 2 paths — desktop drops the upright one when open ("−", Figma 678:102168)
    moreButton.addEventListener('click', () => {
      const expanded = !bar.classList.contains('is-expanded');
      bar.classList.toggle('is-expanded', expanded);
      moreButton.setAttribute('aria-expanded', String(expanded));
      moreButton.setAttribute('aria-label', expanded ? 'Show fewer tags' : 'Show all tags');
      updatePush();                           // NEW (v8): mobile tray pushes the page up
      RwsLog.log(FILE, `Chevron pressed -> chip tray ${expanded ? 'expanded' : 'collapsed'}`);
    });
    bar.appendChild(moreButton);

    // NEW (v8): updatePush(): how far the open mobile tray lifts the page (0 when closed)
    const updatePush = () => {
      const open = bar.classList.contains('is-expanded') && document.documentElement.classList.contains('rws-is-mobile');
      const push = open ? Math.max(0, bar.offsetHeight - G.layout.navHeight) : 0;
      document.documentElement.style.setProperty('--rws-nav-push', `${push}px`);
      RwsLog.log(FILE, `Nav push ${push}px`);
    };
    window.addEventListener('resize', updatePush);
    ///////////////////////// END more button (NEW v6) /////////////////////////

    ///////////////////////// START search slot (NEW v8) /////////////////////////
    // The searched tag lives top-left on its own (Figma 840:185024)
    const searchSlot = document.createElement('div');
    searchSlot.className = 'rws-search-slot';
    searchSlot.hidden = true;
    (config.mountEl.parentNode || document.body).appendChild(searchSlot);
    ///////////////////////// END search slot (NEW v8) /////////////////////////

    // Vertical wheel over the chip row scrolls it sideways
    tagsRow.addEventListener(
      'wheel',
      (event) => {
        if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
          event.preventDefault();
          tagsRow.scrollLeft += event.deltaY;
        }
      },
      { passive: false }
    );

    config.mountEl.appendChild(bar);
    RwsLog.log(FILE, `Nav ready with ${Object.keys(tabsById).length} page tabs`);

    // ---------------------------------------------------------------
    // 3. Chip set for the current page (rebuilt on page change)
    // ---------------------------------------------------------------
    let chipsByKey = {};
    let groups = [];
    let currentPage = null;
    let runToken = 0;

    const buildChips = (pageGroups, counts) => {
      chipsByKey = {};
      groups = [];
      tagsRow.innerHTML = '';
      ///////////////////////// START search chip (NEW v7) /////////////////////////
      if (searchTerm) {
        const searchChip = document.createElement('button');
        searchChip.type = 'button';
        searchChip.className = 'rws-chip rws-chip--filter rws-chip--search is-active';
        searchChip.setAttribute('aria-label', `Clear search "${searchTerm}"`);
        const searchIcon = (RwsNav.icons || {})[searchTerm];
        searchChip.innerHTML =
          '<span class="rws-chip__inner">' +
          (searchIcon ? `<span class="rws-chip__icon"><img src="${searchIcon}" alt="" width="20" height="20"></span>` : '') +
          `<span class="rws-chip__label"><span class="rws-chip__name"></span></span>` +
          '<svg class="rws-chip__clear" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 3L11 11M11 3L3 11" stroke="currentColor" stroke-width="1.3"/></svg>' +
          '</span>';
        searchChip.querySelector('.rws-chip__name').textContent = searchTerm;
        searchChip.addEventListener('click', () => {
          RwsLog.log(FILE, `Search chip x pressed ("${searchTerm}")`);
          onClearSearch();
        });
        searchSlot.innerHTML = '';
        searchSlot.appendChild(searchChip);   // MODIFIED (v8): top-left, not in the chip row
      }
      searchSlot.hidden = !searchTerm;          // NEW (v8)
      ///////////////////////// END search chip (NEW v7) /////////////////////////
      ///////////////////////// START page chips (NEW version 2.58, Figma Nav03 295:36673) /////////////////////////
      // RwsGlobal.values.nav.pageChips[page]: only these tags, in this order. A tag found in any of the
      // page's groups keeps its group (filtering works); one the data does not have yet gets the
      // first group (shows dimmed until a work uses it).
      const wanted = ((RwsGlobal.values.nav || {}).pageChips || {})[currentPage];
      if (Array.isArray(wanted) && pageGroups.length) {
        const all = pageGroups.reduce((list, pageGroup) => list.concat(pageGroup.items.map((item) => Object.assign({ group: pageGroup.name }, item))), []);
        const firstGroup = pageGroups[0].name;
        const items = wanted.map((label) => all.find((item) => String(item.label).toLowerCase() === String(label).toLowerCase()) || { group: firstGroup, label: label });
        pageGroups = [{ name: firstGroup, items: items }];
        RwsLog.log(FILE, `Tags for "${currentPage}" from G.nav.pageChips`, items.map((item) => item.label));
      }
      ///////////////////////// END page chips (NEW version 2.58) /////////////////////////
      let chipIndex = 0;   // NEW (version 2.69): position of each tag across the groups
      pageGroups.forEach((pageGroup) => {
        const group = document.createElement('div');
        group.className = 'rws-nav-bottom__group';
        group.dataset.group = pageGroup.name;
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', pageGroup.name);

        pageGroup.items.forEach((item) => {
          const key = `${item.group}:${item.label}`;
          chipIndex += 1;   // NEW (version 2.69)
          const chip = RwsChip.create({
            key: key,
            label: (G.nav.chipLabels && G.nav.chipLabels[item.label]) || item.label,   // MODIFIED (version 2.72, Figma Nav 678:101241): short names on the tag ("Product"); the filter still uses the data name
            icon: item.icon,
            count: counts[key] || 0,
            interactive: true
          });
          chip.addEventListener('click', () => {
            RwsLog.log(FILE, `Chip pressed "${key}"`);
            onToggle(key);
          });
          // NEW (version 2.69, Figma Nav 678:101241): desktop folds every tag after the first
          // G.nav.collapsedChips behind the "+" (nav.css; an active tag stays visible)
          if (G.nav.collapsedChips && chipIndex > G.nav.collapsedChips) chip.classList.add('rws-chip--extra');
          chipsByKey[key] = chip;
          group.appendChild(chip);
        });

        groups.push(group);
        tagsRow.appendChild(group);
      });
      RwsLog.log(FILE, `Built ${Object.keys(chipsByKey).length} chips for "${currentPage}"`);
    };

    // ---------------------------------------------------------------
    // 4. Controller handed back to the screen shell
    // ---------------------------------------------------------------
    return {
      ///////////////////////// START setPage (NEW) /////////////////////////
      // Mark the active tab and swap the chip set (OFF right->left, ON left->right)
      async setPage(pageId, pageGroups, counts) {
        runToken += 1;
        const myToken = runToken;
        currentPage = pageId;

        bar.dataset.page = pageId;            // NEW (v4): lets CSS react to the current page
        Object.entries(tabsById).forEach(([id, tabButton]) => {
          const active = id === pageId;
          tabButton.classList.toggle('is-active', active);
          tabButton.setAttribute('aria-selected', String(active));
        });
        RwsLog.log(FILE, `setPage "${pageId}"`);

        await RwsMotion.stagger({ elements: Object.values(chipsByKey), direction: 'off', label: 'chips (page change)' });
        if (myToken !== runToken) return;

        buildChips(pageGroups, counts || {});
        tagsRow.hidden = !pageGroups.length;      // MODIFIED (v8): search chip moved to the top-left slot
        moreButton.hidden = !pageGroups.length;   // NEW (v6)
        bar.classList.remove('is-expanded');      // NEW (v6): new page starts collapsed
        moreButton.setAttribute('aria-expanded', 'false');
        updatePush();                             // NEW (v8)
        tagsRow.scrollTo({ left: 0 });
        await RwsMotion.stagger({ elements: Object.values(chipsByKey), direction: 'on', label: 'chips (page change)' });
      },
      ///////////////////////// END setPage (NEW) /////////////////////////

      ///////////////////////// START setSearch (NEW v7) /////////////////////////
      // term = searched tag, or null on normal pages. Call before setPage().
      setSearch(term) {
        searchTerm = term || null;
        bar.classList.toggle('is-search', Boolean(searchTerm));
        RwsLog.log(FILE, `setSearch: ${searchTerm ? `"${searchTerm}"` : 'off'}`);
      },
      ///////////////////////// END setSearch (NEW v7) /////////////////////////

      ///////////////////////// START setTabCount (NEW) /////////////////////////
      setTabCount(pageId, count) {
        const tabButton = tabsById[pageId];
        const countEl = tabButton && tabButton.querySelector('.rws-tab__count:not(.rws-tab__note)');
        if (countEl) countEl.textContent = ` ${count}`;
      },
      ///////////////////////// END setTabCount (NEW) /////////////////////////

      // Redraw chips for a new filter state (v2 behaviour)
      //   activeKeys    : Set of pressed chip keys
      //   availableKeys : Set of keys found in the visible projects (null = show every chip)
      async update(state) {
        runToken += 1;
        const myToken = runToken;
        const activeKeys = state.activeKeys;
        const availableKeys = state.availableKeys;

        Object.entries(chipsByKey).forEach(([key, chip]) => {
          const active = activeKeys.has(key);
          chip.classList.toggle('is-active', active);
          chip.setAttribute('aria-pressed', String(active));
        });

        ///////////////////////// START keep chips (MODIFIED v5) /////////////////////////
        const isAvailable = (key) => activeKeys.has(key) || availableKeys === null || availableKeys.has(key);
        const shouldShow = (key) => !G.nav.hideUnavailableChips || isAvailable(key);
        Object.entries(chipsByKey).forEach(([key, chip]) => {
          chip.classList.toggle('is-unavailable', G.nav.dimUnavailableChips && !isAvailable(key));
        });
        ///////////////////////// END keep chips (MODIFIED v5) /////////////////////////
        const leaving = [];
        const entering = [];
        Object.entries(chipsByKey).forEach(([key, chip]) => {
          if (!chip.hidden && !shouldShow(key)) leaving.push(chip);
          if (chip.hidden && shouldShow(key)) entering.push(chip);
        });
        RwsLog.log(FILE, 'Nav update', {
          page: currentPage,
          active: Array.from(activeKeys),
          visibleCount: state.visibleCount,
          leaving: leaving.length,
          entering: entering.length
        });

        await RwsMotion.stagger({ elements: leaving, direction: 'off', label: 'chips' });
        if (myToken !== runToken) {
          RwsLog.log(FILE, 'Nav update superseded, stopping');
          return;
        }
        leaving.forEach((chip) => {
          chip.hidden = true;
          chip.getAnimations().forEach((running) => running.cancel());
        });
        entering.forEach((chip) => { chip.hidden = false; });
        groups.forEach((group) => {
          group.hidden = !Array.from(group.children).some((chip) => !chip.hidden);
        });
        tagsRow.scrollTo({ left: 0, behavior: 'smooth' });

        await RwsMotion.stagger({ elements: entering, direction: 'on', label: 'chips' });
        RwsLog.log(FILE, 'Nav update done', {
          chipsVisible: Object.values(chipsByKey).filter((chip) => !chip.hidden).length
        });
      },

      // Mark the chips that belong to the hovered card
      highlight(project) {
        Object.values(chipsByKey).forEach((chip) => chip.classList.remove('is-related'));
        if (!project) return;
        (project.filterKeys || []).forEach((key) => {
          if (chipsByKey[key]) chipsByKey[key].classList.add('is-related');
        });
      },

      // Figma note: "as user's scroll, the tags fade away"
      setScrolling(isScrolling) {
        // MODIFIED (v5): chips stay visible unless nav.fadeOnScroll is turned back on
        if (!G.nav.fadeOnScroll) {
          tagsRow.classList.remove('is-scroll-hidden');
          return;
        }
        tagsRow.classList.toggle('is-scroll-hidden', isScrolling);
        RwsLog.log(FILE, `Tags row ${isScrolling ? 'faded out' : 'faded in'} (scroll)`);
      }
    };
  }
};

RwsNav.icons = {};   // NEW (v7): label -> logo, filled by rwsShell.js (search chip logo)
window.RwsNav = RwsNav;
RwsLog.log('modules/rwsNav.js', 'RwsNav module loaded');
///////////////////////// END public/js/modules/rwsNav.js (MODIFIED) /////////////////////////
