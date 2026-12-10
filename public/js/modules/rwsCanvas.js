///////////////////////// START public/js/modules/rwsCanvas.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.67, Figma 668:345491): scroll indicators (round arrows on the edges the board can still move to)
// MODIFIED (version 2.25):
//   - Books = "book shelf": one book per row, full window width (G.book.shelf, Figma 295:369340)
//   - Phones: Work cards at G.mobile.workScale (25%); Agency / Info stacks in one centred column at
//     G.mobile.stackFit, G.mobile.stackGapY apart (Figma 359:56830 / 361:326338)
// MODIFIED (version 2.13): Books share the intrinsic grid; with G.design.fixedScale the board is 1:1
// MODIFIED (version 2.11): Agency / Brands stacks sit centred in square cells on an intrinsic grid
//   (even side margins + gaps, spacing shrinks to G.stack.minGapPx, then columns drop to 1)
// MODIFIED (version 2.9, Figma Info 295:59832):
//   - setProjects options gain { fullWidth }: the board is exactly as wide as the window
//     (Info is locked to 100% width — no sideways pan of the whole page)
//   - a section with { carousel: true } is ONE horizontal row (no wrap) that scrolls on its
//     own: trackpad sideways swipe / shift + wheel / horizontal drag over that row
// MODIFIED (version 2.6): desktop cards are sized at G.card.scale (50%), stacks stay 625
// MODIFIED (version 2.1): seamless Work <-> Clients / Books morph
//   - EVERY shown picture is captured (not only the on-screen ones), so each work card
//     travels into its stack even when it starts or ends off screen
//   - flights start at once: cards with no new home fade out WHILE the others fly
//     (v2.0 waited for the fade first, which read as a pause + jump)
//   - stack thumbnails keep their tilt: the flight measures them untilted and turns the
//     tilt in during the move (no snap at the end)
// MODIFIED (version 2, Figma v05 295:381899 + annotations):
//   - Stack cards (kind 'stack') are 625 box + title pill tall and use G.stack gaps
//     (875px / 1050px pitch, Figma Clients)
//   - setProjects options gain { intro }: a paragraph under the page heading (Info bio);
//     with intro, the page heading stays visible above the sections
//   - Page-change MORPH (annotations "cards scale down 50% with no title and stack
//     seamlessly" / "stacked under its specified cover"): every on-screen element with a
//     data-ref flies from where it was to its new home (full card <-> 50% stack thumbnail),
//     cards with no home fade out, new ones fade in. Filters on the same page keep the stagger.
// MODIFIED (v8): the board carries the window scale itself (translate + scale(getScale())),
//   pan values are screen px; the heading band height is divided by the scale so the
//   105px title keeps its size on every screen
// MODIFIED (v7):
//   - Mobile board pans in every direction: same wrapping grid as desktop with cards at
//     mobile.cardScale (half size) inside a mobile.boardWidth (3523px) row (Figma 719:91620)
//   - config.followEls: elements that move with the board (the status pill)
//   - sections may carry `ids` (search results) instead of matching card.section
//   - pressing a tag inside a card ([data-search]) no longer opens the card
// MODIFIED (v6):
//   - Mobile (config.isMobile() true): one column, card width = screen - 2 x mobile.gutter,
//     height keeps the card's aspect ratio; board only scrolls vertically
//   - Re-lays out on resize (also when switching between desktop and mobile)
//   - onCardClick(project, cardEl): the card element is passed on for the open transition
// MODIFIED (v4, Figma 503:29274 / Clients 503:29084):
//   - Cards wrap by width (6329px row, 25px gaps both ways) like Figma's flex-wrap
//   - Heading shows a superscript count: "Projects 32"
//   - NEW setProjects(..., { count, sections }) — sections give each block its own heading
//     (Clients page: Agencies / Brands / Creations); every card's .section picks its block
// MOVED (v2): public/js/rwsCanvas.js -> public/js/modules/rwsCanvas.js (file and object names unchanged)
// MODIFIED (v3, Figma "Landing" 307:23058):
//   - NEW page heading on the board ("Visual Design" / "Clients"), set via setProjects(..., { title })
//   - Grid: 3 per row, 25px gaps, rows sized to their tallest card + 75px (values in global.js)
//   - Board width grows to fit the widest row; the board starts below the top nav (contentTop)
//   - Cards start hidden; the first setProjects() staggers them in
// MODIFIED (v2):
//   - Cards are laid out from RwsGlobal.values.board (6 per row, 15px gap, 1148px rows),
//     so the grid can reflow when tags filter the projects (Figma "Tags/Product" frames).
//   - NEW controller method setProjects(): stagger OFF (right->left), reflow, stagger ON (left->right).
//   - NEW callback onPanStateChange(isPanning): lets the nav fade its tags while scrolling.
//   - applyFilter() kept for compatibility (still dims cards without reflowing).
// Purpose : Renders every project card onto the board and makes the board pannable
//           (mouse drag, touch drag, mouse wheel, trackpad) with easing.
// Usage   : const canvas = RwsCanvas.init({
//             viewportEl, boardEl, board, projects, getScale, isLocked,
//             onCardClick, onCardHover, onPanStateChange
//           });
//           await canvas.setProjects(visibleProjects, { title: 'Projects', count: 23 });
//           await canvas.setProjects(clientCards, { sections: [{ id: 'agencies', title: 'Agencies' }] });

// RwsCanvas -> modular object with ONE function: init(config)
const RwsCanvas = {
  init(config) {
    const FILE = 'modules/rwsCanvas.js';
    const G = RwsGlobal.values;
    RwsLog.log(FILE, 'Initialising canvas', { projects: config.projects.length, grid: G.board });

    const viewportEl = config.viewportEl;
    const boardEl = config.boardEl;
    const getScale = config.getScale || (() => 1);
    const isMobile = config.isMobile || (() => false);   // NEW (v6)
    const isLocked = config.isLocked || (() => false);   // true while the modal is open
    const onCardClick = config.onCardClick || (() => {});
    const onCardHover = config.onCardHover || (() => {});
    const onPanStateChange = config.onPanStateChange || (() => {});
    const followEls = (config.followEls || []).filter(Boolean);   // NEW (v7)

    // ---------------------------------------------------------------
    // 1. Render every card once (hidden ones are toggled, never rebuilt)
    // ---------------------------------------------------------------
    const cardsById = {};
    const projectsById = {};
    const fragment = document.createDocumentFragment();

    config.projects.forEach((project) => {
      const cardEl = RwsCard.create(project);
      cardsById[project.id] = cardEl;
      projectsById[project.id] = project;

      // Hover -> let the nav highlight related chips
      cardEl.addEventListener('mouseenter', () => onCardHover(project));
      cardEl.addEventListener('mouseleave', () => onCardHover(null));

      // Keyboard: Enter / Space opens the project
      cardEl.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          RwsLog.log(FILE, `Card opened by keyboard: "${project.id}"`);
          onCardClick(project, cardEl);       // MODIFIED (v6): + cardEl
        }
      });

      fragment.appendChild(cardEl);
    });

    boardEl.appendChild(fragment);
    RwsLog.log(FILE, `Rendered ${Object.keys(cardsById).length} cards`);

    ///////////////////////// START heading (MODIFIED v4) /////////////////////////
    // makeHeading(): title + superscript count (Figma 503:29271). Used for the page
    // heading and for each section heading on the Clients page.
    const makeHeading = (title, count) => {
      const headingEl = document.createElement('header');
      headingEl.className = 'rws-board__heading';
      const titleEl = document.createElement('h1');
      titleEl.className = 'rws-board__title';
      const nameEl = document.createElement('span');
      nameEl.className = 'rws-board__name';
      nameEl.textContent = title || '';
      const countEl = document.createElement('sup');
      countEl.className = 'rws-board__count';
      countEl.textContent = typeof count === 'number' ? String(count) : '';
      titleEl.appendChild(nameEl);
      titleEl.appendChild(countEl);
      headingEl.appendChild(titleEl);
      ///////////////////////// START intro (NEW version 2) /////////////////////////
      // Info page bio (Figma 295:59832): paragraph under the heading, hidden when empty
      const introEl = document.createElement('p');
      introEl.className = 'rws-board__intro';
      introEl.hidden = true;
      headingEl.appendChild(introEl);
      ///////////////////////// END intro (NEW version 2) /////////////////////////
      return { headingEl, titleEl, nameEl, countEl, introEl };
    };

    const page = makeHeading(config.title, null);
    const titleEl = page.titleEl;            // kept name from v3
    boardEl.insertBefore(page.headingEl, boardEl.firstChild);
    let sectionHeadings = [];                // NEW (v4): [{ id, headingEl, titleEl }]
    ///////////////////////// END heading (MODIFIED v4) /////////////////////////

    ///////////////////////// START layoutCards (MODIFIED v4) /////////////////////////
    // ---------------------------------------------------------------
    // 2. Grid layout. wrap = true (v4): fill a row until the next card would pass
    //    board.width, then start a new row gapY below the tallest card.
    //    With sections, each block starts with its own heading.
    // ---------------------------------------------------------------
    let boardHeight = G.board.emptyHeight;
    let boardWidth = G.board.width;
    ///////////////////////// START carousel state (NEW version 2.9) /////////////////////////
    // carousels[sectionId] = { cards: [{ el, x, width }], top, bottom, max, current, target }
    // (board design px; current/target = how far the row is scrolled to the left)
    let carousels = {};
    const applyCarousel = (id) => {
      const row = carousels[id];
      if (!row) return;
      row.cards.forEach((card) => { card.el.style.left = `${Math.round(card.x - row.current)}px`; });
    };
    ///////////////////////// END carousel state (NEW version 2.9) /////////////////////////
    let shownIds = []; // cards start hidden until the first setProjects()
    Object.values(cardsById).forEach((cardEl) => { cardEl.hidden = true; });

    ///////////////////////// START card size (NEW v6) /////////////////////////
    ///////////////////////// START stack extra (NEW version 2) /////////////////////////
    // Stack cards carry their title pill UNDER the box: the row must make room for it
    const stackExtra = (project) => (project.kind === 'stack' && !project.panel ? G.stack.titleGap + G.stack.titleHeight : 0);
    ///////////////////////// END stack extra (NEW version 2) /////////////////////////
    ///////////////////////// START mobile work scale (NEW version 2.25) /////////////////////////
    // mobileScaleOf(): phones draw Work cards at G.mobile.workScale (750 x 1250 -> 188 x 313,
    // Figma 359:56830); stacks / books / brand cells keep G.mobile.cardScale
    const mobileScaleOf = (project) => ((project.kind || 'project') === 'project' && G.mobile.workScale ? G.mobile.workScale : G.mobile.cardScale);
    ///////////////////////// END mobile work scale (NEW version 2.25) /////////////////////////
    // sizeCard(): desktop = the card's Figma size; mobile = full column width, same aspect
    const sizeCard = (project) => {
      const cardEl = cardsById[project.id];
      const mediaEl = cardEl.querySelector('.rws-card__media');
      if (isMobile()) {
        // MODIFIED (v7): half-size card (was: full column width)
        // MODIFIED (version 2.25): Work cards use G.mobile.workScale (25%, Figma 359:56830), the rest cardScale
        const mobileFit = mobileScaleOf(project);
        const width = Math.round(project.width * mobileFit);
        const height = Math.round(project.mediaHeight * mobileFit);
        cardEl.style.width = `${width}px`;
        if (mediaEl) mediaEl.style.height = `${height}px`;
        cardEl.style.setProperty('--rws-card-fit', String(mobileFit)); // deck / logo scale
        return { width, height: height + Math.round(stackExtra(project) * mobileFit) };   // MODIFIED (version 2)
      }
      ///////////////////////// START card scale (NEW version 2.6) /////////////////////////
      // Figma 295:381899: cards are 50% of their Figma size (stacks keep their 625 box)
      const fit = project.kind === 'stack' ? 1 : G.card.scale;
      const width = Math.round(project.width * fit);
      const height = Math.round(project.mediaHeight * fit);
      cardEl.style.width = `${width}px`;
      if (mediaEl) mediaEl.style.height = `${height}px`;
      cardEl.style.setProperty('--rws-card-fit', String(fit));
      return { width: width, height: height + stackExtra(project) };
      ///////////////////////// END card scale (NEW version 2.6) /////////////////////////
    };
    ///////////////////////// END card size (NEW v6) /////////////////////////

    // packBlock(): places one list of cards starting at y; returns the y below it
    // MODIFIED (version 2.9): carouselId -> one row that never wraps (rows scroll sideways)
    const packBlock = (projects, startY, carouselId) => {
      ///////////////////////// START mobile grid (MODIFIED v7) /////////////////////////
      // v6 stacked one column; v7 wraps like desktop with mobile sizes
      const grid = isMobile()
        ? { width: G.mobile.boardWidth, padding: G.mobile.gutter, gapX: G.mobile.gapX, gapY: G.mobile.gapY, wrap: true, detailsHeight: 0 }
        : G.board;
      ///////////////////////// END mobile grid (MODIFIED v7) /////////////////////////
      const maxRight = (lastLayout.fullWidth ? boardWidth : grid.width) - grid.padding;   // MODIFIED (version 2.9): full-width pages wrap at the window
      const rowCards = [];                    // NEW (version 2.9): [{ el, x }] of a carousel row

      ///////////////////////// START intrinsic stack grid (NEW version 2.11) /////////////////////////
      // Agency / Brands (full-width pages whose block is all stacks, not a carousel): every stack
      // sits CENTRED in a square cell (box + gap + title pill = G.stack.cell). The cells share the
      // width evenly: the side margins and the gaps between cells are the same size. Like CSS
      // repeat(auto-fit, minmax(cell, 1fr)): as the window narrows the spacing shrinks down to
      // G.stack.minGapPx (screen px); below that a column drops, down to 1 column; with 1 column
      // on a too-narrow screen the cell itself scales down.
      // MODIFIED (version 2.13): Books use the same grid (each book card is its own square cell)
      const gridKind = projects.length && ['stack', 'book'].includes(projects[0].kind) && projects.every((project) => project.kind === projects[0].kind) ? projects[0].kind : null;
      ///////////////////////// START book shelf (NEW version 2.25) /////////////////////////
      // Books (Figma 295:369340): one book per row across the whole window, vertical scroll only.
      // The book box is G.book.shelf.boxHeight (625) tall, the title pill sits titleGap under it,
      // rows are rowGap apart. The book itself (1840 x 860 step pictures) is drawn at --rws-book-scale:
      // 1 on a wide desktop, smaller when the open spread would not fit, mobileScale on phones.
      const shelf = G.book && G.book.shelf;
      if (gridKind === 'book' && shelf && shelf.on && lastLayout.fullWidth && !carouselId) {
        const scale = getScale();
        const pad = (isMobile() ? G.mobile.gutter : G.board.padding);
        const bookScale = isMobile() ? shelf.mobileScale : Math.min(1, (boardWidth - pad * 2) / shelf.fitWidth);
        // desktop: 625 box, the picture starts stageTop (-106) above it; phones: the whole picture (Figma 341 box)
        const boxHeight = Math.round(isMobile() ? shelf.stageHeight * bookScale : shelf.boxHeight * bookScale);
        const stageTop = isMobile() ? 0 : shelf.stageTop * bookScale;
        const titleGap = isMobile() ? 0 : shelf.titleGap * bookScale;
        const rowHeight = boxHeight + titleGap + shelf.titleHeight;
        const rowGap = isMobile() ? shelf.mobileRowGap : shelf.rowGap * bookScale;
        projects.forEach((project, index) => {
          const cardEl = cardsById[project.id];
          const mediaEl = cardEl.querySelector('.rws-card__media');
          cardEl.style.width = `${boardWidth}px`;
          cardEl.style.left = '0px';
          cardEl.style.top = `${startY + index * (rowHeight + rowGap)}px`;
          if (mediaEl) mediaEl.style.height = `${boxHeight}px`;
          cardEl.style.setProperty('--rws-book-scale', String(bookScale));
          cardEl.style.setProperty('--rws-book-top', `${stageTop}px`);
          cardEl.style.setProperty('--rws-book-title-gap', `${titleGap}px`);
          cardEl.style.setProperty('--rws-card-fit', String(bookScale));
        });
        RwsLog.log(FILE, 'Book shelf', { books: projects.length, bookScale: Number(bookScale.toFixed(3)), boxHeight: boxHeight, rowGapScreenPx: Math.round(rowGap * scale), mobile: isMobile() });
        return { bottom: startY + projects.length * rowHeight + Math.max(0, projects.length - 1) * rowGap, rows: projects.length };
      }
      ///////////////////////// END book shelf (NEW version 2.25) /////////////////////////
      if (lastLayout.fullWidth && !carouselId && gridKind) {
        const scale = getScale();
        const minGap = G.stack.minGapPx / scale;                     // 50 screen px in board px
        const cell = gridKind === 'book'
          ? Math.max(...projects.map((project) => Math.round(project.width * (isMobile() ? G.mobile.cardScale : G.card.scale))))   // book card (square)
          : G.stack.size + G.stack.titleGap + G.stack.titleHeight;   // 625 + 65 + 60 = 750 square
        let columns = Math.max(1, Math.floor((boardWidth - minGap) / (cell + minGap)));
        columns = Math.min(columns, projects.length);
        let fitCell = Math.min(1, (boardWidth - minGap * 2) / cell); // only < 1 with 1 column on a small screen
        ///////////////////////// START mobile stack column (NEW version 2.25) /////////////////////////
        // Phones (Figma 361:326338): one centred column of stacks at G.mobile.stackFit (625 -> 313),
        // G.mobile.stackGapY apart
        const mobileColumn = isMobile() && gridKind === 'stack';
        if (mobileColumn) {
          columns = 1;
          fitCell = Math.min(G.mobile.stackFit, (boardWidth - G.mobile.gutter * 2) / cell);
        }
        ///////////////////////// END mobile stack column (NEW version 2.25) /////////////////////////
        const cellSize = cell * fitCell;
        const gap = (boardWidth - columns * cellSize) / (columns + 1);  // sides = gaps
        const rowStep = mobileColumn ? G.mobile.stackGapY : gap;        // NEW (version 2.25): row gap on phones
        projects.forEach((project, index) => {
          const column = index % columns;
          const row = Math.floor(index / columns);
          const cardEl = cardsById[project.id];
          const mediaEl = cardEl.querySelector('.rws-card__media');
          let boxWidth = G.stack.size * fitCell;
          if (gridKind === 'book') {
            // NEW (version 2.13): book card keeps its own size (shrinks only on a very narrow screen)
            const size = sizeCard(project);
            boxWidth = size.width * fitCell;
            if (fitCell < 1) {
              cardEl.style.width = `${boxWidth}px`;
              if (mediaEl) mediaEl.style.height = `${size.height * fitCell}px`;
              cardEl.style.setProperty('--rws-card-fit', String((isMobile() ? G.mobile.cardScale : G.card.scale) * fitCell));
            }
          } else {
            cardEl.style.width = `${boxWidth}px`;
            if (mediaEl) mediaEl.style.height = `${boxWidth}px`;
            cardEl.style.setProperty('--rws-card-fit', String(fitCell));
          }
          // centred in its square cell (the box + title are cell tall, so it fills it top to bottom)
          cardEl.style.left = `${gap + column * (cellSize + gap) + (cellSize - boxWidth) / 2}px`;
          cardEl.style.top = `${startY + row * (cellSize + rowStep)}px`;   // MODIFIED (version 2.25): rowStep (was gap)
        });
        const gridRows = Math.ceil(projects.length / columns);
        RwsLog.log(FILE, 'Stack grid', { kind: gridKind, columns: columns, gapScreenPx: Math.round(gap * scale), cellScreenPx: Math.round(cellSize * scale), fit: Number(fitCell.toFixed(3)), rows: gridRows, mobileColumn: mobileColumn });
        return { bottom: startY + gridRows * cellSize + (gridRows - 1) * rowStep, rows: gridRows };   // MODIFIED (version 2.25): rowStep
      }
      ///////////////////////// END intrinsic stack grid (NEW version 2.11) /////////////////////////
      let x = grid.padding;
      let y = startY;
      let inRow = 0;
      let rowHeight = 0;
      let rows = projects.length ? 1 : 0;
      let rowGapY = grid.gapY;   // NEW (version 2): largest gap asked for by a card in the row

      projects.forEach((project) => {
        // MODIFIED (version 2.6): desktop cards use G.card.scale (stacks stay full size)
        const cardWidth = isMobile() ? Math.round(project.width * mobileScaleOf(project))   // MODIFIED (version 2.25): Work cards 25%
          : Math.round(project.width * (project.kind === 'stack' ? 1 : G.card.scale));
        ///////////////////////// START stack gaps (NEW version 2) /////////////////////////
        const fit = isMobile() ? G.mobile.cardScale : 1;
        const gapX = project.kind === 'stack' ? Math.round((carouselId ? G.stack.carouselGapX : G.stack.gapX) * fit) : grid.gapX;   // MODIFIED (version 2.15): carousels use the tighter Figma gap
        const gapY = project.kind === 'stack' ? Math.round(G.stack.gapY * fit) : grid.gapY;
        ///////////////////////// END stack gaps (NEW version 2) /////////////////////////
        const overflow = carouselId ? false : (grid.wrap   // MODIFIED (version 2.9): carousels never wrap
          ? inRow > 0 && x + cardWidth > maxRight
          : inRow === grid.perRow);
        if (overflow) {
          x = grid.padding;
          y += rowHeight + (grid.wrap ? rowGapY : grid.rowGap);   // MODIFIED (version 2): stack rows are further apart
          rowGapY = grid.gapY;
          inRow = 0;
          rowHeight = 0;
          rows += 1;
        }
        const cardEl = cardsById[project.id];
        const size = sizeCard(project);       // NEW (v6) / MODIFIED (v7): desktop or mobile size
        cardEl.style.left = `${x}px`;
        cardEl.style.top = `${y}px`;
        if (carouselId) rowCards.push({ el: cardEl, x: x, width: size.width });   // NEW (version 2.9)
        x += size.width + gapX;               // MODIFIED (version 2): per-kind gap
        rowGapY = Math.max(rowGapY, gapY);    // NEW (version 2)
        inRow += 1;
        rowHeight = Math.max(rowHeight, size.height + grid.detailsHeight);
      });

      ///////////////////////// START carousel row (NEW version 2.9) /////////////////////////
      if (carouselId) {
        const last = rowCards[rowCards.length - 1];
        const contentRight = last ? last.x + last.width + grid.padding : 0;
        const old = carousels[carouselId];
        const max = Math.max(0, contentRight - boardWidth);
        const keep = old ? Math.min(old.target, max) : 0;
        carousels[carouselId] = { cards: rowCards, top: startY, bottom: y + rowHeight, max: max, current: Math.min(old ? old.current : 0, max), target: keep };
        applyCarousel(carouselId);
      }
      ///////////////////////// END carousel row (NEW version 2.9) /////////////////////////
      return { bottom: projects.length ? y + rowHeight : startY, rows };
    };

    let lastLayout = { projects: [], sections: null };   // NEW (v6): re-used on resize
    // MODIFIED (version 2.9): + fullWidth (board = window width)
    const layoutCards = (projects, sections, intro, fullWidth) => {   // MODIFIED (version 2): + intro
      const grid = G.board;
      // MODIFIED (v8): heading text no longer scales, so its band grows as the board shrinks
      const headingHeight = (isMobile() ? G.mobile.headingHeight : grid.headingHeight) / getScale();
      const padding = isMobile() ? G.mobile.gutter : grid.padding;                       // MODIFIED (v7)
      let y = 0;
      let rows = 0;
      lastLayout = { projects: projects, sections: sections || null, intro: intro || '', fullWidth: Boolean(fullWidth) };
      ///////////////////////// START full width (NEW version 2.9) /////////////////////////
      // Info (Figma 295:59832, a 1920 frame): the board is locked to 100% of the window
      if (lastLayout.fullWidth) {
        boardWidth = viewportEl.clientWidth / getScale();
        boardEl.style.width = `${boardWidth}px`;   // set now so the bio wraps BEFORE its height is measured
      }
      const activeCarousels = new Set();
      ///////////////////////// END full width (NEW version 2.9) /////////////////////////

      ///////////////////////// START intro layout (NEW version 2) /////////////////////////
      page.introEl.textContent = intro || '';
      page.introEl.hidden = !intro;
      page.headingEl.classList.toggle('rws-board__heading--intro', Boolean(intro));
      ///////////////////////// END intro layout (NEW version 2) /////////////////////////

      if (sections && sections.length) {
        // Sections: page heading hidden, each section gets its own heading block
        page.headingEl.hidden = !intro;                        // MODIFIED (version 2): Info keeps its heading + bio
        if (intro) y = page.headingEl.offsetHeight + grid.sectionGap;   // NEW (version 2)
        sections.forEach((section, index) => {
          // MODIFIED (v7): a section can list its card ids (search results)
          const block = section.ids
            ? projects.filter((project) => section.ids.includes(project.id))
            : projects.filter((project) => project.section === section.id);
          const holder = sectionHeadings.find((item) => item.id === section.id);
          if (!holder) return;
          holder.headingEl.hidden = !block.length;
          if (!block.length) return;
          if (index > 0 && y > 0 && !(intro && y === page.headingEl.offsetHeight + grid.sectionGap)) y += grid.sectionGap;
          holder.headingEl.style.top = `${y}px`;
          y += headingHeight;                                  // MODIFIED (v6)
          if (section.carousel) activeCarousels.add(section.id);   // NEW (version 2.9)
          const result = packBlock(block, y + padding, section.carousel ? section.id : null);   // MODIFIED (v6) / (version 2.9): + carousel
          y = result.bottom + (isMobile() ? G.mobile.gapY : grid.padding);
          rows += result.rows;
        });
      } else {
        page.headingEl.hidden = false;
        const result = packBlock(projects, headingHeight + padding);   // MODIFIED (v6)
        y = result.bottom + (isMobile() ? G.mobile.gapY : grid.padding);
        rows = result.rows;
      }

      boardHeight = projects.length ? y : headingHeight + grid.emptyHeight;
      boardWidth = lastLayout.fullWidth ? viewportEl.clientWidth / getScale()   // MODIFIED (version 2.9): full-width pages
        : (isMobile() ? G.mobile.boardWidth : grid.width);       // MODIFIED (v7): 2D board on phones
      Object.keys(carousels).forEach((id) => { if (!activeCarousels.has(id)) delete carousels[id]; });   // NEW (version 2.9)
      boardEl.style.width = `${boardWidth}px`;
      boardEl.style.height = `${boardHeight}px`;
      RwsLog.log(FILE, `Layout: ${projects.length} cards in ${rows} rows`, {
        sections: sections ? sections.map((section) => section.id) : 'none',
        fullWidth: lastLayout.fullWidth,                                                      // NEW (version 2.9)
        carousels: Object.keys(carousels).map((id) => `${id}: ${carousels[id].cards.length} cards, scroll ${Math.round(carousels[id].max)}px`),   // NEW (version 2.9)
        boardWidth: boardWidth,
        boardHeight: boardHeight
      });
    };

    layoutCards([]);
    ///////////////////////// END layoutCards (MODIFIED v4) /////////////////////////

    // ---------------------------------------------------------------
    // 3. Pan state (all values in design px)
    // ---------------------------------------------------------------
    const pan = {
      currentX: 0, currentY: 0,   // what is on screen right now
      targetX: 0, targetY: 0,     // where we are easing towards
      frameId: null
    };

    // Allowed range: board edge may not pull past the viewport edge
    // MODIFIED (v3): board sits contentTop below the screen top and its width can grow
    const getBounds = () => {
      const viewWidth = viewportEl.clientWidth;
      // MODIFIED (v4): the bottom nav also covers the board
      // MODIFIED (v6): mobile uses its own top offset + bottom chip row height
      // MODIFIED (version 2.59): the chip row only covers the board when the nav is at the bottom
      const viewHeight = isMobile()
        ? viewportEl.clientHeight - G.mobile.contentTop - (G.layout.navPosition === 'bottom' ? G.mobile.navHeight : 0)
        : viewportEl.clientHeight - G.layout.contentTop
          - (G.layout.navPosition === 'bottom' ? G.layout.navHeight : 0);
      const boardScale = getScale();          // NEW (v8): board drawn at this scale
      return {
        minX: Math.min(0, viewWidth - boardWidth * boardScale),
        minY: Math.min(0, viewHeight - boardHeight * boardScale),
        maxX: 0,
        maxY: 0
      };
    };

    const clampTarget = () => {
      const bounds = getBounds();
      pan.targetX = Math.max(bounds.minX, Math.min(bounds.maxX, pan.targetX));
      pan.targetY = Math.max(bounds.minY, Math.min(bounds.maxY, pan.targetY));
    };

    ///////////////////////// START scroll bars (NEW version 2.59) /////////////////////////
    // Figma Work 143:301659: two 5px ink bars — across the bottom edge and down the right edge.
    // Each bar's length is the share of the board that fits on screen; its place follows the pan.
    // An axis the board does not overflow shows no bar. (G.layout.scrollBars false = no bars)
    const scrollBars = {};
    if (G.layout.scrollBars) {
      ['x', 'y'].forEach((axis) => {
        const bar = document.createElement('div');
        bar.className = `rws-scrollbar rws-scrollbar--${axis}`;
        bar.setAttribute('aria-hidden', 'true');
        viewportEl.appendChild(bar);
        scrollBars[axis] = bar;
      });
      RwsLog.log(FILE, 'Scroll bars added (bottom + right edge)');
    }
    let lastBarLog = '';
    const paintScrollBars = () => {
      if (!scrollBars.x) return;
      const bounds = getBounds();
      const viewW = viewportEl.clientWidth;
      const viewH = viewportEl.clientHeight;
      const minLength = G.layout.scrollBarMin || 40;
      const place = (bar, range, view, current, axis) => {
        if (range < 1 || view <= 0) { bar.hidden = true; return; }
        bar.hidden = false;
        const length = Math.max(minLength, view * (view / (view + range)));
        const offset = Math.max(0, Math.min(1, -current / range)) * (view - length);
        if (axis === 'x') { bar.style.width = `${length}px`; bar.style.transform = `translate3d(${offset}px, 0, 0)`; }
        else { bar.style.height = `${length}px`; bar.style.transform = `translate3d(0, ${offset}px, 0)`; }
      };
      place(scrollBars.x, -bounds.minX, viewW, pan.currentX, 'x');
      place(scrollBars.y, -bounds.minY, viewH, pan.currentY, 'y');
      const state = `${scrollBars.x.hidden ? '-' : 'x'}${scrollBars.y.hidden ? '-' : 'y'}`;
      if (state !== lastBarLog) { lastBarLog = state; RwsLog.log(FILE, 'Scroll bars', { across: !scrollBars.x.hidden, down: !scrollBars.y.hidden }); }
    };
    window.addEventListener('resize', () => requestAnimationFrame(paintScrollBars));
    ///////////////////////// END scroll bars (NEW version 2.59) /////////////////////////
    ///////////////////////// START scroll indicators (NEW version 2.67, Figma 668:345491) /////////////////////////
    // Four 39px black round arrows that say where the board can still go: "right" / "left" sit
    // halfway down the side edges, "down" / "up" in the middle of the bottom / top row. Each shows
    // only while the board can move that way; pressing it moves the board by
    // G.layout.scrollIndicatorStep of the screen (eased like a wheel scroll). Phones have none.
    const indicators = {};
    if (G.layout.scrollIndicators) {
      const chevron = '<svg viewBox="0 0 39 39" fill="none" aria-hidden="true"><path d="M17.5 14.5L22.5 19.5L17.5 24.5" stroke="currentColor" stroke-width="1.3"/></svg>';
      const labels = { right: 'Scroll right', left: 'Scroll left', down: 'Scroll down', up: 'Scroll up' };
      Object.keys(labels).forEach((side) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `rws-scroll-indicator rws-scroll-indicator--${side}`;
        button.setAttribute('aria-label', labels[side]);
        button.innerHTML = chevron;
        button.hidden = true;
        // keep the press away from the board's drag (pointerdown) and card clicks
        button.addEventListener('pointerdown', (event) => event.stopPropagation());
        button.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          const step = G.layout.scrollIndicatorStep || 0.8;
          const moveX = side === 'right' ? viewportEl.clientWidth * step : side === 'left' ? -viewportEl.clientWidth * step : 0;
          const moveY = side === 'down' ? viewportEl.clientHeight * step : side === 'up' ? -viewportEl.clientHeight * step : 0;
          RwsLog.log(FILE, `Scroll indicator "${side}" pressed`, { moveX: Math.round(moveX), moveY: Math.round(moveY) });
          panBy(moveX, moveY);
        });
        viewportEl.appendChild(button);
        indicators[side] = button;
      });
      RwsLog.log(FILE, 'Scroll indicators added (right / left / down / up)');
    }
    let lastIndicatorLog = '';
    const paintIndicators = () => {
      if (!indicators.right) return;
      const bounds = getBounds();
      const phone = isMobile();
      const can = {
        right: !phone && pan.targetX > bounds.minX + 1,
        left: !phone && pan.targetX < bounds.maxX - 1,
        down: !phone && pan.targetY > bounds.minY + 1,
        up: !phone && pan.targetY < bounds.maxY - 1
      };
      Object.keys(can).forEach((side) => { indicators[side].hidden = !can[side]; });
      const state = Object.keys(can).filter((side) => can[side]).join(',') || 'none';
      if (state !== lastIndicatorLog) { lastIndicatorLog = state; RwsLog.log(FILE, 'Scroll indicators shown', state); }
    };
    window.addEventListener('resize', () => requestAnimationFrame(paintIndicators));
    ///////////////////////// END scroll indicators (NEW version 2.67) /////////////////////////

    const paint = () => {
      boardEl.style.transform = `translate3d(${pan.currentX}px, ${pan.currentY}px, 0) scale(${getScale()})`;   // MODIFIED (v8)
      // NEW (v7): the status pill rides along with the cards
      followEls.forEach((el) => { el.style.transform = `translate3d(${pan.currentX}px, ${pan.currentY}px, 0)`; });
      paintScrollBars();   // NEW (version 2.59)
      paintIndicators();   // NEW (version 2.67)
    };

    // Ease current -> target each animation frame, then stop when close enough
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = () => {
      const ease = reduceMotion ? 1 : G.motion.panEase;
      pan.currentX += (pan.targetX - pan.currentX) * ease;
      pan.currentY += (pan.targetY - pan.currentY) * ease;
      ///////////////////////// START carousel ease (NEW version 2.9) /////////////////////////
      let rowsDone = true;
      Object.keys(carousels).forEach((id) => {
        const row = carousels[id];
        if (Math.abs(row.target - row.current) < 0.1) {
          if (row.current !== row.target) { row.current = row.target; applyCarousel(id); }
          return;
        }
        row.current += (row.target - row.current) * ease;
        applyCarousel(id);
        rowsDone = false;
      });
      ///////////////////////// END carousel ease (NEW version 2.9) /////////////////////////

      const done = rowsDone && Math.abs(pan.targetX - pan.currentX) < 0.1 && Math.abs(pan.targetY - pan.currentY) < 0.1;   // MODIFIED (version 2.9): + rowsDone
      if (done) {
        pan.currentX = pan.targetX;
        pan.currentY = pan.targetY;
        paint();
        pan.frameId = null;
        return;
      }
      paint();
      pan.frameId = requestAnimationFrame(tick);
    };

    const startTick = () => {
      if (pan.frameId === null) pan.frameId = requestAnimationFrame(tick);
    };

    ///////////////////////// START pan activity (NEW) /////////////////////////
    // Figma note: "as user's scroll, the tags fade away".
    // Any wheel / drag marks the board as panning; after scrollIdleMs of
    // quiet it reports panning = false so the tags fade back in.
    let isPanning = false;
    let idleTimer = null;
    const markPanActivity = () => {
      if (!isPanning) {
        isPanning = true;
        RwsLog.log(FILE, 'Pan activity started -> tags fade out');
        onPanStateChange(true);
      }
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        isPanning = false;
        RwsLog.log(FILE, 'Pan idle -> tags fade back in');
        onPanStateChange(false);
      }, G.motion.scrollIdleMs);
    };
    ///////////////////////// END pan activity (NEW) /////////////////////////

    const panBy = (deltaX, deltaY) => {
      pan.targetX -= deltaX;
      pan.targetY -= deltaY;
      clampTarget();
      startTick();
      markPanActivity();
    };

    ///////////////////////// START about row lock (NEW version 2.71, Figma 684:112253) /////////////////////////
    // "When you open [About] scrolled, it locks top to the row you are on": rwsNav.js fires
    // rws:about-open; if the board is scrolled down, the first row still showing under the nav is
    // moved so its top sits 5px from the top of the (pushed-down) page.
    document.addEventListener('rws:about-open', () => {
      if (pan.targetY > -1) { RwsLog.log(FILE, 'About row lock: board at the top, nothing to lock'); return; }
      const viewTop = viewportEl.getBoundingClientRect().top;
      const navBottom = viewTop + (G.layout.aboutRowLockBelow || 49);
      const rows = Array.from(boardEl.querySelectorAll('.rws-card:not([hidden])'))
        .map((card) => card.getBoundingClientRect())
        .filter((rect) => rect.height > 0 && rect.bottom > navBottom)
        .map((rect) => Math.round(rect.top));
      if (!rows.length) return;
      const rowTop = Math.min.apply(null, rows);
      const move = rowTop - (viewTop + (G.layout.aboutRowLockTop || 5));
      RwsLog.log(FILE, 'About row lock: row moved to the top', { rowTop: rowTop - viewTop, move: Math.round(move) });
      panBy(0, move);
    });
    ///////////////////////// END about row lock (NEW version 2.71) /////////////////////////

    ///////////////////////// START carousel input (NEW version 2.9) /////////////////////////
    // carouselAt(): which carousel row is under this screen y (null = none)
    const carouselAt = (clientY) => {
      const ids = Object.keys(carousels);
      if (!ids.length) return null;
      const boardY = (clientY - boardEl.getBoundingClientRect().top) / getScale();
      return ids.find((id) => boardY >= carousels[id].top && boardY <= carousels[id].bottom) || null;
    };
    // scrollCarousel(): moves one row sideways by screen px (eased in tick())
    const scrollCarousel = (id, deltaX) => {
      const row = carousels[id];
      if (!row) return;
      row.target = Math.max(0, Math.min(row.max, row.target + deltaX / getScale()));
      startTick();
      markPanActivity();
    };
    ///////////////////////// END carousel input (NEW version 2.9) /////////////////////////

    // ---------------------------------------------------------------
    // 4. Wheel / trackpad panning (vertical wheel + shift = horizontal)
    // ---------------------------------------------------------------
    viewportEl.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();             // stop page scroll + browser pinch-zoom
        if (isLocked()) return;
        const lineFactor = event.deltaMode === 1 ? 16 : 1; // Firefox sends lines
        let deltaX = event.deltaX * lineFactor;
        let deltaY = event.deltaY * lineFactor;
        if (event.shiftKey && deltaX === 0) {
          deltaX = deltaY;
          deltaY = 0;
        }
        ///////////////////////// START carousel wheel (NEW version 2.9) /////////////////////////
        // a sideways swipe over a carousel row scrolls that row, not the page
        const rowId = Math.abs(deltaX) > Math.abs(deltaY) ? carouselAt(event.clientY) : null;
        if (rowId) {
          scrollCarousel(rowId, deltaX);
          return;
        }
        ///////////////////////// END carousel wheel (NEW version 2.9) /////////////////////////
        panBy(deltaX, deltaY);                // MODIFIED (v8): pan is in screen px (was / scale)
      },
      { passive: false }
    );

    // ---------------------------------------------------------------
    // 5. Drag panning (mouse + touch + pen via Pointer Events)
    // ---------------------------------------------------------------
    const drag = {
      active: false, moved: false, pointerId: null,
      startX: 0, startY: 0, lastX: 0, lastY: 0,
      velocityX: 0, velocityY: 0, pressedCard: null,
      carousel: null, axis: null              // NEW (version 2.9): carousel row under the drag + its axis
    };

    viewportEl.addEventListener('pointerdown', (event) => {
      if (isLocked() || event.button > 0) return;
      drag.active = true;
      drag.moved = false;
      drag.pointerId = event.pointerId;
      drag.startX = drag.lastX = event.clientX;
      drag.startY = drag.lastY = event.clientY;
      drag.velocityX = drag.velocityY = 0;
      drag.pressedCard = event.target.closest('.rws-card');
      drag.carousel = carouselAt(event.clientY);   // NEW (version 2.9): row under the pointer
      drag.axis = null;                            // NEW (version 2.9): 'x' = this drag scrolls the row
    });

    viewportEl.addEventListener('pointermove', (event) => {
      if (!drag.active || event.pointerId !== drag.pointerId) return;
      // Become a drag only after the threshold, so small jitters still count as clicks
      if (!drag.moved) {
        const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
        if (distance < G.motion.dragThreshold) return;
        drag.moved = true;
        // NEW (version 2.9): a mostly-sideways drag on a carousel row scrolls that row
        if (drag.carousel && Math.abs(event.clientX - drag.startX) > Math.abs(event.clientY - drag.startY)) {
          drag.axis = 'x';
          RwsLog.log(FILE, `Carousel drag: "${drag.carousel}"`);
        }
        viewportEl.classList.add('is-dragging');
        viewportEl.setPointerCapture(event.pointerId);
        RwsLog.log(FILE, 'Drag started');
      }

      const deltaX = drag.lastX - event.clientX;   // MODIFIED (v8): screen px (was / scale)
      const deltaY = drag.lastY - event.clientY;
      drag.velocityX = deltaX;
      drag.velocityY = deltaY;
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      if (drag.axis === 'x') { scrollCarousel(drag.carousel, deltaX); return; }   // NEW (version 2.9)
      panBy(deltaX, deltaY);
    });

    const endDrag = (event) => {
      if (!drag.active || event.pointerId !== drag.pointerId) return;
      drag.active = false;

      if (drag.moved) {
        // Small throw on release so the board keeps gliding
        if (drag.axis === 'x') scrollCarousel(drag.carousel, drag.velocityX * G.motion.throwFactor);   // NEW (version 2.9)
        else panBy(drag.velocityX * G.motion.throwFactor, drag.velocityY * G.motion.throwFactor);
        viewportEl.classList.remove('is-dragging');
        if (viewportEl.hasPointerCapture(event.pointerId)) viewportEl.releasePointerCapture(event.pointerId);
        RwsLog.log(FILE, 'Drag ended', { x: Math.round(pan.targetX), y: Math.round(pan.targetY) });
        return;
      }

      // NEW (v7): a tag inside the card is its own link (rwsShell.js opens the search)
      if (event.target.closest && event.target.closest('[data-search]')) return;

      // No movement -> this was a click on a card
      if (event.type === 'pointerup' && drag.pressedCard) {
        const project = projectsById[drag.pressedCard.dataset.id];
        RwsLog.log(FILE, `Card clicked: "${project.id}"`);
        onCardClick(project, drag.pressedCard);   // MODIFIED (v6): + cardEl
      }
    };

    viewportEl.addEventListener('pointerup', endDrag);
    viewportEl.addEventListener('pointercancel', endDrag);

    // ---------------------------------------------------------------
    // 6. Keep the board inside its bounds when the window resizes
    // ---------------------------------------------------------------
    window.addEventListener('resize', () => {
      // NEW (v6): reflow (column width follows the phone width; desktop <-> mobile switch)
      layoutCards(lastLayout.projects, lastLayout.sections, lastLayout.intro, lastLayout.fullWidth);   // MODIFIED (version 2): + intro / (version 2.9): + fullWidth
      clampTarget();
      startTick();
      RwsLog.log(FILE, 'Resize -> bounds re-applied', getBounds());
    });

    // NEW (v6): focusing a card (keyboard) must not scroll the clipped viewport itself —
    // the board moves with transforms only
    viewportEl.addEventListener('scroll', () => {
      if (viewportEl.scrollTop || viewportEl.scrollLeft) {
        viewportEl.scrollTop = 0;
        viewportEl.scrollLeft = 0;
        RwsLog.log(FILE, 'Viewport scroll reset (focus scroll)');
      }
    });

    paint();
    RwsLog.log(FILE, 'Canvas ready', getBounds());

    // ---------------------------------------------------------------
    // 7. Controller handed back to the screen template
    // ---------------------------------------------------------------
    let runToken = 0; // newer setProjects() calls win over older ones

    ///////////////////////// START morph (NEW version 2) /////////////////////////
    // captureRefs(): screen rect of every shown element that has a data-ref
    // (full cards + stack thumbnails), first one per ref wins.
    // MODIFIED (version 2.1): off-screen pictures are captured too (seamless entry / exit)
    // untilted(): measure an element with its CSS rotate removed, return { rect, rotate }
    const untilted = (el) => {
      const rotate = getComputedStyle(el).rotate;
      const before = el.style.rotate;
      el.style.rotate = '0deg';
      const rect = el.getBoundingClientRect();
      el.style.rotate = before;
      return { rect, rotate: rotate && rotate !== 'none' ? rotate : '0deg' };
    };
    const captureRefs = () => {
      const rects = {};
      const sources = {};
      shownIds.forEach((id) => {
        const cardEl = cardsById[id];
        if (!cardEl || cardEl.hidden) return;
        const candidates = [cardEl].concat(Array.from(cardEl.querySelectorAll('[data-ref]')));
        candidates.forEach((el) => {
          const ref = el.dataset.ref;
          if (!ref || rects[ref]) return;
          // full cards: measure the media (the title pill of a stack is not part of the picture)
          const measureEl = el === cardEl ? (cardEl.querySelector('.rws-card__media') || cardEl) : el;
          const measured = untilted(measureEl);
          const rect = measured.rect;
          if (rect.width < 2) return;
          rects[ref] = { left: rect.left, top: rect.top, width: rect.width, height: rect.height, rotate: measured.rotate };
          sources[ref] = id;   // the card that holds this picture right now
        });
      });
      return { rects, sources };
    };

    // refsOf(): every ref the next page will show (cards + their stack thumbnails)
    const refsOf = (projects) => {
      const refs = new Set();
      projects.forEach((project) => {
        refs.add(project.id);
        (project.stackItems || []).slice(0, G.stack.maxThumbs).forEach((item) => refs.add(item.id));
      });
      return refs;
    };

    // flyFrom(): FLIP one element from an old screen rect to where it is now
    const flyFrom = (el, from) => {
      ///////////////////////// START flyFrom (MODIFIED version 2.1) /////////////////////////
      // Both ends are measured UNTILTED; the tilt (CSS rotate on stack thumbnails) is folded
      // into the transform around the element's centre, so the last frame matches the CSS
      // pose exactly and nothing snaps when the animation ends.
      const measureEl = el.classList.contains('rws-card') ? (el.querySelector('.rws-card__media') || el) : el;
      const measured = untilted(el === measureEl ? el : measureEl);
      const to = measured.rect;
      const toRotate = untilted(el).rotate;
      if (!to.width || !to.height) return null;
      const localW = measureEl.offsetWidth || to.width;
      const localH = measureEl.offsetHeight || to.height;
      const localScale = to.width / localW;   // board / stack scale
      const dx = (from.left - to.left) / localScale;
      const dy = (from.top - to.top) / localScale;
      const sx = from.width / to.width;
      const sy = from.height / to.height;
      const spin = (deg) => `translate(${localW / 2}px, ${localH / 2}px) rotate(${deg}) translate(${-localW / 2}px, ${-localH / 2}px)`;
      const savedRotate = el.style.rotate;
      el.style.rotate = '0deg';                // the transform carries the tilt during the flight
      el.style.transformOrigin = '0 0';
      const animation = el.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy}) ${spin(from.rotate || '0deg')}`, opacity: 1 },
        { transform: `translate(0px, 0px) scale(1, 1) ${spin(toRotate)}`, opacity: 1 }
      ], { duration: G.morph.durationMs, easing: G.morph.easing });
      return animation.finished.catch(() => null).then(() => {
        el.style.transformOrigin = '';
        el.style.rotate = savedRotate;
      });
      ///////////////////////// END flyFrom (MODIFIED version 2.1) /////////////////////////
    };

    // fade(): simple opacity in / out for elements with no partner
    // MODIFIED (version 2.1): fading IN first drops any running fade-out on the same element
    const fade = (elements, direction) => Promise.all(elements.filter(Boolean).map((el) => (direction === 'in' ? el.getAnimations().forEach((running) => running.cancel()) : null, el).animate(
      direction === 'in' ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }],
      { duration: G.morph.fadeMs, easing: G.morph.easing, fill: direction === 'in' ? 'none' : 'forwards' }
    ).finished.catch(() => null)));
    ///////////////////////// END morph (NEW version 2) /////////////////////////

    return {
      ///////////////////////// START setProjects (NEW) /////////////////////////
      // Show only these projects:
      //   1. stagger the cards on screen OFF (right -> left)
      //   2. hide / show cards, reflow the grid, jump back to the top-left
      //   3. stagger the new set ON (left -> right)
      // MODIFIED (v4): options { title, count, sections }
      //   title    -> page heading text (swapped inside the same transition)
      //   count    -> superscript number next to the heading
      //   sections -> [{ id, title }] : block per section with its own heading
      //   sections[].carousel -> NEW (version 2.9): that block is one sideways-scrolling row
      //   fullWidth -> NEW (version 2.9): the board is exactly the window width
      async setProjects(visibleProjects, options) {
        runToken += 1;
        const myToken = runToken;
        const settings = options || {};
        const sections = settings.sections || null;
        const titleChanges = typeof settings.title === 'string' && settings.title !== page.nameEl.textContent;
        const nextIds = visibleProjects.map((project) => project.id);
        ///////////////////////// START morph decision (NEW version 2) /////////////////////////
        // Morph only when the PAGE changes and at least one picture has a home on the next page
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let morph = null;
        if (G.morph.enabled && titleChanges && !reduceMotion && shownIds.length) {
          const captured = captureRefs();
          const nextRefs = refsOf(visibleProjects);
          const homes = Object.keys(captured.rects).filter((ref) => nextRefs.has(ref));
          if (homes.length) morph = { rects: captured.rects, sources: captured.sources, homes: new Set(homes) };
          RwsLog.log(FILE, `Morph check: ${homes.length} pictures fly to the next page`, { homes: homes });
        }
        ///////////////////////// END morph decision (NEW version 2) /////////////////////////
        RwsLog.log(FILE, `setProjects: ${shownIds.length} -> ${nextIds.length} cards`, {
          ids: nextIds,
          title: settings.title,
          count: settings.count,
          sections: sections ? sections.map((section) => section.title) : null
        });

        // 1. Leave (headings leave too when the page changes)
        const visibleHeadings = () => [page.headingEl]
          .concat(sectionHeadings.map((item) => item.headingEl))
          .filter((el) => !el.hidden)
          .map((el) => el.querySelector('.rws-board__title'));
        const leaving = shownIds.map((id) => cardsById[id]);
        if (titleChanges || sections) visibleHeadings().forEach((el) => leaving.unshift(el));
        if (morph) {
          // MODIFIED (version 2): cards whose picture flies stay put; the rest fade out quickly
          const flyingCards = new Set(Object.values(morph.sources).filter((id, index, all) => all.indexOf(id) === index)
            .filter((id) => Object.keys(morph.sources).some((ref) => morph.sources[ref] === id && morph.homes.has(ref))));
          const fadingOut = leaving.filter((el) => !(el.dataset && flyingCards.has(el.dataset.id)));
          if (page.introEl && !page.introEl.hidden) fadingOut.push(page.introEl);
          // MODIFIED (version 2.1): no await — these fade out WHILE the pictures fly;
          // the swap below leaves them on screen until their fade ends
          morph.fadingOut = fadingOut.filter((el) => el.classList && el.classList.contains('rws-card'));
          morph.fadeDone = fade(fadingOut, 'out');
        } else {
          await RwsMotion.stagger({ elements: leaving, direction: 'off', label: 'cards' });
        }
        if (myToken !== runToken) {
          RwsLog.log(FILE, 'setProjects: superseded by a newer filter, stopping');
          return;
        }

        // 2. Swap + reflow (everything is invisible at this moment)
        const keepForFade = new Set(morph && morph.fadingOut ? morph.fadingOut.map((el) => el.dataset.id) : []);   // NEW (version 2.1)
        Object.keys(cardsById).forEach((id) => {
          const visible = nextIds.includes(id);
          const cardEl = cardsById[id];
          if (!visible && keepForFade.has(id)) return;   // NEW (version 2.1): still fading out
          cardEl.hidden = !visible;
          cardEl.classList.remove('is-muted');
          if (!visible) cardEl.getAnimations().forEach((running) => running.cancel());
        });

        // Section headings: rebuild when the page brings its own sections
        if (titleChanges || !sections) {
          sectionHeadings.forEach((item) => item.headingEl.remove());
          sectionHeadings = [];
        }
        if (sections && !sectionHeadings.length) {
          sections.forEach((section) => {
            const built = makeHeading(section.title, null);
            built.headingEl.classList.add('rws-board__heading--section');
            boardEl.insertBefore(built.headingEl, boardEl.firstChild);
            sectionHeadings.push({ id: section.id, headingEl: built.headingEl, titleEl: built.titleEl, countEl: built.countEl });
          });
        }
        if (sections) {
          sectionHeadings.forEach((item) => {
            const sectionSpec = sections.find((section) => section.id === item.id) || {};
            const n = sectionSpec.ids                                        // MODIFIED (v7)
              ? visibleProjects.filter((project) => sectionSpec.ids.includes(project.id)).length
              : visibleProjects.filter((project) => project.section === item.id).length;
            item.countEl.textContent = String(n);
          });
        }

        if (titleChanges) carousels = {};   // NEW (version 2.9): a new page starts every row at its first card
        layoutCards(visibleProjects, sections, settings.intro || '', settings.fullWidth);   // MODIFIED (version 2): + intro / (version 2.9): + fullWidth
        shownIds = nextIds;
        [page.titleEl].concat(sectionHeadings.map((item) => item.titleEl))
          .forEach((el) => el.getAnimations().forEach((running) => running.cancel()));
        if (titleChanges) {
          page.nameEl.textContent = settings.title;
          RwsLog.log(FILE, `Heading set to "${settings.title}"`);
        }
        page.countEl.textContent = settings.count === null ? '' : (typeof settings.count === 'number' ? String(settings.count) : String(nextIds.length));   // MODIFIED (version 2): null = no count (Info)

        if (pan.frameId !== null) cancelAnimationFrame(pan.frameId);
        pan.frameId = null;
        pan.targetX = pan.currentX = 0;
        pan.targetY = pan.currentY = 0;
        paint();

        // 3. Enter
        const entering = nextIds.map((id) => cardsById[id]);
        if (titleChanges || sections) visibleHeadings().forEach((el) => entering.unshift(el));
        ///////////////////////// START morph enter (NEW version 2) /////////////////////////
        if (morph) {
          const flights = [];
          const morphingCards = [];   // NEW (version 2.1)
          const used = new Set();
          const fadingIn = [];
          entering.forEach((el) => {
            if (!el.classList || !el.classList.contains('rws-card')) { fadingIn.push(el); return; }
            const ownRef = el.dataset.ref;
            if (ownRef && morph.homes.has(ownRef) && !used.has(ownRef)) {
              used.add(ownRef);
              flights.push(flyFrom(el, morph.rects[ownRef]));
              return;
            }
            // stack / book: thumbnails fly in, the rest of the card fades in
            const thumbs = Array.from(el.querySelectorAll('[data-ref]'));
            let flewInside = false;
            thumbs.forEach((thumbEl) => {
              const ref = thumbEl.dataset.ref;
              if (morph.homes.has(ref) && !used.has(ref)) {
                used.add(ref);
                flewInside = true;
                flights.push(flyFrom(thumbEl, morph.rects[ref]));
              } else {
                fadingIn.push(thumbEl);
              }
            });
            if (flewInside) {
              el.classList.add('is-morphing');   // NEW (version 2.1): flying thumbnails pass over neighbouring cards
              morphingCards.push(el);
              el.querySelectorAll('.rws-card__details, .rws-card__deck, .rws-card__logo').forEach((part) => fadingIn.push(part));
            } else {
              fadingIn.push(el);
            }
          });
          if (page.introEl && !page.introEl.hidden) fadingIn.push(page.introEl);
          RwsLog.log(FILE, `Morph: ${flights.length} pictures flying, ${fadingIn.length} elements fading in`);
          // NEW (version 2.1): the faded-out cards leave once their fade has finished
          if (morph.fadeDone) {
            morph.fadeDone.then(() => {
              if (myToken !== runToken) return;
              (morph.fadingOut || []).forEach((cardEl) => {
                if (shownIds.includes(cardEl.dataset.id)) return;
                cardEl.hidden = true;
                cardEl.getAnimations().forEach((running) => running.cancel());
              });
              RwsLog.log(FILE, `Morph: ${(morph.fadingOut || []).length} cards without a new home faded out`);
            });
          }
          await Promise.all(flights.filter(Boolean).concat([fade(fadingIn, 'in')]));
          morphingCards.forEach((cardEl) => cardEl.classList.remove('is-morphing'));   // NEW (version 2.1)
        } else {
          await RwsMotion.stagger({ elements: entering, direction: 'on', label: 'cards' });
        }
        ///////////////////////// END morph enter (NEW version 2) /////////////////////////
        RwsLog.log(FILE, `setProjects done: ${nextIds.length} cards visible`);
      },
      ///////////////////////// END setProjects (MODIFIED v4) /////////////////////////

      // Dim every card the predicate rejects (kept from v1; no reflow)
      applyFilter(predicate) {
        let shown = 0;
        Object.keys(cardsById).forEach((id) => {
          const visible = predicate(projectsById[id]);
          cardsById[id].classList.toggle('is-muted', !visible);
          if (visible) shown += 1;
        });
        RwsLog.log(FILE, `Filter applied: ${shown}/${Object.keys(cardsById).length} cards highlighted`);
      }
    };
  }
};

window.RwsCanvas = RwsCanvas;
RwsLog.log('modules/rwsCanvas.js', 'RwsCanvas module loaded');
///////////////////////// END public/js/modules/rwsCanvas.js (MODIFIED) /////////////////////////
