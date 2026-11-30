///////////////////////// START public/js/components/rwsChip.js (NEW FILE) /////////////////////////
// MODIFIED (v7): config.search = true -> the chip is a search link (data-search="<label>",
//   keyboard focusable); rwsShell.js opens '#/search/<label>' when it is pressed
// NEW FILE: public/js/components/rwsChip.js
// Purpose : One tag chip (Figma "badge-expertise" / "badge-sector" / "Clients" pill).
//           - interactive: true  -> <button> filter chip for the bottom nav
//           - interactive: false -> <span> read-only tag (card details, modal)
//           Active state (Figma "user presses product design tag"): ink background,
//           25px radius, bold label + regular project count, e.g. "Product Design 12".
// Usage   : RwsChip.create({ key: 'expertise:UX', label: 'UX', count: 9, interactive: true });
//           RwsChip.create({ key: 'client:Nike', label: 'Nike', icon: 'assets/clients/nike.svg', count: 1, interactive: true });
//           RwsChip.create({ label: 'Visual' });

// RwsChip -> modular object with ONE function: create(config)
const RwsChip = {
  create(config) {
    const FILE = 'components/rwsChip.js';
    const interactive = Boolean(config.interactive);

    // ---------------------------------------------------------------
    // Wrapper: button for filters, span for read-only tags
    // ---------------------------------------------------------------
    const chip = document.createElement(interactive ? 'button' : 'span');
    chip.className = 'rws-chip';
    if (interactive) {
      chip.type = 'button';
      chip.classList.add('rws-chip--filter');
      chip.setAttribute('aria-pressed', 'false');
    }
    if (config.key) chip.dataset.key = config.key;
    ///////////////////////// START search link (NEW v7) /////////////////////////
    if (config.search) {
      chip.dataset.search = typeof config.search === 'string' ? config.search : config.label;
      chip.classList.add('rws-chip--link');
      if (!interactive) {
        chip.tabIndex = 0;
        chip.setAttribute('role', 'link');
        chip.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            chip.click();
          }
        });
      }
    }
    ///////////////////////// END search link (NEW v7) /////////////////////////
    if (config.icon) chip.classList.add('rws-chip--client');

    // ---------------------------------------------------------------
    // Optional 20px client logo
    // ---------------------------------------------------------------
    const inner = document.createElement('span');
    inner.className = 'rws-chip__inner';

    if (config.icon) {
      const iconWrap = document.createElement('span');
      iconWrap.className = 'rws-chip__icon';
      const img = document.createElement('img');
      img.src = config.icon;
      img.alt = '';
      img.width = 20;
      img.height = 20;
      img.addEventListener('error', () => {
        img.style.visibility = 'hidden';
        RwsLog.log(FILE, `Chip icon missing for "${config.label}"`, config.icon);
      });
      iconWrap.appendChild(img);
      inner.appendChild(iconWrap);
    }

    // ---------------------------------------------------------------
    // Label: name + count (count only shows while the chip is active)
    // ---------------------------------------------------------------
    const text = document.createElement('span');
    text.className = 'rws-chip__label';

    const name = document.createElement('span');
    name.className = 'rws-chip__name';
    name.textContent = config.label;
    text.appendChild(name);

    if (typeof config.count === 'number') {
      const count = document.createElement('span');
      count.className = 'rws-chip__count';
      count.textContent = ` ${config.count}`;
      text.appendChild(count);
      chip.dataset.count = String(config.count);
    }

    inner.appendChild(text);
    chip.appendChild(inner);

    if (interactive) {
      chip.setAttribute('aria-label', `Filter by ${config.label}${typeof config.count === 'number' ? `, ${config.count} projects` : ''}`);
    }

    return chip;
  }
};

window.RwsChip = RwsChip;
RwsLog.log('components/rwsChip.js', 'RwsChip component loaded');
///////////////////////// END public/js/components/rwsChip.js (NEW FILE) /////////////////////////
