///////////////////////// START public/js/templates/rwsLanding.js (MODIFIED) /////////////////////////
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

    // Figma Nav02 455:83240: the Projects page shows the expertise chips only
    const spec = {
      id: 'works',
      title: page.title,
      groups: [
        { name: 'expertise', items: data.filters.expertise.map((label) => ({ group: 'expertise', label })) }
      ],
      projects: data.projects.slice(),
      kind: 'project'                         // NEW (v4)
    };

    RwsLog.log(FILE, 'Rendering Works page', { title: spec.title, chips: spec.groups[0].items.length, projects: spec.projects.length });
    config.shell.showPage(spec);
  }
};

window.RwsLanding = RwsLanding;
RwsLog.log('templates/rwsLanding.js', 'RwsLanding template loaded');
///////////////////////// END public/js/templates/rwsLanding.js (MODIFIED) /////////////////////////
