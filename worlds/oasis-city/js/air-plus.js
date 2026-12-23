/* NEON DRIVE classic · AIR+ (0.5.2-dev) · plain script after highways-plus.js; js/game.js is unchanged. Original code only (fictional air force, no real insignia).
   1. More aircraft in the sky: the game's ambient-plane list (PAI) gets extra airliners in new liveries, two military Viper T-1 patrol pairs (flying in
      formation, banked hard in the turns, afterburners lit) and one olive-drab Haulcat transport. They use the game's own mkPlane / plAiPose / plProps,
      so map icons, distance culling and engine sound come for free. They fly well above every building and deck (>= 260 m) and cannot be hit.
   2. Air support at 5-6 wanted stars (needs WANTED+): a Viper strafing run. The jet comes in, homes on you until ~300 m, then releases a stick of three
      telegraphed strikes (WANTED+'s own red-ring warning, about 1.3 s) that land under its flight path as it passes. Steer sideways and they miss.
      Dodging a run is worth street-cred XP and counts toward achievements. No cash or credits are awarded anywhere in this script.
   Everything is wrapped in try/catch; if a game internal is missing the script logs a warning and the game runs unchanged. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({PAI:()=>PAI,PTY:()=>PTY,mkPlane:()=>mkPlane,plAiPose:()=>plAiPose,plQ:()=>plQ,plProps:()=>plProps,dzTick:()=>dzTick,sc:()=>sc,pl:()=>pl,msg:()=>msg,cam:()=>cam,T:()=>T}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[air+] skipped, missing:',miss.join(','));return}
 const PI2=Math.PI*2,rnd=Math.random;
 // ---- persistent stats
 const S=(()=>{const d={dodged:0,seen:{},runs:0};try{Object.assign(d,JSON.parse(localStorage.getItem('nd_air')||'{}'))}catch(e){}return d})();
 const sv=()=>{try{localStorage.setItem('nd_air',JSON.stringify(S))}catch(e){}};
 // ---- 1. extra ambient aircraft (pushed into the game's PAI list)
 const GREY={b:0x6f7785,a:0x2c3a30,n:0xff3c6e},OLIVE={b:0x58634c,a:0x2a2f26,n:0xffb000};
 const add=(ty,pal,cx,cz,R,v,al,a0,o)=>{const m=mkPlane(ty,pal);sc.add(m);const T_=PTY[ty];
  const e=Object.assign({o:m,T:T_,cx,cz,R,a:a0,al,w:v/R,x:0,y:0,z:0,h:0},o||{});PAI.push(e);plAiPose(e,0);return e};
 const MIL=[];
 try{
  // civil: new liveries on high, wide orbits
  add('liner',{b:0xf2f4fa,a:0x00e5ff,n:0x00e5ff},-300,100,2300,120,560,2.2);
  add('liner',{b:0xf5efe0,a:0xff7a1a,n:0xff7a1a},500,-200,1950,-110,610,5.0);
  add('biz',{b:0x1d2030,a:0xff2bd6,n:0xff2bd6},0,300,1500,-150,330,.9);
  // military: two patrol pairs (lead + wingman share the angular rate so the formation holds) and one transport
  const pair=(cx,cz,R,v,al,a0,nm)=>{const L=add('trn',GREY,cx,cz,R,v,al,a0,{bk:.75,mil:nm+'-1',burn:1});
   const W=add('trn',GREY,cx,cz,R+34,v,al-9,a0-.024,{bk:.75,mil:nm+'-2',burn:1});W.w=L.w;MIL.push(L,W)};
  pair(-200,-150,1700,175,300,1.0,'RAVEN');
  pair(300,250,2100,-190,350,3.9,'HAWK');
  MIL.push(add('cargo',OLIVE,0,0,2800,62,480,0.4,{mil:'ATLAS-1',burn:0}));
 }catch(e){console.warn('[air+] patrol setup failed',e)}
 // the game poses PAI planes on a plain circle with a gentle bank; give the military ones a harder bank
 const pose0=plAiPose;
 plAiPose=function(a,dt){pose0(a,dt);if(a.bk)a.o.quaternion.copy(plQ(a.h,.04,-Math.sign(a.w)*a.bk))};
 // ---- 2. air support strafing runs
 const SJ=[];let cd=20,wrnT=0,runsThisStar=0;
 const lvl=()=>{try{return window.__wp?window.__wp.lvl:0}catch(e){return 0}};
 const dirOf=h=>[Math.sin(h),-Math.cos(h)];
 const spawnRun=()=>{
  const px=pl.x+(pl.v||0)*Math.cos(pl.h)*2,pz=pl.z+(pl.v||0)*Math.sin(pl.h)*2;
  const ang=rnd()*PI2,D=1500,sx=px+Math.cos(ang)*D,sz=pz+Math.sin(ang)*D;
  const h=Math.atan2(px-sx,-(pz-sz)),m=mkPlane('trn',GREY);sc.add(m);
  const j={o:m,x:sx,z:sz,y:150,h,v:205,rel:0,age:0,hits:[],pend:[],judged:0};SJ.push(j);
  m.position.set(j.x,j.y,j.z);m.quaternion.copy(plQ(h,0,0));
  try{msg('AIR SUPPORT INBOUND — Viper strafing run','#ff3b3b')}catch(e){}
  S.runs++;sv()};
 const stepRun=(j,dt)=>{
  j.age+=dt;const dx=pl.x-j.x,dz=pl.z-j.z,d=Math.hypot(dx,dz);
  if(!j.rel){ // home on the player until close, then fly straight and drop the stick
   if(d>300){const want=Math.atan2(dx,-dz);let e=want-j.h;e=Math.atan2(Math.sin(e),Math.cos(e));j.h+=Math.max(-.35*dt,Math.min(.35*dt,e))}
   if(d<270||j.age>14){j.rel=1;const dr=dirOf(j.h),lead=j.v*1.3;
    for(let k=0;k<3;k++){const tx=j.x+dr[0]*(lead+k*34),tz=j.z+dr[1]*(lead+k*34);j.hits.push([tx,tz]);
     j.pend.push([k*.17,tx,tz])}
    j.relT=j.age}}
  while(j.pend.length&&j.rel&&j.age-j.relT>=j.pend[0][0]){const q=j.pend.shift();try{window.__wp.strike(q[1],q[2])}catch(e){}}
  const dr=dirOf(j.h);j.x+=dr[0]*j.v*dt;j.z+=dr[1]*j.v*dt;
  j.y=150+(j.rel?Math.min(60,(j.age-j.relT)*22):0); // pulls up after the pass
  j.o.position.set(j.x,j.y,j.z);j.o.quaternion.copy(plQ(j.h,j.rel?.18:-.03,0));
  plProps(j.o,1,.95,dt,0,0,0,0,T+j.age*7);
  if(j.rel&&!j.judged&&j.age-j.relT>2.6){j.judged=1; // judge: any impact point within 14 m of you counts as a hit
   let hit=0;for(const q of j.hits)if(Math.hypot(q[0]-pl.x,q[1]-pl.z)<14)hit=1;
   if(!hit&&run){S.dodged++;sv();try{PRG.xp(20)}catch(e){}msg('Strafing run dodged  +20 XP','#00e5ff')}}
  return d>2600&&j.age>6||j.age>30};
 const killRun=j=>{try{sc.remove(j.o)}catch(e){}const i=SJ.indexOf(j);if(i>=0)SJ.splice(i,1)};
 // ---- per-frame tick
 dzTick.push((dt,t)=>{try{
  // spotting the patrol jets (distinct names) for the achievement
  for(const a of MIL){if(!a.mil||a.burn===0)continue;if(!S.seen[a.mil]&&a.o.visible&&Math.hypot(a.x-pl.x,a.z-pl.z)<900){S.seen[a.mil]=1;sv();msg('Patrol jet spotted: '+a.mil,'#ff7a1a')}}
  // afterburner flicker on the jets (the game's own loop runs plProps at idle power)
  for(const a of MIL)if(a.burn&&a.o.visible)plProps(a.o,.95,.9,0,0,0,0,0,t+a.a*7);
  const L=lvl(),on=run&&!(typeof inShop!=='undefined'&&inShop)&&!(typeof PLN!=='undefined'&&PLN);
  if(L>=5&&on){cd-=dt;if(cd<=0&&SJ.length<1){spawnRun();cd=L>=6?11+rnd()*5:18+rnd()*6}}
  else if(L<5){cd=Math.max(cd,12)} // fresh 5-star gets a short grace period
  for(let i=SJ.length-1;i>=0;i--)if(stepRun(SJ[i],dt))killRun(SJ[i]);
  // wanted level fell or you got busted: send the jets home
  if(L<5&&SJ.length&&SJ.every(j=>j.rel||j.age>3))for(const j of SJ.slice())killRun(j);
 }catch(e){if(!window.__airE){window.__airE=e;console.warn('[air+] tick error',e)}}});
 // radar: patrol jets show as orange blips when near
 try{if(typeof EV!=='undefined'&&EV.blips){const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{for(const a of MIL)if(a.burn&&Math.hypot(a.x-pl.x,a.z-pl.z)<1400)blip(a.x,a.z,'#ff7a1a',3,'d',1);for(const j of SJ)blip(j.x,j.z,'#ff3b3b',4,'d',1)}catch(e){}}}}catch(e){}
 // achievements
 try{const PL=window.__plus;if(PL&&PL.AC){PL.AC.push(
  ['ap1','Air Show','Spot all four patrol jets up close.',()=>['RAVEN-1','RAVEN-2','HAWK-1','HAWK-2'].every(k=>S.seen[k])],
  ['ap2','Bogey Dodged','Dodge a strafing run at 5+ stars.',()=>S.dodged>=1],
  ['ap3','Hard To Hit','Dodge ten strafing runs.',()=>S.dodged>=10]);if(PL.lab)PL.lab()}}catch(e){}
 window.__air={MIL,SJ,S,spawnRun,get cd(){return cd},setCd(v){cd=v}};
 console.log('[air+] +'+(PAI.length-4)+' ambient aircraft ('+MIL.length+' military), air support at 5 stars');
}catch(e){console.warn('[air+] disabled:',e)}})();
