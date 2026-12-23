// NEON DRIVE 0.6.0 — GAME FEEL. Trauma-squared camera shake, impact freeze-frames, high-speed rumble.
// Near-miss slow motion and speed zoom already exist in the base game. Alt+X turns camera effects off.
(()=>{'use strict';try{
 if(typeof THREE==='undefined'||!window.GFXM&&typeof cam==='undefined')return;
 const cfg={on:(()=>{try{return localStorage.getItem('nd_fx')!=='0'}catch(e){return true}})()};
 let tr=0,freeze=0,cool=0,clock=0,freezes=0;const off=new THREE.Vector3();
 const online=()=>!!(window.__mp&&window.__mp.session&&window.__mp.session.status==='online');
 const add=v=>{if(cfg.on&&v>0)tr=Math.min(1,tr+v)};
 const stop=s=>{if(!cfg.on||online()||cool>0)return;freeze=Math.max(freeze,s);cool=.9;freezes++};
 try{const c0=carHit;carHit=function(n){const ok=!onFoot&&!inShop&&run;const r=c0.apply(this,arguments);if(ok&&n>2){add(Math.min(.75,n/28));if(n>=10)stop(n>=18?.11:.07)}return r}}catch(e){}
 try{const h0=hurt;hurt=function(n){const r=h0.apply(this,arguments);if(onFoot)add(.3);return r}}catch(e){}
 try{const w0=wreck;wreck=function(a){const was=a&&a.wr;const r=w0.apply(this,arguments);if(a&&!was){const d=Math.hypot(a.x-pl.x,a.z-pl.z);if(d<70)add(.65*(1-d/70))}return r}}catch(e){}
 try{const k0=breakdown;breakdown=function(){const r=k0.apply(this,arguments);add(.85);if(cfg.on&&!online())CIN.slo(.7);return r}}catch(e){}
 const tk=CIN.tick;CIN.tick=d0=>{cool=Math.max(0,cool-d0);if(freeze>0){freeze-=d0;return d0*.04}return tk(d0)};
 const v0=view;view=function(dt){cam.position.sub(off);off.set(0,0,0);v0.apply(this,arguments);
  try{clock+=Math.min(.05,dt||0)+.001;tr=Math.max(0,tr-(dt||0)*1.5);
   if(!cfg.on||!run||inShop||mode===2||GAR.on||FLR.on)return;
   const t=performance.now()*.001,sh=tr*tr,sp=Math.abs(pl.v||0),ground=!onFoot&&!BT&&!PLN&&!FLY;
   const rum=ground&&sp>42?Math.min(.028,(sp-42)*.0011):0,a=sh*.42+rum;
   if(a<=0)return;
   off.set((Math.sin(t*47)+Math.sin(t*31.7))*.5*a,(Math.sin(t*53.3)+Math.sin(t*23.1))*.4*a,(Math.sin(t*41.9))*.5*a);
   cam.position.add(off);if(sh>.001)cam.rotateZ((Math.sin(t*37)+Math.sin(t*19.3))*.5*sh*.05)}catch(e){}};
 addEventListener('keydown',e=>{if(e.altKey&&(e.key==='x'||e.key==='X')){e.preventDefault();e.stopImmediatePropagation();cfg.on=!cfg.on;if(!cfg.on){tr=0;freeze=0}try{localStorage.setItem('nd_fx',cfg.on?'1':'0')}catch(x){}try{msg('CAMERA EFFECTS '+(cfg.on?'ON':'OFF'),'#7cf4ff')}catch(x){}}},true);
 window.__feel={cfg,add,stop,get trauma(){return tr},get freeze(){return freeze},get freezes(){return freezes},off};
 console.log('[feel+] camera shake + impact freeze ready');
}catch(e){console.warn('[feel+] disabled:',e)}})();
