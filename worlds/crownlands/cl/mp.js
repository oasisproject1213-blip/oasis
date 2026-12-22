/* Multiplayer provider for CROWNLANDS (see os/net/mp.js). Read-only. Knight forward = (sin yaw, cos yaw). */
(function () {
  if (!window.OASIS || !OASIS.mp) return;
  OASIS.mp.provider({
    world: 'crownlands',
    ctx: function () { return window.CLDBG && window.CLDBG.ctx; },
    local: function () {
      var D = window.CLDBG, k = D && D.knight; if (!k || !k.pos) return null;
      return { x: k.pos.x, y: k.pos.y, z: k.pos.z, yaw: k.yaw || 0, conv: 'p', kind: 1 };
    }
  });
})();
