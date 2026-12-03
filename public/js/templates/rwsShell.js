///////////////////////// START public/js/templates/rwsShell.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.27): Clients carousel = logo cells for agencies + brands, names split by "/"
// MODIFIED (version 2.26): Details "Clients" carousel = the work's Notion Clients column (clientsOf)
// MODIFIED (version 2.2): NEW openProject() (card press + same-brand thumbnails in the Details panel)
// MODIFIED (version 2.2): agency stacks from data.agencies[].stack (Figma order + x / y) with
//   subtitle text; Info stacks have no container; books are not stacked
// MODIFIED (version 2, Figma v05 295:381899):
//   - NEW stack cards built here once (the canvas renders every card at start):
//       data.stacks.agencies -> Clients page, one stack per agency (data.agencies)
//       data.stacks.info     -> Info page, one light card per brand inside each year
//                               (data.info.years)
//     books[].projects -> book.stackItems (works stacked under the cover)
//   - Pressing a stack opens a search for its agency / brand
//   - Tabs show no counts (pages have no 'count' in projects.json; setTabCount is a no-op)
//   - showPage spec gains { intro } (Info bio) -> canvas.setProjects
//   - MODIFIED (version 2.10): years from the Notion Year column (Info sections + chips + order),
//     NEW brand stacks (data.stacks.brands) for the Brands page
//   - MODIFIED (version 2.9): spec.fullWidth (Info, board = window width) -> canvas.setProjects
// MODIFIED (v7):
//   - Every element with data-search="<tag>" (card tags, drawer tags, industry / tool /
//     company / person chips, nav search chip) opens '#/search/<tag>' — closes the project
//     page first when one is open
//   - showPage(spec) accepts spec.search (the searched tag): nav shows it as a dark chip with
//     an x (clears back to Work); sections may list card ids (search results)
//   - The status pill pans with the board (canvas followEls)
// MODIFIED (v6):
//   - Opening a card passes its element to RwsModal (scale-up-to-fill transition)
//   - Logo lookup (data.filters.clients label -> icon) handed to the project page so the
//     drawer's company chips / credits show logos
//   - Books get filter keys from book.bookTypes ("bookType:Process") for the Books chips
//   - isMobile() passed through to the canvas (single column on phones)
// MODIFIED (version 2.56): + project.brandIcon (the brand's own logo, for the Preview card)
// MODIFIED (v5): each card gets project.clientIcon (from data.filters.clients) for the
//   logo inside its title pill
// MODIFIED (v4):
//   - The board now holds every card type: projects + client logo cards + books
//   - Each page shows its own chip groups (Projects: expertise, Clients: sector, Books: none)
//   - showPage spec gains { count, sections }; tab counts for Projects / Clients / Books
//   - "Explore File" closes the project page and calls onNavigate('file', projectId)
// NEW FILE (v3): public/js/templates/rwsShell.js
// Purpose : The screen frame every page shares: top nav + pannable board + modal.
//           Built once; page templates (rwsLanding.js = Works, rwsClients.js = Clients)
//           hand it a page spec through showPage(). Owns the tag filter state.
//           (The wiring that lived in rwsLanding.js in v2 moved here.)
// Filter rule (Figma "Tags" flow): a project stays when it has EVERY pressed tag;
//           chips stay when pressed or present on a visible project.
// Usage   : const shell = RwsShell.create({ data, getScale, onNavigate });
//           shell.showPage({ id: 'works', title: 'Visual Design', groups, projects });

// RwsShell -> modular object with ONE function: create(config)
const RwsShell = {
  create(config) {
    const FILE = 'templates/rwsShell.js';
    const G = RwsGlobal.values;
    const data = config.data;
    const onNavigate = config.onNavigate || (() => {});
    ///////////////////////// START stacks (NEW version 2) /////////////////////////
    // slug(): "Left Field Labs" -> "left-field-labs"
    const slug = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const projectsById = {};
    (data.projects || []).forEach((project) => { projectsById[project.id] = project; });
    // union(): every value of one list field across some works (stack chips / search)
    const union = (items, field) => Array.from(new Set([].concat(...items.map((item) => item[field] || []))));
    const stackCard = (fields, items) => Object.assign({
      kind: 'stack',
      layout: 'stack',
      width: G.stack.size,
      mediaHeight: G.stack.size,
      x: 0,
      y: 0,
      tags: [],
      thumbnail: { src: null },
      video: { src: null },
      stackItems: items,
      sectors: union(items, 'sectors'),
      clients: [fields.brand]
    }, fields);

    // Clients: one stack per agency (Figma Clients 295:45005, 8 stacks)
    // MODIFIED (version 2.2): agency.stack = Figma order + x / y; agency.subtitle = pill text
    const agencyStacks = (data.agencies || []).map((agency) => {
      const listed = (agency.stack || []).map((entry) => projectsById[entry.id]).filter(Boolean);
      const extra = (data.projects || []).filter((project) => project.agency === agency.label && !listed.includes(project));
      const items = listed.concat(extra);
      const stackLayout = {};
      (agency.stack || []).forEach((entry) => { stackLayout[entry.id] = { x: entry.x, y: entry.y }; });
      return stackCard({
        id: agency.id || `agency-${slug(agency.label)}`,
        brand: agency.label,
        subtitle: agency.subtitle || agency.years || `${items.length} ${items.length === 1 ? 'Work' : 'Works'}`,
        searchTerm: agency.label,
        stackLayout: stackLayout
      }, items);
    }).filter((card) => card.stackItems.length);

    ///////////////////////// START years (NEW version 2.10) /////////////////////////
    // The Notion "Year" column sets project.year ("2022" / "Present") + project.yearDate
    // (scripts/rwsNotion.js). Without Notion, the placeholder years in data.info.years are used.
    const hasNotionYears = (data.projects || []).some((project) => project.year);
    if (!hasNotionYears) {
      ((data.info && data.info.years) || []).forEach((yearEntry) => {
        (yearEntry.brands || []).forEach((brandName) => {
          (data.projects || []).filter((project) => project.brand === brandName).forEach((project) => {
            project.year = String(yearEntry.year);
            project.yearDate = `${yearEntry.year}-01-01`;
          });
        });
      });
    }
    // newest first: "Present", then 2025, 2024 ...
    const yearRank = (year) => (year === 'Present' ? 99999 : Number(year) || 0);
    const yearList = Array.from(new Set((data.projects || []).map((project) => project.year).filter(Boolean)))
      .sort((a, b) => yearRank(b) - yearRank(a));
    data.filters.year = yearList;              // Info nav chips (pages.info.chips = ["year"])
    // brandsByDate(): brand names, newest Year first (ties keep the projects.json order)
    const brandDate = {};
    (data.projects || []).forEach((project) => {
      const date = project.yearDate || '';
      if (!(project.brand in brandDate) || date > brandDate[project.brand]) brandDate[project.brand] = date;
    });
    const brandsByDate = (names) => names.slice().sort((a, b) => (brandDate[b] || '').localeCompare(brandDate[a] || ''));
    RwsLog.log(FILE, 'Years', { source: hasNotionYears ? 'Notion Year column' : 'data.info.years placeholders', years: yearList });
    ///////////////////////// END years (NEW version 2.10) /////////////////////////

    // Info: one stack per brand, grouped by year (Figma Info 295:59832 / 349:105765)
    // MODIFIED (version 2.10): years + order come from project.year / yearDate (Notion "Year")
    const infoStacks = [];
    yearList.forEach((year) => {
      const brandNames = Array.from(new Set((data.projects || []).filter((project) => project.year === year).map((project) => project.brand)));
      brandsByDate(brandNames).forEach((brandName) => {
        const items = (data.projects || []).filter((project) => project.brand === brandName && project.year === year);
        if (!items.length) return;
        infoStacks.push(stackCard({
          id: `info-${slug(year)}-${slug(brandName)}`,
          brand: brandName,
          subtitle: (items[0] && items[0].agency) || '',   // MODIFIED (version 2.2): pill text = agency
          panel: false,                                     // MODIFIED (version 2.2): no container (was true)
          section: `info-${slug(year)}`,
          searchTerm: brandName,
          years: [year],                                    // NEW (version 2.10): Info year chips
          clients: items[0].clients && items[0].clients.length ? items[0].clients.slice(0, 1) : [brandName]
        }, items));
      });
    });

    ///////////////////////// START brand stacks (NEW version 2.10) /////////////////////////
    // Brands page: one stack per brand (same stacking as Agency), newest Year first
    const brandStacks = brandsByDate(Array.from(new Set((data.projects || []).map((project) => project.brand).filter(Boolean))))
      .map((brandName) => {
        const items = (data.projects || []).filter((project) => project.brand === brandName);
        const first = items[0] || {};
        ///////////////////////// START brand cell (MODIFIED version 2.15) /////////////////////////
        // Figma Brands 352:64517: a LOGO cell (630 square / 805.5 x 537 wide / 537 x 805.5 tall,
        // picked from the brand's first work), pill top-left, sectors bottom-left; hovering shows
        // the brand's work stacked over the logo. Lives on the omni-scroll board (like Work).
        const shape = ({ tall: 'tall', portrait: 'tall', wide: 'wide', landscape: 'wide', hero: 'wide' })[first.layout] || 'square';
        const cell = G.brandCell[shape];
        return stackCard({
          id: `brand-${slug(brandName)}`,
          kind: 'brand',                         // MODIFIED (version 2.15): was a 'stack' card
          layout: `brand-${shape}`,
          width: cell[0] / G.card.scale,         // the board draws non-stack cards at G.card.scale
          mediaHeight: cell[1] / G.card.scale,
          tags: (first.sectors || []).slice(0, 3),
          brand: brandName,
          subtitle: (first.industries && first.industries[0]) || (first.sectors && first.sectors[0]) || '',
          searchTerm: brandName,
          years: Array.from(new Set(items.map((item) => item.year).filter(Boolean))),
          clients: first.clients && first.clients.length ? first.clients.slice(0, 1) : [brandName]
        }, items);
        ///////////////////////// END brand cell (MODIFIED version 2.15) /////////////////////////
      })
      .filter((card) => card.stackItems.length);
    ///////////////////////// END brand stacks (NEW version 2.10) /////////////////////////

    // Books: works stacked under the cover — MODIFIED (version 2.2): only when G.stack.booksStack
    (data.books || []).forEach((book) => {
      book.stackItems = G.stack.booksStack ? (book.projects || []).map((id) => projectsById[id]).filter(Boolean) : [];
      if ((book.projects || []).length !== book.stackItems.length) {
        RwsLog.log(FILE, `Book "${book.id}" lists a work id that does not exist`, book.projects);
      }
    });

    data.stacks = { agencies: agencyStacks, info: infoStacks, brands: brandStacks };   // MODIFIED (version 2.10): + brands
    RwsLog.log(FILE, 'Stacks built', {
      agencies: agencyStacks.map((card) => `${card.brand}: ${card.stackItems.length}`),
      info: infoStacks.length,
      brands: brandStacks.map((card) => `${card.brand}: ${card.stackItems.length}`),   // NEW (version 2.10)
      books: (data.books || []).map((book) => `${book.id}: ${book.stackItems.length}`)
    });
    ///////////////////////// END stacks (NEW version 2) /////////////////////////

    ///////////////////////// START all cards (NEW v4) /////////////////////////
    const allItems = []
      .concat(data.projects || [])
      .concat(data.clientCards || [])
      .concat(data.books || [])
      .concat(agencyStacks)                    // NEW (version 2)
      .concat(infoStacks)                      // NEW (version 2)
      .concat(brandStacks);                    // NEW (version 2.10)
    RwsLog.log(FILE, 'Creating shell', {
      stacks: agencyStacks.length + infoStacks.length + brandStacks.length,   // NEW (version 2) / (version 2.10): + brands
      projects: (data.projects || []).length,
      clientCards: (data.clientCards || []).length,
      books: (data.books || []).length
    });
    ///////////////////////// END all cards (NEW v4) /////////////////////////

    // ---------------------------------------------------------------
    // 1. Filter keys per project + how many projects use each key
    //    (Figma note: "tag shows number of projects associated with this tag")
    // ---------------------------------------------------------------
    // MODIFIED (v4): counts are per card kind, so "Auto" on Clients counts client cards
    const counts = {};
    allItems.forEach((project) => {
      const keys = []
        .concat((project.tags || []).map((tag) => `expertise:${tag}`))
        .concat((project.sectors || []).map((sector) => `sector:${sector}`))
        .concat((project.clients || []).map((client) => `client:${client}`))
        .concat((project.bookTypes || []).map((type) => `bookType:${type}`))    // NEW (v6): Books chips
        .concat((project.years || []).map((year) => `year:${year}`));           // NEW (version 2.10): Info year chips
      project.filterKeys = Array.from(new Set(keys));
      ///////////////////////// START client icon (NEW v5) /////////////////////////
      // Logo for the card's client pill: first client, else the brand name
      ///////////////////////// START logo match (MODIFIED version 2.36) /////////////////////////
      // Logos were matched on the exact label, so "Taco Bell" (logo label "Tacobell") or a brand
      // whose first client is another name lost its logo. Now: every client name, then the brand,
      // compared without case / spaces / symbols ("Taco Bell" = "Tacobell" = "taco-bell"), plus
      // G.clientLogoAliases for names that differ ("FF01" -> "FF", "FIFA x DF" -> "FIFA26").
      const logoKey = (text) => String(text || '').toLowerCase().replace(/&/g, '').replace(/[^a-z0-9]/g, '');
      const aliasesOf = G.clientLogoAliases || {};
      const clientEntry = (project.clients || []).concat(project.brand || [])
        .map((name) => aliasesOf[logoKey(name)] || name)
        .map((name) => (data.filters.clients || []).find((client) => logoKey(client.label) === logoKey(name)))
        .find(Boolean);
      if (clientEntry && !project.clientIcon) project.clientIcon = clientEntry.icon;
      // NEW (version 2.56): the BRAND's own logo (no client / agency fallback) — the Preview card uses it
      const brandEntry = [project.brand].map((name) => aliasesOf[logoKey(name)] || name)
        .map((name) => (data.filters.clients || []).find((client) => logoKey(client.label) === logoKey(name)))
        .find(Boolean);
      if (brandEntry && !project.brandIcon) project.brandIcon = brandEntry.icon;
      ///////////////////////// END logo match (MODIFIED version 2.36) /////////////////////////
      ///////////////////////// END client icon (NEW v5) /////////////////////////
      if ((project.kind || 'project') === 'project') {
        project.filterKeys.forEach((key) => { counts[key] = (counts[key] || 0) + 1; });
      } else {
        project.filterKeys.forEach((key) => {
          const scoped = `${project.kind}|${key}`;
          counts[scoped] = (counts[scoped] || 0) + 1;
        });
      }
    });
    RwsLog.log(FILE, 'Tag counts', counts);

    ///////////////////////// START logo lookup (NEW v6) /////////////////////////
    // label -> logo path, e.g. { 'Left Field Labs': 'assets/clients/leftfieldlabs.svg' }
    const icons = {};
    (data.filters.clients || []).forEach((client) => { if (client.icon) icons[client.label] = client.icon; });
    // NEW (version 2.36): the same logos under every brand name a card uses ("Taco Bell" -> Tacobell logo)
    allItems.forEach((project) => { if (project.clientIcon && project.brand && !icons[project.brand]) icons[project.brand] = project.clientIcon; });
    RwsLog.log(FILE, `Logo lookup ready (${Object.keys(icons).length} logos)`);
    RwsNav.icons = icons;                     // NEW (v7): search chip shows the tag's logo
    ///////////////////////// END logo lookup (NEW v6) /////////////////////////

    // ---------------------------------------------------------------
    // 2. State
    // ---------------------------------------------------------------
    const activeKeys = new Set();
    let page = null;         // current page spec
    let modalOpen = false;

    const getVisibleProjects = () =>
      page.projects.filter((project) => Array.from(activeKeys).every((key) => project.filterKeys.includes(key)));

    const getAvailableKeys = (visibleProjects) => {
      if (!activeKeys.size) return null;
      const keys = new Set();
      visibleProjects.forEach((project) => project.filterKeys.forEach((key) => keys.add(key)));
      return keys;
    };

    // ---------------------------------------------------------------
    // 3. Modules
    // ---------------------------------------------------------------
    let canvas = null;

    const applyFilters = () => {
      const visibleProjects = getVisibleProjects();
      const availableKeys = getAvailableKeys(visibleProjects);
      RwsLog.log(FILE, 'Applying filters', {
        page: page.id,
        active: Array.from(activeKeys),
        visible: visibleProjects.map((project) => project.id)
      });
      if (data.pages[page.id]) nav.setTabCount(page.id, visibleProjects.length);   // MODIFIED (v7): search has no tab
      nav.update({ activeKeys: new Set(activeKeys), availableKeys, visibleCount: visibleProjects.length });
      canvas.setProjects(visibleProjects, { count: visibleProjects.length, sections: page.sections || null, intro: page.intro || '', fullWidth: Boolean(page.fullWidth) });   // MODIFIED (version 2): + intro / (version 2.9): + fullWidth
    };

    ///////////////////////// START tag search (NEW v7) /////////////////////////
    // One listener for the whole page: any [data-search] element is a search link
    document.addEventListener('click', (event) => {
      const tagEl = event.target.closest('[data-search]');
      if (!tagEl) return;
      event.preventDefault();
      event.stopPropagation();
      const term = tagEl.dataset.search;
      RwsLog.log(FILE, `Tag pressed -> search "${term}"`, { modalOpen: modalOpen });
      if (modalOpen) {
        modalOpen = false;
        document.getElementById(G.dom.modalClose).click();
      }
      onNavigate('search', term);
    }, true);
    ///////////////////////// END tag search (NEW v7) /////////////////////////

    const nav = RwsNav.init({
      mountEl: document.getElementById(G.dom.nav),
      bookedEl: document.getElementById(G.dom.booked),
      data: data,
      onPage: (pageId) => {
        // Pressing the tab of the page you're on clears its filters (like v2 "Work")
        if (page && page.id === pageId) {
          if (!activeKeys.size) return;
          RwsLog.log(FILE, `Tab "${pageId}" pressed again -> clear filters`);
          activeKeys.clear();
          applyFilters();
          return;
        }
        onNavigate(pageId);
      },
      onToggle: (key) => {
        if (activeKeys.has(key)) activeKeys.delete(key);
        else activeKeys.add(key);
        applyFilters();
      },
      onClear: () => {
        activeKeys.clear();
        applyFilters();
      },
      // NEW (v7): x on the search chip -> back to Work
      onClearSearch: () => {
        RwsLog.log(FILE, 'Search cleared -> Work');
        onNavigate('works');
      }
    });

    ///////////////////////// START openProject (NEW version 2.2) /////////////////////////
    // openProject(): opens one work page. Pressing a same-brand thumbnail in the Details panel
    // closes the page, then opens that work (pendingProject waits for the close to finish).
    let pendingProject = null;
    const norm = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    // MODIFIED (version 2.5): Figma annotation "all projects with the same brand goes under here"
    // -> every card of the brand (the open one included), shown only when the brand has 2+ cards
    const relatedOf = (project) => {
      // MODIFIED (version 2.23, Figma annotation): "all the other published cards without showing the
      // one currently on display" — the open card is left out
      return (data.projects || []).filter((item) => norm(item.brand) === norm(project.brand) && item.id !== project.id);
    };
    ///////////////////////// START related brands (NEW version 2.23) /////////////////////////
    // Details page "Related" carousel (Figma 448:343030): other brands as logo cells — same agency
    // first, then a shared sector, then the rest (G.relatedBrands.max)
    const relatedBrandsOf = (project) => {
      const sectors = project.sectors || [];
      return ((data.stacks && data.stacks.brands) || [])
        .filter((cell) => norm(cell.brand) !== norm(project.brand))
        .map((cell, index) => {
          const first = cell.stackItems[0] || {};
          const points = (project.agency && first.agency === project.agency ? 2 : 0) + ((first.sectors || []).some((sector) => sectors.includes(sector)) ? 1 : 0);
          return { cell, index, points };
        })
        .sort((a, b) => (b.points - a.points) || (a.index - b.index))
        .slice(0, G.relatedBrands.max)
        .map((item) => item.cell);
    };
    ///////////////////////// END related brands (NEW version 2.23) /////////////////////////
    ///////////////////////// START clients carousel (NEW version 2.26) /////////////////////////
    // Details page "Clients" (Figma 295:374726, was "Related"): ONLY the names in the work's Notion
    // "Clients" column (project.clients, in that order). An agency name -> its Agency stack (like
    // the Agency page); a brand name -> its logo cell (like the Brands page). Names with neither
    // are left out (logged). relatedBrandsOf() above is kept, no longer used.
    const clientsOf = (project) => {
      const agencies = (data.stacks && data.stacks.agencies) || [];
      const brands = (data.stacks && data.stacks.brands) || [];
      const cells = [];
      const missing = [];
      // MODIFIED (version 2.27, Figma annotation "split by /"): "ABG / Avis" in one cell = two clients
      const names = [].concat(...(project.clients || []).map((name) => String(name).split('/'))).map((name) => name.trim()).filter(Boolean);
      Array.from(new Set(names)).forEach((name) => {
        const agency = agencies.find((card) => norm(card.brand) === norm(name));
        const brandCell = brands.find((card) => norm(card.brand) === norm(name));
        // MODIFIED (version 2.27, Figma clients interaction): every client is a LOGO cell (default = the
        // client's logo, hover = its work stacked + the pill turns dark) — agencies too
        if (agency) cells.push(Object.assign({}, agency, { kind: 'brand', layout: 'brand-square', clientCell: 'agency' }));
        else if (brandCell) cells.push(Object.assign({}, brandCell, { clientCell: 'brand' }));
        else missing.push(name);
      });
      RwsLog.log(FILE, `Clients of "${project.id}"`, { clients: project.clients || [], shown: cells.map((cell) => cell.brand), noCard: missing });
      return cells;
    };
    ///////////////////////// END clients carousel (NEW version 2.26) /////////////////////////
    const openProject = (project, cardEl) => {
        modalOpen = true;
        nav.highlight(null);
        RwsModal.open(project, {
          originEl: cardEl || null,           // NEW (v6): scale up from this card
          icons: icons,                       // NEW (v6): logos for drawer chips
          related: (project.kind || 'project') === 'project' ? relatedOf(project) : [],   // NEW (version 2.2)
          relatedBrands: (project.kind || 'project') === 'project' ? clientsOf(project) : [],   // NEW (version 2.23) — MODIFIED (version 2.26): the Notion Clients column (was relatedBrandsOf)
          onRelated: (item) => {                                                        // NEW (version 2.2)
            if (item.id === project.id) return;                                         // NEW (version 2.5): already open
            pendingProject = item;
            document.getElementById(G.dom.modalClose).click();
          },
          onClose: () => {
            modalOpen = false;
            RwsLog.log(FILE, 'Modal closed -> canvas unlocked');
            if (pendingProject) {                                                       // NEW (version 2.2)
              const next = pendingProject;
              pendingProject = null;
              const nextCard = document.querySelector(`.rws-card[data-id="${next.id}"]:not([hidden])`);
              RwsLog.log(FILE, `Opening related work "${next.id}"`, { fromCard: Boolean(nextCard) });
              openProject(next, nextCard);
            }
          },
          // NEW (v4): "Explore File" -> close the project page, open #/file/<id>
          ///////////////////////// START explore viewer (MODIFIED version 2.14) /////////////////////////
          // The Explore card now opens the Figma file EXACTLY like a book's Figma link: full-window
          // embed, no controls, close button, the project's pill + tags on the bottom bar.
          // (#/file/<id> + templates/rwsFile.js are kept, no longer used by this card)
          onExplore: (explored) => {
            ///////////////////////// START new tab (NEW version 2.15) /////////////////////////
            // The Figma link opens in a NEW full-screen tab (#/file/<id>, templates/rwsFile.js): Figma's
            // own file viewer with page picker, zoom and mouse scrolling — like a Figma file preview
            if (G.file.newTab) {
              const fileUrl = `${window.location.pathname}${G.routes.file}${encodeURIComponent(explored.id)}`;
              RwsLog.log(FILE, `Explore: opening the Figma file of "${explored.id}" in a new tab`, fileUrl);
              window.open(fileUrl, '_blank', 'noopener');
              return;
            }
            ///////////////////////// END new tab (NEW version 2.15) /////////////////////////
            const figmaUrl = explored.figma && explored.figma.url;
            if (!figmaUrl) {
              RwsLog.log(FILE, `Explore: no Figma link for "${explored.id}" — old file page`);
              document.getElementById(G.dom.modalClose).click();
              onNavigate('file', explored.id);
              return;
            }
            pendingProject = Object.assign({}, explored, {
              id: `${explored.id}--figma`,
              kind: 'book',                     // book view = prototype embed + bottom bar
              prototype: figmaUrl,
              gallery: [],
              figma: null,
              subtitle: explored.subtitle || (explored.figma && explored.figma.name) || ''
            });
            RwsLog.log(FILE, `Explore: opening the Figma file of "${explored.id}" in the book viewer`, figmaUrl);
            document.getElementById(G.dom.modalClose).click();
          }
          ///////////////////////// END explore viewer (MODIFIED version 2.14) /////////////////////////
        });
    };
    ///////////////////////// END openProject (NEW version 2.2) /////////////////////////

    canvas = RwsCanvas.init({
      viewportEl: document.getElementById(G.dom.viewport),
      boardEl: document.getElementById(G.dom.board),
      board: data.board,
      projects: allItems,                     // MODIFIED (v4): every card type
      title: '',
      getScale: config.getScale,
      isMobile: config.isMobile || (() => false),   // NEW (v6)
      isLocked: () => modalOpen,
      followEls: G.layout.statusFollowsBoard ? [document.getElementById(G.dom.booked)] : [],   // NEW (v7)
      onCardHover: (project) => nav.highlight(project),
      onPanStateChange: (isPanning) => nav.setScrolling(isPanning),
      onCardClick: (project, cardEl) => {     // MODIFIED (v6): + cardEl for the open transition
        if (modalOpen) return;
        // NEW (v4): client logo cards don't open anything
        if (project.kind === 'client') {
          RwsLog.log(FILE, `Client card "${project.brand}" clicked (no project page)`);
          return;
        }
        ///////////////////////// START stack click (NEW version 2) /////////////////////////
        if (project.kind === 'stack' || project.kind === 'brand') {   // MODIFIED (version 2.15): + brand cells
          RwsLog.log(FILE, `Stack "${project.brand}" pressed -> search`, { term: project.searchTerm });
          onNavigate('search', project.searchTerm || project.brand);
          return;
        }
        ///////////////////////// END stack click (NEW version 2) /////////////////////////
        openProject(project, cardEl);   // MODIFIED (version 2.2): shared with the related-works row
      }
    });

    // Tab counts (MODIFIED v4: clients = client cards, NEW books)
    nav.setTabCount('works', (data.projects || []).length);
    nav.setTabCount('clients', (data.clientCards || []).length);
    nav.setTabCount('books', (data.books || []).length);

    RwsLog.log(FILE, 'Shell ready');

    // ---------------------------------------------------------------
    // 4. Controller used by page templates
    // ---------------------------------------------------------------
    return {
      // spec: { id, title, groups: [{ name, items: [{ group, label, icon }] }], projects, sections?, kind? }
      showPage(spec) {
        RwsLog.log(FILE, `showPage "${spec.id}"`, { title: spec.title, projects: spec.projects.length, sections: spec.sections ? spec.sections.length : 0 });
        page = spec;
        activeKeys.clear();
        // MODIFIED (v7): search pages are not in data.pages
        const pageLabel = data.pages[spec.id] ? data.pages[spec.id].label : `${spec.title} “${spec.search || ''}”`;
        document.title = `Rei Watanabe — ${pageLabel}`;
        if (data.pages[spec.id]) nav.setTabCount(spec.id, spec.projects.length);   // MODIFIED (v7)
        nav.setSearch(spec.search || null);                                         // NEW (v7)

        // MODIFIED (v4): chip counts for non-project pages use that page's card kind
        const kind = spec.kind || 'project';
        const pageCounts = {};
        Object.keys(counts).forEach((key) => {
          if (kind === 'project' && key.indexOf('|') === -1) pageCounts[key] = counts[key];
          if (kind !== 'project' && key.indexOf(`${kind}|`) === 0) pageCounts[key.slice(kind.length + 1)] = counts[key];
        });
        // NEW (v7): search counts only what the results hold
        if (spec.search) {
          Object.keys(pageCounts).forEach((key) => { delete pageCounts[key]; });
          spec.projects.forEach((project) => project.filterKeys.forEach((key) => { pageCounts[key] = (pageCounts[key] || 0) + 1; }));
        }
        nav.setPage(spec.id, spec.groups, pageCounts);
        canvas.setProjects(spec.projects, {
          title: spec.title,
          count: spec.count === null ? null : (typeof spec.count === 'number' ? spec.count : spec.projects.length),   // MODIFIED (version 2): null = no superscript (Info)
          sections: spec.sections || null,
          intro: spec.intro || '',                                                      // NEW (version 2): Info bio
          fullWidth: Boolean(spec.fullWidth)                                            // NEW (version 2.9): Info locked to 100% width
        });
      }
    };
  }
};

window.RwsShell = RwsShell;
RwsLog.log('templates/rwsShell.js', 'RwsShell template loaded');
///////////////////////// END public/js/templates/rwsShell.js (MODIFIED) /////////////////////////
