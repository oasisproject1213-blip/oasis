/* NEON DRIVE classic · HIGHWAYS+ (p101) · plain script, loaded after streets-plus.js; js/game.js is unchanged. Original design.
   The city already draws ten elevated expressways (five east-west at 30 m, five north-south at 44 m) with phantom traffic, but they were scenery.
   This script makes them drivable:
    - layered height lookup: every road surface (the ten straight decks and the new curved ramps) is a candidate at a point; the car takes the highest
      one that is not more than a step above where it already is, so it stays on a deck, drives under a deck, or climbs a ramp, and falls back to the
      game's own ground height otherwise (TER.cy / TER.pitch / TER.h are wrapped the same way the carrier script does);
    - eight curved on/off ramps (ribbon meshes with barriers, rims, piers, gantry signs, light beams) from the deck ends to the open ground outside the grid;
    - barrier clamp on every road surface above the ground (glancing hit, small damage), pier collision for cars on the ground;
    - traffic on the decks: the original phantom cars are hidden while you are up there and replaced by real, collidable cars near you;
    - while you are on a deck the street rules, parked cars and the ground traffic underneath are ignored (they are on a different level).
   Everything is try/catch'd; if a game internal is missing the script logs a warning and does nothing. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({dzTick:()=>dzTick,pl:()=>pl,sc:()=>sc,TER:()=>TER,CARS:()=>CARS,E:()=>E,P:()=>P,R:()=>R,drive:()=>drive,rules:()=>rules}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[highways+] skipped, missing:',miss.join(','));return}
 const T3=THREE,PI_=Math.PI;
 const ok=()=>typeof run!=='undefined'&&run&&!(typeof inShop!=='undefined'&&inShop);
 const flying=()=>(typeof FLY!=='undefined'&&FLY)||(typeof BT!=='undefined'&&BT)||(typeof PLN!=='undefined'&&PLN)||(typeof PCH!=='undefined'&&PCH);
 const msg_=(t,c)=>{try{msg(t,c)}catch(e){}};
 const clamp=(x,a,b)=>x<a?a:x>b?b:x;
 // ---------------------------------------------------------------- the ten decks (same numbers as the game's "MEGACITY LAYERS" block)
 const Lm=E-70,ZL=[-6,-3,2,6,10],XL=[-9,-4,-1,5,9],YZ=30,YX=44,TOP=.72,DHW=8.3;
 const NEW=['KASUMI 霞','HOSHI 星','TSUKI 月','AKARI 灯','NAMI 波'],NNS=['RYU 龍','KAZE 風','TORA 虎','KUMO 雲','HIKARI 光'];
 const DECKS=[];
 ZL.forEach((k,i)=>DECKS.push({id:'ew'+i,name:NEW[i]+' LINE',ax:0,c:k*P,y:YZ+TOP,a:-Lm,b:Lm,hw:DHW,t:[1,0],n:[0,1]}));
 XL.forEach((k,i)=>DECKS.push({id:'ns'+i,name:NNS[i]+' AXIS',ax:1,c:k*P,y:YX+TOP,a:-Lm,b:Lm,hw:DHW,t:[0,1],n:[1,0]}));
 // ---------------------------------------------------------------- ramps: path = straight l1, arc (radius R, turn deg, +right/-left), straight l2; height eases down from the deck to the ground
 const RAMPHW=8,DS=4;
 // Curved on/off ramps were prototyped (ribbon builder below still works) but the city's outer ring is solid blocks, so there is no free land for them yet:
 // access is by SKY-GATES (lift rings) instead. The ribbon/probe code stays in place for the planned curved ring road.
 const SPECS=[];
 const RAMPS=[];
 const GR=[];  // spatial hash of ramp segments
 const GC=16,gk=(ix,iz)=>(ix+4000)*8192+(iz+4000);
 const grid=new Map();
 const addSeg=(r,i)=>{const a=r.pts[i],b=r.pts[i+1];const ks=new Set();for(const q of[a,b,[(a[0]+b[0])/2,(a[1]+b[1])/2]])ks.add(gk(Math.floor(q[0]/GC),Math.floor(q[1]/GC)));for(const k of ks){let l=grid.get(k);if(!l){l=[];grid.set(k,l)}l.push([r,i])}};
 for(const sp of SPECS){const d=DECKS.find(q=>q.id===sp[0]);if(!d)continue;
  const [,end,tn,Rr,deg,l1,l2]=sp,arcL=Rr*deg*PI_/180,L=l1+arcL+l2,n=Math.ceil(L/DS),ds=L/n;
  // start at the deck end, heading outward
  let x,z,th;
  if(d.ax===0){x=end<0?d.a:d.b;z=d.c;th=end<0?-PI_/2:PI_/2}else{x=d.c;z=end<0?d.a:d.b;th=end<0?0:PI_}
  const thAt=s=>s<l1?th:s<l1+arcL?th+tn*(s-l1)/Rr:th+tn*arcL/Rr;
  const pts=[];let s=0;pts.push([x,z,0,0,0,0,0]);
  for(let i=0;i<n;i++){const sm=s+ds/2,tm=thAt(sm);x+=Math.sin(tm)*ds;z+=-Math.cos(tm)*ds;s+=ds;pts.push([x,z,0,0,0,0,s])}
  // heights: slope profile eased at both ends so the ramp is tangent to the deck and to the ground
  const ys=d.y,yEnd=.04,e0=26,e1=30,prof=s_=>Math.min(1,s_/e0)*Math.min(1,(L-s_)/e1);
  let I=0;for(let i=0;i<n;i++)I+=prof((i+.5)*ds)*ds;
  const g=(ys-yEnd)/I;let y=ys;
  for(let i=0;i<=n;i++){const p=pts[i];if(i>0)y-=g*prof((i-.5)*ds)*ds;p[2]=y;const th_=thAt(p[6]);p[3]=Math.sin(th_);p[4]=-Math.cos(th_);p[5]=th_}
  pts[n][2]=yEnd;
  const r={id:'r'+RAMPS.length,deck:d,end,pts,n,L,hw:RAMPHW,name:d.name,grade:g,x1:x,z1:z};
  RAMPS.push(r);d.hasRamp=(d.hasRamp||0)+1;for(let i=0;i<n;i++)addSeg(r,i)}
 // ---------------------------------------------------------------- layered probe: highest road surface at (x,z) that is no more than STEP above `ref`; fills ST
 const STEP=1.15,ST={id:null,y:-1,lat:0,nx:0,nz:0,tx:0,tz:0,hw:0,s:0,ramp:null,deck:null};
 const probe=(x,z,ref)=>{
  let by=-1,bid=null,bl=0,bnx=0,bnz=0,btx=0,btz=0,bhw=0,bs=0,br=null,bd=null;
  for(const d of DECKS){const u=d.ax?z:x,l=d.ax?x-d.c:z-d.c;if(u<d.a||u>d.b||l>d.hw||l<-d.hw)continue;if(d.y<=ref+STEP&&d.y>by){by=d.y;bid=d.id;bl=l;bnx=d.n[0];bnz=d.n[1];btx=d.t[0];btz=d.t[1];bhw=d.hw;bs=u-d.a;bd=d;br=null}}
  const ix=Math.floor(x/GC),iz=Math.floor(z/GC);
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const l=grid.get(gk(ix+a,iz+b));if(!l)continue;
   for(const [r,i] of l){const p=r.pts[i],q=r.pts[i+1],dx=q[0]-p[0],dz=q[1]-p[1],l2=dx*dx+dz*dz;let t=((x-p[0])*dx+(z-p[1])*dz)/l2;if(t<0||t>1)continue;
    const cx=p[0]+dx*t,cz=p[1]+dz*t,tx=p[3]+(q[3]-p[3])*t,tz=p[4]+(q[4]-p[4])*t,tl=Math.hypot(tx,tz)||1,nx=-tz/tl,nz=tx/tl,lat=(x-cx)*nx+(z-cz)*nz;
    if(lat>r.hw||lat<-r.hw)continue;const y=p[2]+(q[2]-p[2])*t;if(y<=ref+STEP&&y>by){by=y;bid=r.id;bl=lat;bnx=nx;bnz=nz;btx=tx/tl;btz=tz/tl;bhw=r.hw;bs=p[6]+(q[6]-p[6])*t;br=r;bd=null}}}
  ST.id=bid;ST.y=by;ST.lat=bl;ST.nx=bnx;ST.nz=bnz;ST.tx=btx;ST.tz=btz;ST.hw=bhw;ST.s=bs;ST.ramp=br;ST.deck=bd;return by};
 // ---------------------------------------------------------------- state
 const S=(()=>{const d={deck:0,m:0,ramps:{}};try{Object.assign(d,JSON.parse(localStorage.getItem('nd_hwy')||'{}'))}catch(e){}if(!d.ramps)d.ramps={};return d})();const sv=()=>{try{localStorage.setItem('nd_hwy',JSON.stringify(S))}catch(e){}};
 let curY=0,pitch=0,lastX=0,lastZ=0,lastId=null,HI=false,ON=false;const HW_={hi:false,on:false};window.__hwFlags=HW_;
 const peek=(x,z,r)=>{const s={};for(const k in ST)s[k]=ST[k];const y=probe(x,z,r);for(const k in s)ST[k]=s[k];return y};
 const slopeAt=()=>{const fx=Math.sin(pl.h),fz=-Math.cos(pl.h);const a=peek(pl.x+fx*2.2,pl.z+fz*2.2,curY),b=peek(pl.x-fx*2.2,pl.z-fz*2.2,curY);return(a>=0&&b>=0)?(a-b)/4.4:0};
 const settle=()=>{ // sets curY / ON / HI from the player's position
  if(!ok()||flying()){curY=0;ON=false;HI=false;return}
  const y=probe(pl.x,pl.z,curY);if(y>=0){curY=y;ON=y>.8;HI=y>2.5}else{curY=0;ON=false;HI=false}
  HW_.hi=HI;HW_.on=ON};
 // ---------------------------------------------------------------- wrap the game's height hooks
 {const d0=Object.getOwnPropertyDescriptor(TER,'cy'),p0=Object.getOwnPropertyDescriptor(TER,'pitch');
  if(d0&&d0.get&&d0.configurable){
   Object.defineProperty(TER,'cy',{configurable:true,get(){return ON?curY:d0.get.call(TER)}});
   Object.defineProperty(TER,'pitch',{configurable:true,get(){return ON?pitch:(p0&&p0.get?p0.get.call(TER):0)}})}
  const h0=TER.h;TER.h=function(x,z){if(ON||HI){const y=peek(x,z,curY);if(y>.8)return y}return h0.apply(this,arguments)}}
 // ---------------------------------------------------------------- meshes
 const cv=(w,h,fn)=>{const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new T3.CanvasTexture(c);t.anisotropy=8;t.wrapS=t.wrapT=T3.RepeatWrapping;return t};
 const roadTex=cv(64,128,(g,w,h)=>{g.fillStyle='#1b1d27';g.fillRect(0,0,w,h);for(let i=0;i<420;i++){const v=32+Math.random()*26|0;g.fillStyle='rgba('+v+','+v+','+(v+6)+',.5)';g.fillRect(Math.random()*w,Math.random()*h,1+Math.random()*3,1+Math.random()*3)}
  g.fillStyle='#e9e9f2';g.fillRect(3,0,2,h);g.fillRect(w-5,0,2,h);g.fillStyle='#f5d142';g.fillRect(w/2-1,0,2,h*.5)});
 const road=new T3.MeshStandardMaterial({map:roadTex,roughness:.5,metalness:.1,emissive:0xffffff,emissiveMap:roadTex,emissiveIntensity:.3,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,side:T3.DoubleSide});
 const conc=new T3.MeshStandardMaterial({color:0x3a3d4a,roughness:.8,metalness:.2,emissive:0x0c0c14,flatShading:true,side:T3.DoubleSide});
 const rimC=new T3.MeshBasicMaterial({color:0x00e5ff,side:T3.DoubleSide}),rimM=new T3.MeshBasicMaterial({color:0xff2bd6,side:T3.DoubleSide}),rimV=new T3.MeshBasicMaterial({color:0x7c4dff,side:T3.DoubleSide});
 const grp=new T3.Group();grp.name='highways+';
 const strip=(r,cross,mat)=>{const n=r.n+1,m=cross(0).length,pos=new Float32Array(n*m*3),uv=new Float32Array(n*m*2),idx=[];
  for(let i=0;i<n;i++){const p=r.pts[i],cr=cross(i),tl=Math.hypot(p[3],p[4])||1,nx=-p[4]/tl,nz=p[3]/tl;
   for(let j=0;j<m;j++){const o=(i*m+j);pos[o*3]=p[0]+nx*cr[j][0];pos[o*3+1]=p[2]+cr[j][1];pos[o*3+2]=p[1]+nz*cr[j][0];uv[o*2]=cr[j][2]!==undefined?cr[j][2]:j/(m-1);uv[o*2+1]=p[6]/16}}
  for(let i=0;i<n-1;i++)for(let j=0;j<m-1;j++){const a=i*m+j,b=a+1,c=(i+1)*m+j,d=c+1;idx.push(a,c,b,b,c,d)}
  const g=new T3.BufferGeometry();g.setAttribute('position',new T3.BufferAttribute(pos,3));g.setAttribute('uv',new T3.BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  const mesh=new T3.Mesh(g,mat);mesh.frustumCulled=false;grp.add(mesh);return mesh};
 const bf=(r,i)=>clamp((r.L-r.pts[i][6])/30,0,1);      // barrier height factor: shrinks to nothing at the ground end
 const PIL=[];const pilM=[],bulb=[];
 for(const r of RAMPS){
  strip(r,i=>[[-8.5,0,0],[8.5,0,1]],road);
  strip(r,i=>{const f=bf(r,i);return[[-8.5,0],[-8.5,.9*f],[-9,.9*f],[-9,-1.4],[9,-1.4],[9,.9*f],[8.5,.9*f],[8.5,0]]},conc);
  strip(r,i=>{const f=bf(r,i);return[[-8.9,.93*f],[-8.6,.93*f]]},rimC);strip(r,i=>{const f=bf(r,i);return[[8.6,.93*f],[8.9,.93*f]]},rimM);
  strip(r,i=>[[-6,-1.45],[6,-1.45]],rimV);
  // piers every 32 m on the centre line + light bulbs
  for(let i=4;i<r.n-1;i+=8){const p=r.pts[i],h=p[2]-1.4;if(h>2.2){pilM.push([p[0],h,p[1]]);PIL.push([p[0],p[1]])}}
  for(let i=3;i<r.n-4;i+=6){const p=r.pts[i],tl=Math.hypot(p[3],p[4])||1,nx=-p[4]/tl,nz=p[3]/tl,f=bf(r,i);if(f<.5)continue;for(const sd of[-1,1])bulb.push([p[0]+nx*8.75*sd,p[2]+1.15,p[1]+nz*8.75*sd,(i/6+(sd>0?1:0))&1])}
  // gantry sign + two light beams near the ground end
  {const i=r.n-6,p=r.pts[i],th=p[5],c=cv(512,96,(g,w,h)=>{g.fillStyle='#07040f';g.fillRect(0,0,w,h);g.strokeStyle='#00e5ff';g.lineWidth=5;g.strokeRect(4,4,w-8,h-8);g.fillStyle='#00e5ff';g.font='bold 34px sans-serif';g.textAlign='center';g.fillText('▲ EXPRESSWAY 高速',w/2,42);g.fillStyle='#ff2bd6';g.font='bold 30px sans-serif';g.fillText(r.name,w/2,80)});
   const sg=new T3.Mesh(new T3.PlaneGeometry(15,2.8),new T3.MeshBasicMaterial({map:c,side:T3.DoubleSide,fog:false}));sg.position.set(p[0],p[2]+7.2,p[1]);sg.rotation.y=Math.atan2(p[3],p[4]);grp.add(sg);
   const tl=Math.hypot(p[3],p[4])||1,nx=-p[4]/tl,nz=p[3]/tl;
   for(const sd of[-1,1]){const pole=new T3.Mesh(new T3.CylinderGeometry(.22,.28,8,8),conc);pole.position.set(p[0]+nx*9.3*sd,p[2]+3.9,p[1]+nz*9.6*sd);grp.add(pole);
    const beam=new T3.Mesh(new T3.CylinderGeometry(.7,1.1,46,10,1,true),new T3.MeshBasicMaterial({color:sd>0?0xff2bd6:0x00e5ff,transparent:true,opacity:.28,blending:T3.AdditiveBlending,depthWrite:false,fog:false,side:T3.DoubleSide}));beam.position.set(p[0]+nx*9.3*sd,p[2]+23,p[1]+nz*9.3*sd);grp.add(beam)}}}
 if(pilM.length){const im=new T3.InstancedMesh(new T3.CylinderGeometry(1,1.15,1,10),conc,pilM.length),o=new T3.Object3D();pilM.forEach((q,k)=>{o.position.set(q[0],q[1]/2,q[2]);o.scale.set(1.15,q[1],1.15);o.updateMatrix();im.setMatrixAt(k,o.matrix)});im.frustumCulled=false;grp.add(im)}
 if(bulb.length){const im=new T3.InstancedMesh(new T3.BoxGeometry(.3,.3,.3),new T3.MeshBasicMaterial({color:0xffffff}),bulb.length),o=new T3.Object3D(),c1=new T3.Color(0x00e5ff),c2=new T3.Color(0xff2bd6);bulb.forEach((q,k)=>{o.position.set(q[0],q[1],q[2]);o.updateMatrix();im.setMatrixAt(k,o.matrix);im.setColorAt(k,q[3]?c1:c2)});im.frustumCulled=false;grp.add(im)}
 sc.add(grp);
 // ---------------------------------------------------------------- SKY-GATES: ring pads that lift a slow car from the street up to the deck above (and back down)
 const GATES=[];for(const d of DECKS)for(const u of[-520,40,520])GATES.push({d,u,x:d.ax?d.c:u,z:d.ax?u:d.c,t:0,id:d.id+':'+u});
 {const ringG=new T3.RingGeometry(4.4,5.6,40).rotateX(-PI_/2),ringU=new T3.MeshBasicMaterial({color:0x00e5ff,transparent:true,opacity:.9,side:T3.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}),ringD=new T3.MeshBasicMaterial({color:0xff2bd6,transparent:true,opacity:.9,side:T3.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4});
  const inG=new T3.RingGeometry(1.2,2.0,32).rotateX(-PI_/2);
  const iu=new T3.InstancedMesh(ringG,ringU,GATES.length),idn=new T3.InstancedMesh(ringG,ringD,GATES.length),iu2=new T3.InstancedMesh(inG,ringU,GATES.length),id2=new T3.InstancedMesh(inG,ringD,GATES.length),o=new T3.Object3D();
  GATES.forEach((g,k)=>{o.position.set(g.x,.09,g.z);o.updateMatrix();iu.setMatrixAt(k,o.matrix);iu2.setMatrixAt(k,o.matrix);o.position.set(g.x,g.d.y+.12,g.z);o.updateMatrix();idn.setMatrixAt(k,o.matrix);id2.setMatrixAt(k,o.matrix)});
  for(const m of[iu,idn,iu2,id2]){m.frustumCulled=false;grp.add(m)}
  const beamG=new T3.CylinderGeometry(1.6,1.6,1,12,1,true),bu=new T3.InstancedMesh(beamG,new T3.MeshBasicMaterial({color:0x00e5ff,transparent:true,opacity:.2,blending:T3.AdditiveBlending,depthWrite:false,fog:false,side:T3.DoubleSide}),GATES.length),bd=new T3.InstancedMesh(beamG,new T3.MeshBasicMaterial({color:0xff2bd6,transparent:true,opacity:.2,blending:T3.AdditiveBlending,depthWrite:false,fog:false,side:T3.DoubleSide}),GATES.length);
  GATES.forEach((g,k)=>{o.rotation.set(0,0,0);o.scale.set(1,g.d.y,1);o.position.set(g.x,g.d.y/2,g.z);o.updateMatrix();bu.setMatrixAt(k,o.matrix);o.scale.set(1,24,1);o.position.set(g.x,g.d.y+12,g.z);o.updateMatrix();bd.setMatrixAt(k,o.matrix)});o.scale.set(1,1,1);
  bu.frustumCulled=bd.frustumCulled=false;grp.add(bu,bd);GATES.mats=[ringU,ringD]}
 const fade=document.createElement('div');fade.style.cssText='position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:35';document.body.appendChild(fade);
 const FD_={ph:0,t:0,g:null,dn:0};
 const gateStep=dt=>{
  if(FD_.ph){FD_.t+=dt;
   if(FD_.ph===1){fade.style.opacity=String(Math.min(1,FD_.t/.3));if(FD_.t>=.3){doGate(FD_.g,FD_.dn);FD_.ph=2;FD_.t=0}}
   else{fade.style.opacity=String(Math.max(0,1-FD_.t/.35));if(FD_.t>=.35){FD_.ph=0;fade.style.opacity='0'}}return}
  if(!ok()||flying()||onFoot||pl.dead)return;
  const pulse=.55+.4*Math.sin(tm_*3);if(GATES.mats){GATES.mats[0].opacity=pulse;GATES.mats[1].opacity=pulse}
  for(const g of GATES){const dx=pl.x-g.x,dz=pl.z-g.z;if(dx>14||dx<-14||dz>14||dz<-14){g.t=0;continue}
   const d=Math.hypot(dx,dz),slow=Math.abs(pl.v)<12;
   const up=!ON&&curY<1.5,dn=ON&&ST.deck===g.d&&curY>g.d.y-1;
   if(d<5&&slow&&(up||dn)){g.t+=dt;if(g.t>.45){
     if(up&&typeof heat==='number'&&heat>0){if(!g.warn||tm_-g.warn>6){g.warn=tm_;msg_('SKY-GATE LOCKED  ·  police scan active','#ff4a4a')}g.t=0;continue}
     FD_.ph=1;FD_.t=0;FD_.g=g;FD_.dn=dn?1:0;g.t=0;return}}
   else g.t=Math.max(0,g.t-dt*2);
   if(d<26&&up&&Math.abs(pl.v)>=12&&(!g.hint||tm_-g.hint>25)){g.hint=tm_;msg_('SKY-GATE 空中入口  ·  slow down inside the ring to ride up to '+g.d.name,'#00e5ff')}}};
 const doGate=(g,dn)=>{
  const d=g.d;if(dn){curY=0;ON=false;HI=false;HW_.hi=HW_.on=false;pl.v*=.6;msg_('SKY-GATE  ·  back to street level','#ff2bd6');return}
  const fwd=d.ax?-Math.cos(pl.h):Math.sin(pl.h),sg=(fwd*(pl.v<0?-1:1))>=0?1:-1,off=-3.6*sg;
  // ax===1 decks run along z (heading 0 = -z, PI = +z); ax===0 decks run along x (heading PI/2 = +x)
  if(d.ax){pl.x=d.c+off;pl.h=sg>0?PI_:0}else{pl.z=d.c+off;pl.h=sg>0?PI_/2:-PI_/2}
  pl.v=Math.max(Math.abs(pl.v),9);pl.st=0;curY=d.y;ON=true;HI=true;HW_.hi=HW_.on=true;
  if(!S.gates)S.gates={};const first=!S.gates[g.id];if(first){S.gates[g.id]=1;sv();try{PRG.xp(15)}catch(e){}}
  msg_('SKY-GATE 空中入口  ·  '+d.name+(first?'  ·  first ride  +15 XP':''),'#00e5ff')};
 let tm_=0;
 // ---------------------------------------------------------------- real traffic on the decks (4 lanes per deck, same lanes/speeds as the phantom traffic)
 const LANES=[-5.4,-1.8,1.8,5.4],NPL=13,TL=2*Lm,CCOL=[0xd0d6e0,0x202230,0xff2bd6,0x00e5ff,0xfcee0a,0xaa1a2a,0x5a6070];
 const rng=(()=>{let a=0x7ee1d;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})();
 const TR=[];for(const d of DECKS)for(let li=0;li<4;li++)for(let n=0;n<NPL;n++){const dir=li<2?1:-1;TR.push({d,off:LANES[li],dir,s0:rng()*TL,v:(20+rng()*16)*dir,col:CCOL[(rng()*CCOL.length)|0],cd:0,x:0,z:0,u:0})}
 const MAXC=140,body=new T3.InstancedMesh(new T3.BoxGeometry(1,1,1),new T3.MeshStandardMaterial({roughness:.35,metalness:.6}),MAXC),hl=new T3.InstancedMesh(new T3.BoxGeometry(1,1,1),new T3.MeshBasicMaterial({color:0xfff4d0}),MAXC),tl_=new T3.InstancedMesh(new T3.BoxGeometry(1,1,1),new T3.MeshBasicMaterial({color:0xff1a2a}),MAXC);
 const cab=new T3.InstancedMesh(new T3.BoxGeometry(1,1,1),new T3.MeshStandardMaterial({color:0x10141c,roughness:.2,metalness:.7}),MAXC);
 body.setColorAt(0,new T3.Color(1,1,1)); // (three r128 sizes the colour array from .count, so create it BEFORE count is set to 0)
 for(const m of[body,hl,tl_,cab]){m.frustumCulled=false;m.count=0;m.visible=false;sc.add(m)}
 const tmp=new T3.Object3D(),tc=new T3.Color();let TN=0,near=[];
 // the game's own phantom deck traffic: three InstancedMeshes with one instance per phantom car (10 decks x 4 lanes x 13)
 const phantom=[];sc.traverse(o=>{if(o.isInstancedMesh&&o.count===TR.length&&o!==body&&o!==hl&&o!==tl_)phantom.push(o)});
 let tm=0;
 const trafficStep=dt=>{tm+=dt;near=[];TN=0;if(!HI){if(body.visible){body.visible=hl.visible=tl_.visible=cab.visible=false;phantom.forEach(o=>o.visible=true)}return}
  if(!body.visible){body.visible=hl.visible=tl_.visible=cab.visible=true;phantom.forEach(o=>o.visible=false)}
  for(const c of TR){const d=c.d;if(Math.abs((d.ax?pl.x:pl.z)-d.c)>420)continue;
   const u=((c.s0+c.v*tm)%TL+TL)%TL+d.a,pu=d.ax?pl.z:pl.x;if(Math.abs(u-pu)>340)continue;if(TN>=MAXC)break;
   // traffic in the player's lane slows down when it comes up behind the player (so stopping on a deck is not a death sentence)
   if(!onFoot&&ST.deck===d){const gap=(pu-u)*Math.sign(c.dir),lat=(d.ax?pl.x-d.c:pl.z-d.c)-c.off;if(gap>0&&gap<24&&Math.abs(lat)<2.6){const f=clamp((gap-9)/15,0,1);c.s0-=c.v*dt*(1-f)}}
   const x=d.ax?d.c+c.off:u,z=d.ax?u:d.c+c.off;c.x=x;c.z=z;c.u=u;near.push(c);
   tmp.position.set(x,d.y+.75,z);tmp.rotation.set(0,d.ax?PI_/2:0,0);tmp.scale.set(4.3,1.35,1.9);tmp.updateMatrix();body.setMatrixAt(TN,tmp.matrix);tc.setHex(c.col);body.setColorAt(TN,tc);
   tmp.position.set(x,d.y+1.5,z);tmp.scale.set(2.3,.6,1.7);tmp.updateMatrix();cab.setMatrixAt(TN,tmp.matrix);
   tmp.rotation.set(0,d.ax?PI_/2:0,0);const fx=d.ax?0:Math.sign(c.dir)*2.15,fz=d.ax?Math.sign(c.dir)*2.15:0;
   tmp.scale.set(.2,.28,1.7);tmp.position.set(x+fx,d.y+.9,z+fz);tmp.updateMatrix();hl.setMatrixAt(TN,tmp.matrix);
   tmp.position.set(x-fx,d.y+.9,z-fz);tmp.updateMatrix();tl_.setMatrixAt(TN,tmp.matrix);TN++}
  body.count=hl.count=tl_.count=cab.count=TN;body.instanceMatrix.needsUpdate=hl.instanceMatrix.needsUpdate=tl_.instanceMatrix.needsUpdate=cab.instanceMatrix.needsUpdate=true;if(body.instanceColor)body.instanceColor.needsUpdate=true};
 // ---------------------------------------------------------------- per-frame work done after the game's drive step: rails, piers, deck traffic collisions
 const angd=a=>{a=(a+3*PI_)%(2*PI_)-PI_;return a};
 let hitCd=0;
 const afterDrive=dt=>{
  settle();
  if(ON&&ST.id){
   // rails: keep the car inside the road, glancing hit
   const lim=ST.hw-1.05,ab=Math.abs(ST.lat);
   if(ab>lim&&!(ST.ramp&&ST.s>ST.ramp.L-34)&&!(ST.y<1.6)){
    const nl=ST.lat>0?lim:-lim,dl=ST.lat-nl;pl.x-=ST.nx*dl;pl.z-=ST.nz*dl;
    if(!onFoot){
     const th=Math.atan2(ST.tx,-ST.tz),fwd=Math.sin(pl.h)*ST.tx-Math.cos(pl.h)*ST.tz,want=fwd>=0?th:th+PI_,dh=angd(want-pl.h);
     pl.h+=dh*Math.min(1,7*dt);const sv_=Math.abs(Math.sin(dh));
     if(hitCd<=0&&Math.abs(pl.v)>9){hitCd=.35;try{carHit(Math.min(14,Math.abs(pl.v)*.18*(.4+sv_)),ST.lat>0?1.1:-1.1,0)}catch(e){}}
     pl.v*=1-.5*sv_*Math.min(1,dt*8)}}
   // deck traffic
   if(!onFoot&&ST.deck){const d=ST.deck,cl=CARS[ci],hl_=Math.max(2,(cl[3]||4.4)/2)+2.15,hw_=Math.max(.9,(cl[4]||1.9)/2)+.95;
    for(const c of near){if(c.d!==d||c.cd>0)continue;const dx=pl.x-c.x,dz=pl.z-c.z,al=d.ax?dz:dx,la=d.ax?dx:dz;
     if(Math.abs(al)<hl_&&Math.abs(la)<hw_){c.cd=.9;const pa=d.ax?-Math.cos(pl.h)*pl.v:Math.sin(pl.h)*pl.v,rv=Math.abs(pa-c.v),push=(hl_-Math.abs(al));
      if(d.ax)pl.z+=Math.sign(al||1)*Math.min(push,2.5);else pl.x+=Math.sign(al||1)*Math.min(push,2.5);
      pl.v*=.55;try{carHit(Math.min(45,rv*.9+6),0,pl.v>=0?-2:2)}catch(e){}}}}
  }
  // piers hurt cars on the ground
  if(!onFoot&&!ON&&PIL.length&&(pl.x<-1380||pl.z<-1380)){for(const q of PIL){const dx=pl.x-q[0],dz=pl.z-q[1];if(dx>5||dx<-5||dz>5||dz<-5)continue;const dd=Math.hypot(dx,dz);if(dd<2.9){const k=(2.9-dd)/(dd||1);pl.x+=dx*k;pl.z+=dz*k;if(Math.abs(pl.v)>6)try{carHit(Math.min(35,Math.abs(pl.v)*.8),0,pl.v>=0?-2:2)}catch(e){}pl.v*=.35}}}
 };
 // ---------------------------------------------------------------- hooks into the game's drive step and street rules
 const drive1=drive;
 drive=function(dt){
  if(hitCd>0)hitCd-=dt;for(const c of near)if(c.cd>0)c.cd-=dt;
  let sw=null;
  if(HI&&!onFoot){ // different level: ground traffic and parked cars under the deck cannot touch the car
   sw=[];const sh=a=>{if(!a||a.x===undefined)return;if(Math.abs(a.x-pl.x)<16&&Math.abs(a.z-pl.z)<16){a.x+=1e5;sw.push(a)}};
   for(const a of AI)sh(a);for(const a of POL)sh(a);try{for(const a of ABN)sh(a)}catch(e){}try{for(const a of PK)sh(a)}catch(e){}}
  try{drive1(dt)}finally{if(sw)for(const a of sw)a.x-=1e5}
  try{afterDrive(Math.min(dt,.1))}catch(e){if(!window.__hw.err)console.warn('[highways+] drive hook error',e);window.__hw.err=(window.__hw.err||0)+1}
 };
 const rules0=rules;rules=function(dt){if(ON){pl.inX=0;pl.nearK='';pl.sp=0;pl.wr=0;pl.pk=0;return}return rules0.apply(this,arguments)};
 // ---------------------------------------------------------------- per frame (hero on foot, pitch, label, achievements, radar)
 let walkOn=0,lastRamp=null;
 dzTick.push((dt,t)=>{try{
  if(dt>.25)dt=.25;
  tm_+=dt;if(Math.hypot(pl.x-lastX,pl.z-lastZ)>30&&!ON&&!FD_.ph)curY=0;lastX=pl.x;lastZ=pl.z;
  settle();
  if(ON)pitch+=(Math.atan(slopeAt())-pitch)*Math.min(1,10*dt);else pitch*=.8;
  trafficStep(dt);gateStep(dt);
  if(!ok())return;
  // hero on foot rides the deck (same conditions the game uses for its own height changes)
  if(typeof onFoot!=='undefined'&&onFoot&&typeof plY!=='undefined'&&!(typeof PLF!=='undefined'&&PLF)&&!(typeof ROOF!=='undefined'&&ROOF)&&!(typeof RID!=='undefined'&&RID)&&!(typeof ELV!=='undefined'&&ELV)){
   if(ON&&ST.id){plY=curY;walkOn=1;const lim=ST.hw-.9;if(Math.abs(ST.lat)>lim){const nl=ST.lat>0?lim:-lim,dl=ST.lat-nl;pl.x-=ST.nx*dl;pl.z-=ST.nz*dl}}else if(walkOn){plY=0;walkOn=0}}
  else walkOn=0;
  // labels, distance, achievements
  if(ON&&HI){
   const id=ST.id;
   if(id!==lastId){lastId=id;const nm=ST.deck?ST.deck.name:ST.ramp?ST.ramp.name:'';
    if(ST.deck){if(!S.deck){S.deck=1;sv();try{PRG.xp(30)}catch(e){}}msg_('ELEVATED EXPRESSWAY  ·  '+nm,'#00e5ff')}
    else if(ST.ramp&&ST.ramp!==lastRamp){lastRamp=ST.ramp;const rid=ST.ramp.id;if(!S.ramps[rid]){S.ramps[rid]=1;sv();try{PRG.xp(25)}catch(e){}msg_('RAMP '+nm+'  ·  first time up  +25 XP','#ff2bd6')}}}
   if(!onFoot&&Math.abs(pl.v)>1){S.m+=Math.abs(pl.v)*dt;if(((S.m/250)|0)!==(((S.m-Math.abs(pl.v)*dt)/250)|0))sv()}
  }else if(!ON)lastId=null;
 }catch(e){if(!window.__hw.err)console.warn('[highways+] frame error',e);window.__hw.err=(window.__hw.err||0)+1}});
 // radar blips at the ramp entrances
 try{if(typeof EV!=='undefined'&&EV.blips){const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{for(const g of GATES)if(Math.hypot(g.x-pl.x,g.z-pl.z)<420)blip(g.x,g.z,ON?'#ff2bd6':'#00e5ff',3,'d',1)}catch(e){}}}}catch(e){}
 try{const PL=window.__plus;if(PL&&PL.AC){PL.AC.push(
  ['hw1','Sky Lane','Drive up onto an elevated expressway.',()=>S.deck>0],
  ['hw2','Sky Hopper','Ride ten different SKY-GATES.',()=>Object.keys(S.gates||{}).length>=10],
  ['hw3','Long Haul','Drive 10 km on elevated roads.',()=>S.m>=10000]);if(PL.lab)PL.lab()}}catch(e){}
 window.__hw={setY:v=>{curY=v},GATES,DECKS,RAMPS,probe,ST,S,PIL,TR,cfg:{Lm,YZ,YX},get curY(){return curY},get ON(){return ON},get HI(){return HI},get near(){return near},phantom:phantom.length,phM:phantom,err:0,settle,afterDrive};
 console.log('[highways+] '+DECKS.length+' drivable decks, '+GATES.length+' SKY-GATES, phantom traffic meshes: '+phantom.length);
}catch(e){console.warn('[highways+] disabled:',e)}})();
