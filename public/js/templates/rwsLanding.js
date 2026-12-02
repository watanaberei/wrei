///////////////////////// START public/js/templates/rwsLanding.js (MODIFIED) /////////////////////////
// MODIFIED (version 2.39): cards with a Notion Order come first, the rest are shuffled (G.work.shuffle)
// MODIFIED (v6): page reads "Work" (data.pages.works.label / title); code unchanged.
// MODIFIED (v4): Projects page (id 'works' kept). Heading "Projects" + count; chips are the
//   new expertise list (Ecommerce, 3D, UX, Product Design, Systems, Pitch, Marketing,
//   Motion, Visual, AI) taken from data.filters.expertise.
// MODIFIED (v3): this is now the "Works" page template. The shared wiring it held in v2
//   (nav + canvas + modal + filter state) moved to templates/rwsShell.js; this file only
//   describes the page: heading, which chips the top nav shows, and project order.
//   render() signature changed from render({ data, getScale }) to render({ data, shell }).
// Purpose : Works screen (Figma "Landing" 307:23058): "Visual Design" heading,
//           expertise chips, every project in data order.
// Usage   : RwsLanding.render({ data, shell });

// RwsLanding -> modular object with ONE function: render(config)
const RwsLanding = {
  render(config) {
    const FILE = 'templates/rwsLanding.js';
    const data = config.data;
    const page = data.pages.works;
    const G = RwsGlobal.values;   // NEW (version 2.39)

    // Figma Nav02 455:83240: the Projects page shows the expertise chips only
    const spec = {
      id: 'works',
      title: page.title,
      groups: [
        { name: 'expertise', items: data.filters.expertise.map((label) => ({ group: 'expertise', label })) }
      ],
      ///////////////////////// START order (MODIFIED version 2.39) /////////////////////////
      // Cards with an Order number in Notion (project.order) come first, in that order; every
      // other card is shuffled on each visit (G.work.shuffle false -> data order, as before)
      projects: (() => {
        const list = data.projects.slice();
        if (!(G.work && G.work.shuffle)) return list;
        const ordered = list.filter((project) => Number(project.order) > 0).sort((a, b) => a.order - b.order);
        const rest = list.filter((project) => !(Number(project.order) > 0));
        for (let index = rest.length - 1; index > 0; index -= 1) {
          const swap = Math.floor(Math.random() * (index + 1));
          [rest[index], rest[swap]] = [rest[swap], rest[index]];
        }
        RwsLog.log(FILE, 'Work order', { ordered: ordered.map((project) => project.id), shuffled: rest.length });
        return ordered.concat(rest);
      })(),
      ///////////////////////// END order (MODIFIED version 2.39) /////////////////////////
      kind: 'project'                         // NEW (v4)
    };

    RwsLog.log(FILE, 'Rendering Works page', { title: spec.title, chips: spec.groups[0].items.length, projects: spec.projects.length });
    config.shell.showPage(spec);
  }
};

window.RwsLanding = RwsLanding;
RwsLog.log('templates/rwsLanding.js', 'RwsLanding template loaded');
///////////////////////// END public/js/templates/rwsLanding.js (MODIFIED) /////////////////////////
