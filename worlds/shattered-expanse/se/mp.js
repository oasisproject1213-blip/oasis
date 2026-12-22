/* Multiplayer provider for SHATTERED EXPANSE (see os/net/mp.js). Read-only. Forward = (sin yaw, cos yaw). Riding the sand-skiff = air/skiff craft. */
(function () {
  if (!window.OASIS || !OASIS.mp) return;
  OASIS.mp.provider({
    world: 'shattered-expanse',
    ctx: function () { return window.SEDBG && window.SEDBG.ctx; },
    local: function () {
      var D = window.SEDBG, h = D && D.hero; if (!h || !h.pos) return null;
      var s = D.skiff, ride = !!(h.riding && s && s.pos), o = ride ? s : h;
      return { x: o.pos.x, y: o.pos.y, z: o.pos.z, yaw: o.yaw || 0, conv: 'p', kind: ride ? 2 : 1 };
    }
  });
})();
