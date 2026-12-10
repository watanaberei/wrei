///////////////////////// START public/js/global.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.41): wRoader.concurrency / backgroundConcurrency / backgroundDelayMs
// MODIFIED (version 2.40): data.waitMs / savedKey / swapWhenReady (the page never waits for a slow Notion read)
// MODIFIED (version 2.39): NEW work group (shuffle) + wRoader group (lazy media loader, Figma 560:360322)
// MODIFIED (version 2.28): NEW hero group (Details picture carousel + card subtext label)
// MODIFIED (version 2.27): NEW cursorTip group (subtitle label that follows the cursor, Figma 322:47174)
// MODIFIED (version 2.26): hover shows title + tags; status pill top-left / search tag top-right on
//   every screen; Details "Clients" carousel (Notion Clients column); Explore opens the Figma file in place
// MODIFIED (version 2.25):
//   - card.showTitle false: Work cards show only the picture, tags on hover (Figma 448:336033)
//   - book.shelf: Books page = one book per row, pointer flips through book.steps (Figma 295:369340)
//   - mobile: Figma 402px frames (359:56830 / 361:326338 / 484:58012) — Work cards at 25%,
//     15px gutter, 90px rows, 2485px wrap, stacks at 50% in one column; tokens --mobile-* in global.css
// MODIFIED (version 2.6): cards at 50% (card.scale), board 4575 wide (Figma 295:381899)
// MODIFIED (version 2.5): video.autoplay — cards with a video play while on screen (Figma video fills)
// MODIFIED (version 2.4): card states follow Figma 322:47174 (card.alwaysShowTitle false -> hover reveals)
// MODIFIED (version 2.2): stacks follow Figma exactly (per-work x / y, no rotation, no hover),
//   books are not stacked, search shows no Brand / Creation sections
// MODIFIED (version 2, Figma v05 295:381899 + annotations):
//   - board.width 6329 -> 6105 (Figma "Work" grid)
//   - NEW route 'info' ('#/info') -> templates/rwsInfo.js (NEW FILE)
//   - NEW 'stack' group: Clients / Info / Books stacks (cards at 50%, no title, layered)
//   - NEW 'morph' group: seamless page change — work cards fly into / out of the stacks
//     (annotation: "cards scale down 50% with no title and stack seamlessly")
//   - card.alwaysShowTitle: client pill, subtitle + arrow and tags always visible (Figma v05)
//   - open.durationMs / easing now 900ms cubic-bezier(0.7, 0, 0.2, 1) (uff.cfda.com feel —
//     the values live in css/global.css --motion-open / --motion-open-easing)
// MODIFIED (v9): css/global.css is the single home of every style token. This file keeps the
//   logic values (routes, data urls, DOM ids, grid rules) and apply() now READS motion +
//   layout tokens from global.css into RwsGlobal.values (the numbers below are fallbacks).
//   'colors' and 'type' groups are kept (empty) so nothing that reads them breaks — their
//   values moved to css/global.css. Groups board / layout / mobile / book / open / card /
//   text / drawer / motion are no longer frozen so apply() can refresh them.
// MODIFIED (v8, Figma Nav02 455:83217 + 647:16729):
//   - Fixed font sizes everywhere (text.sizePx 12 for chips / body, NEW text.labelPx 14 for
//     tabs, pills, status, subtitles); the page is no longer scaled, only the card board
//   - UI colours refreshed from Nav02 (ink #151615 on every accent, tab outline #f1f3f6,
//     page #fbfbfb, dark hover pill); NEW 'nav' values for the mobile tray
//   - Status pill top-right on every screen; mobile tabs + chevron live at the bottom
//   - book.flipMax 15: "Flip Phone" labels stop at 15 and stay (no lifespan)
// MODIFIED (v7, Figma Dev05 annotations 854:31462):
//   - Mobile is a pannable 2D board (scroll any direction), cards at half size
//     (Figma "Projects/mobile" 719:91620: 358x537 / 550x330 / 420x420 / 525x350, 3523px rows)
//   - Phones in landscape stay mobile (pointer: coarse); NEW mobile.cardScale / boardWidth
//   - NEW 'search' route '#/search/<tag>' (every tag / chip opens it) + 'search' group
//   - NEW 'book' group: Figma prototype embed with no controls, "Flip Phone" labels
//     (one every 100ms, each lives 1000ms) while a phone is held upright
//   - Status pill sits top-RIGHT on desktop and pans with the cards (layout.statusFollowsBoard)
// MODIFIED (v6, Figma "Dev05" 647:16729):
//   - "Projects" is now "Work": route '#/work' (old '#/projects' + '#/works' still open it)
//   - NEW 'mobile' group: phones (<= mobile.breakpoint) get a native 402px-style layout —
//     tabs + status on top, one column of cards, chips fixed at the bottom
//   - NEW 'open' group: tapping a thumbnail scales the card up to fill the screen
//     (replaces the v1-v5 slide-up)
//   - drawer.barHeight 125 -> 100 (new white project bar), NEW tokens for the refined UI:
//     #f1f2f7 tabs / chips, #151615 ink, dark chips, dark close, Books blue #399ced
// MODIFIED (v5, Figma Projects_Rnd02 320:61092):
//   - NEW 'text' group: all UI text is 12px on screen and no longer scales with the window
//     (rwsApp.js writes --rws-scale; CSS divides 12px by it)
//   - NEW 'nav' group: chips never fade on scroll and never leave the bar when filtering
//   - card.showTags back on, limited to the first 3 tags (card.tagLimit), revealed on hover
// MODIFIED (v4, Figma "Dev04" 503:29073):
//   - Board is now a wrapping row (Figma flex-wrap, 6329px wide, 25px gaps both ways)
//   - Nav moved back to the BOTTOM (60px); each page has its own accent colour + chip groups
//   - "Available for work" status pill replaces "Booked until Q2" (showBooked now true)
//   - NEW groups: drawer (project details bottom drawer), file (Figma preview page), card flags
//   - Page ids kept: 'works' (labelled "Projects"), 'clients'; NEW: 'books', 'file'
// MODIFIED (v3, Figma 'Landing' 307:23058): grid 3 per row, heading on the board, nav at top,
//   tokens for tabs / page bg, 'routes' and 'video' groups. Old keys kept and marked when unused.
// Purpose : The ONE place for every shared value (design sizes, layout grid, colors,
//           motion timing, DOM ids, data urls). Every other file reads from
//           RwsGlobal.values. apply() also writes the colour / motion values to CSS
//           custom properties on :root, so the CSS files use the exact same numbers.
// Usage   : RwsGlobal.apply();            // once, at boot (rwsApp.js does this)
//           const G = RwsGlobal.values;   // read anywhere

// RwsGlobal -> modular object with ONE function: apply()
const RwsGlobal = {
  values: Object.freeze({
    // ---------------------------------------------------------------
    // Design surface (Figma "Projects" frame 503:29268)
    // ---------------------------------------------------------------
    design: Object.freeze({
      width: 1920,        // Figma frame width; the stage is scaled to fit the window
      minScale: 0.5,      // never shrink below half size (keeps phones readable) — UNUSED while fixedScale is true
      ///////////////////////// START fixed scale (NEW version 2.13) /////////////////////////
      fixedScale: true    // NEW (version 2.13): the board is NEVER scaled to the window — cards, pills, text,
                          //   gaps and margins are always their Figma px size (1 board px = 1 screen px).
                          //   Work keeps one fixed layout; only Agency / Brands / Books respace (intrinsic grid).
                          //   false = old behaviour (board scaled to window width / 1920)
      ///////////////////////// END fixed scale (NEW version 2.13) /////////////////////////
    }),

    ///////////////////////// START board (MODIFIED v4) /////////////////////////
    // Figma 503:29274: cards wrap left -> right inside a 6329px row (flex-wrap),
    // 25px gap horizontally and vertically; each row is as tall as its tallest card.
    board: ({   // MODIFIED (v9): not frozen — apply() refreshes it from css/global.css
      ///////////////////////// START board width (MODIFIED version 2) /////////////////////////
      width: 3100,        // MODIFIED (version 2.69, Figma 678:119834): 5 + 3090 container + 5 (was 3140) — MODIFIED (version 2.15, Figma Work 157:346387): 25 + 3090 container + 25 — cards wrap
                          //   exactly like the Figma rows (was 4575 in 2.6; v2: 6105, v4-v9: 6329)
      ///////////////////////// END board width (MODIFIED version 2) /////////////////////////
      padding: 25,        // outer padding around the grid
      gapX: 25,           // horizontal gap between cards
      gapY: 25,           // NEW (v4): vertical gap between rows (replaces rowGap)
      wrap: true,         // NEW (v4): wrap by width instead of a fixed count per row
      perRow: 3,          // UNUSED since v4 (only used when wrap = false)
      rowGap: 75,         // UNUSED since v4 (only used when wrap = false)
      rowPitch: 1148,     // UNUSED since v3
      detailsHeight: 0,   // details overlay the image
      headingHeight: 125, // "Projects 32" block: 25 + 75 text + 25 (was 139)
      sectionGap: 75,     // NEW (v4): space above a section heading (Clients: Agencies / Brands / Creations)
      emptyHeight: 600    // board height when nothing matches
    }),
    ///////////////////////// END board (MODIFIED v4) /////////////////////////

    ///////////////////////// START layout (MODIFIED v4) /////////////////////////
    layout: ({   // MODIFIED (v9): not frozen — apply() refreshes it from css/global.css
      navHeight: 60,      // bottom nav height (v3: 80px top nav)
      navPosition: 'top',    // NEW (v4): 'bottom' | 'top' — MODIFIED (version 2.59, Figma Nav04 628:74240): back at the TOP
      contentTop: 150,    // board starts this far from the top (Figma pt-[150px])
      modalTop: 0,        // project page now fills the screen (was 75)
      chipGap: 1,         // gap between chips (Figma gap-px)
      navGap: 5,          // padding around the nav row (Figma p-[5px])
      tabGap: 1,          // gap between page tabs (Figma gap-px)
      showBooked: true,   // status pill ("Available for work") — v7: top-right on desktop
      statusFollowsBoard: false, // NEW (v7): the pill pans with the cards — MODIFIED (version 2.59, Figma 143:301659): fixed bottom-right
      ///////////////////////// START scroll bars (NEW version 2.59) /////////////////////////
      // Figma Work 143:301659: 5px ink bars flush with the bottom edge (across) and the right edge
      // (down), round ends; length = how much of the board is on screen (rwsCanvas.js paint())
      scrollBars: false,   // MODIFIED (version 2.67, Figma 668:345491): off — the scroll indicators replace them (true = bars back)
      ///////////////////////// END scroll bars (NEW version 2.59) /////////////////////////
      ///////////////////////// START scroll indicators (NEW version 2.67, Figma 668:345491) /////////////////////////
      // 25px black round arrows (MODIFIED version 2.68: was 39px), always 5px from the screen edge, on the
      // edge the board can still move towards: right / left at the middle of the side, down / up at the
      // middle of the bottom / top edge. Pressing one moves the
      // board by `scrollIndicatorStep` of the screen that way. Phones: off (they swipe).
      scrollIndicators: true,
      scrollIndicatorStep: 0.8,
      ///////////////////////// END scroll indicators (NEW version 2.67) /////////////////////////
      ///////////////////////// START about panel (NEW version 2.68, Figma 143:301660) /////////////////////////
      // For now the About panel (opened by the "WRei Visual Archive" pill) shows only the title +
      // intro. true = show the profile badge + X on top (aboutHead) / the "I have worked with" lines (aboutWorked)
      aboutHead: false,
      aboutWorked: false,
      ///////////////////////// END about panel (NEW version 2.68) /////////////////////////
      ///////////////////////// START top nav only (NEW version 2.69, Figma 678:119829) /////////////////////////
      // Only the top row has nav UI: the "wrei archive" pill sits left of the tabs (opens About
      // under the nav); no bottom row (archive / e-mail / Available). true = bottom row back
      footerRow: false,
      ///////////////////////// START about push (NEW version 2.71, Figma About me 682:103906) /////////////////////////
      aboutPush: 2 / 3,        // the page moves down this much of the window (only its bottom third shows)
      aboutMs: 1000,           // the move takes 1s (same as global.css --motion-about)
      aboutPullResist: 0.35,   // scrolling down while open: the page follows at 35% of the scroll ...
      aboutPullMax: 90,        // ... at most 90px ...
      aboutPullClose: 160,     // ... and snaps shut once 160px have been scrolled (let go earlier: it settles back)
      aboutRowLockTop: 5,      // opened while scrolled: the row you are on moves to 5px from the page top (Figma 684:112253)
      aboutRowLockBelow: 49    // ... the first row still showing under the 49px nav row counts as 'the row you are on'
      ///////////////////////// END about push (NEW version 2.71) /////////////////////////
      ///////////////////////// END top nav only (NEW version 2.69) /////////////////////////
    }),
    ///////////////////////// END layout (MODIFIED v4) /////////////////////////

    ///////////////////////// START routes (MODIFIED v4) /////////////////////////
    // Hash routes. 'works' keeps its id; MODIFIED (v6): it reads "Work" and lives at '#/work'
    ///////////////////////// START figma thumbs (NEW version 2.10) /////////////////////////
    // Figma file thumbnails saved by scripts/download-assets.js (npm run assets -- --only=figma-thumbs)
    // as <dir>/<file key>.png. Book top cards + the Details "Explore" card use them.
    figmaThumb: Object.freeze({
      dir: 'assets/figma-thumbs',
      keyPattern: 'figma\\.com\\/(?:design|file|proto|board|slides|deck)\\/([A-Za-z0-9]{10,})',
      ///////////////////////// START default thumbnail (NEW version 2.35) /////////////////////////
      // Figma 535:106457 "default thumbnail": with no Thumbnail picture in Notion, the Explore File
      // card is a light #f8f8fa card with the brand logo in the middle (336 of 546 = 61.5% of the
      // card height), pressed into the card (soft inset), in the brand colour.
      // Colour: the Work row's "Color" column in Notion wins; else this list (from the Figma logo
      // components, keys = brand name lower-case, letters + numbers only); else the logo's own colours.
      defaultDesign: true,
      logoHeight: 0.615,
      brandColors: Object.freeze({
        avis: '#d4002a', att: '#00a8e0', budget: '#ed451e', abg: '#d4002a', meta: '#0081fb', noblr: '#ff3300',
        ourrs: '#ca726d', salesforce: '#00a1e0', samsung: '#034ea2', sandiegozoo: '#215732', tacobell: '#682a8d',
        uci: '#0c2340', wemaste: '#fc9fbe', fourseasons: '#175250', aeir: '#737374', nike: '#000000',
        ufc: '#000000', servicenow: '#091110', fedex: '#091110', faradayfuture: '#231f20', ff01: '#231f20',
        fifa: '#010101', allergan: '#925b54', '32degree': '#000000'
      })
      ///////////////////////// END default thumbnail (NEW version 2.35) /////////////////////////
    }),
    ///////////////////////// END figma thumbs (NEW version 2.10) /////////////////////////
    ///////////////////////// START client logo aliases (NEW version 2.36) /////////////////////////
    // brand name (lower-case, letters + numbers only) -> logo label in data.filters.clients, for names
    // that are not just a spacing / case difference (rwsShell.js matches "Taco Bell" = "Tacobell" itself)
    clientLogoAliases: Object.freeze({
      ff01: 'FF', ff91: 'FF', faradayfuture: 'FF', fifa: 'FIFA26', fifaxdf: 'FIFA26',
      avisbudgetgroup: 'ABG', reiwatanabe: 'Rei Watanabe', leftfield: 'Left Field Labs'
    }),
    ///////////////////////// END client logo aliases (NEW version 2.36) /////////////////////////
    ///////////////////////// START related brands (NEW version 2.23) /////////////////////////
    relatedBrands: Object.freeze({
      max: 8,              // Details page "Related" carousel: how many brand cells
      title: 'Clients',    // NEW (version 2.26, Figma 295:374726): section title (was "Related")
      showTitle: false     // NEW (version 2.72, Figma 685:132000): the cells sit right under the Preview with no title
    }),
    ///////////////////////// END related brands (NEW version 2.23) /////////////////////////
    ///////////////////////// START features (NEW version 2.18) /////////////////////////
    // Switch whole pages on / off without deleting their code
    features: Object.freeze({
      brandsPage: false,  // NEW (version 2.18): Brands tab + #/brands hidden (code kept: templates/rwsBrands.js,
                          //   rwsShell.js brand cells, card.css "brand cell"). true = show it again.
      ///////////////////////// START info page off (NEW version 2.59) /////////////////////////
      // Figma Nav04 628:74240: the nav is Work / Clients / Books — the Info tab and #/info are
      // switched off (code kept: templates/rwsInfo.js, rwsShell.js info stacks). true = show it again.
      infoPage: false
      ///////////////////////// END info page off (NEW version 2.59) /////////////////////////
    }),
    ///////////////////////// END features (NEW version 2.18) /////////////////////////
    ///////////////////////// START brand cell (NEW version 2.15) /////////////////////////
    // Figma Brands 352:64517: logo cell sizes (board px) + the logo box inside them
    brandCell: Object.freeze({
      square: [630, 630],
      wide: [805.5, 537],
      tall: [537, 805.5],
      logo: 188,             // logo box (Figma 187.68)
      revealStepMs: 70       // hover: each stacked work appears this long after the one under it
    }),
    ///////////////////////// END brand cell (NEW version 2.15) /////////////////////////
    routes: Object.freeze({
      works: '#/work',           // MODIFIED (v6): was '#/projects'
      clients: '#/clients',      // the "Agency" tab (version 2.10: label only — id + route kept)
      ///////////////////////// START brands route (NEW version 2.10) /////////////////////////
      brands: '#/brands',        // NEW (version 2.10): Brands page (templates/rwsBrands.js)
      ///////////////////////// END brands route (NEW version 2.10) /////////////////////////
      books: '#/books',          // NEW (v4)
      file: '#/file/',           // NEW (v4): '#/file/<projectId>' -> Figma preview page
      search: '#/search/',       // NEW (v7): '#/search/<tag>' -> search results
      ///////////////////////// START info route (NEW version 2) /////////////////////////
      info: '#/info'             // NEW (version 2): Info page (templates/rwsInfo.js)
      ///////////////////////// END info route (NEW version 2) /////////////////////////
    }),
    legacyRoutes: Object.freeze({  // NEW (v4): old links keep working
      '#/works': 'works',
      '#/projects': 'works'      // NEW (v6): v4 / v5 links
    }),
    ///////////////////////// END routes (MODIFIED v4) /////////////////////////

    // Hover video on cards: the first frame is the default thumbnail.
    video: Object.freeze({
      posterTime: 0.1,    // seconds into the video used as the thumbnail frame
      resetOnLeave: true, // jump back to the thumbnail frame when the pointer leaves
      autoplay: true      // NEW (version 2.5): cards with a Figma video play (muted, looping) while on screen
    }),

    ///////////////////////// START mobile + open (NEW v6) /////////////////////////
    // Mobile (Figma 647:32715 / 669:65287 / 669:65944, 402 x 874):
    // no stage scaling, page tabs + status pill on top, one column of cards with 25px
    // gutters, chips fixed to the bottom edge, project page + drawer stack vertically.
    mobile: ({   // MODIFIED (v9): not frozen — apply() refreshes it from css/global.css
      breakpoint: 768,    // window width (px) at or below which the mobile layout is used
                          // MODIFIED (v7): phones held sideways (coarse pointer, short side <= this) stay mobile
      gutter: 15,         // outer padding of the mobile board — MODIFIED (version 2.25): 15 (was 25), --mobile-gutter
      gapY: 90,           // space between rows — MODIFIED (version 2.25): 90 (was 25), --mobile-gap-y
      gapX: 15,           // NEW (v7): space between cards in a row — MODIFIED (version 2.25): 15 (was 25), --mobile-gap-x
      cardScale: 0.5,     // NEW (v7): mobile card = half the desktop card (Figma 719:91620) — books / brand cells
      boardWidth: 2485,   // NEW (v7): mobile wrap width — MODIFIED (version 2.25): 2485 (was 3523, Figma Projects/Variant2), --mobile-board-width
      contentTop: 195,    // MODIFIED (version 2.25, Figma 359:56830): heading band starts 195px down (was 75; v8 150) — read from --content-top-mobile
      headingHeight: 104, // MODIFIED (version 2.25): "Work 32" band 104px (was 125) — read from --size-heading-mobile
      navHeight: 60,      // bottom chip row
      ///////////////////////// START mobile v2.25 (NEW version 2.25) /////////////////////////
      // Figma mobile frames 359:56830 (Work) / 361:326338 (Agency) / 484:58012 (Books), 402 x 874
      workScale: 0.25,    // NEW: Work cards at 25% of their Figma size (750 x 1250 -> 188 x 313)
      stackFit: 0.5,      // NEW: Agency / Info stacks at 50% (625 box -> 313), one column, centred
      stackGapY: 10       // NEW: space between stacks down the column (Figma grid gap 10)
      ///////////////////////// END mobile v2.25 (NEW version 2.25) /////////////////////////
    }),

    ///////////////////////// START search + book (NEW v7) /////////////////////////
    // Search (Figma 840:185021): pressing any tag shows every work, agency and brand
    // tied to it; the nav only offers tags found in those results.
    search: Object.freeze({
      title: 'Search',
      sections: Object.freeze([
        Object.freeze({ id: 'search-work', title: 'Work' }),
        ///////////////////////// START search sections (MODIFIED version 2.30) /////////////////////////
        // REMOVED (version 2.30): 'search-agencies' (Agency) section — search shows Work + Book only
        // Object.freeze({ id: 'search-agencies', title: 'Agency', from: 'agencies' }),
        ///////////////////////// END search sections (MODIFIED version 2.30) /////////////////////////
        // REMOVED (version 2.2): 'search-brands' (Brand) and 'search-creations' (Creation) sections
        Object.freeze({ id: 'search-books', title: 'Book' })
      ])
    }),

    // Books (Figma 783:182846 + mobile 855:29936 / 855:30421)
    book: ({   // MODIFIED (v9): not frozen — apply() refreshes it from css/global.css
      // Added to every prototype url: hide Figma's UI, footer, hints and sidebar
      embedParams: Object.freeze({
        'hide-ui': '1',
        'footer': 'false',
        'hotspot-hints': '0',
        'show-proto-sidebar': '0',
        'viewport-controls': 'false',
        'scaling': 'fit-width',      // MODIFIED (version 2.14): fills 100% of the window width (was 'contain' = letterboxed)
        'device-frame': 'false',     // NEW (version 2.14): no device frame around the file
        'content-scaling': 'fixed'
      }),
      embedCropPx: 0,       // grow the iframe past its frame by this many px per edge (hides any leftover chrome)
      ///////////////////////// START book shelf (NEW version 2.25) /////////////////////////
      // Figma Books 295:369340 / ATT/Book/Pages 485:65025: one book per row, vertical scroll only.
      // Each book is a stack of "step" pictures (Step=01 closed cover ... Step=13 back cover,
      // 1840 x 860 PNGs, book.steps[]). Moving the pointer across the book picks the step under
      // it (Figma "Interaction": 14 hover strips), leaving shows the cover again.
      shelf: Object.freeze({
        on: true,              // false = the v2.13 square book cards come back
        stageWidth: 1840,      // step picture size (px) — scripts/notion-books.js exports these
        stageHeight: 860,
        stageTop: -106,        // picture top inside the 625 book box (closed book top at Figma y 92)
        boxHeight: 625,        // book box (Figma ATT/Book/Pages instance 1461 x 625)
        fitWidth: 1700,        // the open spread (1625) + margin must fit the window, else the book scales down
        titleGap: 47,          // book box -> title pill (Figma gap 47)
        titleHeight: 60,       // title pill row
        rowGap: 150,           // space between books (Figma rows 882 apart: 732 + 150)
        mobileScale: 0.5,      // phones (Figma 485:69263): closed book 377 wide (754 x 0.5)
        mobileRowGap: 18,      // phones: rows 434 apart (416 + 18)
        coverWidth: 754,       // closed book without steps (Figma Frame 2147226618 754 x 440)
        coverHeight: 440
      }),
      ///////////////////////// END book shelf (NEW version 2.25) /////////////////////////
      flipEveryMs: 100,     // a new "Flip Phone" label every 100ms ...
      flipLifeMs: 0,        // MODIFIED (v8): 0 = labels stay (was 1000ms)
      flipMax: 15,          // NEW (v8): stop after 15 labels
      flipLabel: 'Flip Phone'
    }),
    ///////////////////////// END search + book (NEW v7) /////////////////////////

    // Opening a project (Figma prototype: thumbnail scales up to fill the screen)
    open: ({   // MODIFIED (v9): not frozen — apply() refreshes it from css/global.css
      ///////////////////////// START open timing (MODIFIED version 2) /////////////////////////
      // Annotation (Work 143:301659): "reference https://uff.cfda.com/ grid > index ... seamless
      // and smooth" -> longer, expo-like curve; the other cards fade while the card grows
      durationMs: 900,    // MODIFIED (version 2): was 650
      easing: 'cubic-bezier(0.7, 0, 0.2, 1)', // MODIFIED (version 2): slow start, long soft landing
      fadeOthers: true,   // NEW (version 2): the rest of the board fades out under the opening card
      ///////////////////////// END open timing (MODIFIED version 2) /////////////////////////
      radiusPx: 25,       // card corner radius the animation starts from
      fallback: 'fade'    // card no longer on screen when closing -> fade the page out
    }),
    ///////////////////////// END mobile + open (NEW v6) /////////////////////////

    ///////////////////////// START card + drawer + file (NEW v4) /////////////////////////
    ///////////////////////// START card (MODIFIED v5) /////////////////////////
    // Card overlays (Figma Component 10 320:61104 hover / 320:61105 default)
    card: ({   // MODIFIED (v9): not frozen — apply() refreshes it from css/global.css
      showBadge: false,   // "Case Study" / "Gallery" pill (v1-v3)
      showTags: true,     // MODIFIED (v5): hover reveals tags again (v4: false)
      tagLimit: 3,        // NEW (v5): only the first 3 tags appear on hover
      logoSize: 220,      // client logo box (px) on Clients cards
      ///////////////////////// START always-on title (NEW version 2) /////////////////////////
      scale: 0.5,            // NEW (version 2.6, Figma 295:381899): cards show at 50% of their Figma size
                             //   (750x1250 -> 375x625) — the same size as a stack thumbnail, so a
                             //   card no longer shrinks when it moves into a Clients / Books stack
      ///////////////////////// START card states (MODIFIED version 2.10) /////////////////////////
      alwaysShowTitle: true, // MODIFIED (version 2.10, Figma 352:72127): title always shows (version 2.12: the 3 tags
                             //   are built here too but stay hidden until hover — card.css "hover tags");
                             //   default = light client pill, hover = dark client pill (was false in 2.4-2.9)
      ///////////////////////// END card states (MODIFIED version 2.10) /////////////////////////
      tagLimitAlways: 3,     // NEW (version 2): tags shown on the card when always on
      ///////////////////////// START image-only cards (NEW version 2.25) /////////////////////////
      showTitle: false,      // NEW (version 2.25, Figma notion>cards 448:336033): Work cards show ONLY the picture by default;
                             //   MODIFIED (version 2.26, Figma "hovered"): on hover the light client pill + subtitle (top-left)
                             //   AND the 3 tags (bottom-left) fade in. true = the pill + subtitle always show.
      ///////////////////////// END image-only cards (NEW version 2.25) /////////////////////////
      pillSearch: true       // NEW (version 2): the client pill opens a search for that client
      ///////////////////////// END always-on title (NEW version 2) /////////////////////////
    }),

    ///////////////////////// START cursor tip (NEW version 2.27) /////////////////////////
    // Figma 322:47174 "this is the subtext that follows the cursor" (components/rwsCursorTip.js)
    cursorTip: Object.freeze({
      enabled: true,
      offsetX: 0,          // label left = pointer x + this (px)
      offsetY: 43          // label top = pointer y + this (Figma: 28px cursor + 15px)
    }),
    ///////////////////////// END cursor tip (NEW version 2.27) /////////////////////////
    ///////////////////////// START work order + wRoader (NEW version 2.39) /////////////////////////
    // Work page: cards with a Notion "Order" number first, the rest shuffled on every visit
    work: Object.freeze({
      shuffle: true
    }),
    // wRoader (components/wRoader.js, Figma 560:360322): every card first shows a solid colour
    // picked by its shape, loads its picture / video only when it is on screen or one tile away,
    // then fades the media in (250ms, staggered like the rest of the site)
    wRoader: Object.freeze({
      enabled: true,
      preloadTiles: 1,        // how many card-sizes outside the window start loading early
      concurrency: 6,         // NEW (version 2.41): downloads at once for what is on / near the screen
      backgroundConcurrency: 3,   // NEW (version 2.41): downloads at once for the rest (this page, then other pages)
      backgroundDelayMs: 1200,    // NEW (version 2.41): the background starts after the first screen
      tilePx: 625,            // one tile = the biggest card side (Figma 625px) x the board scale
      fadeMs: 250,            // media fade-in
      staggerMs: 60,          // delay between media that finish together (same as motion.staggerStepMs)
      staggerMaxMs: 400,      // cap for one batch
      // placeholder colours by shape (width / height), Figma 560:360322
      colors: Object.freeze({
        landscape: '#ffccaa',   // 3x2 (540 x 405)
        portrait: '#e59494',    // 2x3 (405 x 540)
        square: '#bbffc8',      // 1x1 (450 x 450)
        wide: '#fee379',        // 5x3 (625 x 375)
        tall: '#78a7ff'         // 3x5 (375 x 625)
      })
    }),
    ///////////////////////// END work order + wRoader (NEW version 2.39) /////////////////////////
    ///////////////////////// START hero carousel (NEW version 2.28) /////////////////////////
    // Figma 495:93892: the Details picture steps through the brand's cards (rwsModal.js)
    hero: Object.freeze({
      carousel: true,              // false = the hero is a still picture again
      previousLabel: 'Previous',   // cursor label on the left half of the window
      nextLabel: 'Next',           // cursor label on the right half
      peekScale: 0.25,             // bottom-right thumbnail = 25% of the card size
      captionFrom: 'subtitle'      // hero label bottom-left: 'subtitle' (card subtext) | 'caption' (Notion Description)
    }),
    ///////////////////////// END hero carousel (NEW version 2.28) /////////////////////////
    ///////////////////////// START stack + morph (NEW version 2) /////////////////////////
    // Stacks (Figma Clients 295:45005 / Books 295:369339 / Info 295:59832):
    // a 625px box holding work thumbnails at 50% (no title), layered with small offsets;
    // a title pill sits 65px under the box. Grid: 875px apart across, 1050px down.
    stack: ({
      size: 625,          // stack box (px)
      thumbScale: 0.5,    // thumbnails = 50% of the work card
      maxThumbs: 12,      // MODIFIED (version 2.2): most thumbnails drawn in one stack (was 8)
      titleGap: 65,       // box bottom -> title pill top (Figma y 690)
      titleHeight: 60,    // title pill row
      gapX: 250,          // 625 + 250 = 875 between stacks (Figma x 0 / 875 / 1750 / 2625)
      gapY: 300,          // 750 + 300 = 1050 between rows
      carouselGapX: 150,  // NEW (version 2.15, Figma Info 295:59832): tighter gap between stacks in the Info year carousels (625 + 150 = 775)
      minGapPx: 50,       // NEW (version 2.11): Agency / Brands grid — smallest side margin / gap on screen (px)
                          //   before a column drops (rwsCanvas.js "intrinsic stack grid")
      // layered offsets (px from the centre) for thumbnail n — deterministic, so the
      // same work always lands in the same spot
      offsets: Object.freeze([[0, 0], [-70, -55], [70, 50], [-95, 60], [90, -65], [25, 95], [-45, -95], [105, 15]]),
      rotate: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0]), // MODIFIED (version 2.2): no rotation (Figma stacks are straight)
      hover: false,       // NEW (version 2.2): no hover motion on stacks
      booksStack: false   // NEW (version 2.2): books are their own thumbnail (works not stacked under them)
    }),
    // Page change morph: elements sharing data-ref fly from the old spot to the new one
    morph: ({
      enabled: true,
      durationMs: 900,    // same feel as the open transition
      easing: 'cubic-bezier(0.7, 0, 0.2, 1)',
      fadeMs: 300         // cards with no new home fade out / new ones fade in
    }),
    // Info page (Figma 295:59832): heading + bio, year sections, logo sections
    info: Object.freeze({
      bioMaxWidth: 1800,  // px on the board for the bio paragraph
      logoSections: false // NEW (version 2.26): the Creation / Brand / Agency logo sections under the years (off — Figma 349:105765)
    }),
    ///////////////////////// END stack + morph (NEW version 2) /////////////////////////
    ///////////////////////// END card (MODIFIED v5) /////////////////////////

    ///////////////////////// START text + nav (NEW v5) /////////////////////////
    // UI text: a fixed on-screen size, independent of the stage scale.
    text: ({   // MODIFIED (v9): not frozen — apply() refreshes it from css/global.css
      ///////////////////////// START small font (MODIFIED version 2.9) /////////////////////////
      sizePx: 10,         // MODIFIED (version 2.9): 12 -> 10 — chips, table cells, body copy (css --paragraph-font-size wins)
      labelPx: 10,        // MODIFIED (version 2.9): 14 -> 10 — tabs, client pills, subtitles, status pill (css --label-font-size wins)
      ///////////////////////// END small font (MODIFIED version 2.9) /////////////////////////
      linePx: 15,         // line height for that text
      scaleWithLayout: false // true = old behaviour (text shrinks / grows with the window)
    }),

    // Bottom nav behaviour
    nav: Object.freeze({
      fadeOnScroll: false,         // v2-v4: chips faded out while the board moved
      hideUnavailableChips: false, // v2-v4: chips with no matching project left the bar
      // NEW (version 2.72, Figma Nav 678:101241): the name shown on a tag when it differs from the data name
      chipLabels: Object.freeze({ 'Product Design': 'Product', 'Systems': 'System' }),
      collapsedChips: 3,           // NEW (version 2.69, Figma Nav 678:101241): desktop shows the first 3 tags + "+"; "+" shows all, "−" folds them again (an active tag always shows)
      dimUnavailableChips: true,   // chips with no matching project stay, at lower opacity
      ///////////////////////// START page chips (NEW version 2.58, Figma Nav03 295:36673) /////////////////////////
      // The tags each page shows, in this order (labels, any letter case). A label the data does not
      // have yet still shows (dimmed). null / missing = every tag from the data (Info years are built).
      pageChips: Object.freeze({
        // MODIFIED (version 2.69, Figma Nav 678:101241): new order — the first `collapsedChips` show, "+" shows the rest
        works: Object.freeze(['Visual', 'Product Design', 'Systems', 'Ecommerce', '3D', 'UX', 'Pitch', 'Marketing', 'Motion', 'AI']),
        clients: Object.freeze(['Agency', 'Startup', 'Tech', 'Health', 'Auto', 'Services', 'Beauty', 'Social', 'Telecom', 'Finance']),
        books: Object.freeze(['Case Study', 'Process', 'Pitch', 'Business', 'Idea']),
        info: null
      })
      ///////////////////////// END page chips (NEW version 2.58) /////////////////////////
    }),
    ///////////////////////// END text + nav (NEW v5) /////////////////////////

    // Project details drawer (Figma 503:29281 collapsed, 503:29383 open)
    drawer: ({   // MODIFIED (v9): not frozen — apply() refreshes it from css/global.css
      barHeight: 100,     // MODIFIED (v6): 100px white bar (Figma 675:73136); was 125
      durationMs: 500,    // slide up / down
      easing: 'cubic-bezier(0.42, 0, 0.58, 1)'
    }),

    // Figma preview page ("Explore File")
    file: Object.freeze({
      embedBase: 'https://www.figma.com/embed?embed_host=reiwatanabe&url=', // + encoded file / proto url
      newTab: true,            // NEW (version 2.15): the Explore card opens #/file/<id> in a new full-screen tab
      exploreTitle: 'Preview',      // MODIFIED (version 2.38, Figma 542:71685): "Preview" (was 'Explore File', version 2.27)
      ///////////////////////// START preview states (NEW version 2.38) /////////////////////////
      // Figma 542:71685: default -> hover (module shadow) -> press (card goes dark #2c2c2c while the
      // Figma file loads) -> loaded (the file shows INSIDE the card, no shadows). No button under it.
      previewMode: true,
      previewButton: false,
      pillIcon: 'assets/icons/figma-logo.svg',   // NEW (version 2.58): file pill icon (Figma logo, 542:71685)
      cursorTip: 'Preview Figma',               // NEW (version 2.58): label that follows the cursor over the card ('' = off)
      ///////////////////////// END preview states (NEW version 2.38) /////////////////////////
      inline: true,            // NEW (version 2.26, Figma 495:75961 press): the Explore module opens the file IN PLACE
                               //   (grows to full width, Figma viewer inside); false = newTab behaviour above
      ///////////////////////// START design embed (NEW version 2.16) /////////////////////////
      // The same file viewer figma.com uses for Community file previews: "Page:" picker, zoom -/+,
      // full screen, mouse scroll / pan. Any Figma link (design, file, proto, board) is opened
      // as embed.figma.com/design/<file key>?<these params>
      designEmbed: 'https://embed.figma.com/design/',
      designParams: Object.freeze({
        'embed-host': 'reiwatanabe',
        'page-selector': 'false',    // MODIFIED (version 2.33): no page switcher — each Figma link opens ONE page of wrei_figma (was 'true')
        'viewport-controls': 'true', // zoom - / + and mouse scroll / pan
        'footer': 'false',           // no Figma footer bar
        'theme': 'dark'              // dark controls, as in the Community preview
      }),
      ///////////////////////// END design embed (NEW version 2.16) /////////////////////////
      ///////////////////////// START cover frame (NEW version 2.60) /////////////////////////
      // The Preview opens the Figma link's page AT its frame named "Cover" (data/figma-covers.json,
      // written by the wRei Sync plugin) and shows it STRAIGHT AWAY: the live Figma frame fills the
      // card (card shape = the Cover's shape) and its links jump to the other sections of the file.
      coversUrl: 'data/figma-covers.json',
      pagesUrl: '/api/figma-pages',
      logosUrl: 'data/logos.json',   // NEW (version 2.72): Figma logo set (public/assets/logos) — used for every brand logo   // NEW (version 2.66): live page list of a project's Figma file (api/figma-pages.js); '' = off
      coverName: 'Cover',
      coverAtDefault: true,     // false = the v2.38 press-to-open card
      coverLoadMargin: '300px', // start loading the Figma frame this far before the Preview scrolls into view
      // NEW (version 2.62): a page marked "mode": "proto" in data/figma-covers.json opens as a Figma
      // PROTOTYPE starting at its Cover — the Cover's "On click -> Navigate to" links work right there
      protoEmbed: 'https://embed.figma.com/proto/',
      // NEW (version 2.63): zoom bar on a prototype Preview (rwsModal.js) — the zoom steps, 1 = fitted
      previewZoom: Object.freeze({ steps: Object.freeze([1, 1.5, 2, 3, 4]) }),
      protoParams: Object.freeze({
        'embed-host': 'reiwatanabe',
        'hide-ui': '1',            // no Figma bars around the frame
        'footer': 'false',         // NEW (version 2.62b): no "wrei_files · Edited …" bar
        'viewport-controls': 'false', // NEW (version 2.62b): no back / next / restart buttons
        'hotspot-hints': 'false',  // NEW (version 2.62b): no blue flash when clicking outside a link
        'device-frame': 'false',
        'scaling': 'contain',      // the whole frame fits the card
        'content-scaling': 'fixed',
        'theme': 'dark'
      }),
      ///////////////////////// END cover frame (NEW version 2.60) /////////////////////////
      blockContextMenu: true,  // no right-click on the preview page
      blockShortcuts: ['s', 'p', 'c', 'u'] // Cmd/Ctrl + these are blocked on the preview page
    }),
    ///////////////////////// END card + drawer + file (NEW v4) /////////////////////////

    // ---------------------------------------------------------------
    // Motion: stagger ON = left -> right, stagger OFF = right -> left.
    // Each element moves 50% of its own height and fades 0% <-> 100%.
    // ---------------------------------------------------------------
    motion: ({   // MODIFIED (v9): not frozen — apply() refreshes it from css/global.css
      durationMs: 300,            // one element's transition (inside the 200-400ms range)
      staggerStepMs: 60,          // delay between consecutive elements
      staggerMaxSpreadMs: 400,    // cap: whole sequence starts within this window
      offsetPercent: 50,          // translateY distance, % of the element's height
      easing: 'cubic-bezier(0.42, 0, 0.58, 1)', // ease-in-out
      scrollFadeMs: 200,          // tags row fade while the user scrolls
      scrollIdleMs: 500,          // tags come back after this long without scrolling
      panEase: 0.16,              // board easing factor per frame (0-1)
      dragThreshold: 6,           // px before a press becomes a drag
      throwFactor: 10,            // glide after releasing a drag
      modalMs: 600                // UNUSED since v6 (open.durationMs drives the scale-up)
    }),

    // ---------------------------------------------------------------
    // Colour tokens (names mirror the Figma variables)
    // ---------------------------------------------------------------
    colors: Object.freeze({
      // MOVED (v9): every colour token now lives in css/global.css (--color-*; old --rws-* names are aliases there)
    }),

    // Text colour on each accent (white on red / ink, dark on yellow)
    accentInk: Object.freeze({                // NEW (v4) — UNUSED since v9: CSS uses --rws-accent-ink (global.css)
      works: '#151615',
      clients: '#151615',
      books: '#151615',
      info: '#151615'                         // NEW (version 2)
    }),

    // ---------------------------------------------------------------
    // Type + shapes
    // ---------------------------------------------------------------
    type: Object.freeze({
      // MOVED (v9): fonts, type styles, radii and shadows now live in css/global.css (--header-*, --title-*, --paragraph-*, --radius-*, --shadow*)
    }),

    // ---------------------------------------------------------------
    // Data + DOM
    // ---------------------------------------------------------------
    data: Object.freeze({
      url: '/api/projects',
      fallbackUrl: 'data/projects.json',
      ///////////////////////// START never blank (NEW version 2.40) /////////////////////////
      // The live Notion read can take 30-60s when the CDN copy is cold (after a deploy, or nobody
      // visited for ~an hour). The page never waits for it: after waitMs it shows the last copy
      // this browser saw (savedKey), else the built-in projects.json, and swaps to the live data
      // (one quiet reload) as soon as it arrives — only if the visitor has not touched the page yet.
      waitMs: 2500,
      savedKey: 'wrei:data',
      swapWhenReady: true
      ///////////////////////// END never blank (NEW version 2.40) /////////////////////////
    }),

    dom: Object.freeze({
      stage: 'rws-stage',
      viewport: 'rws-viewport',
      board: 'rws-board',
      nav: 'rws-nav-bottom',
      booked: 'rws-booked',
      modal: 'rws-modal',
      modalScroll: 'rws-modal-scroll',
      modalClose: 'rws-modal-close',
      modalBrand: 'rws-modal-brand',       // UNUSED since v4 (drawer shows the title)
      modalSubtitle: 'rws-modal-subtitle', // UNUSED since v4
      modalTags: 'rws-modal-tags',         // UNUSED since v4
      drawer: 'rws-drawer',                // NEW (v4)
      file: 'rws-file',                    // NEW (v4)
      modalWindow: 'rws-modal-window'      // NEW (v6): element scaled by the open transition
    })
  }),

  // -----------------------------------------------------------------
  // apply(): pushes colours, type, sizes and motion timing into CSS
  // custom properties so stylesheets and scripts share one source.
  // -----------------------------------------------------------------
  apply() {
    const FILE = 'global.js';
    const root = document.documentElement;
    const values = RwsGlobal.values;

    ///////////////////////// START read tokens (MODIFIED v9) /////////////////////////
    // v1-v8 wrote colours, type and sizes INTO :root from here. Since v9 css/global.css owns
    // every style token, so apply() READS the ones scripts need (motion timing, layout sizes)
    // and copies them into RwsGlobal.values — one source for CSS and JS.
    const styles = getComputedStyle(root);
    const read = (name) => styles.getPropertyValue(name).trim();
    const toNumber = (name, fallback) => {
      const raw = read(name);
      if (!raw) return fallback;
      const number = parseFloat(raw);
      if (Number.isNaN(number)) return fallback;
      return raw.endsWith('s') && !raw.endsWith('ms') ? number * 1000 : number;   // "0.3s" -> 300
    };
    const toText = (name, fallback) => read(name) || fallback;
    const sync = [
      // [group, key, css token, kind]
      ['motion', 'durationMs', '--motion-duration', 'n'],
      ['motion', 'staggerStepMs', '--motion-stagger', 'n'],
      ['motion', 'staggerMaxSpreadMs', '--motion-stagger-max', 'n'],
      ['motion', 'offsetPercent', '--motion-offset', 'n'],
      ['motion', 'easing', '--motion-easing', 't'],
      ['motion', 'scrollFadeMs', '--motion-scroll-fade', 'n'],
      ['motion', 'scrollIdleMs', '--motion-scroll-idle', 'n'],
      ['open', 'durationMs', '--motion-open', 'n'],
      ['open', 'easing', '--motion-open-easing', 't'],
      ['morph', 'durationMs', '--motion-morph', 'n'],          // NEW (version 2)
      ['morph', 'easing', '--motion-morph-easing', 't'],       // NEW (version 2)
      ['stack', 'size', '--size-stack', 'n'],                  // NEW (version 2)
      ['stack', 'titleGap', '--size-stack-title-gap', 'n'],    // NEW (version 2)
      ['stack', 'titleHeight', '--size-stack-title', 'n'],     // NEW (version 2)
      ['open', 'radiusPx', '--radius-card', 'n'],
      ['drawer', 'durationMs', '--motion-drawer', 'n'],
      ['drawer', 'easing', '--motion-drawer-easing', 't'],
      ['drawer', 'barHeight', '--size-drawer-bar', 'n'],
      ['layout', 'navHeight', '--size-nav', 'n'],
      ['layout', 'contentTop', '--content-top', 'n'],
      ['layout', 'navGap', '--spacer01', 'n'],
      ['layout', 'chipGap', '--spacer-hair', 'n'],
      ['layout', 'tabGap', '--spacer-hair', 'n'],
      ['board', 'padding', '--board-padding', 'n'],          // MODIFIED (version 2.69, Figma 678:119829): 5px (was --spacer05 25)
      ['board', 'gapX', '--board-gap-x', 'n'],               // MODIFIED (version 2.69): 5px (was --spacer05)
      ['board', 'gapY', '--board-gap-y', 'n'],               // MODIFIED (version 2.69): 50px (was --spacer05)
      ['board', 'headingHeight', '--size-heading', 'n'],
      ['board', 'sectionGap', '--spacer12', 'n'],
      ['mobile', 'gutter', '--mobile-gutter', 'n'],           // MODIFIED (version 2.25): 15px (was --spacer05 25px)
      ['mobile', 'gapX', '--mobile-gap-x', 'n'],              // MODIFIED (version 2.25): 15px (was --spacer05)
      ['mobile', 'gapY', '--mobile-gap-y', 'n'],              // MODIFIED (version 2.25): 90px (was --spacer05)
      ['mobile', 'contentTop', '--content-top-mobile', 'n'],
      ['mobile', 'headingHeight', '--size-heading-mobile', 'n'],   // MODIFIED (version 2.25): 104px (was --size-heading)
      ['mobile', 'boardWidth', '--mobile-board-width', 'n'],  // NEW (version 2.25): 2485px wrap width (Figma Projects/Variant2)
      ['mobile', 'navHeight', '--size-nav', 'n'],
      ['book', 'flipEveryMs', '--motion-flip-every', 'n'],
      ['text', 'sizePx', '--paragraph-font-size', 'n'],
      ['text', 'labelPx', '--label-font-size', 'n'],
      ['text', 'linePx', '--paragraph-line-height', 'n'],
      ['card', 'logoSize', '--size-logo', 'n']
    ];
    const missing = [];
    sync.forEach(([group, key, token, kind]) => {
      const before = values[group][key];
      const next = kind === 'n' ? toNumber(token, before) : toText(token, before);
      if (!read(token)) missing.push(token);
      values[group][key] = next;
    });
    ///////////////////////// END read tokens (MODIFIED v9) /////////////////////////

    // Runtime values (rwsApp.js / rwsNav.js update these)
    root.style.setProperty('--rws-scale', '1');

    RwsLog.log(FILE, 'Tokens read from css/global.css', {
      synced: sync.length,
      missing: missing,               // should be [] — a name here is not defined in global.css
      motion: values.motion,
      open: values.open,
      drawer: values.drawer,
      layout: values.layout,
      board: { padding: values.board.padding, headingHeight: values.board.headingHeight },
      stack: values.stack,            // NEW (version 2)
      morph: values.morph,            // NEW (version 2)
      text: values.text
    });
  }
};

window.RwsGlobal = RwsGlobal;
///////////////////////// END public/js/global.js (MODIFIED) /////////////////////////
