///////////////////////// START public/js/templates/rwsSearch.js (NEW FILE) /////////////////////////
// MODIFIED (version 2.30): no Agency section; only cards inside a section go on the board (fixes the logo-card pile-up)
// MODIFIED (version 2): works can be found by their agency (project.agency) — pressing an
//   agency stack on Clients searches it
// NEW FILE (v7): public/js/templates/rwsSearch.js
// Purpose : Search results (#/search/<tag>, Figma "Search" 840:185021 / 840:192258).
//           Opened by pressing ANY tag on the site (card tags, drawer pills, industry /
//           tool / company / person chips). Figma annotations:
//             - "shows all works with associated tag"          -> Work section
//             - "shows all agency with associated tag"         -> Agency section
//             - "shows all Clients/brands under tag"           -> Brand section
//             - "the tags here are only relevant to the search" -> nav chips come from results
//           A work matches when the tag is one of its tags, sectors, clients, industries,
//           tools, credited people or companies, or its brand. Client cards match by name
//           or when they are a client (brand) of a matching work.
// Usage   : RwsSearch.render({ data, shell, term });

// RwsSearch -> modular object with ONE function: render(config)
const RwsSearch = {
  render(config) {
    const FILE = 'templates/rwsSearch.js';
    const G = RwsGlobal.values;
    const data = config.data;
    const term = String(config.term || '').trim();
    const norm = (text) => String(text || '').trim().toLowerCase();
    const wanted = norm(term);

    // ---------------------------------------------------------------
    // 1. Every word a card can be found by
    // ---------------------------------------------------------------
    const termsOf = (item) => {
      const words = []
        .concat(item.tags || [], item.sectors || [], item.clients || [], item.bookTypes || [], item.industries || [])
        .concat([item.brand])
        .concat(item.agency ? [item.agency] : []);   // NEW (version 2): agency (Clients stacks search by it)
      (item.properties || []).forEach((property) => {
        (property.tools || []).forEach((tool) => words.push(typeof tool === 'string' ? tool : tool.label));
        (property.credits || []).forEach((group) => (group.people || []).forEach((person) => {
          const entry = Array.isArray(person) ? { person: person[1], company: person[2] } : person;
          words.push(entry.person, entry.company);
        }));
      });
      return words.filter(Boolean).map(norm);
    };

    // ---------------------------------------------------------------
    // 2. Matching works, then the agencies / brands tied to them
    // ---------------------------------------------------------------
    const works = (data.projects || []).filter((project) => termsOf(project).includes(wanted));
    const related = new Set([wanted]);
    works.forEach((project) => {
      (project.clients || []).forEach((client) => related.add(norm(client)));
      related.add(norm(project.brand));
      // (credited companies are NOT pulled in — Figma "Instrument" shows only its brands)
    });
    const clientCards = (data.clientCards || []).filter((card) =>
      related.has(norm(card.brand)) || termsOf(card).includes(wanted));
    const books = (data.books || []).filter((book) => termsOf(book).includes(wanted));

    // ---------------------------------------------------------------
    // 3. Sections (Work / Agency / Brand / Creation / Book)
    // ---------------------------------------------------------------
    const sections = G.search.sections.map((section) => {
      let ids = [];
      if (section.id === 'search-work') ids = works.map((item) => item.id);
      else if (section.id === 'search-books') ids = books.map((item) => item.id);
      else ids = clientCards.filter((card) => card.section === section.from).map((card) => card.id);
      return { id: section.id, title: section.title, ids: ids };
    });

    const listedIds = new Set([].concat.apply([], sections.map((section) => section.ids)));   // NEW (version 2.30)
    RwsLog.log(FILE, 'Sections', sections.map((section) => `${section.title}: ${section.ids.length}`));

    // ---------------------------------------------------------------
    // 4. Nav chips: only the tags found in the results (expertise order first)
    // ---------------------------------------------------------------
    const foundTags = new Set();
    works.concat(books).forEach((item) => (item.tags || []).forEach((tag) => foundTags.add(tag)));
    const ordered = (data.filters.expertise || []).filter((tag) => foundTags.has(tag))
      .concat(Array.from(foundTags).filter((tag) => !(data.filters.expertise || []).includes(tag)));

    const spec = {
      id: 'search',
      title: G.search.title,
      search: term,
      kind: 'project',
      sections: sections,
      groups: ordered.length ? [{ name: 'expertise', items: ordered.map((label) => ({ group: 'expertise', label })) }] : [],
      ///////////////////////// START listed cards only (MODIFIED version 2.30) /////////////////////////
      // Only cards that sit in a section go on the board. Brand logo cards matched the search but
      // had no section, so they piled up unplaced at the top-left over the Work section
      // (the "Canoo" / "...abe" glitch). With the Agency section removed (global.js) no client
      // card is listed any more.
      projects: works.concat(clientCards.filter((card) => listedIds.has(card.id)), books)
      ///////////////////////// END listed cards only (MODIFIED version 2.30) /////////////////////////
    };

    RwsLog.log(FILE, `Search "${term}"`, {
      works: works.map((item) => item.id),
      clients: clientCards.map((item) => item.id),
      books: books.map((item) => item.id),
      chips: ordered
    });
    config.shell.showPage(spec);
  }
};

window.RwsSearch = RwsSearch;
RwsLog.log('templates/rwsSearch.js', 'RwsSearch template loaded');
///////////////////////// END public/js/templates/rwsSearch.js (NEW FILE) /////////////////////////
