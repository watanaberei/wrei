///////////////////////// START public/js/modules/rwsModal.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.58): Notion page-body pictures (no shape; only Nike) are left out — every page
//   opens on the card's own hero like the rest; Preview file pill = Figma logo + 14px name; the card
//   shows "Preview Figma ↗" under the cursor; Preview logo without the pressed-in shadow
// MODIFIED (version 2.57): those own-shape sections are never wider than the file or taller than the screen
// MODIFIED (version 2.56): a "full" section without an aspect (Notion page pictures) takes the
//   picture's own shape (was 0px tall = blank); Preview only when the work has a Figma link in Notion;
//   the Preview logo is always painted (mask) in the brand colour or ink — white logo files no longer
//   vanish on the light card — and uses the BRAND's own logo (project.brandIcon), not an agency's
// MODIFIED (version 2.42): page pictures / videos use the full sized copy (wRoader.pick)
// MODIFIED (version 2.38): Explore = "Preview" (Figma 542:71685): file opens inside the card, dark while loading, no button
// MODIFIED (version 2.35): no Notion Thumbnail -> default design (Figma 535:106457: brand logo in brand colour)
// MODIFIED (version 2.33): Explore File card picture = Notion "Thumbnail" column (project.figma.thumbnail)
// MODIFIED (version 2.30): hero peek = the card's video (not a still), sticky bottom-right 15px in
//   (same as the subtext), header tags stay light while the header is over the hero picture
// MODIFIED (version 2.28): hero = carousel through the brand's cards (Previous / Next label, 25% peek),
//   hero label = the card subtext
// MODIFIED (version 2.27): Clients = logo cells (agency cells search the agency); "Explore File" title
// MODIFIED (version 2.26): hero description is sticky (bottom-left while scrolling, leaves with the hero);
//   "Clients" carousel (agency stacks + brand cells from the Notion Clients column) then Explore;
//   Explore module opens the Figma file in place (Figma 495:75961 default / hover / press)
// MODIFIED (version 2.14, Figma 322:52731): "Explore" title + file thumbnail card (no button) at the end of
//   the Details sheet; plain Figma links are turned into embed links for the viewer
// MODIFIED (version 2.10): the Explore card shows the Figma file thumbnail of the project's Figma link
// MODIFIED (version 2.7): GIF heroes show as animated images
// MODIFIED (version 2.5): gallery 'full' sections accept video (the card's video is the hero when
//   there is no gallery)
// MODIFIED (version 2.2): config.related (same-brand works) + config.onRelated(project) for the
//   Details panel thumbnails row
// MODIFIED (version 2, Figma v05 295:381899 + annotations):
//   - Work pages: TOP header bar (dark client pill, subtitle, tags, close at the right) and
//     the details become an inline Details panel under the gallery (RwsDrawer layout 'header');
//     no bottom bar. Header tags turn dark once the page scrolls.
//   - Gallery sections accept caption: "text" -> dark caption box bottom-left (Figma 468x75)
//   - Open transition after uff.cfda.com (annotation): 900ms expo-like curve, the pressed card
//     grows while the rest of the board fades (body.rws-board-dim, card .is-origin)
//   - Books keep the bottom bar (chevron). Annotation "as user interacts with embeded figma,
//     the bottom nav background goes away": pointer over / focus inside the prototype adds
//     .is-proto-active to the window (drawer.css makes the bar transparent)
// MODIFIED (v7, Figma 783:182846 / 855:29936 / 855:30421 + annotations):
//   - Books open their own Figma prototype (book.prototype) in an embed with no controls
//     or Figma logo (RwsGlobal.values.book.embedParams; only swipe / press work)
//   - Phones held upright see the prototype as a 16:9 band and "Flip Phone" labels that
//     pop up one every 100ms and live 1000ms (book.flipEveryMs / flipLifeMs); turning the
//     phone sideways plays the prototype full screen
// MODIFIED (v6, Figma 647:25599 / prototype):
//   - Opening: the pressed thumbnail SCALES UP to fill the screen (FLIP: the project page
//     starts at the card's position / size, clipped to the card's shape and corners, and
//     grows to full screen). Closing shrinks it back into the card (or fades if the card
//     is gone). Replaces the v1-v5 slide-up. Timing: RwsGlobal.values.open
//   - config.originEl (card element) + config.icons (logo lookup for the drawer)
//   - Books without a gallery show the dark placeholder page (Figma 783:182846)
//   - "rounded" gallery sections accept an overlay image (Nike_project-06 cut-out)
//   - Close button: dark circle with white X (index.html), fades in after the scale-up
// MODIFIED (v4, Figma 503:29278 / 503:29380 / 503:33035):
//   - Project page fills the screen (modalTop 0); close button stays top-right
//   - Old bottom details row replaced by modules/rwsDrawer.js (collapsed bar -> full details)
//   - NEW gallery type "rounded": 100px side padding, 180px corners
//   - NEW "Explore the full project" section at the end when project.figma is set;
//     "Explore File" calls config.onExplore(project) (the shell routes to #/file/<id>)
//   - Esc closes the drawer first, then the project
// MOVED: public/js/rwsModal.js -> public/js/modules/rwsModal.js (file and object names unchanged)
// MODIFIED: element ids come from RwsGlobal.values.dom; modal tags built with components/rwsChip.js
// Purpose : Opens the project modal (Figma "modal" frame 223:73380): slides up from
//           the bottom, 75px below the top edge, scrollable gallery inside, close
//           button top-right, brand/subtitle bottom-left, tags bottom-right.
//           Closes with the close button or Esc and returns focus to the card.
// Usage   : RwsModal.open(project, { onOpen, onClose, onExplore });

// RwsModal -> modular object with ONE function: open(project, config)
const RwsModal = {
  open(project, config) {
    const FILE = 'modules/rwsModal.js';
    const settings = config || {};
    RwsLog.log(FILE, `Opening modal for "${project.id}"`, { gallerySections: (project.gallery || []).length });

    // ---------------------------------------------------------------
    // 1. Grab the modal shell that lives in index.html
    // ---------------------------------------------------------------
    ///////////////////////// START ids from global (MODIFIED) /////////////////////////
    const dom = RwsGlobal.values.dom;
    const modalEl = document.getElementById(dom.modal);
    const scrollEl = document.getElementById(dom.modalScroll);
    const closeEl = document.getElementById(dom.modalClose);
    const drawerMountEl = document.getElementById(dom.drawer);   // NEW (v4)
    const windowEl = document.getElementById(dom.modalWindow) || modalEl.querySelector('.rws-modal__window'); // NEW (v6)
    const stageEl = document.getElementById(dom.stage);           // NEW (v6)
    const G = RwsGlobal.values;                                    // NEW (v6)
    ///////////////////////// END ids from global (MODIFIED) /////////////////////////

    if (!modalEl || !scrollEl) {
      RwsLog.log(FILE, 'Modal shell missing from index.html — cannot open');
      return;
    }

    // Close icon missing -> swap in a simple drawn "X" so the button stays usable
    const closeImg = closeEl.querySelector('img');
    if (closeImg && !closeImg.dataset.fallbackBound) {
      closeImg.dataset.fallbackBound = 'true';
      const useFallback = () => {
        closeImg.outerHTML =
          '<svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M13 13L27 27M27 13L13 27" stroke="currentColor" stroke-width="2"/></svg>';   // MODIFIED (v9): colour from CSS
        RwsLog.log(FILE, 'Close icon missing — using drawn fallback');
      };
      if (closeImg.complete && closeImg.naturalWidth === 0) useFallback();
      else closeImg.addEventListener('error', useFallback);
    }

    // ---------------------------------------------------------------
    // 2. Helpers that build each gallery section type
    // ---------------------------------------------------------------
    const makeImg = (src, className, alt, fallbackSrc) => {   // MODIFIED (version 2): + fallbackSrc
      const img = document.createElement('img');
      img.className = className;
      img.src = window.wRoader ? wRoader.init().pick(src, 'full') : src;   // MODIFIED (version 2.42): sized copy for this screen
      img.alt = alt || '';
      img.decoding = 'async';
      img.addEventListener('error', () => {
        ///////////////////////// START fallback (NEW version 2) /////////////////////////
        if (fallbackSrc && img.dataset.fallbackTried !== 'true') {
          img.dataset.fallbackTried = 'true';
          RwsLog.log(FILE, `Modal image missing (${src}) -> using fallback`, fallbackSrc);
          img.src = fallbackSrc;
          return;
        }
        ///////////////////////// END fallback (NEW version 2) /////////////////////////
        img.style.visibility = 'hidden';
        RwsLog.log(FILE, 'Modal image missing. Run: node scripts/download-assets.js', src);
      });
      return img;
    };

    const altText = `${project.brand} — ${project.subtitle}`;

    ///////////////////////// START caption (NEW version 2) /////////////////////////
    // withCaption(): adds the dark caption box (Figma 468x75, #151615, 12px #edecf4)
    const withCaption = (el, section) => {
      if (!el || !section.caption) return el;
      const caption = document.createElement('p');
      caption.className = 'rws-modal__caption';
      caption.textContent = section.caption;
      el.classList.add('rws-modal__has-caption');
      el.appendChild(caption);
      RwsLog.log(FILE, `Caption added to gallery section ${section.type}`, section.caption.slice(0, 40));
      return el;
    };
    ///////////////////////// END caption (NEW version 2) /////////////////////////

    const buildSection = (section, index) => {
      // "full": edge-to-edge image at a fixed aspect ratio
      if (section.type === 'full') {
        const wrap = document.createElement('div');
        wrap.className = 'rws-modal__full';
        if (index === 0) wrap.classList.add('rws-modal__full--first');
        ///////////////////////// START own shape (NEW version 2.56) /////////////////////////
        // no aspect (pictures from the Notion page body) -> 16/9 until the file is in, then its own shape
        const ownShape = !section.aspect;
        wrap.style.aspectRatio = section.aspect || '16 / 9';
        const fitShape = (el) => {
          if (!ownShape || !el) return el;
          const apply = () => {
            const w = el.naturalWidth || el.videoWidth;
            const h = el.naturalHeight || el.videoHeight;
            if (w && h) {
              wrap.style.aspectRatio = `${w} / ${h}`;
              // MODIFIED (version 2.57): never bigger than the file itself or one screen tall (a 960 x 1440
              // picture was stretched over the whole width = blurry and huge); centred
              wrap.style.width = `min(100%, ${w}px, calc(100svh * ${w} / ${h}))`;
              wrap.style.marginInline = 'auto';
              RwsLog.log(FILE, `Section ${index} takes its own shape`, `${w}x${h}`);
            }
          };
          el.addEventListener(el.tagName === 'VIDEO' ? 'loadedmetadata' : 'load', apply);
          if (el.complete) apply();
          return el;
        };
        ///////////////////////// END own shape (NEW version 2.56) /////////////////////////
        ///////////////////////// START hero video (NEW version 2.5) /////////////////////////
        // section.video -> a muted looping video (Figma video fill), the image is its poster
        // NEW (version 2.7): a GIF hero is an image (it animates by itself)
        if (section.video && /\.gif(\?|#|$)/i.test(section.video)) {
          wrap.appendChild(fitShape(makeImg(section.video, 'rws-modal__img', altText, section.src)));   // MODIFIED (version 2.56): + fitShape
          RwsLog.log(FILE, `GIF hero for "${project.id}"`, section.video);
          return wrap;
        }
        if (section.video) {
          const video = document.createElement('video');
          video.className = 'rws-modal__img rws-modal__video';
          video.muted = true;
          video.loop = true;
          video.autoplay = true;
          video.playsInline = true;
          video.setAttribute('muted', '');
          video.setAttribute('playsinline', '');
          if (section.src) video.poster = section.src;
          video.src = window.wRoader ? wRoader.init().pick(section.video, 'full') : section.video;   // MODIFIED (version 2.42)
          video.addEventListener('error', () => {
            RwsLog.log(FILE, 'Hero video missing — showing the picture', section.video);
            video.replaceWith(makeImg(section.src, 'rws-modal__img', altText, section.fallback));
          });
          video.addEventListener('loadeddata', () => RwsLog.log(FILE, `Hero video playing for "${project.id}"`));
          wrap.appendChild(fitShape(video));   // MODIFIED (version 2.56): + fitShape
          return wrap;
        }
        ///////////////////////// END hero video (NEW version 2.5) /////////////////////////
        wrap.appendChild(fitShape(makeImg(section.src, 'rws-modal__img', index === 0 ? altText : '', section.fallback)));   // MODIFIED (version 2): + fallback; (version 2.56) + fitShape
        return wrap;
      }

      // "pair": two rounded portrait images side by side
      if (section.type === 'pair') {
        const wrap = document.createElement('div');
        wrap.className = 'rws-modal__pair';
        section.items.forEach((src) => {
          const item = document.createElement('div');
          item.className = 'rws-modal__pair-item';
          item.style.aspectRatio = section.aspect;
          item.appendChild(makeImg(src, 'rws-modal__img'));
          wrap.appendChild(item);
        });
        return wrap;
      }

      // "band": black strip with a smaller image placed inside it
      if (section.type === 'band') {
        const wrap = document.createElement('div');
        wrap.className = 'rws-modal__band';
        wrap.style.aspectRatio = section.aspect;
        const img = makeImg(section.src, 'rws-modal__band-img');
        img.style.left = section.imgLeft;
        img.style.top = section.imgTop;
        img.style.width = section.imgWidth;
        img.style.height = section.imgHeight;
        wrap.appendChild(img);
        return wrap;
      }

      // "square": rounded 1:1 image, optional pill top-right
      if (section.type === 'square') {
        const wrap = document.createElement('div');
        wrap.className = 'rws-modal__square';
        wrap.appendChild(makeImg(section.src, 'rws-modal__img'));
        if (section.badge) {
          const badgeWrap = document.createElement('div');
          badgeWrap.className = 'rws-card__badge-wrap';
          const badge = document.createElement('span');
          badge.className = 'rws-card__badge';
          badge.textContent = section.badge;
          badgeWrap.appendChild(badge);
          wrap.appendChild(badgeWrap);
        }
        return wrap;
      }

      ///////////////////////// START rounded (NEW v4) /////////////////////////
      // "rounded": inset image with 180px corners (Figma Nike_project-06 / -07)
      if (section.type === 'rounded') {
        const wrap = document.createElement('div');
        wrap.className = 'rws-modal__rounded';
        const frame = document.createElement('div');
        frame.className = 'rws-modal__rounded-frame';
        frame.style.aspectRatio = section.aspect || '1920 / 960';
        frame.appendChild(makeImg(section.src, 'rws-modal__img'));
        // NEW (v6): optional cut-out laid over the image (Figma "image 1213277664")
        if (section.overlay) frame.appendChild(makeImg(section.overlay, 'rws-modal__rounded-overlay'));
        wrap.appendChild(frame);
        return wrap;
      }
      ///////////////////////// END rounded (NEW v4) /////////////////////////

      RwsLog.log(FILE, `Unknown gallery section type "${section.type}" — skipped`);
      return null;
    };

    // ---------------------------------------------------------------
    // 3. Decide the gallery: the project's own, or its card image as a hero
    // ---------------------------------------------------------------
    let gallery = project.gallery;
    ///////////////////////// START same as every page (NEW version 2.58) /////////////////////////
    // Pictures from a Notion page body (no set shape — only Nike had them) are left out, so every
    // project page is built the same way: the card's own picture / video as the hero
    if (gallery && gallery.length) {
      const kept = gallery.filter((section) => section.type !== 'full' || section.aspect);
      if (kept.length !== gallery.length) RwsLog.log(FILE, `Page-body pictures left out for "${project.id}"`, gallery.length - kept.length);
      gallery = kept;
    }
    ///////////////////////// END same as every page (NEW version 2.58) /////////////////////////
    ///////////////////////// START book placeholder (NEW v6) /////////////////////////
    // Figma 783:182846: books open on a dark page with "<brand>  ☺  <subtitle>" centred
    const isBookPlaceholder = project.kind === 'book' && (!gallery || !gallery.length);
    const isBookPrototype = isBookPlaceholder && Boolean(project.prototype);    // NEW (v7)
    windowEl.classList.toggle('rws-modal__window--dark', isBookPlaceholder);
    windowEl.classList.toggle('rws-modal__window--proto', isBookPrototype);     // NEW (v7)
    ///////////////////////// END book placeholder (NEW v6) /////////////////////////
    if (!isBookPlaceholder && (!gallery || !gallery.length)) {   // MODIFIED (v6)
      // MODIFIED (version 2.5): the card's video (when there is one) plays as the hero
      const heroVideo = project.video && project.video.src;
      gallery = (project.thumbnail && project.thumbnail.src) || heroVideo
        ? [Object.assign({ type: 'full', src: project.thumbnail && project.thumbnail.src, aspect: `${project.width} / ${project.mediaHeight}` }, heroVideo ? { video: heroVideo } : {})]
        : [];
      RwsLog.log(FILE, `No gallery for "${project.id}" — using card image as hero`, gallery.length ? gallery[0].src : 'none');
    }

    ///////////////////////// START image description (NEW version 2.19) /////////////////////////
    // Notion "Cards" database -> Description: shown on the first picture (the hero), bottom-left,
    // 25px from the edges (modal.css .rws-modal__caption). It replaces the hero's gallery caption.
    // MODIFIED (version 2.28, Figma 495:93892): the hero label is the card's SUBTEXT (project.subtitle,
    // e.g. "Luxury Car Rentals"); the Notion Description is only used when a card has no subtext
    // (G.hero.captionFrom 'caption' = the v2.19 behaviour)
    const heroCaptionText = (G.hero && G.hero.captionFrom === 'subtitle' && project.subtitle) ? project.subtitle : project.caption;
    if (heroCaptionText && gallery && gallery.length) {
      gallery = [Object.assign({}, gallery[0], { caption: heroCaptionText })].concat(gallery.slice(1));
      RwsLog.log(FILE, `Image label on the hero of "${project.id}"`, heroCaptionText.slice(0, 60));
    }
    ///////////////////////// END image description (NEW version 2.19) /////////////////////////

    // ---------------------------------------------------------------
    // 4. Fill content
    // ---------------------------------------------------------------
    const body = document.createElement('div');
    body.className = 'rws-modal__body';
    (gallery || []).forEach((section, index) => {
      const sectionEl = withCaption(buildSection(section, index), section);   // MODIFIED (version 2): + caption
      if (sectionEl) body.appendChild(sectionEl);
    });

    ///////////////////////// START book placeholder content (NEW v6) /////////////////////////
    ///////////////////////// START book prototype (NEW v7) /////////////////////////
    // embedUrl(): the book's Figma prototype link with every "no controls" param applied
    const embedUrl = (link) => {
      try {
        const url = new URL(link);
        ///////////////////////// START design links (NEW version 2.14) /////////////////////////
        // A normal Figma link (www.figma.com/design|file|proto/...) -> Figma's embed host, so a
        // work's Figma file opens in the same no-controls viewer as the books
        if (/(^|\.)figma\.com$/.test(url.hostname) && url.hostname !== 'embed.figma.com') {
          url.hostname = 'embed.figma.com';
          url.pathname = url.pathname.replace(/^\/file\//, '/design/');
        }
        if (!url.searchParams.get('embed-host')) url.searchParams.set('embed-host', 'share');
        ///////////////////////// END design links (NEW version 2.14) /////////////////////////
        Object.entries(G.book.embedParams).forEach(([key, value]) => url.searchParams.set(key, value));
        return url.toString();
      } catch (error) {
        RwsLog.log(FILE, 'Book prototype link is not a valid url', link);
        return link;
      }
    };
    let flipLayer = null;
    if (isBookPrototype) {
      const proto = document.createElement('div');
      proto.className = 'rws-modal__proto';
      const frame = document.createElement('iframe');
      frame.className = 'rws-modal__proto-frame';
      frame.src = embedUrl(project.prototype);
      frame.title = `${project.brand} — ${project.subtitle || 'prototype'}`;
      frame.setAttribute('allowfullscreen', '');
      frame.setAttribute('loading', 'eager');
      frame.style.setProperty('--rws-proto-crop', `${G.book.embedCropPx}px`);
      frame.addEventListener('load', () => RwsLog.log(FILE, `Prototype loaded for "${project.id}"`));
      proto.appendChild(frame);
      // Fixed label on the band (Figma 855:75910) — only shown upright on phones
      const bandLabel = document.createElement('span');
      bandLabel.className = 'rws-flip__label rws-flip__label--fixed';
      bandLabel.textContent = G.book.flipLabel;
      proto.appendChild(bandLabel);
      body.appendChild(proto);

      flipLayer = document.createElement('div');
      flipLayer.className = 'rws-flip';
      flipLayer.setAttribute('aria-hidden', 'true');
      body.appendChild(flipLayer);
      RwsLog.log(FILE, `Book prototype embedded for "${project.id}"`, frame.src);
    }
    ///////////////////////// END book prototype (NEW v7) /////////////////////////

    if (isBookPlaceholder && !isBookPrototype) {   // MODIFIED (v7): only books without a prototype
      const placeholder = document.createElement('div');
      placeholder.className = 'rws-modal__placeholder';
      const author = document.createElement('span');
      author.textContent = project.author || 'Rei Watanabe';
      const mark = document.createElement('span');
      mark.className = 'rws-modal__placeholder-mark';
      mark.setAttribute('aria-hidden', 'true');
      const bookTitle = document.createElement('span');
      bookTitle.textContent = project.subtitle || project.brand;
      placeholder.appendChild(author);
      placeholder.appendChild(mark);
      placeholder.appendChild(bookTitle);
      body.appendChild(placeholder);
      RwsLog.log(FILE, `Book placeholder page for "${project.id}"`);
    }
    ///////////////////////// END book placeholder content (NEW v6) /////////////////////////

    ///////////////////////// START explore section (NEW v4) /////////////////////////
    // Figma 503:33053: grey panel, 84px title, file preview card, "Explore File" button
    ///////////////////////// START details panel (NEW version 2) /////////////////////////
    // Work pages: the drawer body is moved in here (Figma: #f1f1f1 frame, radius 30,
    // #f8f8fa sheet, padding 25 / 0 / 125)
    const useHeader = project.kind !== 'book';
    let detailsPanel = null;
    if (useHeader) {
      detailsPanel = document.createElement('section');
      detailsPanel.className = 'rws-modal__panel';   // (v1 already uses .rws-modal__details)
      detailsPanel.setAttribute('aria-label', 'Project details');
      body.appendChild(detailsPanel);
    }
    windowEl.classList.toggle('rws-modal__window--header', useHeader);
    ///////////////////////// END details panel (NEW version 2) /////////////////////////

    let exploreEl = null;   // NEW (version 2.14): moved into the Details panel after the drawer fills it
    // MODIFIED (version 2.56): only with a Figma link (Notion "Figma" column) or a prototype
    // MODIFIED (version 2.65): never on phones (no Preview section there, nothing loads)
    const isPhone = document.documentElement.classList.contains('rws-is-mobile');
    if (isPhone && project.figma && (project.figma.url || project.prototype)) RwsLog.log(FILE, `Preview skipped on a phone for "${project.id}"`);
    if (!isPhone && project.figma && (project.figma.url || project.prototype)) {
      const explore = document.createElement('section');
      explore.className = 'rws-explore rws-explore--v05';   // MODIFIED (version 2.14, Figma 322:52731)
      const panel = document.createElement('div');
      panel.className = 'rws-explore__panel';

      // MODIFIED (version 2.14): "Explore" — same title style as "Details" / "Credits"
      const heading = document.createElement('h3');
      heading.className = 'rws-explore__title rws-drawer__section-title';
      heading.textContent = G.file.exploreTitle || 'Explore';   // MODIFIED (version 2.27): "Explore File" (Figma 295:374726)

      const preview = document.createElement('div');
      preview.className = 'rws-explore__preview';
      ///////////////////////// START figma thumbnail (MODIFIED version 2.10) /////////////////////////
      // The card shows the Figma FILE thumbnail of the link (assets/figma-thumbs/<key>.png — the
      // same picture as the book top cards); the old preview picture is the fallback
      const figmaKey = (String(project.figma.url || project.prototype || '').match(new RegExp(G.figmaThumb.keyPattern)) || [])[1] || '';
      ///////////////////////// START notion thumbnail (NEW version 2.33) /////////////////////////
      // Work "Thumbnail" column in Notion (rwsNotion.js -> project.figma.thumbnail) wins: the picture
      // you upload there IS the Explore File card (brand logo etc. are part of the picture)
      const notionThumb = project.figma.thumbnail || '';
      if (notionThumb) {
        preview.appendChild(makeImg(notionThumb, 'rws-explore__preview-img rws-explore__preview-img--notion', `${project.figma.name || project.brand}`, figmaKey ? `${G.figmaThumb.dir}/${figmaKey}.png` : null));
        RwsLog.log(FILE, `Explore card uses the Notion Thumbnail for "${project.id}"`);
      } else
      ///////////////////////// END notion thumbnail (NEW version 2.33) /////////////////////////
      ///////////////////////// START default thumbnail (NEW version 2.35) /////////////////////////
      // Figma 535:106457: no Notion Thumbnail -> light card + the brand logo in the brand colour,
      // pressed into the card. The logo is the client icon (project.clientIcon); with a colour it is
      // painted through a CSS mask, without one the logo file shows in its own colours.
      if (G.figmaThumb.defaultDesign) {
        const colorKey = String(project.brand || '').toLowerCase().replace(/&/g, '').replace(/[^a-z0-9]/g, '');
        // MODIFIED (version 2.56): always a colour — the brand's, else ink (logo files are white for the
        // dark pills, so shown as they are they vanished on the light card)
        const color = project.brandColor || (G.figmaThumb.brandColors || {})[colorKey] || G.figmaThumb.logoInk || '#151615';
        const logoFile = project.brandIcon || '';   // NEW (version 2.56): the brand's own logo only (rwsShell.js)
        const card = document.createElement('div');
        card.className = 'rws-explore__default';
        card.style.setProperty('--rws-explore-logo-h', `${(G.figmaThumb.logoHeight || 0.615) * 100}%`);
        if (logoFile) {   // MODIFIED (version 2.56): was project.clientIcon (could be an agency's logo)
          const logo = document.createElement('span');
          logo.className = `rws-explore__default-logo${color ? ' rws-explore__default-logo--color' : ''}`;
          if (color) {
            // the colour is painted through a mask on an inner span, so the outer span's
            // drop shadows (the "pressed in" look) follow the logo's outline
            const mark = document.createElement('span');
            mark.className = 'rws-explore__default-mark';
            mark.style.setProperty('--rws-explore-logo', `url("${logoFile}")`);
            mark.style.setProperty('--rws-explore-color', color);
            logo.appendChild(mark);
          } else {
            logo.appendChild(makeImg(logoFile, 'rws-explore__default-img', `${project.brand} logo`));
          }
          card.appendChild(logo);
        } else {
          // NEW (version 2.36): no logo file for this brand yet -> the brand name, in the brand colour
          const word = document.createElement('span');
          word.className = 'rws-explore__default-word';
          word.textContent = project.brand || '';
          if (color) word.style.color = color;
          card.appendChild(word);
        }
        preview.appendChild(card);
        RwsLog.log(FILE, `Explore card uses the default design for "${project.id}"`, { logo: logoFile || '(none — brand name)', color: color });
      } else
      ///////////////////////// END default thumbnail (NEW version 2.35) /////////////////////////
      if (figmaKey) {
        const thumbImg = makeImg(`${G.figmaThumb.dir}/${figmaKey}.png`, 'rws-explore__preview-img rws-explore__preview-img--figma', '', project.figma.preview || null);
        preview.appendChild(thumbImg);
        RwsLog.log(FILE, `Explore card uses the Figma file thumbnail for "${project.id}"`, figmaKey);
      } else if (project.figma.preview) {
        preview.appendChild(makeImg(project.figma.preview, 'rws-explore__preview-img'));
      }
      if (project.figma.previewLogo && !figmaKey && !notionThumb && !G.figmaThumb.defaultDesign) preview.appendChild(makeImg(project.figma.previewLogo, 'rws-explore__preview-logo'));
      ///////////////////////// END figma thumbnail (MODIFIED version 2.10) /////////////////////////
      const pill = document.createElement('div');
      pill.className = 'rws-explore__pill';
      // MODIFIED (version 2.58, Figma 542:71685): always the Figma logo (assets/icons/figma-logo.svg)
      const pillIcon = G.file.pillIcon || project.figma.icon;
      if (pillIcon) pill.appendChild(makeImg(pillIcon, 'rws-explore__pill-icon'));
      const pillName = document.createElement('span');
      pillName.textContent = project.figma.name || `${project.brand}.fig`;
      pill.appendChild(pillName);
      preview.appendChild(pill);

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rws-explore__button';
      // MODIFIED (v8): arrow glyph matches the cards
      button.innerHTML = '<span>Explore File</span><svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true"><path d="M1.5 8.5L8.5 1.5M2.75 1.5H8.5V7.25" stroke="currentColor" stroke-width="1.1"/></svg>';
      const explore_ = () => {
        RwsLog.log(FILE, `Explore File pressed for "${project.id}"`);
        if (settings.onExplore) settings.onExplore(project);
      };
      button.addEventListener('click', explore_);
      preview.addEventListener('click', explore_);
      ///////////////////////// START explore card (MODIFIED version 2.14) /////////////////////////
      // Figma 322:52731: "Explore" title, then the file thumbnail card (16:9, 20px corners, soft
      // shadow) with the Figma pill top-left — the card itself opens the file (no button)
      preview.setAttribute('role', 'button');
      preview.tabIndex = 0;
      preview.setAttribute('aria-label', `Open ${project.figma.name || project.brand} in the viewer`);
      preview.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); explore_(); } });
      const previewWrap = document.createElement('div');
      previewWrap.className = 'rws-explore__card';
      previewWrap.appendChild(preview);

      panel.appendChild(heading);
      panel.appendChild(previewWrap);
      // REMOVED (version 2.14): the "Explore File" button (button is built but not added)
      ///////////////////////// END explore card (MODIFIED version 2.14) /////////////////////////
      ///////////////////////// START explore in place (NEW version 2.26) /////////////////////////
      // Figma 495:75961 (explore: default / hover / press): a grey #f1f2f7 module, the file card in
      // the middle and a "See the full project ->" pill under it (no "Explore" title). Hover lifts the
      // module (modal.css). Pressing it opens the Figma file RIGHT THERE: the module grows to the
      // full width and Figma's own viewer loads inside it (page picker, zoom, full screen).
      // G.file.inline false -> the v2.15 behaviour (new tab via settings.onExplore).
      if (G.file.inline) {
        explore.classList.add('rws-explore--inline');
        explore.appendChild(heading);   // NEW (version 2.27): "Explore File" sits ABOVE the grey module (moved out of the panel)
        button.className = 'rws-explore__button rws-explore__more';
        button.innerHTML = '<span>See the full project</span><svg width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden="true"><path d="M1 5H9M5.5 1.5L9 5L5.5 8.5" stroke="currentColor" stroke-width="1.1"/></svg>';
        if (G.file.previewButton !== false) panel.appendChild(button);   // MODIFIED (version 2.38): no button in the Preview design
        if (G.file.previewMode) explore.classList.add('rws-explore--preview');   // NEW (version 2.38)
        ///////////////////////// START cover frame (NEW version 2.60) /////////////////////////
        // coverOf(): the frame named "Cover" on the page the Figma link points at, from
        // data/figma-covers.json (loaded once per visit: RwsModal.covers). null = no Cover known
        // (the link then opens its page as before). A link that already points at a frame is kept.
        let cover = null;
        let coverTarget = '';   // NEW (version 2.61): a Cover link pressed -> the embed opens AT that section
        const coverOf = (map) => {
          const link = String(project.figma.url || project.prototype || '');
          const key = (link.match(new RegExp(G.figmaThumb.keyPattern)) || [])[1] || '';
          let nodeId = '';
          try { nodeId = String(new URL(link).searchParams.get('node-id') || '').replace(/-/g, ':'); } catch (error) { nodeId = ''; }
          const file = map && map.files ? map.files[key] : null;
          ///////////////////////// START project file pages (NEW version 2.64) /////////////////////////
          // one Figma file per project: its pages (Cover, UX, Visual, System ...) become the Preview's
          // page list; it starts on the page the Notion link points at, else on the Cover
          if (file && Array.isArray(file.pageList) && file.pageList.length) {
            const start = file.pageList.find((item) => item.id === nodeId || item.node === nodeId) || file.pageList[0];
            return { key: key, mode: 'pages', page: start.name, cover: start.node || start.id, pageList: file.pageList, fileName: file.name, width: file.width || 0, height: file.height || 0 };
          }
          ///////////////////////// END project file pages (NEW version 2.64) /////////////////////////
          if (!file || !file.pages) return null;
          const page = nodeId ? file.pages[nodeId] : file.pages[Object.keys(file.pages)[0]];
          return page && page.cover ? Object.assign({ key: key }, page) : null;
        };
        // MODIFIED (version 2.72): the one covers read lives in modules/rwsFigmaPages.js (was a fetch here)
        if (!RwsModal.covers) RwsModal.covers = RwsFigmaPages.load('');
        ///////////////////////// END cover frame (NEW version 2.60) /////////////////////////
        ///////////////////////// START live pages (NEW version 2.66) /////////////////////////
        // livePages(): asks the site's server for this project's Figma file as it is RIGHT NOW
        // (api/figma-pages.js -> Figma). A one-file-per-project file gets its page list (Cover, UX,
        // Visual, System ...) and the layer each page opens at, so every project has the page toggle
        // with no plugin run. It replaces that file's entry from data/figma-covers.json for this visit;
        // no answer (no token, Figma down, the shared multi-project file) -> figma-covers.json as before.
        // One request per file per visit (RwsModal.livePages).
        const livePages = (map) => {
          const link = String(project.figma.url || project.prototype || '');
          const key = (link.match(new RegExp(G.figmaThumb.keyPattern)) || [])[1] || '';
          if (!key || !G.file.pagesUrl) return map;
          RwsModal.livePages = RwsModal.livePages || {};
          if (!RwsModal.livePages[key]) {
            RwsModal.livePages[key] = fetch(`${G.file.pagesUrl}?key=${encodeURIComponent(key)}`)
              .then((response) => (response.ok ? response.json() : null))
              .catch((error) => { RwsLog.log(FILE, `Live Figma pages could not be read for ${key}`, error.message); return null; });
          }
          return RwsModal.livePages[key].then((live) => {
            if (!live || !live.ok || live.multi || !Array.isArray(live.pageList) || !live.pageList.length) {
              RwsLog.log(FILE, `Live Figma pages: none for "${project.id}" — using ${G.file.coversUrl}`, live ? { ok: live.ok, multi: live.multi } : null);
              return map;
            }
            const files = Object.assign({}, map && map.files);
            const saved = files[key] || {};
            files[key] = Object.assign({}, saved, { name: live.name || saved.name, pageList: live.pageList, width: live.width || saved.width || 0, height: live.height || saved.height || 0 });
            RwsLog.log(FILE, `Live Figma pages for "${project.id}" (checked ${live.checkedAt})`, live.pageList.map((item) => `${item.name} -> ${item.node || item.id}`));
            return Object.assign({}, map, { files: files });
          });
        };
        ///////////////////////// END live pages (NEW version 2.66) /////////////////////////
        // viewerUrl(): any Figma link -> embed.figma.com/design/<file key>?<G.file.designParams>
        const viewerUrl = () => {
          const link = String(project.figma.url || project.prototype || '');
          const key = (link.match(new RegExp(G.figmaThumb.keyPattern)) || [])[1] || '';
          if (!key) return embedUrl(link);
          ///////////////////////// START proto cover (NEW version 2.62) /////////////////////////
          // a Cover page marked "proto": the prototype view, starting at the Cover, so its click
          // interactions (Navigate to a section frame) work inside the Preview
          if (cover && cover.mode === 'proto') {
            const proto = new URL(`${G.file.protoEmbed}${key}`);
            Object.entries(G.file.protoParams).forEach(([name, value]) => proto.searchParams.set(name, value));
            proto.searchParams.set('node-id', String(coverTarget || cover.cover).replace(/:/g, '-'));
            proto.searchParams.set('starting-point-node-id', String(cover.cover).replace(/:/g, '-'));
            RwsLog.log(FILE, `Preview uses the Figma prototype for "${project.id}" (starts at the ${G.file.coverName})`);
            return proto.toString();
          }
          ///////////////////////// END proto cover (NEW version 2.62) /////////////////////////
          const embed = new URL(`${G.file.designEmbed}${key}`);
          Object.entries(G.file.designParams).forEach(([name, value]) => embed.searchParams.set(name, value));
          try {
            const nodeId = new URL(link).searchParams.get('node-id');
            if (nodeId) embed.searchParams.set('node-id', nodeId);
          } catch (error) { /* not a full url: no node */ }
          // NEW (version 2.60): open AT the page's "Cover" frame
          if (cover) embed.searchParams.set('node-id', String(coverTarget || cover.cover).replace(/:/g, '-'));   // MODIFIED (version 2.61): + coverTarget
          return embed.toString();
        };
        const openInPlace = (event) => {
          // NEW (version 2.61): a press on a Cover link / the file pill is handled by its own listener
          if (event && event.target && event.target.closest && event.target.closest('.rws-explore__cover-link, .rws-explore--cover-picture .rws-explore__pill, .rws-explore__zoom, .rws-explore__pages')) return;   // MODIFIED (version 2.64): + page list   // MODIFIED (version 2.63): + zoom bar
          if (explore.classList.contains('is-open')) return;   // MODIFIED (version 2.63): checked first, so presses inside the open Preview (zoom bar) still reach their buttons
          if (event) { event.preventDefault(); event.stopPropagation(); }
          if (!project.figma.url && !project.prototype) {
            RwsLog.log(FILE, `Explore: no Figma link for "${project.id}" — add it in Notion (Figma column)`);
            return;
          }
          const viewer = document.createElement('div');
          viewer.className = 'rws-explore__viewer';
          const frame = document.createElement('iframe');
          frame.className = 'rws-explore__frame';
          frame.src = viewerUrl();
          frame.title = `${project.figma.name || project.brand} — Figma file`;
          frame.setAttribute('allowfullscreen', '');
          frame.addEventListener('load', () => RwsLog.log(FILE, `Explore: Figma file loaded in place for "${project.id}"`));
          viewer.appendChild(frame);
          ///////////////////////// START preview press (NEW version 2.38) /////////////////////////
          // Figma 542:71685: the file opens INSIDE the card (same size). While it loads the card is
          // dark (.is-loading, Figma "Variant4"); once loaded it is the light card with the file
          // and no shadows (.is-loaded, "Variant2"). The file-name pill stays on top.
          if (G.file.previewMode) {
            explore.classList.add('is-loading');
            frame.addEventListener('load', () => {
              explore.classList.remove('is-loading');
              explore.classList.add('is-loaded');
              RwsLog.log(FILE, `Preview loaded for "${project.id}"`);
            });
            preview.insertBefore(viewer, preview.querySelector('.rws-explore__pill'));
          } else {
            panel.appendChild(viewer);
          }
          ///////////////////////// END preview press (NEW version 2.38) /////////////////////////
          ///////////////////////// START preview zoom (NEW version 2.63) /////////////////////////
          // A prototype Cover shows each frame fitted to the card, which is too small to read.
          // Zoom bar (bottom-right): - / + make the Figma frame bigger inside the card (Figma
          // redraws it sharp at the new size; the card scrolls to pan, kept centred on each step),
          // "fit" goes back, and the last button shows the Preview full screen.
          if (cover && cover.mode === 'proto' && G.file.previewZoom) {
            const steps = G.file.previewZoom.steps;
            let step = 0;
            const bar = document.createElement('div');
            bar.className = 'rws-explore__zoom';
            const icons = {
              out: '<svg viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M1 7H13" stroke="currentColor" stroke-width="1.2"/></svg>',
              in: '<svg viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 1V13M1 7H13" stroke="currentColor" stroke-width="1.2"/></svg>',
              fit: '<svg viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M1 5V1H5M9 1H13V5M13 9V13H9M5 13H1V9" stroke="currentColor" stroke-width="1.2"/></svg>',
              full: '<svg viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M8.5 1H13V5.5M13 1L8 6M5.5 13H1V8.5M1 13L6 8" stroke="currentColor" stroke-width="1.2"/></svg>'
            };
            const label = document.createElement('span');
            label.className = 'rws-explore__zoom-label';
            const setZoom = (next) => {
              const old = steps[step];
              step = Math.max(0, Math.min(steps.length - 1, next));
              const zoom = steps[step];
              // keep the middle of what is on screen in the middle
              const midX = (viewer.scrollLeft + viewer.clientWidth / 2) / old;
              const midY = (viewer.scrollTop + viewer.clientHeight / 2) / old;
              frame.style.width = `${zoom * 100}%`;
              frame.style.height = `${zoom * 100}%`;
              viewer.classList.toggle('is-zoomed', zoom > 1);
              viewer.scrollLeft = midX * zoom - viewer.clientWidth / 2;
              viewer.scrollTop = midY * zoom - viewer.clientHeight / 2;
              label.textContent = `${Math.round(zoom * 100)}%`;
              RwsLog.log(FILE, `Preview zoom ${Math.round(zoom * 100)}% for "${project.id}"`);
            };
            const button = (name, title, onPress) => {
              const el = document.createElement('button');
              el.type = 'button';
              el.className = `rws-explore__zoom-button rws-explore__zoom-button--${name}`;
              el.title = title;
              el.setAttribute('aria-label', title);
              el.innerHTML = icons[name];
              el.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); onPress(); });
              return el;
            };
            bar.appendChild(button('out', 'Zoom out', () => setZoom(step - 1)));
            bar.appendChild(label);
            bar.appendChild(button('in', 'Zoom in', () => setZoom(step + 1)));
            bar.appendChild(button('fit', 'Fit', () => setZoom(0)));
            bar.appendChild(button('full', 'Full screen', () => {
              const target = preview;
              if (document.fullscreenElement) { document.exitFullscreen(); return; }
              if (target.requestFullscreen) target.requestFullscreen().catch((error) => RwsLog.log(FILE, 'Full screen refused', error.message));
              else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
              RwsLog.log(FILE, `Preview full screen for "${project.id}"`);
            }));
            label.textContent = '100%';
            preview.appendChild(bar);
          }
          ///////////////////////// END preview zoom (NEW version 2.63) /////////////////////////
          explore.classList.add('is-open');
          delete preview.dataset.tip;   // NEW (version 2.58): no cursor label over the open file
          RwsLog.log(FILE, `Explore pressed -> Figma file opens in place for "${project.id}"`, frame.src);
        };
        // the whole module is the button (capture: replaces the v2.15 new-tab click on the card)
        panel.addEventListener('click', openInPlace, true);
        // NEW (version 2.58, Figma 542:71685): "Preview Figma ↗" follows the cursor over the card
        // (components/rwsCursorTip.js); gone once the file is open
        if (G.file.cursorTip) { preview.dataset.tip = G.file.cursorTip; preview.dataset.tipIcon = 'arrow'; }
        panel.addEventListener('keydown', (event) => { if (!explore.classList.contains('is-open') && (event.key === 'Enter' || event.key === ' ')) openInPlace(event); }, true);
        ///////////////////////// START cover at default (NEW version 2.60) /////////////////////////
        // With a "Cover" frame for this link, the Preview needs no press: the card takes the Cover's
        // shape and the live Figma frame loads into it as the Preview comes near the screen, so its
        // links (jump to a section of the file) work right away. No Cover -> the press card as before.
        if (G.file.coverAtDefault) {
          // MODIFIED (version 2.72): the page list now comes from modules/rwsFigmaPages.js (shared with the
          // full-window view); livePages() above is kept for reference but no longer called
          RwsFigmaPages.load(String(project.figma.url || project.prototype || '')).then((map) => {   // MODIFIED (version 2.66): + livePages (the file as it is now in Figma)
            cover = coverOf(map);
            if (!cover) { RwsLog.log(FILE, `Preview: no "${G.file.coverName}" frame known for "${project.id}" — press to open the page`); return; }
            explore.classList.add('rws-explore--cover');
            explore.classList.toggle('rws-explore--cover-proto', cover.mode === 'proto');   // NEW (version 2.62b)
            ///////////////////////// START page list (NEW version 2.64) /////////////////////////
            // top-left list of the file's pages (Cover / UX / Visual / System): pressing one opens the
            // Figma file on that page (coverTarget -> viewerUrl); the pressed page is marked. The file
            // pill sits bottom-left.
            if (cover.mode === 'pages') {
              explore.classList.add('rws-explore--cover-pages');
              const menu = document.createElement('nav');
              menu.className = 'rws-explore__pages';
              menu.setAttribute('aria-label', 'Figma pages');
              const show = (item) => {
                coverTarget = item.node || item.id;
                menu.querySelectorAll('.rws-explore__page').forEach((el) => el.classList.toggle('is-active', el.dataset.page === item.id));
                const frameEl = preview.querySelector('.rws-explore__frame');
                if (frameEl && explore.classList.contains('is-open')) {
                  explore.classList.add('is-loading');
                  explore.classList.remove('is-loaded');
                  frameEl.src = viewerUrl();
                } else {
                  openInPlace(null);
                }
                RwsLog.log(FILE, `Preview page "${item.name}" for "${project.id}"`, coverTarget);
              };
              cover.pageList.forEach((item) => {
                const el = document.createElement('button');
                el.type = 'button';
                el.className = 'rws-explore__page';
                el.dataset.page = item.id;
                el.textContent = item.name;
                el.classList.toggle('is-active', (item.node || item.id) === cover.cover);
                el.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); show(item); });
                menu.appendChild(el);
              });
              preview.appendChild(menu);
              RwsLog.log(FILE, `Preview page list for "${project.id}"`, cover.pageList.map((item) => item.name));
            }
            ///////////////////////// END page list (NEW version 2.64) /////////////////////////
            if (cover.width && cover.height) preview.style.setProperty('--rws-cover-ratio', `${cover.width} / ${cover.height}`);
            RwsLog.log(FILE, `Preview opens at the "${G.file.coverName}" frame for "${project.id}"`, { file: cover.key, page: cover.page, frame: cover.cover, size: `${cover.width}x${cover.height}`, picture: Boolean(cover.image), links: (cover.links || []).length });
            ///////////////////////// START cover links (NEW version 2.61) /////////////////////////
            // With the Cover's picture (saved by the wRei Sync plugin) the card shows that picture and
            // every link on it ("Homepage", "VLP" ...) is a button in the same place: pressing one
            // opens the Figma file AT that section (coverTarget -> viewerUrl). Pressing anywhere else
            // opens the file at the Cover. The file pill brings the Cover picture back.
            if (cover.image && cover.mode !== 'proto') {   // MODIFIED (version 2.62): a prototype Cover is live (its links work in Figma)
              explore.classList.add('rws-explore--cover-picture');
              const picture = makeImg(cover.image, 'rws-explore__cover-img', `${project.figma.name || project.brand} — ${G.file.coverName}`);
              const spots = document.createElement('div');
              spots.className = 'rws-explore__cover-links';
              (cover.links || []).forEach((link) => {
                const spot = document.createElement('button');
                spot.type = 'button';
                spot.className = 'rws-explore__cover-link';
                spot.style.left = `${link.x * 100}%`;
                spot.style.top = `${link.y * 100}%`;
                spot.style.width = `${link.w * 100}%`;
                spot.style.height = `${link.h * 100}%`;
                spot.setAttribute('aria-label', `Open ${link.label} in Figma`);
                spot.dataset.tip = link.label;
                spot.dataset.tipIcon = 'arrow';
                spot.addEventListener('click', (event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (link.url && !link.node) {
                    RwsLog.log(FILE, `Cover link "${link.label}" -> new tab`, link.url);
                    window.open(link.url, '_blank', 'noopener');
                    return;
                  }
                  coverTarget = link.node;
                  RwsLog.log(FILE, `Cover link "${link.label}" -> Figma opens at section ${link.node}`);
                  openInPlace(null);
                });
                spots.appendChild(spot);
              });
              const pillEl = preview.querySelector('.rws-explore__pill');
              preview.insertBefore(picture, pillEl);
              preview.insertBefore(spots, pillEl);
              // the file pill: back to the Cover picture when a section is open
              if (pillEl) {
                pillEl.addEventListener('click', (event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (!explore.classList.contains('is-open')) { coverTarget = ''; openInPlace(null); return; }
                  const viewer = preview.querySelector('.rws-explore__viewer');
                  if (viewer) viewer.remove();
                  explore.classList.remove('is-open', 'is-loading', 'is-loaded');
                  coverTarget = '';
                  if (G.file.cursorTip) { preview.dataset.tip = G.file.cursorTip; preview.dataset.tipIcon = 'arrow'; }
                  RwsLog.log(FILE, `Preview back at the "${G.file.coverName}" picture for "${project.id}"`);
                });
              }
              RwsLog.log(FILE, `Preview shows the "${G.file.coverName}" picture with ${(cover.links || []).length} link(s)`, cover.image);
              return;   // the picture IS the default — the live file loads on a press
            }
            ///////////////////////// END cover links (NEW version 2.61) /////////////////////////
            const start = () => { if (explore.isConnected && !explore.classList.contains('is-open')) openInPlace(null); };
            if (typeof IntersectionObserver === 'function') {
              const watcher = new IntersectionObserver((entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                watcher.disconnect();
                start();
              }, { rootMargin: G.file.coverLoadMargin || '300px' });
              watcher.observe(explore);
            } else {
              start();
            }
          });
        }
        ///////////////////////// END cover at default (NEW version 2.60) /////////////////////////
        RwsLog.log(FILE, `Explore module (in-place viewer) for "${project.id}"`);
      }
      ///////////////////////// END explore in place (NEW version 2.26) /////////////////////////
      explore.appendChild(panel);
      body.appendChild(explore);
      exploreEl = explore;
      RwsLog.log(FILE, `Explore section added for "${project.id}"`, project.figma.name);
    }
    ///////////////////////// END explore section (NEW v4) /////////////////////////

    scrollEl.innerHTML = '';
    scrollEl.appendChild(body);
    scrollEl.scrollTop = 0;

    ///////////////////////// START drawer (MODIFIED v4) /////////////////////////
    // The drawer replaces the v1-v3 brand / subtitle / tags row. Built once, reused.
    if (!RwsModal.drawer && drawerMountEl) RwsModal.drawer = RwsDrawer.create({ mountEl: drawerMountEl });
    const drawer = RwsModal.drawer;
    // MODIFIED (version 2): + layout 'header' + inline Details panel on work pages
    // MODIFIED (version 2.2): + related works row (same brand at 50%) and its click handler
    if (drawer) {
      drawer.set(project, {
        icons: settings.icons || {},
        layout: useHeader ? 'header' : 'drawer',
        inlineMountEl: detailsPanel,
        related: useHeader ? (settings.related || []) : [],
        onRelated: settings.onRelated || null
      });
    }
    // NEW (version 2.14): "Explore" sits at the end of the Details sheet, under Credits
    // MODIFIED (version 2.26, Figma 295:374726): it now comes AFTER the Clients carousel (appended below)
    ///////////////////////// START related brands (NEW version 2.23) /////////////////////////
    // Figma 448:343030 "Related": a sideways carousel of other brands — logo cell, pill under it,
    // hovering shows that brand's work stacked over the logo (same cell as the Brands page).
    // Pressing a cell opens that brand's first work (settings.onRelated).
    // MODIFIED (version 2.65, Figma 655:102852): no Clients section on phones
    // MODIFIED (version 2.72, Figma details 685:132000): the Preview comes FIRST, the client cells right under it
    if (detailsPanel && exploreEl) detailsPanel.appendChild(exploreEl);
    if (detailsPanel && (settings.relatedBrands || []).length && !document.documentElement.classList.contains('rws-is-mobile')) {
      const relatedEl = document.createElement('section');
      relatedEl.className = 'rws-related';
      const relatedTitle = document.createElement('h3');
      relatedTitle.className = 'rws-drawer__section-title rws-related__title';
      relatedTitle.textContent = G.relatedBrands.title || 'Clients';   // MODIFIED (version 2.26): "Clients" (was "Related")
      const track = document.createElement('div');
      track.className = 'rws-related__track';
      settings.relatedBrands.forEach((cell) => {
        const square = Object.assign({}, cell, { id: `${cell.id}--related`, layout: 'brand-square', width: G.stack.size / G.card.scale, mediaHeight: G.stack.size / G.card.scale });
        const cardEl = RwsCard.create(square);
        cardEl.classList.add('rws-related__cell');
        cardEl.style.left = '';
        cardEl.style.top = '';
        cardEl.style.width = '';
        const mediaEl = cardEl.querySelector('.rws-card__media');
        if (mediaEl) mediaEl.style.height = '';
        ///////////////////////// START agency stack cell (NEW version 2.26) /////////////////////////
        // An agency from the Clients column is its Agency-page stack: pressing it searches that agency
        if (cell.kind === 'stack' || cell.clientCell === 'agency') {   // MODIFIED (version 2.27): + agency logo cells
          cardEl.classList.add('rws-related__cell--stack');
          cardEl.dataset.search = cell.searchTerm || cell.brand;
          track.appendChild(cardEl);
          return;
        }
        ///////////////////////// END agency stack cell (NEW version 2.26) /////////////////////////
        cardEl.addEventListener('click', (event) => {
          if (event.target.closest('[data-search]')) return;
          const first = cell.stackItems[0];
          RwsLog.log(FILE, `Related brand pressed: "${cell.brand}"`, first ? first.id : 'no work');
          if (first && settings.onRelated) settings.onRelated(first);
        });
        track.appendChild(cardEl);
      });
      if (G.relatedBrands.showTitle) relatedEl.appendChild(relatedTitle);   // MODIFIED (version 2.72): no "Clients" title (global.js relatedBrands.showTitle)
      relatedEl.appendChild(track);
      detailsPanel.appendChild(relatedEl);
      RwsLog.log(FILE, `Related carousel for "${project.id}"`, settings.relatedBrands.map((cell) => cell.brand));
    }
    // MOVED (version 2.72): Explore is appended above, before the Clients cells (was: after them, version 2.26)
    ///////////////////////// END related brands (NEW version 2.23) /////////////////////////
    if (detailsPanel && !detailsPanel.children.length) detailsPanel.remove();

    ///////////////////////// START header scroll (NEW version 2) /////////////////////////
    ///////////////////////// START header over hero (MODIFIED version 2.30) /////////////////////////
    // Tags stay light while the header floats over the hero picture; they turn dark (white bar)
    // only once the picture has scrolled away under the header (was: after 10px of scroll)
    const onScroll = () => {
      if (!drawer || !drawer.setScrolled) return;
      const hero = body.firstElementChild;
      const overHero = hero && hero.classList.contains('rws-hero--carousel')
        ? scrollEl.scrollTop < hero.offsetTop + hero.offsetHeight - (drawer.el ? drawer.el.offsetHeight : 80)
        : scrollEl.scrollTop <= 10;
      drawer.setScrolled(useHeader && !overHero);
    };
    ///////////////////////// END header over hero (MODIFIED version 2.30) /////////////////////////
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    ///////////////////////// END header scroll (NEW version 2) /////////////////////////

    ///////////////////////// START hero description (NEW version 2.19) /////////////////////////
    // The first picture's description stays anchored bottom-left of the SCREEN (25px) while the
    // hero is on screen, then settles at the hero's own bottom-left and scrolls away with it
    const heroEl = body.firstElementChild;
    const heroCaption = heroEl ? heroEl.querySelector(':scope > .rws-modal__caption') : null;
    if (heroCaption) {
      heroCaption.classList.add('rws-modal__caption--hero');
      ///////////////////////// START sticky caption (MODIFIED version 2.26) /////////////////////////
      // v2.19 switched the caption to position: fixed while the hero was on screen — that breaks
      // inside the opening animation's transform, so the caption scrolled away. Now the caption
      // sits in a track that covers the hero and is position: sticky (bottom 25px) inside it:
      // it stays 25px from the bottom-left of the screen, and when the hero's bottom reaches it,
      // it leaves with the picture (modal.css "sticky caption").
      const captionTrack = document.createElement('div');
      captionTrack.className = 'rws-modal__caption-track';
      heroEl.appendChild(captionTrack);
      captionTrack.appendChild(heroCaption);
      const pinCaption = () => {
        const heroBottom = heroEl.offsetTop + heroEl.offsetHeight;
        const viewBottom = scrollEl.scrollTop + scrollEl.clientHeight;
        heroCaption.classList.toggle('is-pinned', heroBottom > viewBottom);   // state only (no position change)
      };
      ///////////////////////// END sticky caption (MODIFIED version 2.26) /////////////////////////
      scrollEl.addEventListener('scroll', pinCaption, { passive: true });
      requestAnimationFrame(pinCaption);
      RwsLog.log(FILE, `Hero description pinned bottom-left for "${project.id}"`);
    }
    ///////////////////////// END hero description (NEW version 2.19) /////////////////////////

    ///////////////////////// START hero carousel (NEW version 2.28) /////////////////////////
    // Figma 495:93892 (details: Previous / Next): the hero picture steps through the brand's cards
    // (this card first, then settings.related). The pointer is only "live" inside the picture:
    //   - left half  -> "< Previous" label follows the cursor (rwsCursorTip.js), the previous card's
    //                   picture peeks in the bottom-right corner at 25% of its card size
    //   - right half -> "Next >" label, the next card's picture peeks (annotation: the middle line is 50vw)
    //   - click      -> the hero shows that card's picture / video, the label bottom-left shows its subtext
    const heroCards = [project].concat((settings.related || []).filter((item) => item && item.id !== project.id));
    if (G.hero && G.hero.carousel && heroEl && heroEl.classList.contains('rws-modal__full--first') && heroCards.length > 1) {
      let heroIndex = 0;
      let side = 'next';
      heroEl.classList.add('rws-hero--carousel');
      const swap = document.createElement('div');
      swap.className = 'rws-hero__swap';
      heroEl.insertBefore(swap, heroEl.firstChild.nextSibling);
      ///////////////////////// START peek track (MODIFIED version 2.30) /////////////////////////
      // the peek sits in a track that covers the hero and is sticky (bottom-right, 15px in) inside
      // it — same behaviour as the subtext bottom-left: fixed on screen, contained in the picture
      const peekTrack = document.createElement('div');
      peekTrack.className = 'rws-hero__peek-track';
      heroEl.appendChild(peekTrack);
      const peek = document.createElement('div');
      peek.className = 'rws-hero__peek';
      peekTrack.appendChild(peek);
      ///////////////////////// END peek track (MODIFIED version 2.30) /////////////////////////
      const mediaOf = (card) => ({
        img: (card.thumbnail && card.thumbnail.src) || '',
        video: (card.video && card.video.src && !/\.gif(\?|#|$)/i.test(card.video.src)) ? card.video.src : '',
        gif: (card.video && card.video.src && /\.gif(\?|#|$)/i.test(card.video.src)) ? card.video.src : ''
      });
      const at = (offset) => heroCards[(heroIndex + offset + heroCards.length) % heroCards.length];
      // fill(): puts a card's picture (or video / GIF) into an element
      const fill = (target, card, playVideo) => {
        target.innerHTML = '';
        const media = mediaOf(card);
        if (media.video && playVideo) {
          const video = document.createElement('video');
          video.className = 'rws-modal__img rws-modal__video';
          video.muted = true; video.loop = true; video.autoplay = true; video.playsInline = true;
          video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
          if (media.img) video.poster = media.img;
          video.src = window.wRoader ? wRoader.init().pick(media.video, 'full') : media.video;   // MODIFIED (version 2.42)
          target.appendChild(video);
        } else if (media.gif || media.img) {
          target.appendChild(makeImg(media.gif || media.img, 'rws-modal__img', card.subtitle || card.brand, media.img || null));
        }
      };
      // peekAt(): the 25% thumbnail of the card on that side
      const peekAt = (which) => {
        const card = at(which === 'next' ? 1 : -1);
        const scale = (G.hero.peekScale || 0.25) * G.card.scale;
        peek.style.width = `${Math.round(card.width * scale)}px`;
        peek.style.height = `${Math.round(card.mediaHeight * scale)}px`;
        fill(peek, card, true);   // MODIFIED (version 2.30): the card's video plays (was the still)
        ///////////////////////// START peek side (NEW version 2.59) /////////////////////////
        // Figma 628:85760: Previous peeks in the bottom-LEFT corner, Next in the bottom-RIGHT
        peekTrack.classList.toggle('rws-hero__peek-track--previous', which === 'previous');
        peekTrack.classList.toggle('rws-hero__peek-track--next', which !== 'previous');
        ///////////////////////// END peek side (NEW version 2.59) /////////////////////////
        RwsLog.log(FILE, `Hero peek -> ${which} "${card.id}" (${which === 'previous' ? 'bottom-left' : 'bottom-right'})`, { w: peek.style.width, h: peek.style.height });
      };
      const showCard = (index) => {
        heroIndex = (index + heroCards.length) % heroCards.length;
        const card = heroCards[heroIndex];
        heroEl.classList.toggle('is-swapped', heroIndex !== 0);
        if (heroIndex !== 0) fill(swap, card, true); else swap.innerHTML = '';
        const caption = heroEl.querySelector('.rws-modal__caption--hero');
        if (caption) caption.textContent = card.subtitle || card.brand || '';
        peekAt(side);
        RwsLog.log(FILE, `Hero carousel -> ${heroIndex + 1}/${heroCards.length} "${card.id}"`);
      };
      const sideOf = (event) => (event.clientX < window.innerWidth / 2 ? 'previous' : 'next');
      heroEl.addEventListener('pointermove', (event) => {
        const next = sideOf(event);
        heroEl.dataset.tip = next === 'next' ? G.hero.nextLabel : G.hero.previousLabel;
        heroEl.dataset.tipIcon = next;
        if (next !== side || !peek.firstChild) { side = next; peekAt(side); }
        heroEl.classList.add('is-peeking');
      });
      heroEl.addEventListener('pointerleave', () => heroEl.classList.remove('is-peeking'));
      heroEl.addEventListener('click', (event) => {
        if (event.target.closest('a, button, [data-search]')) return;
        showCard(heroIndex + (sideOf(event) === 'next' ? 1 : -1));
      });
      RwsLog.log(FILE, `Hero carousel ready for "${project.id}"`, heroCards.map((card) => card.id));
    }
    ///////////////////////// END hero carousel (NEW version 2.28) /////////////////////////

    ///////////////////////// START proto interaction (NEW version 2) /////////////////////////
    const protoEl = body.querySelector('.rws-modal__proto');
    const setProtoActive = (active, why) => {
      if (windowEl.classList.contains('is-proto-active') === active) return;
      windowEl.classList.toggle('is-proto-active', active);
      RwsLog.log(FILE, `Prototype ${active ? 'in use -> bar background off' : 'idle -> bar background back'}`, why);
    };
    const onProtoEnter = () => setProtoActive(true, 'pointer over the prototype');
    const onProtoLeave = () => setProtoActive(false, 'pointer left the prototype');
    const onWindowBlur = () => {
      // focus moved into the iframe = the visitor is using the prototype
      if (protoEl && document.activeElement && protoEl.contains(document.activeElement)) setProtoActive(true, 'focus inside the prototype');
    };
    if (protoEl) {
      protoEl.addEventListener('pointerenter', onProtoEnter);
      protoEl.addEventListener('pointerleave', onProtoLeave);
      window.addEventListener('blur', onWindowBlur);
    }
    windowEl.classList.remove('is-proto-active');
    ///////////////////////// END proto interaction (NEW version 2) /////////////////////////
    ///////////////////////// END drawer (MODIFIED v4) /////////////////////////

    // ---------------------------------------------------------------
    // 5. Close behaviour (listeners are re-bound per open, then removed)
    // ---------------------------------------------------------------
    const returnFocusEl = document.activeElement;

    ///////////////////////// START scale transition (NEW v6) /////////////////////////
    // originRect(): the card's media box in stage px (the stage itself is scaled on desktop)
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const originRect = () => {
      const originEl = settings.originEl;
      if (!originEl || !originEl.isConnected || originEl.hidden || !stageEl) return null;
      const mediaEl = originEl.querySelector('.rws-card__media') || originEl;
      const rect = mediaEl.getBoundingClientRect();
      const stageRect = stageEl.getBoundingClientRect();
      const stageScale = stageRect.width / (stageEl.offsetWidth || stageRect.width) || 1;
      const box = {
        left: (rect.left - stageRect.left) / stageScale,
        top: (rect.top - stageRect.top) / stageScale,
        width: rect.width / stageScale,
        height: rect.height / stageScale
      };
      // Card scrolled fully off screen -> no shape to grow from
      const offscreen = rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth;
      return offscreen || box.width < 2 ? null : box;
    };

    // keyframes(): window drawn at the card's spot (uniform scale = card width / window
    // width), clipped to the card's height + corners -> full screen, no clip
    const keyframes = (box) => {
      const windowWidth = windowEl.offsetWidth || 1;
      const windowHeight = windowEl.offsetHeight || 1;
      const k = box.width / windowWidth;
      const shownHeight = box.height / k;
      const bottomInset = Math.max(0, windowHeight - shownHeight);
      const radius = G.open.radiusPx / k;
      return [
        {
          transform: `translate(${box.left}px, ${box.top}px) scale(${k})`,
          clipPath: `inset(0px 0px ${bottomInset}px 0px round ${radius}px)`
        },
        { transform: 'translate(0px, 0px) scale(1)', clipPath: 'inset(0px 0px 0px 0px round 0px)' }
      ];
    };

    const animateWindow = (direction) => {
      const duration = reduceMotion ? 0 : G.open.durationMs;
      const box = originRect();
      windowEl.getAnimations().forEach((running) => running.cancel());
      let animation;
      if (box) {
        const frames = keyframes(box);
        animation = windowEl.animate(direction === 'open' ? frames : frames.slice().reverse(), {
          duration: duration,
          easing: G.open.easing,
          fill: 'both'
        });
        RwsLog.log(FILE, `Scale ${direction === 'open' ? 'up from' : 'down into'} card "${project.id}"`, {
          left: Math.round(box.left), top: Math.round(box.top), width: Math.round(box.width), height: Math.round(box.height)
        });
      } else {
        // Fallback: soft fade + slight scale (card not visible any more)
        const frames = [
          { opacity: 0, transform: 'scale(0.96)' },
          { opacity: 1, transform: 'scale(1)' }
        ];
        animation = windowEl.animate(direction === 'open' ? frames : frames.slice().reverse(), {
          duration: duration * 0.6,
          easing: G.open.easing,
          fill: 'both'
        });
        RwsLog.log(FILE, `Card not on screen -> ${direction === 'open' ? 'fade in' : 'fade out'} for "${project.id}"`);
      }
      return animation.finished.catch(() => null);
    };
    ///////////////////////// END scale transition (NEW v6) /////////////////////////

    ///////////////////////// START flip phone (NEW v7) /////////////////////////
    // Figma 855:75928 positions (centre x / y as % of 402 x 874, rotation in degrees).
    // A label pops up every flipEveryMs at the next spot and leaves after flipLifeMs.
    const flipSpots = [
      [78.95, 63.89, 90], [96.79, 52.33, 131.55], [21.77, 51.71, 137.14], [10.0, 66.86, 66.33],
      [38.93, 30.46, 123.43], [52.09, 67.75, 115.4], [97.44, 75.93, 107.04], [76.57, 23.91, 117.17],
      [20.97, 21.19, 63.31], [74.25, 85.07, 42.81], [25.35, 86.71, 140.19], [67.21, 40.58, 34.29],
      [10.32, 46.58, 34.29], [55.0, 12.5, 70.0], [46.0, 93.0, 128.0]   // NEW (v8): 15 spots
    ];
    let flipTimer = null;
    let flipIndex = 0;
    const flipActive = () => document.documentElement.classList.contains('rws-is-mobile')
      && document.documentElement.classList.contains('rws-is-portrait');
    const startFlip = () => {
      if (!flipLayer || flipTimer) return;
      flipTimer = setInterval(() => {
        if (!flipActive()) return;
        const [x, y, rotate] = flipSpots[flipIndex % flipSpots.length];
        flipIndex += 1;
        const label = document.createElement('span');
        label.className = 'rws-flip__label';
        label.textContent = G.book.flipLabel;
        label.style.left = `${x}%`;
        label.style.top = `${y}%`;
        label.style.setProperty('--rws-flip-rotate', `${rotate}deg`);
        label.style.setProperty('--rws-flip-life', `${G.book.flipLifeMs}ms`);
        flipLayer.appendChild(label);
        // MODIFIED (v8): labels stay (flipLifeMs 0) and the run stops at book.flipMax (15)
        if (G.book.flipLifeMs > 0) setTimeout(() => label.remove(), G.book.flipLifeMs);
        if (flipIndex >= G.book.flipMax) {
          clearInterval(flipTimer);
          RwsLog.log(FILE, `Flip Phone labels reached ${G.book.flipMax} — stopped`);
        }
      }, G.book.flipEveryMs);
      RwsLog.log(FILE, 'Flip Phone labels started', { everyMs: G.book.flipEveryMs, lifeMs: G.book.flipLifeMs });
    };
    const stopFlip = () => {
      if (!flipTimer) return;
      clearInterval(flipTimer);
      flipTimer = null;
      if (flipLayer) flipLayer.innerHTML = '';
      RwsLog.log(FILE, 'Flip Phone labels stopped');
    };
    ///////////////////////// END flip phone (NEW v7) /////////////////////////

    // MODIFIED (v6): the page shrinks back into its card before it is hidden
    let closing = false;
    const close = () => {
      if (closing) return;
      closing = true;
      stopFlip();                                       // NEW (v7)
      ///////////////////////// START close cleanup (NEW version 2) /////////////////////////
      scrollEl.removeEventListener('scroll', onScroll);
      window.removeEventListener('blur', onWindowBlur);
      windowEl.classList.remove('is-proto-active');
      document.body.classList.remove('rws-board-dim');  // the board fades back while the page shrinks
      ///////////////////////// END close cleanup (NEW version 2) /////////////////////////
      modalEl.classList.remove('is-settled');
      modalEl.classList.add('is-closing');
      document.body.classList.remove('rws-modal-open');
      closeEl.removeEventListener('click', close);
      if (drawer) drawer.close();                       // NEW (v4)
      document.removeEventListener('keydown', onKeydown);
      animateWindow('close').then(() => {
        modalEl.classList.remove('is-open', 'is-closing');
        modalEl.setAttribute('aria-hidden', 'true');
        windowEl.getAnimations().forEach((running) => running.cancel());
        if (settings.originEl) settings.originEl.classList.remove('is-origin');   // NEW (version 2)
        if (returnFocusEl && returnFocusEl.focus) returnFocusEl.focus({ preventScroll: true });
        RwsLog.log(FILE, `Modal closed for "${project.id}"`);
        if (settings.onClose) settings.onClose(project);
      });
    };

    const onKeydown = (event) => {
      if (event.key === 'Escape') {
        // MODIFIED (v4): Esc collapses an open drawer before closing the project
        if (drawer && drawer.isOpen()) {
          RwsLog.log(FILE, 'Esc pressed -> collapsing drawer');
          drawer.close();
          return;
        }
        RwsLog.log(FILE, 'Esc pressed -> closing modal');
        close();
      }
    };

    closeEl.addEventListener('click', close);
    document.addEventListener('keydown', onKeydown);

    // ---------------------------------------------------------------
    // 6. Animate in — MODIFIED (v6): scale up from the pressed card
    // ---------------------------------------------------------------
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('rws-modal-open');
    modalEl.classList.remove('is-settled', 'is-closing');
    modalEl.classList.add('is-open');
    ///////////////////////// START board dim (NEW version 2) /////////////////////////
    if (G.open.fadeOthers && settings.originEl) {
      settings.originEl.classList.add('is-origin');
      document.body.classList.add('rws-board-dim');
      RwsLog.log(FILE, 'Board fading under the opening card (uff.cfda.com transition)');
    }
    ///////////////////////// END board dim (NEW version 2) /////////////////////////
    animateWindow('open').then(() => {
      if (closing) return;
      modalEl.classList.add('is-settled');   // close button + drawer bar fade in
      startFlip();                           // NEW (v7): books only (no-op otherwise)
      closeEl.focus({ preventScroll: true });
      RwsLog.log(FILE, `Modal open for "${project.id}"`);
      if (settings.onOpen) settings.onOpen(project);
    });
  }
};

RwsModal.drawer = null; // NEW (v4): shared drawer instance (created on first open)
window.RwsModal = RwsModal;
RwsLog.log('modules/rwsModal.js', 'RwsModal module loaded');
///////////////////////// END public/js/modules/rwsModal.js (MODIFIED) /////////////////////////
