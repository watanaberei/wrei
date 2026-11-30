///////////////////////// START public/js/templates/rwsBrands.js (NEW FILE — version 2.10) /////////////////////////
// NEW FILE (version 2.10): public/js/templates/rwsBrands.js
// MODIFIED (version 2.15, Figma 352:37096 / 352:64517): brand LOGO cells on the omni-scroll board;
//   hovering a cell reveals that brand's stacked work over the logo (bottom -> top, staggered)
// Purpose : The Brands page (#/brands) — like Agency (rwsClients.js) but one STACK per brand:
//           each brand's work at 50%, stacked the same way, the brand pill under it.
//           Stacks are built in rwsShell.js (data.stacks.brands), newest Notion "Year" first.
//           100% window width, vertical scroll only (spec.fullWidth). Pressing a stack searches
//           that brand. Nav chips: sectors (data.pages.brands.chips = ["sector"]).
// Usage   : RwsBrands.render({ data, shell });

// RwsBrands -> modular object with ONE function: render(config)
const RwsBrands = {
  render(config) {
    const FILE = 'templates/rwsBrands.js';
    const data = config.data;
    const page = data.pages.brands || { title: 'Brands', chips: ['sector'] };

    // One stack per brand (rwsShell.js already dropped brands without work)
    const cards = ((data.stacks && data.stacks.brands) || []).slice();

    // Chip groups from pages.brands.chips (sector by default)
    const groups = (page.chips || []).map((name) => ({
      name: name,
      items: (data.filters[name] || []).map((label) => ({ group: name, label: typeof label === 'string' ? label : label.label }))
    }));

    const spec = {
      id: 'brands',
      title: page.title,
      kind: 'brand',                          // MODIFIED (version 2.15): logo cells (chip counts per brand cell)
      fullWidth: false,                       // MODIFIED (version 2.15, Figma 352:37096): omni-scroll board like Work (was 100% width)
      sections: null,                         // one block, heading "Brands <count>"
      groups: groups,
      projects: cards
    };

    RwsLog.log(FILE, 'Rendering Brands page (brand stacks)', {
      stacks: cards.map((card) => `${card.brand} (${(card.years || []).join(', ') || 'no year'}): ${card.stackItems.length} works`),
      chips: groups.map((group) => `${group.name}: ${group.items.length}`)
    });
    config.shell.showPage(spec);
  }
};

window.RwsBrands = RwsBrands;
RwsLog.log('templates/rwsBrands.js', 'RwsBrands template loaded');
///////////////////////// END public/js/templates/rwsBrands.js (NEW FILE — version 2.10) /////////////////////////
