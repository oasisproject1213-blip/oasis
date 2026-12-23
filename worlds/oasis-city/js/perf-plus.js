/* NEON DRIVE classic · PERF+ (p73) · plain script, loaded after gfx-plus.js; js/game.js is unchanged.
   Measured on the unmodified game (headless, 640x360): ~2,500 draw calls and ~5.6 M triangles per frame, 1,779 shadow casters, 2048 px sun shadow
   re-rendered every frame. Almost all the cost is on the GPU side, so this file works there:
   1. Frame-rate governor ("auto performance", on by default): watches the real frame rate; when it stays under ~48 fps it steps down a tier,
      and only steps back up after a long stable spell (the wait doubles if stepping up makes it drop again, so it never oscillates).
        tier 1  sun shadow refreshed every 2nd frame, headlight beams off
        tier 2  shadow every 3rd frame, motion blur off, neon haze uses fewer samples
        tier 3  shadow every 4th frame, neon haze and depth of field off (photo mode and the cinema camera still get depth of field)
      The game's own adaptive render scale keeps running on top of this.
   2. FPS counter (off by default): top right, shows fps and the current tier.
   Settings are stored in localStorage 'nd_perf' and appear under GRAPHICS. If anything is missing the script exits and the game runs as before. */
(()=>{try{
 if(typeof ren==='undefined'||typeof GFXM==='undefined'||typeof tileCull!=='function'){console.warn('[perf+] skipped: game internals missing');return}
 const gov=GFXM.gov=GFXM.gov||{tier:0,auto:1,fps:60};
 let O={auto:1,show:0};try{Object.assign(O,JSON.parse(localStorage.getItem('nd_perf')||'{}'))}catch(e){}
 const save=()=>{try{localStorage.setItem('nd_perf',JSON.stringify(O))}catch(e){}};
 gov.auto=O.auto?1:0;
 // ---- fps meter + governor
 const el=document.createElement('div');el.style.cssText='position:fixed;right:10px;top:64px;z-index:40;font:700 11px/1.2 ui-monospace,monospace;color:#9dffb0;background:rgba(0,0,0,.55);border-radius:6px;padding:3px 7px;pointer-events:none;display:none';document.body.appendChild(el);
 const T0=performance.now();let last=T0,ema=60,tick=T0,lockUntil=0,upDelay=20000,goodSince=0,lastRise=-1e9,lastDrop=-1e9,tell=0;
 const loop=t=>{const dt=t-last;last=t;
  if(dt>0&&dt<2000&&!document.hidden)ema+=(1000/dt-ema)*.07;
  if(t-tick>=1000){tick=t;gov.fps=ema;
   if(O.show){el.style.display='block';el.textContent=Math.round(ema)+' fps · T'+gov.tier+(gov.auto?'':' (auto off)')}else el.style.display='none';
   const live=typeof run!=='undefined'&&run&&!document.hidden&&t-T0>15000;     // ignore load-time shader compiles
   if(!gov.auto){gov.tier=0}
   else if(live){
    if(ema<48&&gov.tier<3&&t>lockUntil){gov.tier++;lockUntil=t+4000;goodSince=0;if(t-lastRise<12000)upDelay=Math.min(300000,upDelay*2);lastDrop=t;
     if(!tell||t-tell>60000){tell=t;try{msg('PERFORMANCE: easing effects to hold the frame rate (tier '+gov.tier+')','#9dffb0')}catch(e){}}}
    else if(ema>57&&gov.tier>0){if(!goodSince)goodSince=t;if(t-goodSince>upDelay&&t>lockUntil){gov.tier--;lastRise=t;goodSince=0;lockUntil=t+4000}}
    else if(ema<=57)goodSince=0;
    if(t-lastDrop>90000&&upDelay>20000)upDelay=20000;}}
  requestAnimationFrame(loop)};
 requestAnimationFrame(loop);
 // ---- shadow cadence: the sun shadow pass re-draws ~1,800 casters; under load refresh it less often
 const cad=[1,2,3,4];let fr=0;
 const tc0=tileCull;
 tileCull=function(){const r=tc0.apply(this,arguments);
  try{const sm=ren.shadowMap,n=cad[gov.tier]||1;
   if(sm&&sm.enabled){if(n===1){if(sm.autoUpdate===false)sm.autoUpdate=true}else{sm.autoUpdate=false;fr++;if(fr%n===0)sm.needsUpdate=true}}}catch(e){}
  return r};
 // ---- settings UI
 const ui=()=>{const a=document.getElementById('gbm')||document.getElementById('gad');if(!a||document.getElementById('gpa'))return !!document.getElementById('gpa');
  a.parentElement.insertAdjacentHTML('afterend','<label>Auto performance (eases effects when fps drops)<input type="checkbox" id="gpa"'+(O.auto?' checked':'')+'></label><label>Show FPS counter<input type="checkbox" id="gpf"'+(O.show?' checked':'')+'></label>');
  document.getElementById('gpa').onchange=e=>{O.auto=+e.target.checked;gov.auto=O.auto;save()};document.getElementById('gpf').onchange=e=>{O.show=+e.target.checked;save()};return true};
 let tries=0;const iv=setInterval(()=>{if(ui()||++tries>60)clearInterval(iv)},500);
 window.__perf={O,gov};
 console.log('[perf+] governor ready');
}catch(e){console.warn('[perf+] disabled:',e)}})();
