///////////////////////// START public/js/components/rwsCard.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.27): data-tip (subtitle) on Work cards, books and stack thumbnails for the cursor label
// MODIFIED (version 2.25):
//   - Work cards are only the picture (rws-card--image-only, G.card.showTitle false); tags on hover
//   - NEW book shelf (G.book.shelf): book.steps pictures, the pointer flips through them
//     (Figma 295:369340); the title pill sits centred under the book
// MODIFIED (version 2.15): NEW kind 'brand' (Brands page logo cell, stack revealed on hover)
// MODIFIED (version 2.11): every stack's thumbnails are centred (as a group) in the stack box
// MODIFIED (version 2.10):
//   - Card states (Figma 352:72127): title + 3 tags always show; tags sit at the BOTTOM-left
//     (rws-card__tags--bottom); default = light client pill, hover = dark client pill (card.css)
//   - Stacks: hovering a thumbnail brings it to the top, and it stays on top after the
//     pointer leaves (the stack keeps the new order)
//   - Books: the top card is the book's Figma file thumbnail (assets/figma-thumbs/<key>.png,
//     G.figmaThumb) — the same picture as the Details "Explore" card; falls back to the sheet
// MODIFIED (version 2.47): card videos (picture on top) no longer download at once: the sized copy
//   (thumbnail size for this screen) starts when the card is near the screen, or on hover
// MODIFIED (version 2.42): book pages use the full sized copy (wRoader.pick)
// MODIFIED (version 2.39): card / stack pictures and thumbnail videos load through wRoader (wLoad)
// MODIFIED (version 2.7): GIFs (in the picture or video slot) autoplay as images
// MODIFIED (version 2.5): cards with a video autoplay while visible (G.video.autoplay)
// MODIFIED (version 2.2): stack thumbnails use the Figma x / y (project.stackLayout), no rotation;
//   books no longer draw works under the cover (G.stack.booksStack)
// MODIFIED (version 2, Figma v05 295:381899):
//   - Work cards always show the dark client pill, subtitle + arrow and tags
//     (G.card.alwaysShowTitle); the client pill opens a search for that client (data-search)
//   - card.dataset.ref = project id (the page-change morph matches cards and thumbnails by it)
//   - NEW kind 'stack' (Clients agencies, Info years): a 625px box of work thumbnails at 50%,
//     no titles, layered with offsets (G.stack); the title pill sits under the box
//   - Books: project.stackItems (works tied to the book) are stacked UNDER the cover
// MODIFIED (v8, Figma 647:16729 hover): hover = dark client pill + subtitle + new up-right arrow
//   glyph (thin, square corner) + white tag pills on the right (card.css)
// MODIFIED (v7): hover tags are search links; book cards let the fanned deck overflow the
//   card and sit above their neighbours while hovered (card.css)
// MODIFIED (v6, Figma 647:16729):
//   - NEW book deck (kind 'book' + project.sheets): three 750px sheets stacked in the centre
//     of a #f1f1f1 840px card; hover fans them out (Figma 653:19295 default / 653:19297 hover)
//   - Client pill shows the real client logo (public/assets/clients/*.svg exported from
//     the Figma logo_set 75:55995) — logos now ship with the site
//   - card.dataset.layout added (used by the mobile CSS)
// MODIFIED (v5, Figma Component 10 — 320:61105 default / 320:61104 hover):
//   - Default title: client pill (20px logo + name) + subtitle as plain text
//   - Hover title: one white pill, divider before the subtitle, up-right arrow after it
//   - Hover reveals the first 3 tags (card.tagLimit) at the right, staggered in with
//     rwsMotion.js (on = left -> right, off = right -> left)
//   - Default state = thumbnail; hover plays the video (unchanged from v3)
// MODIFIED (v4, Figma 503:29274 + Clients 503:29075):
//   - Title pill always sits top-left (5px inset, #fafafa, 20px radius); no card shadow
//   - "Case Study" pill and hover tags only render when RwsGlobal.values.card.showBadge / showTags
//   - NEW kind 'client': centered logo on a #fafafa card (Clients page); no hover video
//   - Subtitle omitted when empty
// MOVED (v2): public/js/rwsCard.js -> public/js/components/rwsCard.js
// MODIFIED (v3, Figma "Landing" 307:23058):
//   - Details (title pill + tags) now overlay the image, top or bottom (see detailsPosition)
//   - Title is one pill: bold brand + regular subtitle
//   - NEW hover video: default state = video thumbnail (first frame, or the image if one
//     exists); hovering plays the video; leaving pauses and returns to the thumbnail
// Purpose : Builds one project card (<article>) from a projects.json entry.
//           Layout variants (v4): tall 716x1074 | hero 1100x660 | square 840x840 | wide 1050x700
// Usage   : const cardEl = RwsCard.create(project);

// RwsCard -> modular object with ONE function: create(project)
const RwsCard = {
  create(project) {
    const FILE = 'components/rwsCard.js';
    // NEW (version 2.39): wLoad() hands a picture / video to wRoader (components/wRoader.js) so it
    // loads only when near the screen and fades in; without wRoader the src is set straight away
    const wLoad = (el, src) => (window.wRoader ? wRoader.init().add(el, src) : (el.src = src));
    const G = RwsGlobal.values;
    RwsLog.log(FILE, `Creating card "${project.id}"`, { layout: project.layout, video: Boolean(project.video && project.video.src) });

    ///////////////////////// START details position (MODIFIED v4) /////////////////////////
    // v4: the title pill is always at the top-left. A project can still override
    // with "detailsPosition": "bottom".
    const detailsPosition = project.detailsPosition || 'top';
    const kind = project.kind || 'project';
    ///////////////////////// END details position (MODIFIED v4) /////////////////////////

    // ---------------------------------------------------------------
    // Card wrapper: absolutely positioned by modules/rwsCanvas.js
    // ---------------------------------------------------------------
    const card = document.createElement('article');
    card.className = `rws-card rws-card--${project.layout} rws-card--details-${detailsPosition} rws-card--kind-${kind}`;
    card.dataset.id = project.id;
    card.dataset.kind = kind;                       // NEW (v4)
    card.dataset.layout = project.layout || '';     // NEW (v6)
    // Client logo cards are not clickable; projects + books open the project page
    if (kind !== 'client') {
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `${project.brand}${project.subtitle ? `, ${project.subtitle}` : ''}. Open project`);
    } else {
      card.setAttribute('aria-label', project.brand);
    }
    card.style.left = `${project.x}px`;   // Figma reference; rwsCanvas.js re-lays out
    card.style.top = `${project.y}px`;
    card.style.width = `${project.width}px`;

    // ---------------------------------------------------------------
    // Media block (rounded, clips everything inside it)
    // ---------------------------------------------------------------
    const media = document.createElement('div');
    media.className = 'rws-card__media';
    media.style.height = `${project.mediaHeight}px`;

    ///////////////////////// START client logo (NEW v4) /////////////////////////
    // Clients page: one logo centred on a light card (export logos from Figma, see projects.json)
    if (kind === 'client' && project.logo) {
      const logo = document.createElement('img');
      logo.className = 'rws-card__logo';
      logo.src = project.logo;
      logo.alt = `${project.brand} logo`;
      logo.draggable = false;
      logo.decoding = 'async';
      logo.loading = 'lazy';
      logo.addEventListener('error', () => {
        logo.remove();
        RwsLog.log(FILE, `Logo missing for "${project.brand}" — export it from Figma to public/${project.logo}`);
      });
      media.appendChild(logo);
    }
    ///////////////////////// END client logo (NEW v4) /////////////////////////

    ///////////////////////// START book deck (NEW v6) /////////////////////////
    // Each sheet: { src, color?, x, y, rotate, hx, hy, hrotate, shadow? } — x / y are px
    // offsets from the card centre (Figma), h* are the hover positions.
    ///////////////////////// START book shelf (NEW version 2.25) /////////////////////////
    // Figma Books 295:369340 + ATT/Book/Pages 485:65025: the book is a stack of step pictures
    // (book.steps: Step=01 closed cover, Step=02..12 open spreads, Step=13 back cover, 1840 x 860).
    // Moving the pointer across the book shows the step under it (Figma "Interaction": hover
    // strips left -> right); leaving shows the cover again. Phones: dragging a finger across does
    // the same. A book without steps shows a closed book whose cover is its Figma thumbnail.
    const shelfOn = kind === 'book' && Boolean(G.book && G.book.shelf && G.book.shelf.on);
    if (shelfOn) {
      card.classList.add('rws-card--shelf');
      const bookEl = document.createElement('div');
      bookEl.className = 'rws-book';
      const stage = document.createElement('div');
      stage.className = 'rws-book__stage';
      bookEl.appendChild(stage);
      const steps = (Array.isArray(project.steps) ? project.steps : [])
        .map((step) => (typeof step === 'string' ? { src: step } : step))
        .filter((step) => step && step.src);
      const stepEls = [];
      let current = 0;
      let loadedAll = false;
      // showStep(): one step visible at a time (no flicker: the others stay loaded underneath)
      const showStep = (index) => {
        if (!stepEls.length || index === current) return;
        stepEls[current].classList.remove('is-current');
        if (stepEls[current].tagName === 'VIDEO') stepEls[current].pause();   // NEW (version 2.37)
        stepEls[index].classList.add('is-current');
        if (stepEls[index].tagName === 'VIDEO') { const playing = stepEls[index].play(); if (playing && playing.catch) playing.catch(() => {}); }   // NEW (version 2.37)
        current = index;
        bookEl.dataset.step = String(index + 1);
      };
      // loadAll(): the cover loads with the page, the other steps on the first hover / touch
      const loadAll = () => {
        if (loadedAll) return;
        loadedAll = true;
        stepEls.forEach((stepImg) => { if (!stepImg.src && stepImg.dataset.src) stepImg.src = stepImg.dataset.src; });
        RwsLog.log(FILE, `Book steps loading for "${project.id}"`, { steps: stepEls.length });
      };
      if (steps.length) {
        steps.forEach((step, index) => {
          ///////////////////////// START video page (NEW version 2.37) /////////////////////////
          // a page from Notion's Media column can be a video ({ src, video: true }): it plays muted
          // and looped while it is the shown page (src / dataset.src work the same as for pictures)
          const isVideoStep = Boolean(step.video) || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(String(step.src));
          const stepImg = document.createElement(isVideoStep ? 'video' : 'img');
          if (isVideoStep) {
            stepImg.muted = true;
            stepImg.loop = true;
            stepImg.playsInline = true;
            stepImg.preload = 'none';
            stepImg.setAttribute('aria-hidden', 'true');
          }
          ///////////////////////// END video page (NEW version 2.37) /////////////////////////
          stepImg.className = 'rws-book__step';
          stepImg.alt = index === 0 ? `${project.brand}${project.subtitle ? ` — ${project.subtitle}` : ''}` : '';
          stepImg.draggable = false;
          stepImg.decoding = 'async';
          if (index === 0) {
            stepImg.src = window.wRoader ? wRoader.init().pick(step.src, 'full') : step.src;   // MODIFIED (version 2.42): sized copy
            stepImg.classList.add('is-current');
          } else {
            stepImg.dataset.src = window.wRoader ? wRoader.init().pick(step.src, 'full') : step.src;   // MODIFIED (version 2.42): sized copy
          }
          stepImg.addEventListener('error', () => {
            stepImg.classList.add('is-missing');
            RwsLog.log(FILE, `Book step ${index + 1} missing for "${project.id}" — run: npm run notion:books`, step.src);
          });
          stage.appendChild(stepImg);
          stepEls.push(stepImg);
        });
        bookEl.dataset.step = '1';
        // pickStep(): pointer x across the stage -> step (equal strips, like the Figma hover strips)
        const pickStep = (clientX) => {
          const rect = stage.getBoundingClientRect();
          if (!rect.width) return;
          const ratio = Math.min(0.9999, Math.max(0, (clientX - rect.left) / rect.width));
          showStep(Math.floor(ratio * stepEls.length));
        };
        card.addEventListener('pointerenter', loadAll);
        card.addEventListener('pointermove', (event) => {
          if (event.pointerType === 'mouse' || event.pressure > 0 || event.buttons) pickStep(event.clientX);
        });
        card.addEventListener('pointerdown', (event) => { loadAll(); if (event.pointerType !== 'mouse') pickStep(event.clientX); });
        card.addEventListener('pointerleave', () => showStep(0));
        card.addEventListener('focus', loadAll);
        RwsLog.log(FILE, `Book shelf "${project.id}"`, { steps: stepEls.length });
      } else {
        // no steps yet -> closed book, cover = Figma thumbnail (or the top sheet picture)
        const cover = document.createElement('div');
        cover.className = 'rws-book__cover';
        const figmaUrl = (project.figma && project.figma.url) || project.prototype || '';
        const figmaKey = (String(figmaUrl).match(new RegExp(G.figmaThumb.keyPattern)) || [])[1] || '';
        const sheetsList = Array.isArray(project.sheets) ? project.sheets : [];
        const fallbackSrc = (sheetsList[sheetsList.length - 1] || {}).src || (project.thumbnail && project.thumbnail.src) || '';
        const coverSrc = figmaKey ? `${G.figmaThumb.dir}/${figmaKey}.png` : fallbackSrc;
        if (coverSrc) {
          const coverImg = document.createElement('img');
          coverImg.src = coverSrc;
          coverImg.alt = `${project.brand}${project.subtitle ? ` — ${project.subtitle}` : ''}`;
          coverImg.draggable = false;
          coverImg.decoding = 'async';
          coverImg.loading = 'lazy';
          coverImg.addEventListener('error', () => {
            if (fallbackSrc && coverImg.src.indexOf(fallbackSrc) === -1) {
              coverImg.addEventListener('error', () => coverImg.remove(), { once: true });
              coverImg.src = fallbackSrc;
            } else {
              coverImg.remove();
            }
            RwsLog.log(FILE, `Book cover missing for "${project.id}" — run: npm run assets -- --only=figma-thumbs`, coverSrc);
          }, { once: true });
          cover.appendChild(coverImg);
        }
        const spine = document.createElement('span');
        spine.className = 'rws-book__spine';
        cover.appendChild(spine);
        stage.appendChild(cover);
        RwsLog.log(FILE, `Book shelf "${project.id}" — no steps, closed cover`, coverSrc);
      }
      media.appendChild(bookEl);
    }
    ///////////////////////// END book shelf (NEW version 2.25) /////////////////////////
    if (kind === 'book' && Array.isArray(project.sheets) && project.sheets.length && !shelfOn) {   // MODIFIED (version 2.25): not on the book shelf
      const deck = document.createElement('div');
      deck.className = 'rws-card__deck';
      ///////////////////////// START figma top card (NEW version 2.10) /////////////////////////
      // Figma Books 295:369339: the top (last) sheet shows the Figma file thumbnail of the
      // book's link (book.figma.url or book.prototype)
      const figmaUrl = (project.figma && project.figma.url) || project.prototype || '';
      const figmaKey = (String(figmaUrl).match(new RegExp(G.figmaThumb.keyPattern)) || [])[1] || '';
      const figmaThumbSrc = figmaKey ? `${G.figmaThumb.dir}/${figmaKey}.png` : '';
      const topIndex = project.sheets.length - 1;
      ///////////////////////// END figma top card (NEW version 2.10) /////////////////////////
      project.sheets.forEach((sheet, index) => {
        const sheetEl = document.createElement('div');
        sheetEl.className = 'rws-card__sheet';
        if (sheet.shadow) sheetEl.classList.add('rws-card__sheet--shadow');
        sheetEl.style.setProperty('--rws-sheet-x', `${sheet.x || 0}px`);
        sheetEl.style.setProperty('--rws-sheet-y', `${sheet.y || 0}px`);
        sheetEl.style.setProperty('--rws-sheet-r', `${sheet.rotate || 0}deg`);
        sheetEl.style.setProperty('--rws-sheet-hx', `${typeof sheet.hx === 'number' ? sheet.hx : sheet.x || 0}px`);
        sheetEl.style.setProperty('--rws-sheet-hy', `${typeof sheet.hy === 'number' ? sheet.hy : sheet.y || 0}px`);
        sheetEl.style.setProperty('--rws-sheet-hr', `${typeof sheet.hrotate === 'number' ? sheet.hrotate : sheet.rotate || 0}deg`);
        sheetEl.style.zIndex = String(index + 1);
        ///////////////////////// START figma top card (NEW version 2.10) /////////////////////////
        const useFigmaThumb = index === topIndex && Boolean(figmaThumbSrc);
        if (useFigmaThumb) {
          sheetEl.classList.add('rws-card__sheet--figma');
          const thumbImg = document.createElement('img');
          thumbImg.src = figmaThumbSrc;
          thumbImg.alt = '';   // decorative (the card already names the book)
          thumbImg.draggable = false;
          thumbImg.decoding = 'async';
          thumbImg.addEventListener('load', () => RwsLog.log(FILE, `Book top card = Figma thumbnail for "${project.id}"`, figmaThumbSrc));
          thumbImg.addEventListener('error', () => {
            // not downloaded yet -> the normal sheet (npm run assets -- --only=figma-thumbs)
            sheetEl.classList.remove('rws-card__sheet--figma');
            if (sheet.src && thumbImg.src.indexOf(sheet.src) === -1) {
              thumbImg.addEventListener('error', () => thumbImg.remove(), { once: true });   // MODIFIED (version 2.13): sheet missing too -> no broken icon
              thumbImg.src = sheet.src;
            } else {
              thumbImg.remove();
            }
            RwsLog.log(FILE, `Figma thumbnail missing for "${project.id}" — run: npm run assets -- --only=figma-thumbs`, figmaThumbSrc);
          }, { once: true });
          sheetEl.appendChild(thumbImg);
        }
        ///////////////////////// END figma top card (NEW version 2.10) /////////////////////////
        if (sheet.src && !useFigmaThumb) {   // MODIFIED (version 2.10): the Figma thumbnail replaces the top sheet picture
          const sheetImg = document.createElement('img');
          sheetImg.src = sheet.src;
          sheetImg.alt = '';
          sheetImg.draggable = false;
          sheetImg.decoding = 'async';
          sheetImg.loading = 'lazy';
          sheetImg.addEventListener('error', () => {
            sheetImg.remove();
            RwsLog.log(FILE, `Book sheet missing for "${project.id}"`, sheet.src);
          });
          sheetEl.appendChild(sheetImg);
        }
        if (sheet.color) {
          // Figma lays a solid colour over the sheet image (blue / red / yellow decks)
          const tint = document.createElement('span');
          tint.className = 'rws-card__sheet-tint';
          tint.style.background = sheet.color;
          sheetEl.appendChild(tint);
        }
        deck.appendChild(sheetEl);
      });
      media.appendChild(deck);
      RwsLog.log(FILE, `Book deck built for "${project.id}"`, { sheets: project.sheets.length });
    }
    ///////////////////////// END book deck (NEW v6) /////////////////////////

    ///////////////////////// START stack (NEW version 2) /////////////////////////
    // buildStack(): thumbnails of project.stackItems at G.stack.thumbScale, layered from the
    // centre of a G.stack.size box. Each thumb carries data-ref = its work id so rwsCanvas.js
    // can fly the full-size card into it (and back out) when the page changes.
    const buildStack = (items, className) => {
      const stackEl = document.createElement('div');
      stackEl.className = `rws-stack ${className || ''}`.trim();
      const box = G.stack.size;
      const stackVideos = [];   // NEW (version 2.7): videos that play while the stack is visible
      let stackTop = items.length + 1;   // NEW (version 2.10): highest z-index in this stack (hover to top)
      items.slice(0, G.stack.maxThumbs).forEach((item, index) => {
        const thumbWidth = Math.round((item.width || box) * G.stack.thumbScale);
        const thumbHeight = Math.round((item.mediaHeight || box) * G.stack.thumbScale);
        // MODIFIED (version 2.2): Figma position when the stack lists one (project.stackLayout),
        // otherwise centred + the layered offset
        const placed = (project.stackLayout || {})[item.id];
        const offset = G.stack.offsets[index % G.stack.offsets.length];
        const left = placed ? placed.x : Math.max(0, Math.min(box - thumbWidth, (box - thumbWidth) / 2 + offset[0]));
        const top = placed ? placed.y : Math.max(0, Math.min(box - thumbHeight, (box - thumbHeight) / 2 + offset[1]));
        const thumbEl = document.createElement('div');
        thumbEl.className = 'rws-stack__thumb';
        thumbEl.dataset.ref = item.id;
        if (item.subtitle || item.brand) thumbEl.dataset.tip = item.subtitle || item.brand;   // NEW (version 2.27): cursor label (rwsCursorTip.js)
        thumbEl.style.left = `${left}px`;
        thumbEl.style.top = `${top}px`;
        thumbEl.style.width = `${thumbWidth}px`;
        thumbEl.style.height = `${thumbHeight}px`;
        thumbEl.style.zIndex = String(index + 1);
        thumbEl.style.setProperty('--rws-stack-r', `${G.stack.rotate[index % G.stack.rotate.length]}deg`);
        thumbEl.style.setProperty('--rws-reveal-delay', `${index * G.brandCell.revealStepMs}ms`);   // NEW (version 2.15): brand hover, bottom -> top
        const src = item.thumbnail && item.thumbnail.src;
        const videoSrc = item.video && item.video.src;
        ///////////////////////// START stack media (MODIFIED version 2.7) /////////////////////////
        // Clients / Info / Books stacks play like the Work cards: a GIF animates, a video plays
        // (muted, looping, its full length) while the stack is on screen; the picture is the poster
        const isGif = /\.gif(\?|#|$)/i.test(videoSrc || '');
        if (videoSrc && !isGif && G.video.autoplay) {
          const thumbVideo = document.createElement('video');
          thumbVideo.muted = true;
          thumbVideo.loop = true;
          thumbVideo.playsInline = true;
          thumbVideo.preload = 'metadata';
          thumbVideo.setAttribute('muted', '');
          thumbVideo.setAttribute('playsinline', '');
          thumbVideo.setAttribute('aria-hidden', 'true');
          if (src) thumbVideo.poster = src;
          wLoad(thumbVideo, videoSrc);   // MODIFIED (version 2.39): was thumbVideo.src = videoSrc
          thumbVideo.addEventListener('error', () => thumbVideo.remove());
          thumbEl.appendChild(thumbVideo);
          stackVideos.push(thumbVideo);
        } else if (src || isGif) {
          const thumbImg = document.createElement('img');
          wLoad(thumbImg, isGif ? videoSrc : src);   // MODIFIED (version 2.39): was thumbImg.src = …
          thumbImg.alt = '';
          thumbImg.draggable = false;
          thumbImg.decoding = 'async';
          thumbImg.loading = 'lazy';
          thumbImg.addEventListener('error', () => {
            thumbImg.remove();
            RwsLog.log(FILE, `Stack thumbnail missing for "${item.id}" in "${project.id}"`, thumbImg.src);
          });
          thumbEl.appendChild(thumbImg);
        }
        ///////////////////////// END stack media (MODIFIED version 2.7) /////////////////////////
        ///////////////////////// START hover to top (NEW version 2.10) /////////////////////////
        // The thumbnail under the pointer comes to the top and STAYS there when the pointer
        // leaves (no reset), so the stack keeps the order the visitor left it in
        thumbEl.addEventListener('mouseenter', () => {
          stackTop += 1;
          thumbEl.style.zIndex = String(stackTop);
          RwsLog.log(FILE, `Stack "${project.id}": "${item.id}" brought to the top`, { zIndex: stackTop });
        });
        ///////////////////////// END hover to top (NEW version 2.10) /////////////////////////
        stackEl.appendChild(thumbEl);
      });
      ///////////////////////// START centre the stack (NEW version 2.11) /////////////////////////
      // The thumbnails as a group are centred in the box (Figma x / y can lean to one side)
      const placedThumbs = Array.from(stackEl.children);
      if (placedThumbs.length) {
        const bounds = placedThumbs.reduce((all, el) => {
          const left = parseFloat(el.style.left) || 0;
          const top = parseFloat(el.style.top) || 0;
          return {
            left: Math.min(all.left, left), top: Math.min(all.top, top),
            right: Math.max(all.right, left + (parseFloat(el.style.width) || 0)),
            bottom: Math.max(all.bottom, top + (parseFloat(el.style.height) || 0))
          };
        }, { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
        const shiftX = (box - (bounds.right - bounds.left)) / 2 - bounds.left;
        const shiftY = (box - (bounds.bottom - bounds.top)) / 2 - bounds.top;
        placedThumbs.forEach((el) => {
          el.style.left = `${(parseFloat(el.style.left) || 0) + shiftX}px`;
          el.style.top = `${(parseFloat(el.style.top) || 0) + shiftY}px`;
        });
        RwsLog.log(FILE, `Stack "${project.id}" centred in its box`, { shiftX: Math.round(shiftX), shiftY: Math.round(shiftY) });
      }
      ///////////////////////// END centre the stack (NEW version 2.11) /////////////////////////
      ///////////////////////// START stack autoplay (NEW version 2.7) /////////////////////////
      if (stackVideos.length && 'IntersectionObserver' in window) {
        const watcher = new IntersectionObserver((entries) => {
          entries.forEach((entry) => stackVideos.forEach((video) => {
            if (entry.isIntersecting) {
              const attempt = video.play();
              if (attempt && attempt.catch) attempt.catch(() => null);
            } else {
              video.pause();
            }
          }));
        }, { threshold: 0.05 });
        watcher.observe(stackEl);
      }
      ///////////////////////// END stack autoplay (NEW version 2.7) /////////////////////////
      RwsLog.log(FILE, `Stack built for "${project.id}"`, { thumbs: Math.min(items.length, G.stack.maxThumbs), videos: stackVideos.length, ids: items.map((item) => item.id) });
      return stackEl;
    };

    card.dataset.ref = project.id;   // NEW (version 2): morph key
    const stackItems = Array.isArray(project.stackItems) ? project.stackItems : [];
    if (kind === 'stack') {
      if (project.panel) card.classList.add('rws-card--stack-panel');   // Info year cards (light box)
      media.appendChild(buildStack(stackItems, 'rws-stack--box'));
    }
    ///////////////////////// START brand cell (NEW version 2.15) /////////////////////////
    // Figma Brands 352:64517: brand logo centred in the cell; the brand's work is stacked over it
    // and only shows on hover (card.css "brand cell": each work rises in, bottom -> top)
    if (kind === 'brand') {
      if (project.clientIcon) {
        const brandLogo = document.createElement('img');
        brandLogo.className = 'rws-card__brand-logo';
        brandLogo.src = project.clientIcon;
        brandLogo.alt = `${project.brand} logo`;
        brandLogo.draggable = false;
        brandLogo.decoding = 'async';
        brandLogo.addEventListener('error', () => {
          brandLogo.remove();
          RwsLog.log(FILE, `Brand logo missing for "${project.brand}"`, project.clientIcon);
        });
        media.appendChild(brandLogo);
      }
      const cellWidth = project.width * G.card.scale;
      const cellHeight = project.mediaHeight * G.card.scale;
      card.style.setProperty('--rws-brand-stack-scale', String(Math.min(cellWidth, cellHeight) * 0.9 / G.stack.size));
      media.appendChild(buildStack(stackItems, 'rws-stack--brand'));
      RwsLog.log(FILE, `Brand cell "${project.brand}"`, { cell: `${cellWidth} x ${cellHeight}`, works: stackItems.length, logo: Boolean(project.clientIcon) });
    }
    ///////////////////////// END brand cell (NEW version 2.15) /////////////////////////
    if (kind === 'book' && stackItems.length && G.stack.booksStack) {   // MODIFIED (version 2.2): off by default
      // Books: works stacked under the cover (deck stays on top — card.css z-index)
      media.insertBefore(buildStack(stackItems, 'rws-stack--book'), media.firstChild);
    }
    ///////////////////////// END stack (NEW version 2) /////////////////////////

    const thumbnail = project.thumbnail || {};
    let img = null;
    if (thumbnail.src) {
      img = document.createElement('img');
      img.className = 'rws-card__img';
      wLoad(img, thumbnail.src);   // MODIFIED (version 2.39): was img.src = thumbnail.src
      img.alt = `${project.brand}${project.subtitle ? ` — ${project.subtitle}` : ''}`;   // MODIFIED (v6)
      img.draggable = false;
      img.decoding = 'async';
      img.loading = 'lazy';

      // Figma-specific crop (image larger than its frame, offset inside it)
      if (thumbnail.crop) {
        img.classList.add('rws-card__img--crop');
        img.style.width = thumbnail.crop.width;
        img.style.height = thumbnail.crop.height;
        img.style.left = thumbnail.crop.left;
        img.style.top = thumbnail.crop.top;
      }

      // Missing file -> keep the grey frame and tell the console why
      img.addEventListener('error', () => {
        img.classList.add('is-missing');
        RwsLog.log(FILE, `Image missing for "${project.id}". Run: node scripts/download-assets.js`, thumbnail.src);
      });
      img.addEventListener('load', () => RwsLog.log(FILE, `Image loaded for "${project.id}"`));

      media.appendChild(img);
    } else {
      RwsLog.log(FILE, `No image for "${project.id}" (video first frame or grey placeholder shown)`);
    }

    ///////////////////////// START hover video (NEW) /////////////////////////
    // Default: thumbnail. With an image, the image is the thumbnail and the video
    // loads on first hover. Without an image, the video's first frame is the thumbnail.
    let videoConfig = kind === 'client' ? {} : (project.video || {});   // MODIFIED (v4): no video on logo cards
    ///////////////////////// START gif (NEW version 2.7) /////////////////////////
    // A GIF in the Video slot (e.g. dropped into Notion's Video column) is shown as an
    // <img> on top of the picture — GIFs animate on their own, always playing
    if (/\.gif(\?|#|$)/i.test(videoConfig.src || '')) {
      const gif = document.createElement('img');
      gif.className = 'rws-card__img rws-card__gif';
      gif.src = videoConfig.src;
      gif.alt = '';
      gif.draggable = false;
      gif.decoding = 'async';
      gif.addEventListener('error', () => {
        gif.remove();
        RwsLog.log(FILE, `GIF missing for "${project.id}"`, videoConfig.src);
      });
      media.appendChild(gif);
      RwsLog.log(FILE, `GIF autoplays for "${project.id}"`, videoConfig.src);
      videoConfig = {};
    }
    ///////////////////////// END gif (NEW version 2.7) /////////////////////////
    if (videoConfig.src) {
      const video = document.createElement('video');
      video.className = 'rws-card__video';
      video.muted = true;               // required for autoplay-on-hover in every browser
      video.loop = true;
      video.playsInline = true;
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('aria-hidden', 'true');
      video.disablePictureInPicture = true;

      ///////////////////////// START lazy card video (MODIFIED version 2.47) /////////////////////////
      // The picture covers the card, so the video waits: its src is set by loadVideo() when the card
      // comes near the screen (autoplay) or on hover. Before, every card's ORIGINAL video started
      // downloading the moment the page was built (all pages at once), which starved the pictures.
      const videoSrc = window.wRoader ? wRoader.init().pick(videoConfig.src, 'thumb') : videoConfig.src;   // sized copy for this screen
      let videoAsked = false;
      const loadVideo = () => {
        if (videoAsked || !img) return;
        videoAsked = true;
        video.preload = 'auto';
        video.src = videoSrc;
        RwsLog.log(FILE, `Video loading for "${project.id}"`, String(videoSrc).split('?')[0].split('/').pop());
      };
      ///////////////////////// END lazy card video (MODIFIED version 2.47) /////////////////////////
      if (img) {
        video.preload = 'none';         // image covers the default state; load on hover
        // MODIFIED (version 2.47): no src yet — loadVideo() sets it (was: video.src = videoConfig.src)
      } else {
        video.preload = 'metadata';     // need the first frame as the thumbnail
        wLoad(video, `${videoConfig.src}#t=${G.video.posterTime}`);   // MODIFIED (version 2.39): was video.src = …
        card.classList.add('rws-card--video-thumb');
      }
      if (videoConfig.poster) video.poster = videoConfig.poster;

      let videoBroken = false;
      video.addEventListener('error', () => {
        videoBroken = true;
        video.remove();
        card.classList.remove('rws-card--video-thumb', 'is-playing');
        RwsLog.log(FILE, `Video missing for "${project.id}" (thumbnail kept). Add it at public/${videoConfig.src}`);
      });
      video.addEventListener('loadeddata', () => RwsLog.log(FILE, `Video ready for "${project.id}"`));

      const playVideo = () => {
        if (videoBroken) return;
        loadVideo();   // NEW (version 2.47): first play sets the (sized) src
        const attempt = video.play();
        if (attempt && attempt.then) {
          attempt
            .then(() => {
              card.classList.add('is-playing');
              RwsLog.log(FILE, `Hover -> video playing for "${project.id}"`);
            })
            .catch((error) => RwsLog.log(FILE, `Video could not play for "${project.id}"`, error.message));
        }
      };

      const stopVideo = () => {
        if (videoBroken) return;
        video.pause();
        card.classList.remove('is-playing');
        if (G.video.resetOnLeave) video.currentTime = img ? 0 : G.video.posterTime;
        RwsLog.log(FILE, `Hover end -> back to thumbnail for "${project.id}"`);
      };

      ///////////////////////// START autoplay (NEW version 2.5) /////////////////////////
      // Figma video fills play on their own: the video runs (muted, looping) while the card is
      // on screen and pauses when it scrolls away. Off -> v1-v2.4 hover-to-play.
      if (G.video.autoplay && 'IntersectionObserver' in window) {
        // MODIFIED (version 2.47): no preload / src here for cards with a picture — loadVideo() does it
        // when the card is on screen (the observer below), so off-screen and other pages' videos wait
        if (!img) video.preload = 'metadata';
        const watcher = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) playVideo();
            else if (!videoBroken) { video.pause(); card.classList.remove('is-playing'); }
          });
        }, { threshold: 0.05 });
        watcher.observe(card);
        RwsLog.log(FILE, `Autoplay video when visible for "${project.id}"`, videoConfig.src);
      } else {
        card.addEventListener('mouseenter', playVideo);
        card.addEventListener('mouseleave', stopVideo);
        card.addEventListener('focus', playVideo);
        card.addEventListener('blur', stopVideo);
      }
      ///////////////////////// END autoplay (NEW version 2.5) /////////////////////////

      media.appendChild(video);
    }
    ///////////////////////// END hover video (NEW) /////////////////////////

    // ---------------------------------------------------------------
    // "Case Study" / "Gallery" pill with hover arrow
    // ---------------------------------------------------------------
    if (project.badge && G.card.showBadge) {   // MODIFIED (v4): off by default
      const badgeWrap = document.createElement('div');
      badgeWrap.className = 'rws-card__badge-wrap';

      const badge = document.createElement('span');
      badge.className = 'rws-card__badge';
      badge.textContent = project.badge;

      const arrow = document.createElement('span');
      arrow.className = 'rws-card__badge-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.innerHTML =
        '<svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 8L8 2M3.5 2H8V6.5" stroke="currentColor" stroke-width="1.2"/></svg>';
      badge.appendChild(arrow);

      badgeWrap.appendChild(badge);
      media.appendChild(badgeWrap);
    }

    ///////////////////////// START overlay details (MODIFIED v5) /////////////////////////
    // Title (client pill + subtitle + arrow) on the left, top-3 tags on the right
    const details = document.createElement('div');
    details.className = 'rws-card__details rws-card__details--between';

    const title = document.createElement('div');
    title.className = 'rws-card__title';

    // Client pill: logo + name (logo comes from data.filters.clients via rwsShell.js)
    const brand = document.createElement('span');
    brand.className = 'rws-card__brand';
    ///////////////////////// START pill search (NEW version 2) /////////////////////////
    // Figma v05: the client pill has a click action -> search that client
    const pillTerm = project.searchTerm || (project.clients && project.clients[0]) || project.brand;
    if (G.card.pillSearch && kind !== 'client' && pillTerm) {
      brand.dataset.search = pillTerm;
      brand.classList.add('rws-card__brand--link');
      brand.setAttribute('role', 'link');
      brand.title = `Search ${pillTerm}`;
    }
    ///////////////////////// END pill search (NEW version 2) /////////////////////////
    if (project.clientIcon) {
      const logo = document.createElement('img');
      logo.className = 'rws-card__brand-icon';
      logo.src = project.clientIcon;
      logo.alt = '';
      logo.width = 20;
      logo.height = 20;
      logo.addEventListener('error', () => {
        logo.remove();
        RwsLog.log(FILE, `Client logo missing for "${project.id}"`, project.clientIcon);   // NEW (v6)
      });
      brand.appendChild(logo);
    }
    const brandName = document.createElement('span');
    brandName.className = 'rws-card__brand-name';
    brandName.textContent = project.brand;
    brand.appendChild(brandName);
    title.appendChild(brand);

    // Subtitle + arrow (divider and arrow only show on hover, see card.css)
    if (project.subtitle) {
      const subtitle = document.createElement('span');
      subtitle.className = 'rws-card__subtitle';
      const subtitleText = document.createElement('span');
      subtitleText.className = 'rws-card__subtitle-text';
      subtitleText.textContent = project.subtitle;
      const arrow = document.createElement('span');
      arrow.className = 'rws-card__arrow';
      arrow.setAttribute('aria-hidden', 'true');
      // MODIFIED (v8): arrow glyph redrawn (thin diagonal + square corner, Figma reference)
      arrow.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M1.5 8.5L8.5 1.5M2.75 1.5H8.5V7.25" stroke="currentColor" stroke-width="1.1"/></svg>';
      subtitle.appendChild(subtitleText);
      subtitle.appendChild(arrow);
      title.appendChild(subtitle);
    }
    details.appendChild(title);

    // Top tags: hidden by default, staggered in on hover
    let tagEls = [];
    ///////////////////////// START always-on tags (NEW version 2) /////////////////////////
    // Figma v05: work cards always show title + tags (no hover reveal); stacks show no tags
    const alwaysOn = G.card.alwaysShowTitle && (kind === 'project' || kind === 'brand');   // MODIFIED (version 2.15): + brand cells
    if (G.card.alwaysShowTitle) card.classList.add('rws-card--title-always');
    ///////////////////////// START image-only cards (NEW version 2.25) /////////////////////////
    // Figma notion>cards 448:336033: a Work card is only its picture; the tags fade in on hover
    if (kind === 'project' && G.card.showTitle === false) card.classList.add('rws-card--image-only');
    ///////////////////////// START cursor label (NEW version 2.27) /////////////////////////
    // Figma 322:47174: the subtitle follows the cursor (Work cards + books); the pill keeps the brand
    if ((kind === 'project' || kind === 'book') && (project.subtitle || project.brand)) card.dataset.tip = project.subtitle || project.brand;
    ///////////////////////// END cursor label (NEW version 2.27) /////////////////////////
    ///////////////////////// END image-only cards (NEW version 2.25) /////////////////////////
    if (alwaysOn) {
      const tags = document.createElement('div');
      tags.className = 'rws-card__tags rws-card__tags--visible';
      tags.classList.add('rws-card__tags--bottom');   // NEW (version 2.10, Figma 352:72127): tags row at the bottom-left
      Array.from(new Set(project.tags || [])).slice(0, G.card.tagLimitAlways).forEach((tagLabel) => {
        const chip = RwsChip.create({ label: tagLabel, search: true });
        tags.appendChild(chip);
        tagEls.push(chip);
      });
      if (tagEls.length) media.appendChild(tags);   // MODIFIED (version 2.10): was details (top row)
    }
    ///////////////////////// END always-on tags (NEW version 2) /////////////////////////
    if (G.card.showTags && !alwaysOn && kind !== 'stack' && !shelfOn) {   // MODIFIED (version 2): hover reveal only when not always on — (version 2.25): + not on the book shelf
      const tags = document.createElement('div');
      tags.className = 'rws-card__tags';
      Array.from(new Set(project.tags || [])).slice(0, G.card.tagLimit).forEach((tagLabel) => {
        const chip = RwsChip.create({ label: tagLabel, search: true });   // MODIFIED (v7): opens the search
        tags.appendChild(chip);
        tagEls.push(chip);
      });
      if (tagEls.length) details.appendChild(tags);

      // Hover: tags on (left -> right); leave: tags off (right -> left)
      let hoverToken = 0;
      const showTags = () => {
        if (!tagEls.length) return;
        hoverToken += 1;
        card.classList.add('is-hovered');
        RwsMotion.stagger({ elements: tagEls, direction: 'on', label: `tags (${project.id})` });
      };
      const hideTags = () => {
        if (!tagEls.length) return;
        hoverToken += 1;
        const myToken = hoverToken;
        RwsMotion.stagger({ elements: tagEls, direction: 'off', label: `tags (${project.id})` }).then(() => {
          if (myToken !== hoverToken) return; // pointer came back meanwhile
          card.classList.remove('is-hovered');
          tagEls.forEach((chip) => chip.getAnimations().forEach((running) => running.cancel()));
        });
      };
      card.addEventListener('mouseenter', showTags);
      card.addEventListener('mouseleave', hideTags);
      card.addEventListener('focus', showTags);
      card.addEventListener('blur', hideTags);
    }

    ///////////////////////// START stack title (MODIFIED version 2) /////////////////////////
    // Stacks: the title pill sits UNDER the box (Figma y 690); every other card overlays it
    if (kind === 'stack') {
      details.classList.add('rws-card__details--stack');
      card.appendChild(media);
      card.appendChild(details);
    } else if (shelfOn) {
      // NEW (version 2.25): book shelf — the title pill sits centred under the book (Figma title 672)
      details.classList.add('rws-card__details--book');
      card.appendChild(media);
      card.appendChild(details);
    } else {
      media.appendChild(details);
      card.appendChild(media);
    }
    ///////////////////////// END stack title (MODIFIED version 2) /////////////////////////
    ///////////////////////// END overlay details (MODIFIED v5) /////////////////////////

    RwsLog.log(FILE, `Card "${project.id}" ready`, { kind, detailsPosition, alwaysOn: alwaysOn, tags: tagEls.length, stack: stackItems.length });
    return card;
  }
};

window.RwsCard = RwsCard;
RwsLog.log('components/rwsCard.js', 'RwsCard component loaded');
///////////////////////// END public/js/components/rwsCard.js (MODIFIED) /////////////////////////
