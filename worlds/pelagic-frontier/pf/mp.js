/* Multiplayer provider for PELAGIC FRONTIER (see os/net/mp.js). Read-only. The diver is hidden while you pilot the Wren.
   Forward = (sin yaw, cos yaw). Depth is negative y. */
(function () {
  if (!window.OASIS || !OASIS.mp) return;
  OASIS.mp.provider({
    world: 'pelagic-frontier',
    ctx: function () { return window.PFDBG && window.PFDBG.ctx; },
    local: function () {
      var D = window.PFDBG; if (!D || !D.wren || !D.diver) return null;
      var piloting = D.diver.visible === false, ship = D.shp && D.shp.sailing, o = ship ? D.shp.kestrel : piloting ? D.wren : D.diver;
      return { x: o.pos.x, y: o.pos.y, z: o.pos.z, yaw: o.yaw || 0, conv: 'p', kind: piloting ? 3 : 1 };
    }
  });
})();
