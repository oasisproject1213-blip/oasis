/* NEON DRIVE classic · RACE+ (0.5.5-dev) · plain script after air-plus.js; js/game.js is unchanged. Original courses.
   Adds a second, self-contained race engine next to the game's own RACE: BOAT RACES and more STREET RACES, with three rivals each.
     BOAT   · KAISEI BOW LOOP (inner harbour, past the carrier's bow, 2 laps) · HARBOUR DASH (inside the breakwaters, 2 laps) · BREAKWATER GP (open sea, 1 lap)
     STREET · KAZE RIDGE CIRCUIT (hill circuit, see ridge-plus.js) · GRID LOCK SPRINT (a 3x3-block ring on the street grid, 2 laps) · EAST-WEST EXPRESS (a long out-and-back on the city's outer streets, 1 lap)
   How: take a boat from a pier (F) and sail into a glowing ring in the water (or drive into a street-race ring) and hold still for a second. 3-2-1, then pass every
   numbered gate in order (the next gate is the bright one). Rivals are kinematic racers that follow the gates, slow for corners and are rubber-banded to your speed, so
   they stay in the race without cheating wildly. Finish rank pays STREET-CRED XP and sets a best time; no cash or credits are paid by this script.
   Rivals do not collide with you or with scenery (their lines are validated against the harbour's solid boxes at start-up). Leaving the boat or car abandons the race.
   Everything is validated first; if anything is missing the script adds nothing and the game runs unchanged. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({dzTick:()=>dzTick,pl:()=>pl,sc:()=>sc,P:()=>P,E:()=>E,HB:()=>HB,mkBoat:()=>mkBoat,btPose:()=>btPose,btWv:()=>btWv,btWake:()=>btWake,btWakeSet:()=>btWakeSet,BTY:()=>BTY,mkc:()=>mkc,CARS:()=>CARS,msg:()=>msg,T:()=>T,RACE:()=>RACE}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[race+] skipped, missing:',miss.join(','));return}
 const T3=THREE,PI=Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),Q=HB.QZ,WL=HB.WL;
 const S=(()=>{const d={best:{},wins:{},fin:0};try{Object.assign(d,JSON.parse(localStorage.getItem('nd_rp')||'{}'))}catch(e){}return d})();
 const sv=()=>{try{localStorage.setItem('nd_rp',JSON.stringify(S))}catch(e){}};
 // ---------------------------------------------------------------- courses. pts = gates in order; loop courses wrap around.
 const th=(x,z)=>{try{return (z<-1560||x<-1560)?TER.h(x,z):0}catch(e){return 0}};
 const rect=(x0,x1,z0,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
 const COURSES=[
  {id:'bk',mode:'boat',nm:'KAISEI BOW LOOP',jp:'カイセイ・ループ',pts:rect(-300,300,Q+410,Q+510),loop:1,laps:2,xp:150,col:0x00e5ff,hx:'#00e5ff',gr:15},
  {id:'bh',mode:'boat',nm:'HARBOUR DASH',jp:'ハーバー・ダッシュ',pts:rect(-700,700,Q+620,Q+700),loop:1,laps:2,xp:190,col:0xff2bd6,hx:'#ff2bd6',gr:17},
  {id:'bg',mode:'boat',nm:'BREAKWATER GP',jp:'防波堤GP',pts:rect(-700,700,Q+820,Q+1200),loop:1,laps:1,xp:260,col:0xffd04a,hx:'#ffd04a',gr:20},
  {id:'sg',mode:'car',nm:'GRID LOCK SPRINT',jp:'グリッドロック',pts:rect(-3*P,0*P,-3*P,0*P).map(p=>[p[0]+0,p[1]+0]),loop:1,laps:2,xp:150,col:0x7dff6a,hx:'#7dff6a',gr:13},
  {id:'ew',mode:'car',nm:'EAST-WEST EXPRESS',jp:'東西エクスプレス',pts:[[-1360,-1040],[1040,-1040],[1040,-880],[-1360,-880]],loop:1,laps:1,xp:240,col:0xff7a1a,hx:'#ff7a1a',gr:15}];
 // street courses run on street centre lines: snap gates to the grid
 for(const c of COURSES)if(c.mode==='car'&&c.id!=='rr'){c.pts=c.pts.map(p=>[Math.round(p[0]/P)*P,Math.round(p[1]/P)*P]);}
 // KAZE RIDGE CIRCUIT (ridge-plus.js): gates every ~56 m round the hill circuit, starting on the south straight
 if(window.__ridge&&window.__ridge.loop&&window.__ridge.loop.length>40){const R=window.__ridge,P=R.loop;const s0=R.startIdx|0;
  const pts=[];for(let k=0;k<P.length;k+=14)pts.push(P[(s0+k)%P.length].slice());COURSES.push({id:'rr',mode:'car',nm:'KAZE RIDGE CIRCUIT',jp:'風嶺サーキット',pts,loop:1,laps:2,xp:230,col:0xffb060,hx:'#ffb060',gr:16})}
 for(const c of COURSES){const W=c.pts,m=W.length;c.W=W;c.m=m;c.len=W.map((p,i)=>{const b=W[(i+1)%m];return Math.hypot(b[0]-p[0],b[1]-p[1])});c.L=c.len.reduce((a,b)=>a+b,0);c.tot=c.laps*m;
  c.lim=W.map((p,i)=>{const a=W[(i-1+m)%m],b=W[(i+1)%m],a1=Math.atan2(p[0]-a[0],-(p[1]-a[1])),a2=Math.atan2(b[0]-p[0],-(b[1]-p[1])),d=Math.abs(((a2-a1+3*PI)%(2*PI))-PI);return d<.1?999:Math.max(c.mode==='boat'?10:16,(c.mode==='boat'?36:42)-d*(c.mode==='boat'?20:26))});
  const g=new T3.Group(),y0=c.mode==='boat'?WL+.35:.3;
  const ring=new T3.Mesh(new T3.TorusGeometry(c.mode==='boat'?9:7,.45,8,40),new T3.MeshBasicMaterial({color:c.col,transparent:true,opacity:.9,blending:T3.AdditiveBlending,depthWrite:false,fog:false}));ring.rotation.x=PI/2;ring.position.y=y0;g.add(ring);
  const beam=new T3.Mesh(new T3.CylinderGeometry(8.4,8.4,70,20,1,true),new T3.MeshBasicMaterial({color:c.col,transparent:true,opacity:.1,side:T3.DoubleSide,blending:T3.AdditiveBlending,depthWrite:false,fog:false}));beam.position.y=y0+35;g.add(beam);
  g.position.set(W[0][0],c.mode==='boat'?0:th(W[0][0],W[0][1]),W[0][1]);g.visible=false;sc.add(g);c.g=g;c.ring=ring;c.beam=beam}
 // validate: no boat line may touch the harbour's solid boxes (with a 10 m margin); reported in __race.bad
 const bad=[];
 for(const c of COURSES)if(c.mode==='boat'){for(let i=0;i<c.m;i++){const a=c.W[i],b=c.W[(i+1)%c.m],n=Math.ceil(c.len[i]/10);for(let k=0;k<=n;k++){const x=a[0]+(b[0]-a[0])*k/n,z=a[1]+(b[1]-a[1])*k/n;
   for(const q of HB.land)if(x>q[0]-10&&x<q[1]+10&&z>q[2]-10&&z<q[3]+10){bad.push(c.id+'@'+Math.round(x)+','+Math.round(z));break}
   if(Math.abs(x)>HB.bx-60||z>Q+HB.bz-60)bad.push(c.id+' out of water @'+Math.round(x)+','+Math.round(z))}}}
 // ---------------------------------------------------------------- gate markers
 const mkGate=(r,c)=>{const m=new T3.Mesh(new T3.TorusGeometry(r,.35,8,36),new T3.MeshBasicMaterial({color:c,transparent:true,opacity:.95,blending:T3.AdditiveBlending,depthWrite:false,fog:false}));m.visible=false;sc.add(m);return m};
 const gNext=mkGate(10,0x00ff9c),gAfter=mkGate(8,0xffffff);gAfter.material.opacity=.35;
 const gBeam=new T3.Mesh(new T3.CylinderGeometry(1.2,1.2,80,10,1,true),new T3.MeshBasicMaterial({color:0x00ff9c,transparent:true,opacity:.28,side:T3.DoubleSide,blending:T3.AdditiveBlending,depthWrite:false,fog:false}));gBeam.visible=false;sc.add(gBeam);
 // ---------------------------------------------------------------- HUD
 const hud=document.createElement('div');hud.className='h';hud.style.cssText='position:fixed;right:14px;top:calc(var(--t,0px) + 104px);z-index:21;min-width:200px;padding:8px 11px;background:rgba(6,4,18,.7);border:1px solid rgba(0,229,255,.55);border-radius:6px;font:700 12px/1.45 system-ui,sans-serif;color:#cfe;text-shadow:0 0 6px #000;pointer-events:none;display:none;letter-spacing:.05em';document.body.appendChild(hud);
 const cdn=document.createElement('div');cdn.className='h';cdn.style.cssText='position:fixed;left:50%;top:26%;transform:translateX(-50%);z-index:26;font:900 110px system-ui,sans-serif;color:#fff;text-shadow:0 0 34px #00e5ff,0 0 6px #000;pointer-events:none;display:none;letter-spacing:.04em';document.body.appendChild(cdn);
 const ft=t=>{t=Math.max(0,t);const m=t/60|0,s=t-m*60;return m+':'+(s<10?'0':'')+s.toFixed(1)};
 const xp=n=>{try{PRG.xp(n)}catch(e){}};
 const beep=(f,d)=>{try{if(!actx)return;const o=actx.createOscillator(),g=actx.createGain();o.type='square';o.frequency.value=f;g.gain.setValueAtTime(.0001,actx.currentTime);g.gain.exponentialRampToValueAtTime(.16,actx.currentTime+.01);g.gain.exponentialRampToValueAtTime(.0001,actx.currentTime+d);o.connect(g);g.connect(typeof sxG!=='undefined'&&sxG?sxG:actx.destination);o.start();o.stop(actx.currentTime+d+.02)}catch(e){}};
 // ---------------------------------------------------------------- eligibility
 const g_=n=>{try{return eval(n)}catch(e){return undefined}};
 const inBoat=()=>typeof BT!=='undefined'&&!!BT&&run&&!inShop;
 const inCar=()=>{try{return run&&!inShop&&!onFoot&&!RID&&!ELV&&!FLY&&!GAR.on&&!FLR.on&&!BT&&!PLN&&!PCH&&!ROOF&&!PLF&&!(window.__hwFlags&&window.__hwFlags.on)&&!RACE.K.st&&!pl.dead}catch(e){return false}};
 const ok=c=>c.mode==='boat'?inBoat():inCar();
 // ---------------------------------------------------------------- race state
 const K={st:0,c:null,dw:0,cool:0,rv:[],hintT:0};
 const dec=(c,gi)=>c.W[((gi%c.m)+c.m)%c.m];
 const prog=(gi,x,z,c)=>{const tg=dec(c,gi);return gi*1e4-Math.hypot(tg[0]-x,tg[1]-z)};
 function clean(){for(const r of K.rv){try{sc.remove(r.o)}catch(e){}if(r.wk){try{sc.remove(r.wk)}catch(e){}}}K.rv=[];gNext.visible=gAfter.visible=gBeam.visible=false;hud.style.display='none';cdn.style.display='none'}
 function end(why){K.why=why;if(why==='abort'){try{K.abortFlags={run,inShop,onFoot,dead:pl.dead,bt:!!BT,race:RACE.K.st}}catch(e){}}clean();const c=K.c;K.st=0;K.cool=8;K.dw=0;if(c)c.g.visible=false;if(why==='abort')msg('RACE ABANDONED','#ff6a6a')}
 function begin(c){
  const W=c.W,a=W[0],b=W[1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),ux=dx/l,uz=dz/l,h=Math.atan2(ux,-uz),nx=-uz,nz=ux;
  K.c=c;K.st=1;K.t=0;K.cd=3.99;K.gi=1;K.lapT=0;K.fin=0;K.rank=0;K.res=null;K.end=0;K.pl=0;
  const slots=[[-16,-5.5],[-16,5.5],[-30,-5.5],[-30,5.5]],pi=2+(Math.random()*2|0);
  const sl=slots.map(s=>[a[0]+ux*s[0]+nx*s[1],a[1]+uz*s[0]+nz*s[1]]);
  if(c.mode==='boat'){BT.x=sl[pi][0];BT.z=sl[pi][1];BT.h=h;BT.ch=h;BT.vx=BT.vz=0;BT.yw=0}else{pl.x=sl[pi][0];pl.z=sl[pi][1];pl.h=h;pl.v=0;pl.st=0;
   for(const q of (typeof AI!=='undefined'?AI:[])){if(q.x>9e4)continue;if(Math.hypot(q.x-a[0],q.z-a[1])<90){if(q.d&1)q.x+=150;else q.z+=150}}}
  const names=['RIN','VEX','KOJI','NOVA','SABLE','HEX','MIRA','DRAKE'].sort(()=>Math.random()-.5);
  const ptop=c.mode==='boat'?BT.T.top:CARS[ci][8];
  for(let i=0,k=0;i<4;i++){if(i===pi)continue;let o,top,ac,wk=null,ty=null,cc=0;
   if(c.mode==='boat'){ty=['speed','sport','patrol','ski','speed'][Math.random()*5|0];const T_=BTY[ty],pal=(typeof BTP!=='undefined'?BTP:[[0xe8edf5,0x1a5fb4,0x00e5ff]])[Math.random()*7|0]||[0xe8edf5,0x1a5fb4,0x00e5ff];
    o=mkBoat(ty,{h:pal[0],a:pal[1],n:pal[2]});o.rotation.order='YXZ';o.pil.visible=true;sc.add(o);wk=btWake();top=Math.min(T_.top*.94,Math.max(12,ptop*1.0))*(.84+Math.random()*.1);ac=T_.ac*.9;
    r_push({n:names[k++],o,T:T_,ty,x:sl[i][0],z:sl[i][1],h,v:0,top,ac,lane:(Math.random()-.5)*8,wk,gi:1,fin:0,ft:0,prog:-9,yw:0})}
   else{const pool=[];for(let j=0;j<CARS.length;j++)if(CARS[j][8]>=50&&j!==ci)pool.push(j);cc=pool[Math.random()*pool.length|0];o=mkc(CARS[cc]);o.traverse(q=>{q.userData.keep=1});o.rotation.order='YXZ';sc.add(o);
    top=Math.min(CARS[cc][8],ptop*1.03)*(.86+Math.random()*.1);ac=Math.min(26,CARS[cc][9])*.62;
    r_push({n:names[k++],o,x:sl[i][0],z:sl[i][1],h,v:0,top,ac,lane:(Math.random()-.5)*5,gi:1,fin:0,ft:0,prog:-9,yw:0})}}
  c.g.visible=true;gNext.visible=gAfter.visible=gBeam.visible=true;hud.style.display='block';
  msg('RACE: '+c.nm+' — '+c.laps+' lap'+(c.laps>1?'s':'')+'. Get ready!','#ffd04a');beep(440,.1)}
 function r_push(r){K.rv.push(r)}
 function rstep(r,dt,c){
  if(!r.fin){let tg=dec(c,r.gi),dd=Math.hypot(tg[0]-r.x,tg[1]-r.z);
   if(dd<c.gr){r.gi++;if(r.gi>c.tot){r.fin=1;r.ft=K.t+Math.random()*.4}else{tg=dec(c,r.gi);dd=Math.hypot(tg[0]-r.x,tg[1]-r.z)}}
   if(!r.fin){const pv=dec(c,r.gi-1),ux=tg[0]-pv[0],uz=tg[1]-pv[1],ul=Math.hypot(ux,uz)||1,ax=tg[0]-uz/ul*r.lane*.4,az=tg[1]+ux/ul*r.lane*.4;
    const des=Math.atan2(ax-r.x,-(az-r.z));let dh=((des-r.h+3*PI)%(2*PI))-PI;const om=c.mode==='boat'?clamp(1.7-r.v*.02,.7,1.7):clamp(2.5-r.v*.022,.9,2.5);r.yw=clamp(dh,-om*dt,om*dt);r.h+=r.yw;
    const rb=clamp(1+(K.pl-r.prog)*.00009,.9,1.14);let vt=r.top*rb,acc=dd;
    for(let j=0;j<5;j++){const idx=r.gi+j;if(idx>c.tot)break;if(j>0)acc+=c.len[(idx-1)%c.m];const lm=c.lim[idx%c.m];if(lm<900)vt=Math.min(vt,Math.sqrt(lm*lm+2*9*acc))}
    r.v+=clamp(vt-r.v,-22*dt,r.ac*dt)}}
  else r.v=Math.max(0,r.v-10*dt);
  r.x+=Math.sin(r.h)*r.v*dt;r.z-=Math.cos(r.h)*r.v*dt;
  if(c.mode==='boat'){const w=btWv(r.x,r.z,r.h,T),s01=Math.min(1,r.v/r.T.top);btPose(r.o,r.x,r.z,r.h,w[1]*.8+.01+.06*s01,w[2]*.8-r.yw*3,w[0]*.8);btWakeSet(r.wk,r.x,r.z,r.h,r.T,s01);
   if(r.o.fan){r.o.fan.rotation.z-=dt*30}}
  else{r.o.position.set(r.x,th(r.x,r.z),r.z);r.o.rotation.y=-r.h;r.o.rotation.x=0}
  r.prog=r.fin?c.tot*1e4:prog(r.gi,r.x,r.z,c)}
 function finish(c,rank,tm){const xpv=Math.round(c.xp*[1,.6,.3,.12][rank-1]);let nb=0;const b=S.best[c.id];if(rank===1&&(!b||tm<b)){S.best[c.id]=tm;nb=1}
  S.fin++;if(rank===1)S.wins[c.id]=(S.wins[c.id]||0)+1;sv();xp(xpv);K.res={rank,tm,xpv,nb};
  msg('FINISHED P'+rank+' / 4  ·  '+ft(tm)+'  +'+xpv+' XP'+(nb?'  ·  NEW BEST':''),rank===1?'#00ff9c':'#ffd04a');beep(rank===1?1560:880,.35);K.end=8}
 function tick(dt){
  if(K.st===0){K.cool=Math.max(0,K.cool-dt);let near=null,nd=1e9;
   for(const c of COURSES){const s=c.W[0],d=Math.hypot(pl.x-s[0],pl.z-s[1]),v=ok(c)&&d<1000;if(c.g.visible!==v)c.g.visible=v;
    if(v){c.ring.rotation.z+=dt*.6;c.beam.material.opacity=.09+.04*Math.sin(T*3);if(d<nd){nd=d;near=c}}}
   if(near&&nd<(near.mode==='boat'?14:10)&&K.cool<=0&&(near.mode==='boat'?Math.hypot(BT.vx,BT.vz)<3.2:Math.abs(pl.v)<3.2)){K.dw+=dt;hud.style.display='block';hud.innerHTML='<div style="color:'+near.hx+';font-weight:900">'+near.nm+'</div><div>Hold still in the ring… '+Math.max(0,1.2-K.dw).toFixed(1)+'s</div>';if(K.dw>1.2){K.dw=0;begin(near)}}
   else{K.dw=0;if(near&&nd<80&&K.cool<=0){hud.style.display='block';hud.innerHTML='<div style="color:'+near.hx+';font-weight:900">'+(near.mode==='boat'?'BOAT RACE':'STREET RACE')+' · '+near.nm+'</div><div style="font-weight:600;opacity:.85">'+near.laps+' lap'+(near.laps>1?'s':'')+' · pays XP · roll into the ring and hold still</div>'+(S.best[near.id]?'<div style="color:#ffd04a">BEST '+ft(S.best[near.id])+'</div>':'')}else hud.style.display='none'}
   // hint: boat races start in the water, so tell car/foot players where to get a boat
   K.hintT-=dt;if(K.hintT<=0&&!inBoat()&&pl.z>Q-140&&Math.abs(pl.x)<700&&!S.hinted&&run&&!inShop){S.hinted=1;sv();K.hintT=30;msg('BOAT RACES: take a boat from a pier (F), then sail into a glowing ring in the water','#7fe9ff')}
   return}
  const c=K.c;
  if(!ok(c)&&K.end<=0&&!K.fin){end('abort');return}
  if(K.cd>0){const n0=Math.ceil(K.cd);K.cd-=dt;if(c.mode==='boat'){BT.vx=BT.vz=0}else pl.v=0;const n1=Math.ceil(K.cd);if(n1!==n0&&n1>0)beep(660,.12);cdn.style.display='block';
   if(K.cd<=0){cdn.textContent='GO!';beep(990,.4);setTimeout(()=>{cdn.style.display='none'},700)}else cdn.textContent=String(n1)}
  else{K.t+=dt}
  const px=c.mode==='boat'?BT.x:pl.x,pz=c.mode==='boat'?BT.z:pl.z;
  if(K.cd<=0){
   // player gate logic
   if(!K.fin){const tg=dec(c,K.gi);if(Math.hypot(tg[0]-px,tg[1]-pz)<c.gr+(c.mode==='boat'?3:0)){K.gi++;if(K.gi>c.tot){K.fin=1;K.ft=K.t;K.rank=1+K.rv.filter(r=>r.fin&&r.ft<K.t).length;finish(c,Math.min(4,K.rank),K.t)}
     else{beep(1320,.08);if((K.gi-1)%c.m===0&&K.gi>1){msg('LAP '+(((K.gi-1)/c.m|0)+1)+' / '+c.laps+'   '+ft(K.t),'#00e5ff')}}}}
   for(const r of K.rv)rstep(r,dt,c);
   K.pl=K.fin?c.tot*1e4:prog(K.gi,px,pz,c)}
  // markers
  const nx=dec(c,K.gi),na=dec(c,K.gi+1),y0=c.mode==='boat'?WL+.4:.35,yN=c.mode==='boat'?y0:y0+th(nx[0],nx[1]),yA=c.mode==='boat'?y0:y0+th(na[0],na[1]);
  gNext.visible=gBeam.visible=!K.fin&&K.gi<=c.tot;gAfter.visible=!K.fin&&K.gi<c.tot;
  gNext.position.set(nx[0],yN,nx[1]);gNext.rotation.x=PI/2;gNext.rotation.z+=dt*1.2;gNext.scale.setScalar(c.gr/10*1.0);gAfter.position.set(na[0],yA,na[1]);gAfter.rotation.x=PI/2;gAfter.scale.setScalar(c.gr/10*.85);gBeam.position.set(nx[0],yN+40,nx[1]);
  // HUD
  const rank=1+K.rv.filter(r=>r.prog>K.pl).length,lap=Math.min(c.laps,((Math.max(1,K.gi)-1)/c.m|0)+1);
  const spd=c.mode==='boat'?Math.hypot(BT.vx,BT.vz):Math.abs(pl.v);
  if(K.end>0){K.end-=dt;hud.innerHTML='<div style="color:'+c.hx+';font-weight:900">'+c.nm+'</div><div>P'+K.res.rank+' / 4 · '+ft(K.res.tm)+'</div><div style="color:#00ff9c">+'+K.res.xpv+' XP'+(K.res.nb?' · NEW BEST':'')+'</div>';if(K.end<=0){end('done');return}}
  else hud.innerHTML='<div style="color:'+c.hx+';font-weight:900">'+c.nm+'</div><div>POS '+(K.fin?K.rank:rank)+' / 4 · LAP '+lap+' / '+c.laps+'</div><div>GATE '+Math.min(K.gi,c.tot)+' / '+c.tot+' · '+ft(K.t)+'</div><div style="opacity:.8">'+Math.round(spd*3.6)+' km/h</div>';
  // rivals that have finished before the player count in the rank
  if(K.fin&&K.end<=0)end('done')}
 let ci_=0;
 dzTick.push((dt,t)=>{try{tick(dt)}catch(e){if(!window.__race.err)console.warn('[race+] frame error',e);window.__race.err=(window.__race.err||0)+1;try{end('abort')}catch(x){}}});
 // radar: start rings when near
 try{if(typeof EV!=='undefined'&&EV.blips){const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{if(K.st===0)for(const c of COURSES){const s=c.W[0];if(ok(c)&&Math.hypot(s[0]-pl.x,s[1]-pl.z)<1100)blip(s[0],s[1],c.hx,4,'d',1)}else{const nx=dec(K.c,K.gi);blip(nx[0],nx[1],'#00ff9c',4,'d',1);for(const r of K.rv)blip(r.x,r.z,'#ffd04a',3,'d',1)}}catch(e){}}}}catch(e){}
 try{const PL=window.__plus;if(PL&&PL.AC){PL.AC.push(
  ['rp1','First Wake','Finish a boat race.',()=>['bk','bh','bg'].some(i=>(S.wins[i]||0)>0)||(S.fin>0&&S.boat)],
  ['rp2','Harbour Champion','Win all three boat races.',()=>['bk','bh','bg'].every(i=>(S.wins[i]||0)>0)],
  ['rp3','Street Champion','Win both new street races.',()=>['sg','ew'].every(i=>(S.wins[i]||0)>0)]);if(PL.lab)PL.lab()}}catch(e){}
 window.__race={COURSES,K,S,bad,begin,tick,end,err:0};
 console.log('[race+] '+COURSES.length+' courses (3 boat, 2 street)'+(bad.length?' · WARNING lines touch solids: '+bad.slice(0,4).join(' '):''));
}catch(e){console.warn('[race+] disabled:',e)}})();
