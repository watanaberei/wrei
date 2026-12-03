///////////////////////// START public/js/components/rwsCursorTip.js (NEW FILE — version 2.27) /////////////////////////
// MODIFIED (version 2.58): + 'arrow' glyph (Figma 542:71685 arrow.svg) for the Preview card
// MODIFIED (version 2.28): works inside an open page for the page's own [data-tip] (hero Previous / Next);
//   data-tip-icon picks the glyph (link arrow / previous chevron before the text / next chevron)
// NEW FILE (version 2.27): public/js/components/rwsCursorTip.js
// Purpose : Figma interaction 322:47174 (annotation "this is the subtext that follows the cursor"):
//           hovering a Work card, a thumbnail inside an Agency / Info stack, or a book shows a small
//           dark label (#151615, 4px corners, 12px #edecf4 text + up-right arrow) that follows the
//           pointer, sitting just under-right of the cursor. The label text comes from the hovered
//           element's data-tip attribute (rwsCard.js sets it: the work / book subtitle).
//           One label for the whole page; it hides on touch screens, while a page is open
//           (modal), and when the pointer leaves the element.
// Usage   : RwsCursorTip.init();   (rwsApp.js calls it once)

// RwsCursorTip -> modular object with ONE function: init(config)
const RwsCursorTip = {
  init(config) {
    const FILE = 'components/rwsCursorTip.js';
    const G = RwsGlobal.values;
    const settings = Object.assign({}, G.cursorTip || {}, config || {});
    if (RwsCursorTip.ready) { RwsLog.log(FILE, 'Already running'); return RwsCursorTip.ready; }
    if (settings.enabled === false) { RwsLog.log(FILE, 'Cursor label off (G.cursorTip.enabled false)'); return null; }

    // ---------------------------------------------------------------
    // 1. The label element (one for the whole page)
    // ---------------------------------------------------------------
    const tip = document.createElement('div');
    tip.className = 'rws-cursor-tip';
    tip.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'rws-cursor-tip__label';
    const arrow = document.createElement('span');
    arrow.className = 'rws-cursor-tip__arrow';
    // NEW (version 2.28): the three glyphs (up-right link arrow, previous chevron, next chevron)
    const icons = {
      link: '<svg width="9" height="9" viewBox="0 0 10 10" fill="none"><path d="M1.5 8.5L8.5 1.5M2.75 1.5H8.5V7.25" stroke="currentColor" stroke-width="1.1"/></svg>',
      previous: '<svg width="9" height="9" viewBox="0 0 10 10" fill="none"><path d="M6.5 1.5L3 5L6.5 8.5" stroke="currentColor" stroke-width="1.1"/></svg>',
      next: '<svg width="9" height="9" viewBox="0 0 10 10" fill="none"><path d="M3.5 1.5L7 5L3.5 8.5" stroke="currentColor" stroke-width="1.1"/></svg>',
      // NEW (version 2.58): the arrow from Figma 542:71685 (arrow.svg) — "Preview Figma ↗"
      arrow: '<svg width="9" height="15" viewBox="0 0 9 15" fill="none"><path d="M1.2085 11.3359L6.18701 6.35645H1.21533V5.41797H7.3208L7.7915 5.41699L7.79053 5.8877V11.9941H6.85107V7.02148L1.87256 12L1.2085 11.3359Z" fill="currentColor"/></svg>'
    };
    arrow.innerHTML = icons.link;
    tip.appendChild(label);
    tip.appendChild(arrow);
    document.body.appendChild(tip);

    // ---------------------------------------------------------------
    // 2. Follow the pointer over any [data-tip] element
    // ---------------------------------------------------------------
    let currentEl = null;
    let frame = 0;
    let lastX = 0;
    let lastY = 0;
    const hide = (why) => {
      if (!currentEl) return;
      currentEl = null;
      tip.classList.remove('is-visible');
      RwsLog.log(FILE, 'Label hidden', why);
    };
    const place = () => {
      frame = 0;
      tip.style.transform = `translate3d(${lastX + settings.offsetX}px, ${lastY + settings.offsetY}px, 0)`;
    };
    document.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') { hide('touch / pen'); return; }
      const target = event.target.closest ? event.target.closest('[data-tip]') : null;
      // MODIFIED (version 2.28): inside an open page only the page's own labels show (hero Previous / Next)
      if (document.body.classList.contains('rws-modal-open') && !(target && target.closest('.rws-modal'))) { hide('page open'); return; }
      if (!target || !target.dataset.tip) { hide('no label here'); return; }
      ///////////////////////// START tip icons (NEW version 2.28) /////////////////////////
      // data-tip-icon: 'previous' -> "< label", 'next' -> "label >", none -> "label ↗" (Figma 495:93892)
      const icon = target.dataset.tipIcon || 'link';
      if (target !== currentEl || label.textContent !== target.dataset.tip || tip.dataset.icon !== icon) {
        currentEl = target;
        label.textContent = target.dataset.tip;
        tip.dataset.icon = icon;
        arrow.innerHTML = icons[icon] || icons.link;
        tip.classList.toggle('rws-cursor-tip--previous', icon === 'previous');
        tip.classList.add('is-visible');
        RwsLog.log(FILE, 'Label shown', { text: target.dataset.tip, icon: icon });
      }
      ///////////////////////// END tip icons (NEW version 2.28) /////////////////////////
      lastX = event.clientX;
      lastY = event.clientY;
      if (!frame) frame = requestAnimationFrame(place);
    }, { passive: true });
    document.addEventListener('pointerleave', () => hide('pointer left the window'));
    window.addEventListener('blur', () => hide('window blur'));
    document.addEventListener('wheel', () => hide('scrolling (the card moves away from the pointer)'), { passive: true });

    RwsCursorTip.ready = { el: tip, hide: hide };
    RwsLog.log(FILE, 'Cursor label ready', { offsetX: settings.offsetX, offsetY: settings.offsetY });
    return RwsCursorTip.ready;
  }
};

window.RwsCursorTip = RwsCursorTip;
RwsLog.log('components/rwsCursorTip.js', 'RwsCursorTip component loaded');
///////////////////////// END public/js/components/rwsCursorTip.js (NEW FILE — version 2.27) /////////////////////////
