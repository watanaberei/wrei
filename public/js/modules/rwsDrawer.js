///////////////////////// START public/js/modules/rwsDrawer.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.47): related thumbnails use the sized copy (thumbnail size) of the picture / video
// MODIFIED (version 2.7): related thumbnails show GIFs as animated images
// MODIFIED (version 2.5): related thumbnails play their video when the work has one
// MODIFIED (version 2.2, Figma Work/details 295:370371 + annotation "all projects with the same
//   brand goes under here as .5 scale thumbnails"):
//   - NEW relatedEl row between the intro and Details: the other works of the same brand at
//     50%, side by side (scrolls sideways); pressing one calls options.onRelated(project)
//   - set(project, { ..., related, onRelated })
// MODIFIED (version 2, Figma v05 Work/details 295:370371):
//   - set(project, { icons, layout, inlineMountEl }) — NEW layout option:
//       'header' (work pages): the bar becomes the 80px TOP header (dark client pill,
//                subtitle, tags; the page close button sits at its right) and the details
//                body is moved INTO the page (inlineMountEl) as the Details panel under the
//                gallery — no "+" toggle, nothing slides
//       'drawer' (books, default): the v6 bottom bar; the toggle shows a chevron (Figma Books)
//   - NEW setScrolled(isScrolled): header tags turn dark once the page scrolls (Figma variant 2)
// MODIFIED (v7): every tag in the drawer is a search link — client pill, tag pills, industry,
//   tool, person and company chips (Figma annotation: "tags have two different states,
//   pills and inline"; "user presses tag" -> Search 840:185024)
// MODIFIED (v6, Figma 675:73136 bar / 669:72083 + 783:178844 open / 669:65287 mobile):
//   - Collapsed bar is now 100px, white: client pill (logo + name) + subtitle on the left,
//     tags on the right, round "+" to open (was 125px with a 70px title + chevron)
//   - Open sheet, top to bottom:
//       header  : dark client pill (white logo), subtitle, tags, dark round X
//       headline: project.headline (70px)              — NEW data field
//       description (12px) + industry chips (dark)     — NEW data field project.industries
//       "Details": two columns, bold "Role:" labels; a property with `tools` renders
//                  dark tool chips with a 20px icon (assets/tools/<slug>.svg)
//       "Credits": group label | role | person chip (name + up-right arrow) , company chip
//                  (logo + name). People: [role, person, company, separator?]
//   - set(project, { icons }) — icons = label -> logo path (from rwsShell.js)
//   - Mobile: everything stacks (label above value), tags wrap under the header
// NEW FILE (v4): public/js/modules/rwsDrawer.js
// Purpose : Project details bottom drawer, used by modules/rwsModal.js.
// Usage   : const drawer = RwsDrawer.create({ mountEl });
//           drawer.set(project, { icons }); drawer.open(); drawer.close(); drawer.toggle(); drawer.hide();

// RwsDrawer -> modular object with ONE function: create(config)
const RwsDrawer = {
  create(config) {
    const FILE = 'modules/rwsDrawer.js';
    const G = RwsGlobal.values;
    const mountEl = config.mountEl;
    RwsLog.log(FILE, 'Creating drawer', { barHeight: G.drawer.barHeight });

    // ---------------------------------------------------------------
    // 1. Shell
    // ---------------------------------------------------------------
    const root = document.createElement('section');
    root.className = 'rws-drawer';
    root.setAttribute('aria-label', 'Project details');
    root.hidden = true;

    // Bar row: client pill + subtitle | tags | toggle
    const bar = document.createElement('div');
    bar.className = 'rws-drawer__bar';

    const heading = document.createElement('div');
    heading.className = 'rws-drawer__heading';
    const clientEl = document.createElement('div');
    clientEl.className = 'rws-drawer__client';
    // MODIFIED (v6): titleEl (name kept) now holds the short subtitle next to the pill
    const titleEl = document.createElement('h2');
    titleEl.className = 'rws-drawer__title';
    heading.appendChild(clientEl);
    heading.appendChild(titleEl);

    const tagsEl = document.createElement('div');
    tagsEl.className = 'rws-drawer__tags';

    ///////////////////////// START toggle (MODIFIED v6) /////////////////////////
    // "+" while collapsed, dark round X while open (Figma 675:73137 / 51c94)
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'rws-drawer__toggle';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Show project details');
    toggle.innerHTML =
      '<span class="rws-drawer__toggle-button">' +
      '<svg viewBox="0 0 30 30" fill="none" aria-hidden="true">' +
      '<path class="rws-drawer__icon-open" d="M15 4V26M4 15H26" stroke="currentColor" stroke-width="1.5"/>' +
      '<path class="rws-drawer__icon-close" d="M8 8L22 22M22 8L8 22" stroke="currentColor" stroke-width="1.5"/>' +
      '<path class="rws-drawer__icon-chevron" d="M9 18L15 12L21 18" stroke="currentColor" stroke-width="1.5"/>' +   // NEW (version 2): Books chevron
      '</svg></span>';
    ///////////////////////// END toggle (MODIFIED v6) /////////////////////////

    const barMain = document.createElement('div');
    barMain.className = 'rws-drawer__bar-main';
    barMain.appendChild(heading);
    barMain.appendChild(tagsEl);
    bar.appendChild(barMain);
    bar.appendChild(toggle);

    ///////////////////////// START body (MODIFIED v6) /////////////////////////
    // Body: headline, description, industries, Details, Credits
    const body = document.createElement('div');
    body.className = 'rws-drawer__body';

    const intro = document.createElement('div');
    intro.className = 'rws-drawer__intro';
    const headlineEl = document.createElement('h3');
    headlineEl.className = 'rws-drawer__headline';
    const descriptionEl = document.createElement('p');
    descriptionEl.className = 'rws-drawer__description';
    const industriesEl = document.createElement('div');
    industriesEl.className = 'rws-drawer__industries';
    intro.appendChild(headlineEl);
    intro.appendChild(descriptionEl);
    intro.appendChild(industriesEl);

    const makeSection = (name) => {
      const section = document.createElement('section');
      section.className = `rws-drawer__section rws-drawer__section--${name.toLowerCase()}`;
      const sectionTitle = document.createElement('h3');
      sectionTitle.className = 'rws-drawer__section-title';
      sectionTitle.textContent = name;
      section.appendChild(sectionTitle);
      return section;
    };

    const detailsSection = makeSection('Details');
    const propsEl = document.createElement('dl');           // name kept from v4
    propsEl.className = 'rws-drawer__props';
    detailsSection.appendChild(propsEl);

    const creditsSection = makeSection('Credits');
    const creditsEl = document.createElement('div');
    creditsEl.className = 'rws-drawer__credits';
    creditsSection.appendChild(creditsEl);

    ///////////////////////// START related row (NEW version 2.2) /////////////////////////
    const relatedEl = document.createElement('div');
    relatedEl.className = 'rws-drawer__related';
    relatedEl.hidden = true;
    const relatedTrack = document.createElement('div');
    relatedTrack.className = 'rws-drawer__related-track';
    relatedEl.appendChild(relatedTrack);
    ///////////////////////// END related row (NEW version 2.2) /////////////////////////

    body.appendChild(intro);
    body.appendChild(relatedEl);              // NEW (version 2.2)
    body.appendChild(detailsSection);
    body.appendChild(creditsSection);
    ///////////////////////// END body (MODIFIED v6) /////////////////////////

    root.appendChild(bar);
    root.appendChild(body);
    mountEl.appendChild(root);

    // ---------------------------------------------------------------
    // 2. Small builders (NEW v6)
    // ---------------------------------------------------------------
    let icons = {};

    // slug(): "Augmented Reality" -> "augmented-reality"
    const slug = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    // logoImg(): 20px logo, removed quietly when the file is missing
    const logoImg = (src, className) => {
      const img = document.createElement('img');
      img.className = className;
      img.src = window.wRoader ? wRoader.init().pick(src, 'thumb') : src;   // MODIFIED (version 2.47): sized copy when there is one
      img.alt = '';
      img.width = 20;
      img.height = 20;
      img.addEventListener('error', () => {
        img.remove();
        RwsLog.log(FILE, 'Drawer logo / icon missing', src);
      });
      return img;
    };

    // NEW (v7): makeSearchable(): data-search + keyboard support
    const makeSearchable = (el, label) => {
      el.dataset.search = label;
      el.tabIndex = 0;
      el.setAttribute('role', 'link');
      el.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          el.click();
        }
      });
      return el;
    };

    // Small dark chip: industries, tools, companies
    const darkChip = (label, iconSrc, className) => {
      const chip = document.createElement('span');
      chip.className = `rws-drawer__chip ${className || ''}`.trim();
      makeSearchable(chip, label);              // NEW (v7)
      if (iconSrc) chip.appendChild(logoImg(iconSrc, 'rws-drawer__chip-icon'));
      const text = document.createElement('span');
      text.textContent = label;
      chip.appendChild(text);
      return chip;
    };

    // Person chip: light, name + up-right arrow (link when a url is given)
    const personChip = (name, url) => {
      // MODIFIED (v7): person chips are search links (url kept as data for later)
      const chip = document.createElement('span');
      chip.className = 'rws-drawer__person';
      makeSearchable(chip, name);
      if (url) chip.dataset.url = url;
      const text = document.createElement('span');
      text.textContent = name;
      chip.appendChild(text);
      const arrow = document.createElement('span');
      arrow.className = 'rws-drawer__person-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      // MODIFIED (v8): same arrow glyph as the cards
      arrow.innerHTML = '<svg width="8" height="8" viewBox="0 0 10 10" fill="none"><path d="M1.5 8.5L8.5 1.5M2.75 1.5H8.5V7.25" stroke="currentColor" stroke-width="1.2"/></svg>';
      chip.appendChild(arrow);
      return chip;
    };

    // ---------------------------------------------------------------
    // 3. Credits (MODIFIED v6): group | rows of role + person chip + company chip
    // ---------------------------------------------------------------
    const buildCredits = (credits) => {
      const wrap = document.createElement('div');
      wrap.className = 'rws-drawer__credits-list';
      credits.forEach((group) => {
        const groupEl = document.createElement('div');
        groupEl.className = 'rws-drawer__credit-group';
        const groupTitle = document.createElement('p');
        groupTitle.className = 'rws-drawer__credit-title';
        groupTitle.textContent = group.group;
        groupEl.appendChild(groupTitle);

        const rowsEl = document.createElement('div');
        rowsEl.className = 'rws-drawer__credit-rows';
        (group.people || []).forEach((person) => {
          // Accepts [role, person, company, separator?, url?] or { role, person, company, separator, url }
          const entry = Array.isArray(person)
            ? { role: person[0], person: person[1], company: person[2], separator: person[3], url: person[4] }
            : person;
          const row = document.createElement('div');
          row.className = 'rws-drawer__credit-row';
          const roleEl = document.createElement('span');
          roleEl.className = 'rws-drawer__credit-role';
          roleEl.textContent = entry.role;
          const whoEl = document.createElement('span');
          whoEl.className = 'rws-drawer__credit-who';
          whoEl.appendChild(personChip(entry.person, entry.url));
          if (entry.company) {
            const sep = document.createElement('span');
            sep.className = 'rws-drawer__credit-sep';
            sep.textContent = entry.separator || ',';
            whoEl.appendChild(sep);
            ///////////////////////// START company logo (MODIFIED version 2.59) /////////////////////////
            // Figma credits 607:75735: company pill = logo + name. Same label first, then the
            // same label in any letter case ("instrument" -> Instrument logo)
            const companyKey = Object.keys(icons).find((label) => label.toLowerCase() === String(entry.company).toLowerCase());
            const companyIcon = icons[entry.company] || (companyKey ? icons[companyKey] : null);
            RwsLog.log(FILE, 'Credit row', { group: group.group, role: entry.role, person: entry.person, company: entry.company, logo: companyIcon || 'none' });
            whoEl.appendChild(darkChip(entry.company, companyIcon, 'rws-drawer__company'));
            ///////////////////////// END company logo (MODIFIED version 2.59) /////////////////////////
          }
          row.appendChild(roleEl);
          row.appendChild(whoEl);
          rowsEl.appendChild(row);
        });
        groupEl.appendChild(rowsEl);
        wrap.appendChild(groupEl);
      });
      return wrap;
    };

    // ---------------------------------------------------------------
    // 4. Fill with one project
    // ---------------------------------------------------------------
    const set = (project, options) => {
      icons = (options && options.icons) || {};
      ///////////////////////// START layout (NEW version 2) /////////////////////////
      const layout = (options && options.layout) || 'drawer';
      const inlineMountEl = (options && options.inlineMountEl) || null;
      root.classList.toggle('rws-drawer--header', layout === 'header');
      root.classList.toggle('rws-drawer--book', project.kind === 'book');
      root.classList.remove('is-scrolled');
      if (layout === 'header' && inlineMountEl) {
        inlineMountEl.appendChild(body);      // details panel lives inside the page now
      } else if (body.parentNode !== root) {
        root.appendChild(body);               // back into the drawer (books)
      }
      RwsLog.log(FILE, `Drawer layout "${layout}"`, { inline: Boolean(inlineMountEl) });
      ///////////////////////// END layout (NEW version 2) /////////////////////////

      // Client pill: logo + name (light while collapsed, dark while open — drawer.css)
      clientEl.innerHTML = '';
      const client = (project.clients && project.clients[0]) || project.brand;
      const pill = document.createElement('span');
      pill.className = 'rws-drawer__client-pill';
      makeSearchable(pill, client);             // NEW (v7)
      const clientIcon = icons[client] || project.clientIcon;
      if (clientIcon) pill.appendChild(logoImg(clientIcon, 'rws-drawer__client-icon'));
      const pillName = document.createElement('span');
      pillName.textContent = client;
      pill.appendChild(pillName);
      clientEl.appendChild(pill);

      titleEl.textContent = project.subtitle || '';

      tagsEl.innerHTML = '';
      Array.from(new Set(project.tags || [])).forEach((tag) => tagsEl.appendChild(RwsChip.create({ label: tag, search: true })));   // MODIFIED (v7)
      ///////////////////////// START "+N" tag (NEW version 2.65, Figma 651:87381) /////////////////////////
      // phones show the first tag and a "+N" chip for the rest (modal.css hides the others there)
      const tagCount = new Set(project.tags || []).size;
      if (tagCount > 1) {
        const more = document.createElement('span');
        more.className = 'rws-chip rws-drawer__tags-more';
        more.textContent = `+${tagCount - 1}`;
        more.setAttribute('aria-hidden', 'true');
        tagsEl.appendChild(more);
      }
      ///////////////////////// END "+N" tag (NEW version 2.65) /////////////////////////

      // Intro
      headlineEl.textContent = project.headline || project.subtitle || project.brand;
      ///////////////////////// START phone headline fit (NEW version 2.65) /////////////////////////
      // phones: the 75px title shrinks (2px at a time, not below 40px) until its longest word fits
      // the width, so words are never cut in two ("Personalizing")
      headlineEl.style.removeProperty('font-size');
      if (document.documentElement.classList.contains('rws-is-mobile')) {
        requestAnimationFrame(() => {
          let size = parseFloat(getComputedStyle(headlineEl).fontSize) || 75;
          const start = size;
          while (headlineEl.scrollWidth > headlineEl.clientWidth + 1 && size > 40) {
            size -= 2;
            headlineEl.style.fontSize = `${size}px`;
          }
          if (size !== start) RwsLog.log(FILE, `Phone title made smaller to fit: ${start}px -> ${size}px`, project.id);
        });
      }
      ///////////////////////// END phone headline fit (NEW version 2.65) /////////////////////////
      descriptionEl.textContent = project.description || '';
      descriptionEl.hidden = !project.description;
      industriesEl.innerHTML = '';
      (project.industries || []).forEach((industry) => industriesEl.appendChild(darkChip(industry, null, 'rws-drawer__industry')));
      industriesEl.hidden = !(project.industries || []).length;

      // Details (everything except credits)
      propsEl.innerHTML = '';
      creditsEl.innerHTML = '';
      let detailCount = 0;
      (project.properties || []).forEach((property) => {
        if (property.credits) {
          creditsEl.appendChild(buildCredits(property.credits));
          return;
        }
        const row = document.createElement('div');
        row.className = 'rws-drawer__prop';
        const dt = document.createElement('dt');
        dt.textContent = property.label;
        const dd = document.createElement('dd');
        if (Array.isArray(property.tools)) {
          const toolsEl = document.createElement('div');
          toolsEl.className = 'rws-drawer__tools';
          property.tools.forEach((tool) => {
            const toolName = typeof tool === 'string' ? tool : tool.label;
            const toolIcon = (typeof tool === 'object' && tool.icon) || `assets/tools/${slug(toolName)}.svg`;
            toolsEl.appendChild(darkChip(toolName, toolIcon, 'rws-drawer__tool'));
          });
          dd.appendChild(toolsEl);
        } else {
          dd.textContent = property.text || '';
        }
        row.appendChild(dt);
        row.appendChild(dd);
        propsEl.appendChild(row);
        detailCount += 1;
      });
      detailsSection.hidden = !detailCount;

      ///////////////////////// START related fill (NEW version 2.2) /////////////////////////
      relatedTrack.innerHTML = '';
      const related = (options && options.related) || [];
      related.forEach((item) => {
        const thumb = document.createElement('button');
        thumb.type = 'button';
        thumb.className = 'rws-drawer__related-item';
        thumb.style.setProperty('--rws-related-ratio', `${item.width || 1} / ${item.mediaHeight || 1}`);
        thumb.classList.toggle('rws-drawer__related-item--tall', (item.mediaHeight || 1) > (item.width || 1));   // NEW (version 2.65): phones size tall thumbnails taller
        thumb.setAttribute('aria-label', `${item.brand}${item.subtitle ? ` — ${item.subtitle}` : ''}`);
        const src = item.thumbnail && item.thumbnail.src;
        const videoSrc = item.video && item.video.src;
        // MODIFIED (version 2.5): a work with a video plays it (muted, looping); else its picture
        if (videoSrc && /\.gif(\?|#|$)/i.test(videoSrc)) {          // NEW (version 2.7): GIFs animate as images
          thumb.appendChild(logoImg(videoSrc, 'rws-drawer__related-media'));
        } else if (videoSrc) {
          const video = document.createElement('video');
          video.className = 'rws-drawer__related-media';
          video.muted = true;
          video.loop = true;
          video.autoplay = true;
          video.playsInline = true;
          video.setAttribute('muted', '');
          video.setAttribute('playsinline', '');
          if (src) video.poster = window.wRoader ? wRoader.init().pick(src, 'thumb') : src;   // MODIFIED (version 2.47): sized copy
          video.src = window.wRoader ? wRoader.init().pick(videoSrc, 'thumb') : videoSrc;   // MODIFIED (version 2.47): sized copy (was the original)
          video.addEventListener('error', () => {
            video.remove();
            if (src) thumb.appendChild(logoImg(src, 'rws-drawer__related-media'));
          });
          thumb.appendChild(video);
        } else if (src) {
          thumb.appendChild(logoImg(src, 'rws-drawer__related-media'));
        }
        thumb.addEventListener('click', () => {
          RwsLog.log(FILE, `Related work pressed -> "${item.id}"`);
          if (options && options.onRelated) options.onRelated(item);
        });
        relatedTrack.appendChild(thumb);
      });
      relatedEl.hidden = !related.length;
      ///////////////////////// END related fill (NEW version 2.2) /////////////////////////
      creditsSection.hidden = !creditsEl.children.length;

      const hasDetails = Boolean(project.description) || Boolean((project.properties || []).length) || Boolean(project.headline);
      toggle.hidden = !hasDetails || layout === 'header';   // MODIFIED (version 2): header layout has no toggle
      body.hidden = layout === 'header' && !hasDetails;      // NEW (version 2): no empty Details panel
      root.hidden = false;
      close();
      RwsLog.log(FILE, `Drawer set for "${project.id}"`, {
        client: client,
        clientIcon: clientIcon || null,
        tags: (project.tags || []).length,
        industries: (project.industries || []).length,
        details: detailCount,
        credits: creditsEl.children.length > 0,
        related: related.map((item) => item.id),   // NEW (version 2.2)
        hasDetails: hasDetails
      });
    };

    // ---------------------------------------------------------------
    // 5. Open / close
    // ---------------------------------------------------------------
    let isOpen = false;
    const open = () => {
      isOpen = true;
      root.classList.add('is-open');
      toggle.setAttribute('aria-expanded', 'true');
      toggle.setAttribute('aria-label', 'Hide project details');
      body.scrollTop = 0;
      RwsLog.log(FILE, 'Drawer opened');
    };
    const close = () => {
      if (!isOpen && !root.classList.contains('is-open')) return;
      isOpen = false;
      root.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Show project details');
      RwsLog.log(FILE, 'Drawer closed');
    };
    const toggleDrawer = () => (isOpen ? close() : open());

    toggle.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleDrawer();
    });
    // Clicking the collapsed bar (not a chip) also opens it
    bar.addEventListener('click', (event) => {
      if (!isOpen && !toggle.hidden && !event.target.closest('.rws-chip') && !root.classList.contains('rws-drawer--header')) open();   // MODIFIED (version 2)
    });

    RwsLog.log(FILE, 'Drawer ready');

    return {
      set: set,
      open: open,
      close: close,
      toggle: toggleDrawer,
      isOpen: () => isOpen,
      ///////////////////////// START setScrolled (NEW version 2) /////////////////////////
      setScrolled(isScrolled) {
        if (root.classList.contains('is-scrolled') === Boolean(isScrolled)) return;
        root.classList.toggle('is-scrolled', Boolean(isScrolled));
        RwsLog.log(FILE, `Header ${isScrolled ? 'scrolled (dark tags)' : 'at top (light tags)'}`);
      },
      ///////////////////////// END setScrolled (NEW version 2) /////////////////////////
      hide() {
        close();
        root.hidden = true;
      }
    };
  }
};

window.RwsDrawer = RwsDrawer;
RwsLog.log('modules/rwsDrawer.js', 'RwsDrawer module loaded');
///////////////////////// END public/js/modules/rwsDrawer.js (MODIFIED) /////////////////////////
