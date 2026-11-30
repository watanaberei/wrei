///////////////////////// START public/js/components/rwsTab.js (MODIFIED) /////////////////////////
// MODIFIED (v3): icon is optional (top-nav page tabs have no dot) and a regular-weight
//   'note' can follow the label, e.g. "Resources (Coming Soon)".
// Purpose : Dark "tab-item" (Figma 1:27228): indicator dot + bold label + optional count.
//           Used for "Booked until Q2" (top-left) and the "Work" pill (bottom nav).
//           Figma note on Work: "this pill always displays the project count."
// Usage   : const tab = RwsTab.create({ label: 'Work', icon: 'assets/icons/indicator-work.svg', count: 22, variant: 'work' });
//           const page = RwsTab.create({ label: 'Resources', note: '(Coming Soon)', variant: 'page' });
//           tab.querySelector('.rws-tab__count').textContent = ' 12';   // update the count later

// RwsTab -> modular object with ONE function: create(config)
const RwsTab = {
  create(config) {
    const FILE = 'components/rwsTab.js';

    // ---------------------------------------------------------------
    // Inner row: indicator + label
    // ---------------------------------------------------------------
    const inner = document.createElement('span');
    inner.className = `rws-tab__inner rws-tab__inner--${config.variant || 'default'}`;

    ///////////////////////// START optional indicator (MODIFIED) /////////////////////////
    // Indicator: 20px box with a 10px Figma dot (CSS fallback dot underneath).
    // Page tabs in the top nav have no indicator, so it is only built when an icon is given.
    if (config.icon) {
      const indicator = document.createElement('span');
      indicator.className = 'rws-tab__indicator';
      const icon = document.createElement('img');
      icon.src = config.icon;
      icon.alt = '';
      icon.width = 10;
      icon.height = 10;
      icon.addEventListener('error', () => {
        icon.style.display = 'none';
        RwsLog.log(FILE, `Tab icon missing for "${config.label}" (fallback dot shown)`, config.icon);
      });
      indicator.appendChild(icon);
      inner.appendChild(indicator);
    }
    ///////////////////////// END optional indicator (MODIFIED) /////////////////////////

    // Label: bold name + regular count
    const label = document.createElement('span');
    label.className = 'rws-tab__label';
    const name = document.createElement('span');
    name.className = 'rws-tab__name';
    name.textContent = config.label;
    label.appendChild(name);

    if (typeof config.count === 'number') {
      const count = document.createElement('span');
      count.className = 'rws-tab__count';
      count.textContent = ` ${config.count}`;
      label.appendChild(count);
    }

    ///////////////////////// START note (NEW) /////////////////////////
    if (config.note) {
      const note = document.createElement('span');
      note.className = 'rws-tab__count rws-tab__note';
      note.textContent = ` ${config.note}`;
      label.appendChild(note);
    }
    ///////////////////////// END note (NEW) /////////////////////////

    inner.appendChild(label);
    RwsLog.log(FILE, `Tab created: "${config.label}"`, { count: config.count });
    return inner;
  }
};

window.RwsTab = RwsTab;
RwsLog.log('components/rwsTab.js', 'RwsTab component loaded');
///////////////////////// END public/js/components/rwsTab.js (MODIFIED) /////////////////////////
