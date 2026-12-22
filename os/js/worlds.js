/* =====================================================================================
   WORLD REGISTRY  ·  how worlds plug into OASIS
   Each world lives in worlds/<id>/ and registers itself from worlds/<id>/world.js:

     OASIS.registerWorld({
       id: 'my-world',                 // kebab-case, unique
       name: 'MY WORLD',
       tagline: 'One line that sells it.',
       genre: 'Open world · Racing',
       status: 'playable' | 'coming-soon',
       entry: 'worlds/my-world/play.html',   // only for playable worlds
       palette: ['#0b1020', '#5ad1ff', '#ff4fd8'], // sky, accent, highlight (used by the icon + UI)
       art: function (ctx, w, h, t) { ... },       // optional: paint the world's icon (see os/js/icons.js)
       hidden: true                                // optional: a district folded into another world. It stays
     });                                           // reachable by id (worlds.get, invites, wallet history) but has
                                                   // no card of its own on the dock or in the O-Store.

   To add a world: copy worlds/_template, rename it, then add ONE <script> line in OASIS.html.
   Nothing in the OS needs to change. Expanding an existing world = editing only its folder.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var list = [];
  var ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  OASIS.registerWorld = function (m) {
    var errs = [];
    if (!m || typeof m !== 'object') errs.push('manifest must be an object');
    else {
      if (!ID.test(m.id || '')) errs.push('id must be kebab-case');
      if (!m.name) errs.push('name is required');
      if (m.status !== 'playable' && m.status !== 'coming-soon') errs.push('status must be playable or coming-soon');
      if (m.status === 'playable' && !(typeof m.entry === 'string' && /^worlds\/[a-z0-9-]+\/[\w\-.\/]+\.html$/.test(m.entry))) errs.push('playable worlds need entry: worlds/<id>/<page>.html');
      if (list.some(function (w) { return w.id === m.id; })) errs.push('duplicate id ' + m.id);
    }
    if (errs.length) { console.error('[OASIS] world rejected:', (m && m.id) || m, errs); return false; }
    m.palette = m.palette || ['#0b1020', '#5ad1ff', '#ffffff'];
    m.order = typeof m.order === 'number' ? m.order : list.length;
    list.push(m);
    list.sort(function (a, b) { return a.order - b.order; });
    return true;
  };
  OASIS.worlds = {
    all: function () { return list.filter(function (w) { return !w.hidden; }); },
    everything: function () { return list.slice(); },
    get: function (id) { return list.find(function (w) { return w.id === id; }); }
  };
})(window.OASIS);
