/* Multiplayer provider for DIGITAL WILDS (see os/net/mp.js). Read-only. Hunter forward = (-sin yaw, -cos yaw); riding the Skiprunner = ground mount.
   Only reads the stable debug handle window.DWDBG (hunter.pos / hunter.yaw / hunter.riding / ctx). Never throws: if OASIS.mp
   (os/net/mp.js) is not loaded, or the world is not running yet, it simply does nothing, so offline/file:// solo play is untouched. */
(function () {
  'use strict';
  var tries = 0;
  function finite(v) { return typeof v === 'number' && isFinite(v); }
  function reg() {
    var O = window.OASIS;
    if (!O || !O.mp || typeof O.mp.provider !== 'function') { if (tries++ < 40) setTimeout(reg, 250); return; }
    try {
      O.mp.provider({
        world: 'digital-wilds',
        ctx: function () { var D = window.DWDBG; return (D && D.ctx) || null; },
        local: function () {
          var D = window.DWDBG, h = D && D.hunter, p = h && h.pos;
          if (!p || !finite(p.x) || !finite(p.z)) return null;
          var y = finite(p.y) ? p.y : 0;
          return { x: p.x, y: y, z: p.z, yaw: finite(h.yaw) ? h.yaw : 0, conv: 'n', kind: h.riding ? 0 : 1 };
        }
      });
    } catch (e) {}
  }
  reg();
})();
