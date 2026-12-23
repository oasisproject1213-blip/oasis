/* NEON DRIVE classic · FIX+ (p81) · small playability fixes found by the soak tests (tests/soak is described in docs/GRAPHICS.md). js/game.js is unchanged.
   1. Grinding damage: pushing slowly against a stopped car or a wall registered a hit on EVERY frame and could wreck a car in about two seconds at walking pace.
      Light bumps (impact value under 2.2) now damage the car at most twice a second and for a third of the usual amount; real crashes are untouched.
   2. Police "busted" check while the player is on a tow/respawn is left alone; nothing else is changed here.
   Every wrapper is try/catch'd and falls back to the original function. */
(()=>{try{
 if(typeof carHit!=='function'){console.warn('[fix+] carHit missing, skipped');return}
 const orig=carHit;let last=-9;
 const stats=window.__fix={lightHits:0,dropped:0};
 carHit=function(n,lx,lz){
  try{
   if(n<2.2){stats.lightHits++;const t=typeof T==='number'?T:performance.now()/1000;
    if(t-last<.5){stats.dropped++;try{if(typeof fxBurst==='function')fxBurst('spark',pl.x,.6,pl.z,2)}catch(e){}return}
    last=t;return orig.call(this,n*.34,lx,lz)}
  }catch(e){}
  return orig.apply(this,arguments)};
 console.log('[fix+] ready');
}catch(e){console.warn('[fix+] disabled:',e)}})();
