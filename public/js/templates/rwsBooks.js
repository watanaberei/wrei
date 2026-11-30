///////////////////////// START public/js/templates/rwsBooks.js (NEW FILE) /////////////////////////
// MODIFIED (version 2.10): 100% width, vertical scroll only (spec.fullWidth); the top card of each
//   book is its Figma file thumbnail (rwsCard.js)
// MODIFIED (v6): data.pages.books.chips = ["bookType"] -> Process / Case Study / Portfolio /
//   Pitch / Deck chips (data.filters.bookType, matched to books[].bookTypes in rwsShell.js);
//   book cards are stacked decks (books[].sheets, see rwsCard.js). Code unchanged.
// NEW FILE (v4): public/js/templates/rwsBooks.js
// Purpose : Books page (#/books). Figma section "Book" (503:29477) only has a faded
//           placeholder, so this reuses the Projects layout: "Books" heading + count,
//           book cards from data.books, no chips yet (pages.books.chips is empty).
//           A book with a gallery / description opens the same project page + drawer.
// Usage   : RwsBooks.render({ data, shell });

// RwsBooks -> modular object with ONE function: render(config)
const RwsBooks = {
  render(config) {
    const FILE = 'templates/rwsBooks.js';
    const data = config.data;
    const page = data.pages.books;

    // Chip groups come from pages.books.chips (e.g. ["expertise"]) once you decide on them
    const groups = (page.chips || []).map((name) => ({
      name: name,
      items: (data.filters[name] || []).map((label) => ({ group: name, label: typeof label === 'string' ? label : label.label }))
    }));

    const spec = {
      id: 'books',
      title: page.title,
      kind: 'book',
      fullWidth: true,                        // NEW (version 2.10): every page but Work = 100% width, vertical scroll
      groups: groups,
      projects: (data.books || []).slice()
    };

    RwsLog.log(FILE, 'Rendering Books page', { books: spec.projects.length, chipGroups: groups.length });
    config.shell.showPage(spec);
  }
};

window.RwsBooks = RwsBooks;
RwsLog.log('templates/rwsBooks.js', 'RwsBooks template loaded');
///////////////////////// END public/js/templates/rwsBooks.js (NEW FILE) /////////////////////////
