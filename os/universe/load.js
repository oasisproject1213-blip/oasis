/* OASIS living universe loader. One line in a world's index.html, after the kit scripts and before the world's own:
     <script src="../../os/universe/load.js"></script>
   Writes the script tags in place, so everything here is ready before the world starts (works from file://, no build). */
(function (d) {
  var me = d.currentScript.src, B = me.replace(/universe\/load\.js.*$/, ''), O = window.OASIS;      // B = .../os/
  if (!O || O.universe || !O.Kit) { if (!O || !O.Kit) console.warn('[universe] load.js goes after core, account, wallet and kit'); return; }
  function js(p) { d.write('<script src="' + B + p + '"><\/script>'); }
  d.write('<link rel="stylesheet" href="' + B + 'universe/universe.css">');
  if (!O.registerWorld) js('js/worlds.js');
  if (!O.art) js('js/icons.js');
  ['universe', 'traveller', 'gateway', 'link', 'atlas-flat', 'atlas'].forEach(function (f) { js('universe/' + f + '.js'); });
})(document);
