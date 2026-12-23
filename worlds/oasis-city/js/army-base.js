/* NEON DRIVE classic · ARMY BASE (p71) · original designs only. Plain script, loaded after gfx-plus.js; no edits to game.js.
   Adds:  1. VK recipes + CARS entries for two original military vehicles: "Warden MBT" (heavy armoured tank-style vehicle) and "Ranger Recon" (light scout)
          2. an army base east of the airfield (fenced compound, gate, hangars, barracks, radar, control tower, helipad, fuel tanks, searchlights)
          3. a parked motor pool you can walk up to and drive ([F] to get in, same as any parked car), plus two parked helicopters
          4. HUD zone label, radar blip and a lore landmark.
   Weapons: the Warden's gun is a model only. It does not fire; no combat or wanted-level changes were made.
   Everything is wrapped in try/catch; if a game internal is missing the script logs a warning and the game runs unchanged. */
(()=>{try{
 if(typeof CARS==='undefined'||typeof VK==='undefined'||typeof ABN==='undefined'||typeof dzTick==='undefined'||typeof mkc!=='function'||typeof hbSol!=='function'||typeof ARMD==='undefined'){console.warn('[army] skipped: game internals missing');return}
 const PI_=Math.PI,T3=THREE;
 const BX=2200,BZ=430,X0=2060,X1=2340,Z0=310,Z1=550;   // compound rectangle; centre BX,BZ; gate on the west fence (faces the city)
 const inBase=(x,z,m)=>{m=m||0;return x>X0-m&&x<X1+m&&z>Z0-m&&z<Z1+m};

 // ---------------------------------------------------------------- 1. vehicles
 // Warden MBT: nose at z=0, tail at z=L. Low wedge hull, skirted tracks, angular turret, long gun. Olive paint, lime marker strips.
 VK.mbt=(X,c,o)=>{const{L,W,H,bz,rb,cy,lamp,rlamp}=X,hw=W/2;
  for(const sd of[-1,1]){const xa=sd*(hw-.78),xb=sd*hw,x0=Math.min(xa,xb),x1=Math.max(xa,xb),xc=(xa+xb)/2;
   bz('dkg',x0,x1,.28,1.2,.5,L-.5);cy('dkg',.46,.46,x1-x0,xc,.74,.52,'x',18);cy('dkg',.46,.46,x1-x0,xc,.74,L-.52,'x',18);
   for(let i=0;i<6;i++)cy('rub',.4,.4,.5,xc,.56,1.3+i*((L-2.6)/5),'x',14);
   bz('body',sd<0?-hw:hw-.14,sd<0?-hw+.14:hw,.95,1.62,.9,L-.9);           // side skirt plate
   for(let i=0;i<5;i++)bz('trim',sd<0?-hw-.01:hw-.01,sd<0?-hw+.01:hw+.01,1.05,1.5,1.2+i*1.5,1.2+i*1.5+.08)}
  rb('body',-hw+.7,hw-.7,.55,1.7,.12,L-.12,.95,.3,.06);                       // hull with sloped glacis
  bz('body',-hw+.1,hw-.1,1.5,1.66,.9,L-.7);                                    // fender deck
  bz('acc',-hw+.8,hw-.8,1.68,1.76,L-3.0,L-.4);for(let i=0;i<6;i++)bz('dkg',-1.1+i*.4,-.9+i*.4,1.76,1.8,L-2.9,L-.6); // engine deck + louvres
  rb('body',-1.45,1.45,1.7,2.65,2.7,6.5,.75,.35,.08);                         // turret
  bz('acc',-1.5,1.5,1.75,2.1,2.8,6.3);bz('body',-.7,.7,1.85,2.5,2.25,2.75);   // turret ring + gun mantlet
  cy('dkg',.17,.2,5.9,0,2.18,.2,'z',14);cy('dkg',.27,.27,1.0,0,2.18,.95,'z',12);cy('chr',.23,.23,.35,0,2.18,-1.65,'z',12); // barrel, fume extractor, muzzle
  cy('dkg',.5,.5,.38,.75,2.8,4.9,null,14);bz('glass',.52,.98,2.86,3.0,4.5,5.3);   // commander cupola
  bz('dkg',-1.0,-.35,2.68,2.92,3.2,3.8);bz('glass',-.95,-.4,2.74,2.86,3.15,3.2);    // gunner sight
  cy('dkg',.015,.02,3.0,-1.15,4.1,6.3,null,6);                                    // antenna
  for(const sd of[-1,1]){for(let i=0;i<3;i++)cy('dkg',.1,.1,.4,sd*1.5,2.1+i*.18,3.1,'x',8);                // smoke dischargers
   bz('neon',sd*1.46-.02,sd*1.46+.02,1.9,1.98,3.3,5.6);                                                      // lime marker strip
   lamp(sd*(hw-1.0),1.0,.14,.42,.22);rlamp(sd*(hw-1.0),1.0,L-.15,.2,.3);bz('lamp',sd*1.1-.09,sd*1.1+.09,2.62,2.68,3.0,3.15)}};
 // Ranger Recon: light 4x4 scout, open-top gun ring with shield, spare wheel, whip antenna
 VK.recon=(X,c,o)=>{const{L,W,H,bz,rb,cy,wl,lamp,rlamp,bumper}=X,hw=W/2;
  rb('body',-hw,hw,.55,1.4,0,L,.6,.1,.06);
  rb('body',-hw+.12,hw-.12,1.4,1.98,1.3,L-1.5,.4,.3,.06);
  bz('glass',-hw+.2,hw-.2,1.55,1.9,1.26,1.32);for(const sd of[-1,1])bz('glass',sd*(hw-.1)-.012,sd*(hw-.1)+.012,1.58,1.9,1.9,L-1.9);
  bz('dkg',-hw+.1,hw-.1,.62,1.05,-.02,.06);
  cy('dkg',.5,.5,.1,0,2.02,L-2.0,null,16);bz('dkg',-.45,.45,2.02,2.55,L-2.5,L-2.44);cy('dkg',.05,.05,1.5,0,2.28,L-3.0,'z',8);cy('dkg',.07,.07,.3,0,2.28,L-3.85,'z',8);
  cy('rub',.5,.5,.28,0,1.15,L+.14,'z',16);cy('dkg',.015,.02,2.4,hw-.15,2.9,L-.7,null,6);
  bz('acc',-hw,hw,1.38,1.44,.1,1.3);
  for(const sd of[-1,1]){lamp(sd*(hw-.35),.98,.02,.34,.2);rlamp(sd*(hw-.2),.95,L,.16,.26);bz('neon',sd*hw-.02,sd*hw+.02,.9,.96,1.4,L-1.0)}
  bumper(1,.45,.55,W-.1);bumper(0,.45,.55,W-.1);
  wl(-1,1.1,.5,.4,'wFL');wl(1,1.1,.5,.4,'wFR');wl(-1,L-1.15,.5,.4,'wRL');wl(1,L-1.15,.5,.4,'wRR')};
 const i0=CARS.length;
 CARS.push(['Warden MBT',0x4b5a36,0x7cff4a,9.2,3.6,3.0,0,0,24,9,.55,16,0,{k:'mbt',ac:0x2f3a22,sup:1,np:1}]);
 CARS.push(['Ranger Recon',0x5b6a45,0x7cff4a,5.2,2.4,2.3,0,0,44,22,.95,16,0,{k:'recon',ac:0x333b28,sup:2,np:1}]);
 const IM=i0,IR=i0+1;
 ARMD['Warden MBT']=[100,16000];ARMD['Ranger Recon']=[78,4800];
 for(const i of[IM,IR]){const c=CARS[i];  // the game derives these per-car tables once at load, so extend them by hand
  QL[i]=cl01(.55*cl01((c[8]-28)/58)+.3*cl01((c[9]-10)/32)+.15*cl01((c[10]-.5)/.9));BASE[i]=ARMD[c[0]][1];DUR0[i]=1.2;DEF[i]=ARMD[c[0]][0];DUR[i]=1.2*(1+DEF[i]/40);
  S0[i]=c[13].sup;SUP[i]=S0[i];DEM[i]=S0[i]*(.9+.5*QL[i])}
 try{const d=JSON.parse(localStorage.getItem('nd')||'{}');if(typeof GAR!=='undefined'&&Array.isArray(d.gar))   // garage entries for the new cars were dropped before this script ran
  GAR.list=d.gar.filter(q=>q&&CARS[q.i]).slice(0,8).map(q=>({i:q.i|0,dm:Math.max(1,Math.min(100,+q.dm||100))}))}catch(e){}
 const iTroop=CARS.findIndex(c=>c[13]&&c[13].k==='troop'),iApc=CARS.findIndex(c=>c[13]&&c[13].k==='armor');

 // ---------------------------------------------------------------- 2. base geometry (merged, vertex coloured: a handful of draw calls)
 const rr=(()=>{let s=7123;return()=>{s=(s*16807)%2147483647;return s/2147483647}})();
 const A=[],E_=[];   // solid batch and emissive batch: arrays of {g,c}
 const m4=new T3.Matrix4(),q4=new T3.Quaternion(),e4=new T3.Euler(),v3=new T3.Vector3(),s3=new T3.Vector3(1,1,1);
 const put=(arr,geo,col,x,y,z,ry,rx,rz)=>{const g=geo.index?geo.toNonIndexed():geo.clone();e4.set(rx||0,ry||0,rz||0,'YXZ');q4.setFromEuler(e4);m4.compose(v3.set(x,y,z),q4,s3);g.applyMatrix4(m4);arr.push({g,c:new T3.Color(col)})};
 const box=(x0,x1,y0,y1,z0,z1,col,em)=>put(em?E_:A,new T3.BoxGeometry(x1-x0,y1-y0,z1-z0),col,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2);
 const cyl=(r,h,x,y,z,col,em,seg)=>put(em?E_:A,new T3.CylinderGeometry(r,r,h,seg||16),col,x,y+h/2,z);
 const SOLID=[];   // [x0,x1,z0,z1] collision rectangles
 const solid=(x0,x1,z0,z1)=>SOLID.push([x0,x1,z0,z1]);
 const CONC=0x6b6f70,DK=0x2a2e2c,OLV=0x4b5a36,OLD=0x35402a,SND=0x8a7f62,STL=0x4d5358,RED=0xb02020,WHT=0xd8dcd8;
 // fence (posts every 6 m, mesh wall, barbed rail), with a 16 m gate gap on the west side
 const fence=(x0,x1,z0,z1)=>{const n=Math.max(1,Math.round(Math.hypot(x1-x0,z1-z0)/6)),dx=(x1-x0)/n,dz=(z1-z0)/n;
  for(let i=0;i<=n;i++)box(x0+dx*i-.12,x0+dx*i+.12,0,3.4,z0+dz*i-.12,z0+dz*i+.12,STL);
  const w=.06;box(Math.min(x0,x1)-w,Math.max(x0,x1)+w,.4,3.0,Math.min(z0,z1)-w,Math.max(z0,z1)+w,0x30363a);
  box(Math.min(x0,x1)-.1,Math.max(x0,x1)+.1,3.3,3.4,Math.min(z0,z1)-.1,Math.max(z0,z1)+.1,0x7a7f84)};
 fence(X0,X1,Z0,Z0);fence(X0,X1,Z1,Z1);fence(X1,X1,Z0,Z1);fence(X0,X0,Z0,BZ-8);fence(X0,X0,BZ+8,Z1);
 solid(X0-.5,X1+.5,Z0-.5,Z0+.5);solid(X0-.5,X1+.5,Z1-.5,Z1+.5);solid(X1-.5,X1+.5,Z0,Z1);solid(X0-.5,X0+.5,Z0,BZ-8);solid(X0-.5,X0+.5,BZ+8,Z1);
 // ground: apron + road (polygon offset so it never z-fights with the terrain)
 const grd=[];const slab=(x0,x1,z0,z1,col,y)=>put(grd,new T3.PlaneGeometry(x1-x0,z1-z0).rotateX(-PI_/2),col,(x0+x1)/2,y,(z0+z1)/2);
 slab(X0+1,X1-1,Z0+1,Z1-1,0x34383a,.03);slab(X0-60,BX+90,BZ-6,BZ+6,0x1b1d1f,.05);slab(BX-6,BX+6,Z0+1,Z1-1,0x1b1d1f,.05);
 for(let x=X0-56;x<BX+88;x+=9)slab(x,x+4,BZ-.12,BZ+.12,0xd8c455,.06);
 slab(2012,X0,BZ-6,BZ+6,0x1b1d1f,.05);
 // gate: pillars, guardhouse, boom arm, jersey barriers
 for(const sd of[-1,1]){box(X0-.9,X0+.9,0,5.2,BZ+sd*9-.9,BZ+sd*9+.9,CONC);box(X0-1,X0+1,5.2,5.5,BZ+sd*9-1,BZ+sd*9+1,0x555a5c);box(X0-.92,X0+.92,.0,.9,BZ+sd*9-.92,BZ+sd*9+.92,RED);
  box(X0-.95,X0+.95,4.0,4.35,BZ+sd*9-.95,BZ+sd*9+.95,RED)}
 solid(X0-1,X0+1,BZ-10,BZ-8);solid(X0-1,X0+1,BZ+8,BZ+10);
 box(X0+4,X0+10,0,3.2,BZ-17,BZ-11,SND);box(X0+3.6,X0+10.4,3.2,3.5,BZ-17.4,BZ-10.6,OLD);box(X0+4,X0+4.1,1.3,2.5,BZ-16,BZ-12,0xffd070,true);solid(X0+4,X0+10,BZ-17,BZ-11);
 box(X0-.2,X0+.2,1.05,1.2,BZ+8.2,BZ+14,WHT);for(let k=0;k<4;k++)box(X0-.22,X0+.22,1.05,1.2,BZ+8.2+k*1.6+.8,BZ+8.2+k*1.6+1.6,RED);box(X0-.5,X0+.5,0,1.1,BZ+14,BZ+14.8,OLD);
 for(const [bx,bz] of [[X0+16,BZ-5],[X0+22,BZ+5],[X0+28,BZ-5]]){box(bx-.4,bx+.4,0,.9,bz-2.6,bz+2.6,CONC);solid(bx-.5,bx+.5,bz-2.7,bz+2.7)}
 // hangars: concrete base, half-round roof, wide dark door with a light strip
 const arch=(x0,x1,z0,z1,col)=>{const r=(x1-x0)/2,sh=new T3.Shape();sh.moveTo(-r,0);sh.absarc(0,0,r*1,PI_,0,true);sh.lineTo(-r,0);
  const g=new T3.ExtrudeGeometry(sh,{depth:z1-z0,bevelEnabled:false,curveSegments:14});g.scale(1,.55,1);put(A,g,col,(x0+x1)/2,5.2,z0)};
 for(const hx of[2090,2172]){const x0=hx,x1=hx+62,z0=322,z1=366;box(x0,x1,0,5.2,z0,z1,CONC);arch(x0,x1,z0,z1,0x59605a);
  box(x0+6,x1-6,0,5.0,z1-.05,z1+.15,0x151a1c);box(x0+6,x1-6,5.2,5.45,z1-.1,z1+.2,0xffe9a8,true);box(x0+3,x0+4,0,6,z1-.05,z1+.3,STL);box(x1-4,x1-3,0,6,z1-.05,z1+.3,STL);
  slab(x0+4,x1-4,z1,z1+34,0x2d3133,.04);solid(x0,x1,z0,z1)}
 // barracks (windows lit), long low blocks
 for(const bx of[2090,2162,2234]){const x0=bx,x1=bx+56,z0=505,z1=521;box(x0,x1,0,4.2,z0,z1,SND);box(x0-.4,x1+.4,4.2,4.6,z0-.4,z1+.4,OLD);
  for(let w=x0+3;w<x1-2;w+=5){box(w,w+2.2,1.5,2.8,z0-.05,z0+.05,0xffc860,true);box(w,w+2.2,1.5,2.8,z1-.05,z1+.05,0x70d8ff,true)}solid(x0,x1,z0,z1)}
 // control tower (4 legs, glass cab, roof, beacon pole)
 {const tx=2250,tz=372;for(const sx of[-1,1])for(const sz of[-1,1])box(tx+sx*2.6-.3,tx+sx*2.6+.3,0,12,tz+sz*2.6-.3,tz+sz*2.6+.3,CONC);box(tx-3.6,tx+3.6,12,12.5,tz-3.6,tz+3.6,STL);
  box(tx-3.4,tx+3.4,12.5,15,tz-3.4,tz+3.4,0x58d0ff,true);box(tx-3.6,tx+3.6,15,15.4,tz-3.6,tz+3.6,OLD);box(tx-3.6,tx+3.6,12.5,13.1,tz-3.6,tz+3.6,0x20262a);cyl(.1,6,tx,15.4,tz,0x888d90);solid(tx-3.2,tx+3.2,tz-3.2,tz+3.2)}
 // fuel tanks
 for(let k=0;k<3;k++){const fx=2318,fz=342+k*19;cyl(6,9,fx,0,fz,0x8a8f8c,false,24);cyl(6.1,.8,fx,9,fz,0x55595b,false,24);box(fx-.3,fx+.3,0,10,fz-6.1,fz-5.5,STL);box(fx-6.1,fx-5.5,3,3.4,fz-.4,fz+.4,RED);solid(fx-6,fx+6,fz-6,fz+6)}
 // helipad
 const PADX=2296,PADZ=430;put(grd,new T3.CircleGeometry(15,40).rotateX(-PI_/2),0x2a2d2f,PADX,.06,PADZ);
 // containers (two stacks) and sandbag/barrier lines
 const CC=[0x8a2f2a,0x2f5a8a,0x7a7a30,0x3a6b4a];
 for(let k=0;k<5;k++){const cx=2310,cz=470+k*13;for(let h=0;h<(k%2?2:1);h++)box(cx-3,cx+3,h*2.7,h*2.7+2.6,cz-1.3,cz+1.3,CC[(k+h)%4]);solid(cx-3,cx+3,cz-1.4,cz+1.4)}
 for(let k=0;k<8;k++){const bx=2090+k*5.2;box(bx,bx+3.6,0,1.1,402,402.9,SND);solid(bx,bx+3.6,401.9,403)}
 // floodlight poles along the road and the fence
 for(let x=X0+20;x<X1;x+=40)for(const z of[Z0+8,Z1-8]){cyl(.18,11,x,0,z,0x7d8386,false,8);box(x-1.2,x+1.2,11,11.35,z-.5,z+.5,0xfff1c4,true)}
 // corner watchtowers
 const TOW=[[X0+7,Z0+7],[X1-7,Z0+7],[X0+7,Z1-7],[X1-7,Z1-7]];
 for(const [tx,tz] of TOW){for(const sx of[-1,1])for(const sz of[-1,1])box(tx+sx*1.4-.15,tx+sx*1.4+.15,0,9,tz+sz*1.4-.15,tz+sz*1.4+.15,STL);
  box(tx-2.2,tx+2.2,9,9.3,tz-2.2,tz+2.2,0x2a2f31);box(tx-2.0,tx+2.0,9.3,11,tz-2.0,tz+2.0,OLV);box(tx-2.05,tx+2.05,9.9,10.5,tz-2.05,tz+2.05,0xffd070,true);box(tx-2.4,tx+2.4,11,11.35,tz-2.4,tz+2.4,OLD);solid(tx-1.8,tx+1.8,tz-1.8,tz+1.8)}
 // radar mast base (the rotating dish is a separate mesh)
 const RDX=2300,RDZ=345;cyl(1.4,9,RDX,0,RDZ,0x777c7f,false,12);box(RDX-2.2,RDX+2.2,0,1.1,RDZ-2.2,RDZ+2.2,CONC);solid(RDX-2.3,RDX+2.3,RDZ-2.3,RDZ+2.3);
 // warning boards on the fence
 for(const z of[BZ-60,BZ+60,BZ+110])for(const x of[X0])box(x-.3,x+.05,1.2,2.8,z-1.6,z+1.6,0xe0c020);

 const build=(arr,mat,order)=>{let n=0;for(const p of arr)n+=p.g.attributes.position.count;const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3);let o=0;
  for(const p of arr){const a=p.g.attributes.position.array,b=p.g.attributes.normal.array,k=p.g.attributes.position.count;pos.set(a,o*3);nor.set(b,o*3);for(let i=0;i<k;i++){col[(o+i)*3]=p.c.r;col[(o+i)*3+1]=p.c.g;col[(o+i)*3+2]=p.c.b}o+=k;p.g.dispose()}
  const g=new T3.BufferGeometry();g.setAttribute('position',new T3.BufferAttribute(pos,3));g.setAttribute('normal',new T3.BufferAttribute(nor,3));g.setAttribute('color',new T3.BufferAttribute(col,3));g.computeBoundingSphere();
  const m=new T3.Mesh(g,mat);m.renderOrder=order||0;return m};
 const grp=new T3.Group();grp.name='army-base';
 const matS=new T3.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:.15,flatShading:true});
 const matG=new T3.MeshStandardMaterial({vertexColors:true,roughness:.95,metalness:0,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 const matE=new T3.MeshBasicMaterial({vertexColors:true});
 grp.add(build(A,matS));grp.add(build(grd,matG));grp.add(build(E_,matE));
 // helipad "H" ring, gate sign (canvas textures)
 const cvs=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new T3.CanvasTexture(c);t.anisotropy=4;return t};
 {const t=cvs(256,256,(g,w,h)=>{g.clearRect(0,0,w,h);g.strokeStyle='#e8e8e8';g.lineWidth=10;g.beginPath();g.arc(128,128,112,0,7);g.stroke();g.fillStyle='#e8e8e8';g.fillRect(70,64,22,128);g.fillRect(164,64,22,128);g.fillRect(70,116,116,22)});
  const p=new T3.Mesh(new T3.PlaneGeometry(26,26).rotateX(-PI_/2),new T3.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));p.position.set(PADX,.08,PADZ);grp.add(p)}
 {const t=cvs(1024,256,(g,w,h)=>{g.fillStyle='#10151a';g.fillRect(0,0,w,h);g.fillStyle='#b01818';g.fillRect(0,0,w,26);g.fillRect(0,h-26,w,26);g.fillStyle='#fff';g.font='700 92px system-ui,sans-serif';g.textAlign='center';g.fillText('陸軍基地  ARMY BASE',w/2,128);
   g.fillStyle='#ffd24a';g.font='700 52px system-ui,sans-serif';g.fillText('RESTRICTED AREA  ·  AUTHORISED VEHICLES ONLY',w/2,206)});
  const sm_=new T3.MeshBasicMaterial({map:t});const s=new T3.Mesh(new T3.PlaneGeometry(16,4),sm_);s.position.set(X0+.2,7.4,BZ);s.rotation.y=PI_/2;grp.add(s);   // faces into the base
  const s2=new T3.Mesh(new T3.PlaneGeometry(16,4),sm_);s2.position.set(X0-.2,7.4,BZ);s2.rotation.y=-PI_/2;grp.add(s2);   // faces the approach road, so the text is not mirrored
  
  const pl2=new T3.Mesh(new T3.BoxGeometry(.4,3.4,.4),new T3.MeshStandardMaterial({color:CONC,roughness:.9}));for(const z of[-7.6,7.6]){const p=pl2.clone();p.position.set(X0-.2,5.7,BZ+z);grp.add(p)}}
 // radar dish (rotates), blinking beacons, searchlights (additive cones, rotate)
 const dishPivot=new T3.Group();dishPivot.position.set(RDX,9.4,RDZ);
 {const dish=new T3.Mesh(new T3.SphereGeometry(4.2,20,10,0,PI_*2,0,PI_/2.6),new T3.MeshStandardMaterial({color:0xb7bcbd,roughness:.5,metalness:.3,side:T3.DoubleSide,flatShading:true}));dish.rotation.x=-PI_/2.4;dish.position.set(0,.4,0);dishPivot.add(dish);
  const fd=new T3.Mesh(new T3.CylinderGeometry(.08,.08,3,6),new T3.MeshBasicMaterial({color:0x555a5c}));fd.rotation.x=-PI_/2.4;fd.position.set(0,2.2,-1.7);dishPivot.add(fd)}
 grp.add(dishPivot);
 const blinkM=new T3.MeshBasicMaterial({color:0xff2030}),blinkG=new T3.SphereGeometry(.35,8,6);
 const beams=[],bm_=new T3.MeshBasicMaterial({color:0xcfe6ff,transparent:true,opacity:.1,blending:T3.AdditiveBlending,depthWrite:false,side:T3.DoubleSide});
 const bGeo=new T3.CylinderGeometry(.35,13,110,18,1,true);bGeo.translate(0,55,0);
 TOW.forEach(([tx,tz],i)=>{const b=new T3.Mesh(blinkG,blinkM);b.position.set(tx,11.9,tz);grp.add(b);
  const piv=new T3.Group();piv.position.set(tx,10.2,tz);const cone=new T3.Mesh(bGeo,bm_);cone.rotation.z=.55;piv.add(cone);piv.rotation.y=i*1.7;grp.add(piv);beams.push(piv)});
 const tb=new T3.Mesh(blinkG,blinkM);tb.position.set(2250,16.1,372);grp.add(tb);const rb2=new T3.Mesh(blinkG,blinkM);rb2.position.set(RDX,9.6,RDZ);grp.add(rb2);
 sc.add(grp);

 // collision: wrap hbSol (everything east of the city is checked through it). Cheap bounding-box early-out first.
 const hs0=hbSol;hbSol=function(x,z){if(x>X0-3&&x<X1+3&&z>Z0-3&&z<Z1+3){for(const r of SOLID)if(x>r[0]&&x<r[1]&&z>r[2]&&z<r[3])return 1}return hs0(x,z)};

 // ---------------------------------------------------------------- 3. vehicles parked in the motor pool (F to get in)
 const FLEET=[[IM,2108],[IM,2116],[iApc,2125],[iApc,2132],[iTroop,2140],[iTroop,2148],[IR,2157],[IR,2163]];
 const spawn=(i,x,z,h)=>{if(i<0||!CARS[i])return;const m=mkc(CARS[i]);sc.add(m);m.position.set(x,0,z);m.rotation.y=-h;const a={x,z,h,i,c:CARS[i],m,v:0,dm:100,army:1};ABN.push(a);ALL.push(a)};
 const fleet=()=>{for(let k=0;k<FLEET.length;k++)spawn(FLEET[k][0],FLEET[k][1],470,PI_)};
 fleet();
 try{if(typeof reset==='function'){const r0=reset;reset=function(){const out=r0.apply(this,arguments);try{fleet()}catch(e){}return out}}}catch(e){}
 try{if(typeof hpAdd==='function'){hpAdd('news',PADX-6,0,PADZ+3,PI_/2);hpAdd('exec',2112,0,396,0)}if(typeof HPADS!=='undefined')HPADS.push({x:PADX,y:.06,z:PADZ,r:12,g:1})}catch(e){console.warn('[army] helis skipped',e)}

 // ---------------------------------------------------------------- 4. per-frame, HUD label, radar blip, lore
 let inside=0,lt=0,msgCd=0;
 dzTick.push((dt,t)=>{try{
  const d=Math.hypot(pl.x-BX,pl.z-BZ);grp.visible=d<1100;if(!grp.visible)return;
  const n=(typeof TD!=='undefined'&&TD.o&&TD.o.nl!=null)?TD.o.nl:1;
  blinkM.color.setHex(Math.sin(t*5)>0?0xff2030:0x400a10);bm_.opacity=.04+.1*Math.max(.15,n);
  dishPivot.rotation.y+=dt*.8;for(const b of beams)b.rotation.y+=dt*.55;
  msgCd-=dt;const now=inBase(pl.x,pl.z,0);
  if(now&&!inside&&msgCd<=0&&typeof msg==='function'){msg('ARMY BASE 陸軍基地 — parked vehicles can be driven','#7cff4a');msgCd=25}inside=now}catch(e){}});
 try{if(typeof OUTL!=='undefined'&&OUTL.zone){const z0=OUTL.zone;OUTL.zone=(x,z)=>inBase(x,z,25)?'ARMY BASE 陸軍基地':z0(x,z)}}catch(e){}
 try{if(typeof EV!=='undefined'&&EV.blips){const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{blip(BX,BZ,'#7cff4a',6,'d',1)}catch(e){}}}}catch(e){}
 try{if(typeof LR_M!=='undefined'&&Array.isArray(LR_M))LR_M.push(['Army Base','陸軍基地',BX,BZ,'A fenced compound east of the airfield. The tanks look original; nobody remembers what they were built to stop.'])}catch(e){}
 console.log('[army] base ready: Warden MBT #'+IM+', Ranger Recon #'+IR+', '+SOLID.length+' collision rects, '+A.length+'+'+E_.length+' merged pieces');
}catch(e){console.warn('[army] disabled:',e)}})();
