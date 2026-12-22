/* Multiplayer provider for AETHERREACH (see os/net/mp.js). Read-only. Forward = (sin yaw, cos yaw). Skiff or glide = air craft. */
(function () {
  if (!window.OASIS || !OASIS.mp) return;
  OASIS.mp.provider({
    world: 'aetherreach',
    ctx: function () { return window.ARDBG && window.ARDBG.ctx; },
    local: function () {
      var D = window.ARDBG; if (!D || !D.player || !D.player.pos) return null;
      var pl = D.player, sk = D.skiff, fly = !!(sk && sk.piloted), o = fly ? sk : pl;
      return { x: o.pos.x, y: o.pos.y, z: o.pos.z, yaw: o.yaw || 0, conv: 'p', kind: fly || pl.state === 'glide' ? 2 : 1 };
    }
  });
})();
