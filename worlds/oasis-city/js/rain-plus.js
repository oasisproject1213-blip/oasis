/* NEON DRIVE classic · RAIN+ (0.5.12-dev) · plain script after tune-plus.js; js/game.js is unchanged. Original work.
   Rain on the glass. While it rains (the game's own RAIN setting under the settings gear):
     - cockpit (first-person) view: drops gather on the windscreen, the bigger ones run down in streaks, and two wipers sweep every few seconds and clear them
     - chase view: a few drops on the camera lens, thinning out when you slow down and stop
   Drawn on a small 2D canvas (half resolution) between the 3D view and the dashboard, so the dashboard pillars and the HUD stay on top and cost is tiny: about 70 drops
   at most. Not drawn in the shop, in the 2D map view, underground, on foot in a menu or when the game is slow. Off switch: settings gear, RAIN ON THE SCREEN (saved as nd_drops).
   Honest limits: flat 2D drawing, so the drops do not bend the picture behind them (no real refraction); the wipers are drawn as plain dark blades. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({S:()=>S,mode:()=>mode,run:()=>run,pl:()=>pl,dzTick:()=>dzTick}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 const dash=document.getElementById('dash');
 if(miss.length||!dash){console.warn('[rain+] skipped, missing:',miss.join(',')||'dash');return}
 let on=true;try{on=localStorage.getItem('nd_drops')!=='0'}catch(e){}
 const R={on,drops:[],w:0,h:0,wiper:-1,wt:0,next:2.5,errs:0,active:false,spawned:0,cleared:0,fps:60,force:0};
 const cv=document.createElement('canvas');cv.id='rain-glass';cv.style.cssText='position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;display:none';
 dash.parentNode.insertBefore(cv,dash);const x=cv.getContext('2d');
 const size=()=>{const w=Math.max(160,Math.round(innerWidth/2)),h=Math.max(100,Math.round(innerHeight/2));if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}R.w=cv.width;R.h=cv.height};
 const rnd=Math.random;
 const MAXFP=70,MAXCH=16;
 const spawn=(fp)=>{const big=rnd()<.2,r=big?3.6+rnd()*3.6:1.4+rnd()*2;R.drops.push({x:rnd()*R.w,y:rnd()*R.h*(fp?1:.9),r,vy:0,a:0,age:0,tr:[]});R.spawned++};
 // wiper: pivot below the screen, blade sweeps an arc; returns the polar test
 let last=performance.now(),fpsEma=60;
 const tick=(dt)=>{try{
  const now=performance.now(),real=Math.max(1,now-last);last=now;fpsEma=fpsEma*.92+(1000/real)*.08;R.fps=fpsEma;
  const fp=mode===1,vis=!!S.rain&&R.on&&run&&mode<2&&!(typeof inShop!=='undefined'&&inShop)&&!(typeof UG!=='undefined'&&UG)&&R.errs<3&&(R.force||fpsEma>24);
  if(vis!==R.active){R.active=vis;cv.style.display=vis?'block':'none';if(!vis){R.drops.length=0;x.clearRect(0,0,cv.width,cv.height)}}
  if(!vis)return;
  size();dt=Math.min(dt,.1);const v=Math.abs(pl.v||0),cap=fp?MAXFP:MAXCH;
  // spawn: more when moving fast
  const rate=(fp?7:1.6)*(.6+Math.min(1.4,v/25));let nS=rate*dt*30/ 30*30;let acc=(R._sa||0)+rate*dt*6;R._sa=acc%1;nS=Math.floor(acc);
  for(let i=0;i<nS&&R.drops.length<cap;i++)spawn(fp);
  // chase view: lens drops fade out when stopped
  const sp=Math.min(1,v/6);
  const W=R.w,H=R.h,px=W*.62,py=H*1.12,len=H*1.35;
  // wipers (cockpit only)
  if(fp){R.next-=dt;if(R.wiper<0&&R.next<=0){R.wiper=0;R.next=3.4+rnd()*1.2}
   if(R.wiper>=0){R.wiper+=dt/1.15;if(R.wiper>=2){R.wiper=-1}}}else R.wiper=-1;
  const wa=R.wiper<0?null:(R.wiper<1?R.wiper:2-R.wiper); // 0..1..0
  const ang=wa==null?0:Math.PI*.12+wa*Math.PI*.76; // left-to-right sweep angle of the blade measured from +x axis, around the pivot
  const dir=wa==null?null:R.wiper<1?1:-1;
  for(let i=R.drops.length-1;i>=0;i--){const d=R.drops[i];d.age+=dt;
   if(d.a<1)d.a=Math.min(1,d.a+dt*3);
   if(!fp){d.a-=dt*(.12+.5*(1-sp));if(d.a<=0){R.drops.splice(i,1);continue}}
   // big drops slowly start to run, faster when the car is quick
   if(d.r>3.4&&d.age>1.2+d.r*.2){d.vy+=(10+v*.9)*dt*(d.r/4);d.y+=d.vy*dt;d.r*=1-dt*.02;d.tr.push([d.x,d.y]);if(d.tr.length>10)d.tr.shift()}
   else if(fp&&v>12){d.x-=v*dt*.6;d.y-=(v-12)*dt*.15} // blown up and sideways when fast
   if(d.y>H+8||d.x<-8||d.r<1.2){R.drops.splice(i,1);continue}
   if(wa!=null){const ddx=d.x-px,ddy=d.y-py,rr=Math.hypot(ddx,ddy),th=Math.atan2(-ddy,ddx); // th in radians, up = positive
    const bl=Math.PI-ang; // blade angle from +x, going from right (small) to left (large)
    if(rr<len&&rr>H*.12){const wd=.09;const lo=Math.min(R._pa==null?bl:R._pa,bl)-wd,hi=Math.max(R._pa==null?bl:R._pa,bl)+wd;if(th>=lo&&th<=hi){R.drops.splice(i,1);R.cleared++}}}
  }
  R._pa=wa==null?null:Math.PI-ang;
  // draw
  x.clearRect(0,0,W,H);
  for(const d of R.drops){const a=Math.max(0,Math.min(1,d.a))*(fp?1:.85);if(a<=0)continue;
   if(d.tr.length>1){x.strokeStyle='rgba(200,220,255,'+(.26*a)+')';x.lineWidth=Math.max(1,d.r*.7);x.beginPath();x.moveTo(d.tr[0][0],d.tr[0][1]);for(let k=1;k<d.tr.length;k++)x.lineTo(d.tr[k][0],d.tr[k][1]);x.lineTo(d.x,d.y);x.stroke()}
   x.fillStyle='rgba(170,195,245,'+(.24*a)+')';x.beginPath();x.arc(d.x,d.y,d.r,0,6.283);x.fill();
   x.lineWidth=Math.max(.8,d.r*.28);x.strokeStyle='rgba(10,6,36,'+(.55*a)+')';x.beginPath();x.arc(d.x,d.y,d.r,.2,2.9);x.stroke();           // dark lower rim
   x.strokeStyle='rgba(240,248,255,'+(.8*a)+')';x.beginPath();x.arc(d.x,d.y,d.r,3.5,5.9);x.stroke();                                         // bright upper rim
   x.fillStyle='rgba(255,255,255,'+(.75*a)+')';x.beginPath();x.arc(d.x-d.r*.3,d.y-d.r*.35,Math.max(.6,d.r*.22),0,6.283);x.fill()}   // highlight
  if(wa!=null){const bl=Math.PI-ang,c=Math.cos(bl),s=Math.sin(bl);
   for(const f of[.0,.45]){x.strokeStyle='rgba(8,6,18,.92)';x.lineWidth=Math.max(2.5,H*.012);x.lineCap='round';x.beginPath();x.moveTo(px+c*len*(.12+f*.2),py-s*len*(.12+f*.2));x.lineTo(px+c*len*(.92-.0*f),py-s*len*(.92));x.stroke()}
   x.strokeStyle='rgba(47,243,255,.22)';x.lineWidth=1;x.beginPath();x.moveTo(px+c*len*.2,py-s*len*.2);x.lineTo(px+c*len*.92,py-s*len*.92);x.stroke()}
 }catch(e){R.errs++;R.active=false;try{cv.style.display='none'}catch(_){}if(R.errs<=3)console.warn('[rain+] frame error',e)}};
 dzTick.push(dt=>tick(dt));
 try{const set=document.getElementById('set');if(set){const l=document.createElement('label');l.innerHTML='Rain on the screen<input type="checkbox" id="sdrp">';const i=l.querySelector('input');i.checked=R.on;i.onchange=()=>{R.on=i.checked;try{localStorage.setItem('nd_drops',R.on?'1':'0')}catch(e){}};set.appendChild(l)}}catch(e){}
 window.__rain=R;R.tick=tick;R.cv=cv;
 console.log('[rain+] rain on the glass ready');
}catch(e){console.warn('[rain+] disabled:',e)}})();
