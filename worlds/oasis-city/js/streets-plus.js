/* NEON DRIVE classic · STREETS+ (p110) · plain script, loaded after cars-plus.js and before clean-plus.js; js/game.js is unchanged. Original design.
   Gives each of the city's 74 streets (37 north-south, 37 east-west) its own identity, generated from a fixed seed so it is the same every time:
     · a unique name (e.g. "Lantern Koi Avenue"), shown on a label when you enter the street and on junction signs;
     · one of 12 street characters (Lantern Lane, Chrome Mile, Synth Strip, Garden Walk, Data Row, Night Market, ...), which decides the decoration:
       overhead lantern strings, tall light poles, glowing kerb bars, lane glow dashes, neon pillars;
     · its own colour scheme (hue) and spacing.
   Decoration is streamed in around the player (within ~230 m) with instanced meshes, so cost is constant. Everything is purely visual: no collision, no gameplay effect,
   all kept above car height or flat on the road edge. Exploring: the label counts the streets you have driven on (XP at 10 / 30 / 74 streets, XP only).
   What is NOT unique: the buildings, shop fronts and district styling that game.js builds along the streets are unchanged. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({dzTick:()=>dzTick,pl:()=>pl,sc:()=>sc,P:()=>P,R:()=>R,N:()=>N,blkd:()=>blkd,cam:()=>cam}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[streets+] skipped, missing:',miss.join(','));return}
 const T3=THREE,doc=document;
 const ok=()=>typeof run!=='undefined'&&run&&!(typeof inShop!=='undefined'&&inShop);
 const xp=n=>{try{if(typeof PRG!=='undefined'&&PRG.xp)PRG.xp(n)}catch(e){}};
 const toast=(t,c)=>{try{msg(t,c)}catch(e){}};
 // ---------------------------------------------------------------- identities
 const rng=s=>()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0)>>>0)/4294967296;
 const ADJ=['Lantern','Chrome','Velvet','Static','Paper','Neon','Midnight','Copper','Glass','Jade','Echo','Violet','Ember','Silent','Amber','Cobalt','Saffron','Mirror','Rusty','Ivory','Crimson','Hollow','Electric','Quartz','Silver','Misty','Golden','Thunder','Pearl','Smoky'];
 const NOUN=['Koi','Ronin','Heron','Tanuki','Circuit','Orchid','Dragon','Sparrow','Kite','Anvil','Lotus','Monsoon','Cipher','Harbor','Comet','Fox','Bamboo','Signal','Tide','Crane','Pagoda','Relay','Maple','Beacon','Falcon','Dynamo','Plum','Raven','Sakura','Vector','Cedar','Prism','Moth','Ginkgo','Pixel','Orbit'];
 const SUF=['Avenue','Street','Lane','Boulevard','Row','Way','Mile','Alley','Walk','Road'];
 const CHAR=[
  {n:'Lantern Lane',str:34,pole:0,kerb:0,dash:0,pil:0,hue:.06},
  {n:'Chrome Mile',str:0,pole:40,kerb:1,dash:0,pil:0,hue:.52,sat:.25},
  {n:'Synth Strip',str:0,pole:0,kerb:1,dash:1,pil:0,hue:.86},
  {n:'Garden Walk',str:56,pole:36,kerb:0,dash:0,pil:0,hue:.34},
  {n:'Data Row',str:0,pole:0,kerb:0,dash:1,pil:28,hue:.5},
  {n:'Night Market',str:24,pole:0,kerb:0,dash:0,pil:0,hue:.1},
  {n:'Koi Canal Road',str:0,pole:44,kerb:1,dash:1,pil:0,hue:.58},
  {n:'Arcade Alley',str:40,pole:0,kerb:1,dash:0,pil:36,hue:.78},
  {n:'Dojo Street',str:0,pole:32,kerb:0,dash:0,pil:0,hue:.0},
  {n:'Rooftop Row',str:48,pole:0,kerb:0,dash:1,pil:0,hue:.15},
  {n:'Rail Yard Road',str:0,pole:28,kerb:1,dash:0,pil:0,hue:.1,sat:.5},
  {n:'Starlight Strip',str:30,pole:0,kerb:1,dash:1,pil:0,hue:.68}];
 const hsl=(h,s,l)=>{const c=new T3.Color();c.setHSL(((h%1)+1)%1,s,l);return c};
 const NS=2*N+1,streets=[];   // index k: 0..NS-1 = north-south (x=(k-N)*P), NS..2NS-1 = east-west (z=(k-NS-N)*P)
 {const r=rng(777331),used=new Set();const names=[];
  for(let a=0;a<ADJ.length&&names.length<2*NS;a++)for(let n=0;n<NOUN.length;n++){names.push(ADJ[(a*7+n*3)%ADJ.length]+' '+NOUN[(n*5+a)%NOUN.length])}
  const shuffled=names.filter((v,i,a)=>a.indexOf(v)===i);for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]}
  for(let k=0;k<2*NS;k++){const ns=k<NS,idx=(ns?k:k-NS)-N,ch=Math.floor(r()*CHAR.length),c=CHAR[ch],hue=(c.hue+(r()-.5)*.14+k*.0618)%1;
   let nm=shuffled[k]+' '+SUF[Math.floor(r()*SUF.length)];if(used.has(nm))nm=shuffled[k]+' '+SUF[(k+3)%SUF.length]+' '+(k%9+1);used.add(nm);
   streets.push({k,ns,idx,at:idx*P,name:nm,ch:c,hue,col:hsl(hue,.95,.58),col2:hsl(hue+.5,.95,.62),ph:Math.floor(r()*40)})}}
 // ---------------------------------------------------------------- instanced pools
 const CAP=2600;
 const mk=(geo,cap)=>{const m=new T3.InstancedMesh(geo,new T3.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.95,depthWrite:false}),cap);m.frustumCulled=false;m.instanceMatrix.setUsage(T3.DynamicDrawUsage);sc.add(m);
  m.setColorAt(0,new T3.Color(1,1,1));m.instanceColor.setUsage(T3.DynamicDrawUsage);m.count=0;return m};   // (count must stay = capacity until the colour array exists: three r128 sizes it from .count)
 const kerbM=mk(new T3.BoxGeometry(6,.1,.32),CAP),dashM=mk(new T3.BoxGeometry(2.2,.05,.24),CAP),bulbM=mk(new T3.SphereGeometry(.34,8,6),CAP),wireM=mk(new T3.BoxGeometry(1,.05,.05),400),
  poleM=mk(new T3.CylinderGeometry(.09,.12,1,6),900),pilM=mk(new T3.BoxGeometry(.26,5.6,.26),600),headM=mk(new T3.BoxGeometry(1.2,.22,.5),400);
 const pools=[kerbM,dashM,bulbM,wireM,poleM,pilM,headM];
 // ---------------------------------------------------------------- junction signs (pooled planes with cached canvas textures)
 const texCache=new Map();
 const nameTex=nm=>{let t=texCache.get(nm);if(t)return t;const c=doc.createElement('canvas');c.width=512;c.height=96;const g=c.getContext('2d');g.fillStyle='#0b1220';g.fillRect(0,0,512,96);g.strokeStyle='#2ff3ff';g.lineWidth=6;g.strokeRect(5,5,502,86);
  g.fillStyle='#ffffff';g.font='bold 44px sans-serif';g.textAlign='center';g.textBaseline='middle';let s=nm.toUpperCase(),f=44;while(g.measureText(s).width>470&&f>20){f-=3;g.font='bold '+f+'px sans-serif'}g.fillText(s,256,50);t=new T3.CanvasTexture(c);t.anisotropy=4;texCache.set(nm,t);return t};
 const SG=new T3.PlaneGeometry(8,1.5),signs=[];for(let i=0;i<40;i++){const m=new T3.Mesh(SG,new T3.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.95,depthWrite:false}));m.visible=false;m.frustumCulled=false;sc.add(m);signs.push(m)}
 // ---------------------------------------------------------------- streaming
 const RAD=230,tmp=new T3.Object3D(),col=new T3.Color();let lx=1e9,lz=1e9,stats={items:0,builds:0};
 const rest=()=>{for(const m of pools)m.count=0;for(const s of signs)s.visible=false};
 const add=(m,x,y,z,ry,sx,sy,sz,c)=>{if(m.count>=m.instanceMatrix.count)return;tmp.position.set(x,y,z);tmp.rotation.set(0,ry||0,0);tmp.scale.set(sx||1,sy||1,sz||1);tmp.updateMatrix();m.setMatrixAt(m.count,tmp.matrix);m.setColorAt(m.count,c);m.count++;stats.items++};
 const build=(px,pz)=>{stats.items=0;stats.builds++;rest();
  const a0=Math.max(-N,Math.floor((px-RAD)/P)),a1=Math.min(N,Math.ceil((px+RAD)/P)),b0=Math.max(-N,Math.floor((pz-RAD)/P)),b1=Math.min(N,Math.ceil((pz+RAD)/P));
  for(let k=0;k<2*NS;k++){const s=streets[k];const lo=s.ns?a0:b0,hi=s.ns?a1:b1;if(s.idx<lo||s.idx>hi)continue;
   const ctr=s.ns?pz:px,perp=s.ns?px:pz,pd=Math.abs(perp-s.at);if(pd>RAD)continue;
   const half=Math.sqrt(RAD*RAD-pd*pd),t0=Math.max(-N*P,ctr-half),t1=Math.min(N*P,ctr+half),c1=s.col,c2=s.col2,ch=s.ch;
   const put=(m,u,off,y,ry,sx,sy,sz,c)=>{ // u = distance along the street, off = sideways offset from the centre line
    const x=s.ns?s.at+off:u,z=s.ns?u:s.at+off;add(m,x,y,z,s.ns?(ry||0)+Math.PI/2:(ry||0),sx,sy,sz,c)};
   const nearJ=u=>{const q=Math.abs(((u%P)+P)%P-0);return q<11||P-q<11};   // keep clear of the junction boxes
   // kerb bars (6 m long, both sides, alternating colours)
   if(ch.kerb){for(let u=Math.ceil(t0/12)*12;u<t1;u+=12){if(nearJ(u))continue;const cc=((u/12)|0)%2?c1:c2;for(const sd of[-1,1])put(kerbM,u,sd*(R/2+.3),.1,0,1,1,1,cc)}}
   // lane glow dashes (centre of each lane)
   if(ch.dash){for(let u=Math.ceil(t0/10)*10+s.ph%10;u<t1;u+=10){if(nearJ(u))continue;for(const sd of[-1,1])put(dashM,u,sd*R/4,.09,0,1,1,1,c1)}}
   // light poles with a glowing head
   if(ch.pole){for(let u=Math.ceil(t0/ch.pole)*ch.pole+s.ph%ch.pole;u<t1;u+=ch.pole){if(nearJ(u))continue;for(const sd of[-1,1]){put(poleM,u,sd*(R/2+1.3),3.4,0,1,6.8,1,col.setRGB(.16,.17,.22));put(headM,u,sd*(R/2+.8),6.9,0,1,1,1,c1)}}}
   // neon pillars
   if(ch.pil){for(let u=Math.ceil(t0/ch.pil)*ch.pil+s.ph%ch.pil;u<t1;u+=ch.pil){if(nearJ(u))continue;for(const sd of[-1,1])put(pilM,u,sd*(R/2+1.1),2.8,0,1,1,1,((u/ch.pil)|0)%2?c1:c2)}}
   // overhead lantern strings across the street
   if(ch.str){for(let u=Math.ceil(t0/ch.str)*ch.str+s.ph%ch.str;u<t1;u+=ch.str){if(nearJ(u))continue;put(wireM,u,0,7.3,0,1,1,1,col.setRGB(.2,.2,.24));const wm=wireM.count-1;
     tmp.position.set(0,0,0);   // stretch the wire across the road: scale x = road width
     {const x=s.ns?s.at:u,z=s.ns?u:s.at;tmp.position.set(x,7.3,z);tmp.rotation.set(0,s.ns?0:Math.PI/2,0);tmp.scale.set(R+1.5,1,1);tmp.updateMatrix();wireM.setMatrixAt(wm,tmp.matrix)}
     for(let q=-3;q<=3;q++)put(bulbM,u,q*(R/7),6.95,0,1,1,1,(q+3)%2?c1:c2)}}
  }
  // junction gantries: one per approach, hung over the road 13 m before the junction; the sign names the CROSS street and faces the approaching traffic
  let si=0;const dk=col.setRGB(.16,.17,.22),ia0=Math.max(-N,Math.floor((px-105)/P)),ia1=Math.min(N,Math.ceil((px+105)/P)),ib0=Math.max(-N,Math.floor((pz-105)/P)),ib1=Math.min(N,Math.ceil((pz+105)/P));
  for(let i=ia0;i<=ia1;i++)for(let j=ib0;j<=ib1;j++){const jx=i*P,jz=j*P;if(Math.hypot(jx-px,jz-pz)>105)continue;
   const sNS=streets[i+N],sEW=streets[NS+j+N];
   for(const a of[[0,1,sEW],[0,-1,sEW],[1,0,sNS],[-1,0,sNS]]){if(si>=signs.length)break;const m=signs[si++],gx=jx+a[0]*13,gz=jz+a[1]*13,ry=a[1]>0?0:a[1]<0?Math.PI:a[0]>0?Math.PI/2:-Math.PI/2;
    m.material.map=nameTex(a[2].name);m.material.needsUpdate=true;m.position.set(gx,6.1,gz);m.rotation.y=ry;m.visible=true;
    const lat=a[1]?[1,0]:[0,1];   // lateral unit vector
    for(const sd of[-1,1])add(poleM,gx+lat[0]*sd*7.8,3.5,gz+lat[1]*sd*7.8,0,1,7,1,dk);
    add(wireM,gx,7.1,gz,a[1]?0:Math.PI/2,16,1,1,dk);   // beam between the poles
    }}
  for(const m of pools){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
  lx=px;lz=pz};
 // ---------------------------------------------------------------- HUD label + exploration
 const lab=doc.createElement('div');lab.style.cssText='position:fixed;left:18px;bottom:292px;z-index:28;pointer-events:none;font:700 11px/1.25 system-ui,sans-serif;letter-spacing:.12em;color:#9fe9ff;text-shadow:0 1px 4px #000;opacity:.0;transition:opacity .4s;max-width:260px';doc.body.appendChild(lab);
 const V=(()=>{let a=[];try{a=JSON.parse(localStorage.getItem('nd_streets')||'[]')}catch(e){}return new Set(a.filter(k=>k>=0&&k<2*NS))})();
 let cur=-1,shown=0,labT=0,vd=0,svT=0;const svv=()=>{try{localStorage.setItem('nd_streets',JSON.stringify([...V]))}catch(e){}vd=0};
 const where=()=>{const gi=Math.round(pl.x/P),gj=Math.round(pl.z/P),dx=Math.abs(pl.x-gi*P),dz=Math.abs(pl.z-gj*P);
  const inNS=dx<R/2+1&&Math.abs(gi)<=N&&Math.abs(pl.z)<=N*P+8,inEW=dz<R/2+1&&Math.abs(gj)<=N&&Math.abs(pl.x)<=N*P+8;
  if(inNS&&inEW){const ns=Math.abs(Math.sin(pl.h))<.7;return ns?gi+N:NS+gj+N}
  if(inNS)return gi+N;if(inEW)return NS+gj+N;return -1};
 dzTick.push((dt,t)=>{try{
  if(!ok()){lab.style.opacity=0;return}
  const dxp=pl.x-lx,dzp=pl.z-lz;if(dxp*dxp+dzp*dzp>34*34)build(pl.x,pl.z);
  labT-=dt;const w=where();
  if(w!==cur){cur=w;if(w>=0){const s=streets[w];lab.innerHTML=s.name.toUpperCase()+'<br><span style="opacity:.75;font-weight:600">'+s.ch.n+' · '+(s.ns?'N–S':'E–W')+' · streets '+V.size+'/'+2*NS+'</span>';labT=4;
    if(!V.has(w)){V.add(w);vd=1;const n=V.size;if(n===10){xp(40);toast('🧭 10 streets explored  ·  +40 XP','#9fe9ff')}if(n===30){xp(120);toast('🧭 30 streets explored  ·  +120 XP','#9fe9ff')}if(n===2*NS){xp(500);toast('🧭 EVERY STREET explored  ·  +500 XP','#ffd24a')}}}}
  lab.style.opacity=(w>=0&&labT>0)?1:0;if(vd&&t-svT>8){svT=t;svv()}}catch(e){if(!window.__streets.err)console.warn('[streets+] frame error',e);window.__streets.err=(window.__streets.err||0)+1}});
 addEventListener('beforeunload',()=>{if(vd)svv()});
 try{const PL=window.__plus;if(PL&&PL.AC){PL.AC.push(
  ['st10','Street Scholar','Drive on 10 different streets.',()=>V.size>=10],
  ['st30','Grid Walker','Drive on 30 different streets.',()=>V.size>=30],
  ['st74','Cartographer','Drive on every one of the 74 streets.',()=>V.size>=2*NS]);if(PL.lab)PL.lab()}}catch(e){}
 window.__streets={streets,V,build,stats,where,err:0,pools,signs};
 console.log('[streets+] '+streets.length+' streets with their own names, characters and colours');
}catch(e){console.warn('[streets+] disabled:',e)}})();
