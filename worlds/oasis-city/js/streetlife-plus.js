/* NEON DRIVE classic · STREETLIFE+ (0.5.4-dev) · plain script after streets-plus.js; js/game.js is unchanged. Original design.
   Dresses the pavements with street furniture so blocks stop looking empty: glowing vending machines, fire hydrants, bollards with light rings, bins, planters with
   glowing shrubs, A-frame shop signs, phone booths, newspaper boxes, bike racks with bikes, parked scooters and steam vents (a wisp of smoke from a manhole every second or two).
   What goes where follows the street's character from STREETS+ (Night Market gets signs and scooters, Garden Walk planters, Data Row vending machines and phone booths,
   Chrome Mile and Rail Yard bollards and bins, ...) and is fixed by a seed, so the same street always looks the same.
   Streamed in around the player (~150 m) into a few instanced meshes, so the cost is constant. Purely visual: no collision and no gameplay effect (like STREETS+).
   Everything is validated first; if anything is missing the script adds nothing and the game runs unchanged. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({dzTick:()=>dzTick,pl:()=>pl,sc:()=>sc,P:()=>P,R:()=>R,N:()=>N,blkd:()=>blkd,fxBurst:()=>fxBurst}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[streetlife+] skipped, missing:',miss.join(','));return}
 const T3=THREE,PI=Math.PI,NS=2*N+1,RAD=150;
 const hash=(a,b,c)=>{let h=(a*374761393+b*668265263+c*2147483647+1013904223)|0;h=(h^(h>>>13))*1274126177|0;h^=h>>>16;return (h>>>0)/4294967296};
 // ---- pools
 const stdMat=()=>new T3.MeshStandardMaterial({color:0xffffff,roughness:.55,metalness:.45});
 const mkPool=(geo,mat,cap)=>{const m=new T3.InstancedMesh(geo,mat,cap);m.frustumCulled=false;m.instanceMatrix.setUsage(T3.DynamicDrawUsage);m.setColorAt(0,new T3.Color(1,1,1));m.instanceColor.setUsage(T3.DynamicDrawUsage);m.count=0;sc.add(m);return m};
 const boxS=mkPool(new T3.BoxGeometry(1,1,1),stdMat(),2600),cylS=mkPool(new T3.CylinderGeometry(1,1,1,10),stdMat(),1200),sphS=mkPool(new T3.SphereGeometry(1,9,7),new T3.MeshStandardMaterial({color:0xffffff,roughness:.8,metalness:0}),500);
 const glowB=mkPool(new T3.BoxGeometry(1,1,1),new T3.MeshBasicMaterial({color:0xffffff,fog:true}),1600),glowC=mkPool(new T3.CylinderGeometry(1,1,1,12),new T3.MeshBasicMaterial({color:0xffffff}),700);
 const pools=[boxS,cylS,sphS,glowB,glowC];
 const tmp=new T3.Object3D(),col=new T3.Color(),stats={items:0,builds:0,vents:0};
 const C=(h,s,l)=>col.setHSL(h,s,l).clone();
 const put=(m,x,y,z,sx,sy,sz,c,ry)=>{if(m.count>=m.instanceMatrix.count)return;tmp.position.set(x,y,z);tmp.rotation.set(0,ry||0,0);tmp.scale.set(sx,sy,sz);tmp.updateMatrix();m.setMatrixAt(m.count,tmp.matrix);m.setColorAt(m.count,c);m.count++;stats.items++};
 const GREY=new T3.Color(.3,.32,.4),DGREY=new T3.Color(.16,.17,.22),RED=new T3.Color(.75,.08,.1),WHITE=new T3.Color(.9,.9,.95),LEAF=new T3.Color(.1,.45,.22);
 const vents=[];
 // each prop is drawn at (x,z) facing the road with yaw ry (0 = faces +z). sd = side of the street (-1/+1), ns = street runs north-south.
 const PROPS={
  vend(x,z,ry,h,hue){const c=C(hue,.9,.5);put(boxS,x,.95,z,.95,1.9,.75,GREY,ry);const fx=Math.sin(ry),fz=Math.cos(ry);put(glowB,x+fx*.39,1.15,z+fz*.39,.74,1.1,.04,c,ry);put(glowB,x+fx*.39,.35,z+fz*.39,.5,.2,.04,C(hue+.5,.9,.6),ry)},
  hydrant(x,z,ry){put(cylS,x,.38,z,.14,.76,.14,RED);put(cylS,x,.68,z,.19,.1,.19,RED);put(sphS,x,.8,z,.14,.14,.14,RED)},
  bollard(x,z,ry,h,hue){put(cylS,x,.45,z,.1,.9,.1,DGREY);put(glowC,x,.88,z,.115,.05,.115,C(hue,.95,.6))},
  bin(x,z,ry,h,hue){put(cylS,x,.5,z,.3,1,.3,new T3.Color(.14,.2,.22));put(cylS,x,1.03,z,.33,.07,.33,DGREY);put(glowB,x,.6,z+.001,.2,.05,.62,C(hue,.8,.55),ry)},
  planter(x,z,ry,h,hue){put(boxS,x,.35,z,1.5,.7,.7,new T3.Color(.2,.17,.16),ry);put(sphS,x-.35,.95,z,.55,.5,.5,LEAF);put(sphS,x+.3,1.0,z,.5,.55,.45,C(.33+h*.05,.5,.28));put(glowB,x,.72,z,1.3,.03,.5,C(hue,.9,.55),ry);put(sphS,x,1.3,z,.12,.12,.12,C(hue,.95,.65))},
  aframe(x,z,ry,h,hue){const fx=Math.sin(ry),fz=Math.cos(ry);put(boxS,x,.5,z,.7,1,.06,new T3.Color(.3,.22,.15),ry);put(glowB,x+fx*.04,.58,z+fz*.04,.58,.62,.02,C(hue,.9,.58),ry);put(glowB,x+fx*.04,.2,z+fz*.04,.5,.08,.02,WHITE,ry)},
  phone(x,z,ry,h,hue){const fx=Math.sin(ry),fz=Math.cos(ry);put(boxS,x,1.1,z,.9,2.2,.9,new T3.Color(.12,.13,.16),ry);put(glowB,x+fx*.46,1.2,z+fz*.46,.7,1.5,.03,C(hue,.5,.78),ry);put(glowB,x,2.25,z,.95,.1,.95,C(hue+.1,.95,.55))},
  news(x,z,ry,h,hue){put(boxS,x,.5,z,.5,1,.45,C(hue,.7,.4),ry);put(glowB,x+Math.sin(ry)*.24,.72,z+Math.cos(ry)*.24,.36,.3,.02,WHITE,ry)},
  bikes(x,z,ry,h,hue){// rack + 3 parked bikes, lined up along the kerb (ry is across the pavement, so the row runs along the road)
   const ax=Math.cos(ry),az=-Math.sin(ry);put(boxS,x,.3,z,.05,.05,.05,DGREY);for(let i=-1;i<=1;i++){const bx=x+ax*i*.7,bz=z+az*i*.7;put(boxS,bx,.5,bz,.06,.9,1.7,new T3.Color(.1,.1,.12),ry+PI/2);put(cylS,bx,.33,bz+0,.33,.04,.33,DGREY);put(glowB,bx,.74,bz,.03,.03,1.5,C(hue+i*.1,.95,.55),ry+PI/2)}},
  scooters(x,z,ry,h,hue){const ax=Math.cos(ry),az=-Math.sin(ry);for(let i=-1;i<=1;i++){const bx=x+ax*i*.8,bz=z+az*i*.8,sy=ry+PI/2+(i*.12);put(boxS,bx,.42,bz,.34,.3,1.3,C(hue+i*.17,.8,.45),sy);put(boxS,bx,.72,bz,.3,.1,.5,DGREY,sy);put(cylS,bx,.2,bz,.2,.1,.2,DGREY);put(glowB,bx+Math.sin(sy)*.66,.5,bz+Math.cos(sy)*.66,.22,.1,.03,WHITE,sy)}},
  vent(x,z,ry,h,hue){put(cylS,x,.02,z,.55,.04,.55,new T3.Color(.06,.06,.08));put(glowC,x,.045,z,.38,.01,.38,C(hue,.9,.3));vents.push([x,z])}};
 const SETS={
  'Night Market':['aframe','aframe','scooters','bin','vent','vend'],'Lantern Lane':['aframe','planter','bin','bollard','vent'],'Chrome Mile':['bollard','bollard','bin','vend','hydrant'],
  'Synth Strip':['vend','bollard','phone','scooters','vent'],'Garden Walk':['planter','planter','bikes','bin','hydrant'],'Data Row':['vend','phone','news','bollard','bikes'],
  'Koi Canal Road':['planter','bikes','bollard','hydrant','bin'],'Arcade Alley':['vend','vend','phone','scooters','aframe'],'Dojo Street':['bollard','planter','bin','aframe','hydrant'],
  'Rooftop Row':['scooters','bikes','vent','bin','news'],'Rail Yard Road':['bin','bollard','hydrant','vent','news']};
 const DEF=['bin','hydrant','bollard','vend','planter','aframe','news','bikes'];
 let lx=1e9,lz=1e9;
 const build=(px,pz)=>{stats.items=0;stats.builds++;vents.length=0;for(const m of pools)m.count=0;
  const ST=(window.__streets&&window.__streets.streets)||[];
  const a0=Math.max(-N,Math.floor((px-RAD)/P)),a1=Math.min(N,Math.ceil((px+RAD)/P)),b0=Math.max(-N,Math.floor((pz-RAD)/P)),b1=Math.min(N,Math.ceil((pz+RAD)/P));
  for(let k=0;k<2*NS;k++){const ns=k<NS,idx=(ns?k:k-NS)-N,lo=ns?a0:b0,hi=ns?a1:b1;if(idx<lo||idx>hi)continue;
   const at=idx*P,ctr=ns?pz:px,perp=ns?px:pz,pd=Math.abs(perp-at);if(pd>RAD)continue;
   const half=Math.sqrt(RAD*RAD-pd*pd),u0=Math.max(-N*P,ctr-half),u1=Math.min(N*P,ctr+half),info=ST[k],set=(info&&SETS[info.ch.n])||DEF,hue0=info?info.hue:(k*.0618)%1;
   for(let blk=Math.floor(u0/P);blk<=Math.floor(u1/P);blk++){if(blk<-N||blk>=N)continue;
    for(const sd of[-1,1]){const seed=hash(k,blk,sd),n=1+(seed*4|0)%3;
     for(let j=0;j<n;j++){const r=hash(k*7+j,blk,sd*3),r2=hash(blk*5,k,j+9),u=blk*P+15+r*(P-30),pk=set[(r2*set.length)|0],off=sd*(R/2+1.9+r2*.35),h=hash(j,k,blk);
      const x=ns?at+off:u,z=ns?u:at+off;if(Math.hypot(x-px,z-pz)>RAD)continue;
      try{if(blkd(x,z))continue}catch(e){}
      // face the road: the road is toward -sd across the pavement
      const ry=ns?(sd>0?-PI/2:PI/2):(sd>0?PI:0);
      PROPS[pk](x,z,ry,h,(hue0+j*.17+blk*.03)%1)}}}}
  for(const m of pools){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
  stats.vents=vents.length;lx=px;lz=pz};
 let vt=0,vi=0;
 dzTick.push((dt,t)=>{try{
  const px=pl.x,pz=pl.z;if(!isFinite(px))return;
  if(Math.hypot(px-lx,pz-lz)>35)build(px,pz);
  // steam: a puff from the nearest few vents every ~0.5 s (the game's own smoke particles)
  vt-=dt;if(vt<=0&&vents.length){vt=.55;const v=vents[(vi++)%vents.length];if(Math.hypot(v[0]-px,v[1]-pz)<55)try{fxBurst('smoke',v[0],.2,v[1],1)}catch(e){}}
 }catch(e){if(!window.__sl.err)console.warn('[streetlife+] frame error',e);window.__sl.err=(window.__sl.err||0)+1}});
 window.__sl={build,stats,pools,PROPS,err:0,vents};
 build(pl.x||0,pl.z||0);
 console.log('[streetlife+] street furniture streaming around the player: '+Object.keys(PROPS).length+' prop kinds');
}catch(e){console.warn('[streetlife+] disabled:',e)}})();
