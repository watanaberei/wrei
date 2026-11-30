///////////////////////// START public/js/templates/rwsInfo.js (NEW FILE — version 2) /////////////////////////
// MODIFIED (version 2.26): no logo sections (the "Agency" logos) at the bottom — G.info.logoSections
// NEW FILE (version 2): public/js/templates/rwsInfo.js
// Purpose : The Info page (Figma v05 Info 295:59832):
//             1. "Info" heading + bio paragraph (data.info.bio)
//             2. one section per year ("2022 4") — MODIFIED (version 2.9): a horizontal carousel
//                row; the page is locked to 100% of the window width. A light card per brand holding that
//                brand's work stacked inside (data.stacks.info, built in rwsShell.js from
//                data.info.years)
//             3. the logo sections from v4-v9 Clients (Creation / Brand / Agency —
//                data.clientSections + data.clientCards)
//           Pressing a year card searches that brand. Nav: Info tab (#bdbbc9), no chips.
// Data    : data.info = { title, bio, years: [{ year, brands: [...] }], logoSections: [...] }
//           (the years in projects.json are PLACEHOLDERS until set)
// Usage   : RwsInfo.render({ data, shell });

// RwsInfo -> modular object with ONE function: render(config)
const RwsInfo = {
  render(config) {
    const FILE = 'templates/rwsInfo.js';
    const data = config.data;
    const page = data.pages.info || { title: 'Info', chips: [] };
    const info = data.info || {};
    const slug = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    // ---------------------------------------------------------------
    // 1. Year sections (cards already built by rwsShell.js)
    // ---------------------------------------------------------------
    const yearCards = ((data.stacks && data.stacks.info) || []).slice();
    // MODIFIED (version 2.10): years come from the Notion "Year" column (data.filters.year, newest
    // first — rwsShell.js); data.info.years is only the fallback when Notion has no years
    const yearNames = (data.filters && data.filters.year && data.filters.year.length) ? data.filters.year : (info.years || []).map((entry) => String(entry.year));
    const yearSections = yearNames.map((yearName) => {
      const entry = { year: yearName };
      const id = `info-${slug(entry.year)}`;
      ///////////////////////// START year carousel (MODIFIED version 2.9) /////////////////////////
      // Figma 295:59832: each year's stacks sit in one row (container 4050 wide in a 1920 frame)
      // that scrolls sideways — carousel: true (rwsCanvas.js)
      return { id: id, title: String(entry.year), carousel: true, ids: yearCards.filter((card) => card.section === id).map((card) => card.id) };
      ///////////////////////// END year carousel (MODIFIED version 2.9) /////////////////////////
    });

    // ---------------------------------------------------------------
    // 2. Logo sections (Creation / Brand / Agency), from the v4 Clients data
    // ---------------------------------------------------------------
    // MODIFIED (version 2.26): Figma Info 349:105765 ends with the years — the logo sections
    // (Creation / Brand / Agency) are off unless RwsGlobal.values.info.logoSections is true
    const showLogos = Boolean(RwsGlobal.values.info && RwsGlobal.values.info.logoSections);
    const order = showLogos ? (info.logoSections || ['creations', 'brands', 'agencies']) : [];
    const logoSections = order
      .map((sectionId) => (data.clientSections || []).find((section) => section.id === sectionId))
      .filter(Boolean)
      .map((section) => ({
        id: `info-logo-${section.id}`,
        title: section.title,
        ids: (data.clientCards || []).filter((card) => card.section === section.id).map((card) => card.id)
      }));
    const logoIds = new Set([].concat(...logoSections.map((section) => section.ids)));
    const logoCards = (data.clientCards || []).filter((card) => logoIds.has(card.id));

    // ---------------------------------------------------------------
    // 3. Page spec
    // ---------------------------------------------------------------
    const spec = {
      id: 'info',
      title: info.title || page.title,
      intro: info.bio || '',
      kind: 'stack',
      fullWidth: true,                        // NEW (version 2.9): Info is locked to 100% of the window width
      count: null,                            // "Info" has no superscript count in Figma
      sections: yearSections.concat(logoSections),
      groups: (page.chips || []).map((name) => ({   // version 2.10: pages.info.chips = ["year"] -> Present / 2025 / 2024 ...
        name: name,
        items: (data.filters[name] || []).map((label) => ({ group: name, label: typeof label === 'string' ? label : label.label }))
      })),
      projects: yearCards.concat(logoCards)
    };

    RwsLog.log(FILE, 'Rendering Info page', {
      bio: Boolean(spec.intro),
      fullWidth: spec.fullWidth,              // NEW (version 2.9)
      years: yearSections.map((section) => `${section.title}: ${section.ids.length}`),
      logoSections: logoSections.map((section) => `${section.title}: ${section.ids.length}`)
    });
    config.shell.showPage(spec);
  }
};

window.RwsInfo = RwsInfo;
RwsLog.log('templates/rwsInfo.js', 'RwsInfo template loaded');
///////////////////////// END public/js/templates/rwsInfo.js (NEW FILE — version 2) /////////////////////////
