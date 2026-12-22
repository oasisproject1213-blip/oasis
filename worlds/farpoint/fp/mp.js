/* Multiplayer provider for FARPOINT (see os/net/mp.js). Read-only. Players see each other only ON FOOT on the SAME planet or moon
   (zone = the surface id). In space, aboard the ship, or in a menu you are hidden: ship positions use a different frame and are not shared yet.
   Forward = (sin yaw, cos yaw). */
(function () {
  if (!window.OASIS || !OASIS.mp) return;
  function zoneOf(id) { var n = 1; for (var i = 0; i < String(id).length; i++) n = (n * 31 + String(id).charCodeAt(i)) % 60000; return n + 1; }
  OASIS.mp.provider({
    world: 'farpoint',
    ctx: function () { return window.FPDBG && window.FPDBG.ctx; },
    local: function () {
      var D = window.FPDBG; if (!D || !D.ft || !D.ft.pos) return null;
      var surf = D.surf, ok = D.mode === 'surface' && D.onFoot && surf;
      if (!ok) return { x: 0, y: 0, z: 0, yaw: 0, conv: 'p', kind: 7, zone: 0, hidden: true };
      return { x: D.ft.pos.x, y: D.ft.pos.y, z: D.ft.pos.z, yaw: D.ft.yaw || 0, conv: 'p', kind: 1, zone: zoneOf(surf.id) };
    }
  });
})();
