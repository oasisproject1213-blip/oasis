/* NEON DRIVE classic · MIRROR+ (0.5.9-dev) · plain script after bay-plus.js; js/game.js is unchanged. Original work.
   In the first-person cockpit view the two side mirrors and the rear-view mirror of the dashboard were empty black boxes. This gives them live pictures: three small extra
   renders of the scene looking backwards (left and right wing mirrors, and a wide centre mirror), drawn about 12 times a second into small render targets, read back and
   shown on little canvases that sit under the dashboard frame and are flipped like real mirrors. Only runs in first-person view while driving; costs nothing in the other views.
   It protects the frame rate: if the game is running slowly the mirrors switch themselves off (and back on after a calm spell). Turn them off under the settings gear
   (COCKPIT MIRRORS). Plain car/bike view only: not in the shop, on foot or in a vehicle the game draws without a dashboard.
   Honest limits: the mirror picture is a plain render (no bloom, no colour grade, no haze post-pass), so it looks a little flatter than the main view. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({ren:()=>ren,sc:()=>sc,cam:()=>cam,pl:()=>pl,pm:()=>pm,CARS:()=>CARS,ci:()=>ci,mode:()=>mode,run:()=>run,GFXM:()=>GFXM}))try{if(f()===undefined||f()===null)miss.push(n)}catch(e){miss.push(n)}
 const dash=document.getElementById('dash'),svg=dash&&dash.querySelector('svg');
 if(miss.length||!svg){console.warn('[mirror+] skipped, missing:',miss.join(',')||'dash');return}
 const T3=THREE,rects=[...svg.querySelectorAll('rect')];
 const find=(x,y)=>rects.find(r=>+r.getAttribute('x')===x&&+r.getAttribute('y')===y);
 const defs=[{k:'L',el:find(30,520),w:256,h:144,fov:42,sd:-1},{k:'R',el:find(1414,520),w:256,h:144,fov:42,sd:1},{k:'C',el:find(660,34),w:320,h:72,fov:55,sd:0}];
 if(defs.some(d=>!d.el)){console.warn('[mirror+] skipped: dash rectangles not found');return}
 let on=true;try{on=localStorage.getItem('nd_mir')!=='0'}catch(e){}
 const S={on,fps:60,slow:0,frames:0,errs:0,drawn:0,active:false,ms:0};
 const fills=defs.map(d=>d.el.getAttribute('fill'));
 // canvases just above the dashboard drawing (below the buttons)
 for(const d of defs){const c=document.createElement('canvas');c.width=d.w;c.height=d.h;c.className='nd-mir';c.style.cssText='position:fixed;display:none;pointer-events:none;background:#06040e;transform:scale(-1,-1);overflow:hidden;z-index:5;outline:3px solid #00f0ff;outline-offset:-1px;box-shadow:0 0 14px #00f0ff66;filter:brightness(.6) contrast(1.2) saturate(1.25)';
  d.c=c;d.x=c.getContext('2d');d.img=d.x.createImageData(d.w,d.h);d.buf=new Uint8Array(d.w*d.h*4);
  d.rt=new T3.WebGLRenderTarget(d.w,d.h,{minFilter:T3.LinearFilter,magFilter:T3.LinearFilter,format:T3.RGBAFormat,type:T3.UnsignedByteType,depthBuffer:true,stencilBuffer:false});
  d.rt.texture.encoding=T3.sRGBEncoding;d.cam=new T3.PerspectiveCamera(d.fov,d.w/d.h,.4,1100);
  dash.parentNode.insertBefore(c,dash.nextSibling)}
 const setFrames=vis=>{defs.forEach((d,i)=>{d.el.setAttribute('fill',vis?'none':fills[i]==null?'#06040e':fills[i]);d.c.style.display=vis?'block':'none'})};
 const place=()=>{for(const d of defs){const r=d.el.getBoundingClientRect();if(!r.width)continue;const s=d.c.style;s.left=r.left+'px';s.top=r.top+'px';s.width=r.width+'px';s.height=r.height+'px';s.borderRadius=(+d.el.getAttribute('rx')||8)*(r.width/ +d.el.getAttribute('width'))+'px';d.cam.aspect=r.width/r.height;d.cam.updateProjectionMatrix()}};
 const v3=new T3.Vector3();
 const render=()=>{
  const h=pl.h,fx=Math.sin(h),fz=-Math.cos(h),rx=Math.cos(h),rz=Math.sin(h),c=CARS[ci]||[],W=c[4]||1.9,gy=(typeof TER!=='undefined'&&TER.cy)||0,eye=gy+Math.max(.8,Math.min(1.5,(c[5]||1.4)*.62));
  const cur=ren.getRenderTarget(),sm=ren.shadowMap,sa=sm.autoUpdate,sn=sm.needsUpdate,xr=ren.xr&&ren.xr.enabled;
  sm.autoUpdate=false;sm.needsUpdate=false;
  try{for(const d of defs){const k=d.cam;
    if(d.sd){k.position.set(pl.x+rx*d.sd*(W/2+.12)+fx*.3,eye,pl.z+rz*d.sd*(W/2+.12)+fz*.3);v3.set(k.position.x-fx+rx*d.sd*.22,eye-.03,k.position.z-fz+rz*d.sd*.22)}
    else{k.position.set(pl.x-fx*.2,eye+.08,pl.z-fz*.2);v3.set(k.position.x-fx,eye+.02,k.position.z-fz)}
    k.lookAt(v3);k.updateMatrixWorld(true);
    ren.setRenderTarget(d.rt);ren.clear();ren.render(sc,k);
    ren.readRenderTargetPixels(d.rt,0,0,d.w,d.h,d.buf);d.img.data.set(d.buf);d.x.putImageData(d.img,0,0)}
  S.drawn++}
  finally{ren.setRenderTarget(cur);sm.autoUpdate=sa;sm.needsUpdate=sn}};
 let last=performance.now(),acc=0,n=0;
 const tick=()=>{try{
  const now=performance.now(),dt=now-last;last=now;S.fps=S.fps*.92+(1000/Math.max(1,dt))*.08;
  const want=S.on&&mode===1&&run&&typeof inShop!=='undefined'&&!inShop&&!(typeof onFoot!=='undefined'&&onFoot)&&!(typeof CIN!=='undefined'&&CIN.on)&&dash.style.display!=='none'&&S.errs<3;
  // frame-rate guard: below ~28 fps for a second -> off; back on after 4 s above 40 fps
  if(S.force){S.fps=60;S.slow=0}
  if(want){if(S.fps<28)S.slow=Math.min(S.slow+dt,3000);else if(S.fps>40)S.slow=Math.max(S.slow-dt*.25,0)}
  const ok=want&&S.slow<1000;
  if(ok!==S.active){S.active=ok;setFrames(ok);if(ok)place()}
  if(!ok)return;
  acc+=dt;if(acc<80)return;acc=0;if(++n%30===1)place();
  const t0=performance.now();render();S.ms=S.ms*.9+(performance.now()-t0)*.1}catch(e){S.errs++;S.active=false;try{setFrames(false)}catch(_){}if(S.errs<=3)console.warn('[mirror+] frame error',e)}};
 // run after the game's own render each frame
 if(typeof GFXM.frame==='function'){const f0=GFXM.frame;GFXM.frame=function(){const r=f0.apply(this,arguments);tick();return r}}
 else{const f=()=>{requestAnimationFrame(f);tick()};requestAnimationFrame(f)}
 addEventListener('resize',()=>{if(S.active)place()});
 // settings gear switch
 try{const set=document.getElementById('set');if(set){const l=document.createElement('label');l.innerHTML='Cockpit mirrors<input type="checkbox" id="smir">';const i=l.querySelector('input');i.checked=S.on;i.onchange=()=>{S.on=i.checked;try{localStorage.setItem('nd_mir',S.on?'1':'0')}catch(e){}};set.appendChild(l)}}catch(e){}
 window.__mirror=S;S.defs=defs;S.render=render;S.place=place;S.setFrames=setFrames;
 console.log('[mirror+] cockpit mirrors ready');
}catch(e){console.warn('[mirror+] disabled:',e)}})();
