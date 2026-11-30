///////////////////////// START public/js/templates/rwsClients.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.10, Figma 157:346388): the tab now reads "Agency" (data.pages.clients.label);
//   the page is locked to 100% of the window width and only scrolls down (spec.fullWidth)
// MODIFIED (version 2, Figma v05 Clients 295:45005 + annotation):
//   - "cards scale down 50% with no title and stack seamlessly": the page is now one STACK
//     per agency (data.stacks.agencies, built in rwsShell.js from data.agencies). Each stack
//     holds that agency's work at 50%, no titles; the title pill under it reads
//     "<agency>" + years ("12 Years") or the work count when years is not set yet.
//   - Coming from Work, rwsCanvas.js flies each work card into its stack (morph).
//   - Pressing a stack searches that agency.
//   - The v4 logo sections (agencies / brands / creations) moved to the Info page
//     (templates/rwsInfo.js); data.clientSections / data.clientCards are unchanged.
// MODIFIED (v4, Figma "Clients" 503:29075 / 503:29084):
//   - Was: projects grouped by client. Now: client LOGO cards in three sections,
//     each with its own heading + count: Agencies, Brands, Creations
//   - Nav chips are the sector list (Health, Auto, Services, Beauty, Tech, Social, Telecom, Finance)
//   - Data: data.clientSections (order + titles) and data.clientCards (one card per client)
// Usage   : RwsClients.render({ data, shell });

// RwsClients -> modular object with ONE function: render(config)
const RwsClients = {
  render(config) {
    const FILE = 'templates/rwsClients.js';
    const data = config.data;
    const page = data.pages.clients;

    ///////////////////////// START agency stacks (MODIFIED version 2) /////////////////////////
    // One stack per agency, in data.agencies order (rwsShell.js already dropped empty ones)
    const cards = ((data.stacks && data.stacks.agencies) || []).slice();
    // REMOVED (version 2): the sections sort over data.clientCards — kept on the Info page

    const spec = {
      id: 'clients',
      title: page.title,
      kind: 'stack',                          // MODIFIED (version 2): was 'client' (chip counts per stack)
      fullWidth: true,                        // NEW (version 2.10, Figma 157:346388): 100% width, vertical scroll only
      sections: null,                         // MODIFIED (version 2): one block, heading "Clients 8"
      groups: [
        { name: 'sector', items: data.filters.sector.map((label) => ({ group: 'sector', label })) }
      ],
      projects: cards
    };

    RwsLog.log(FILE, 'Rendering Clients page (agency stacks)', {
      stacks: cards.map((card) => `${card.brand}: ${card.stackItems.length} works`),
      chips: spec.groups[0].items.length
    });
    ///////////////////////// END agency stacks (MODIFIED version 2) /////////////////////////
    config.shell.showPage(spec);
  }
};

window.RwsClients = RwsClients;
RwsLog.log('templates/rwsClients.js', 'RwsClients template loaded');
///////////////////////// END public/js/templates/rwsClients.js (MODIFIED) /////////////////////////
