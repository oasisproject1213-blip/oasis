/* NEON DRIVE classic · KITS+ (0.5.3-dev) · plain script after cars-plus.js; js/game.js is unchanged. Original designs and fictional makers only.
   Eight new vehicles with their own SILHOUETTES. Each one is a base body from the game's own builder (so wheels, lights, damage, hero detail and physics keep working) plus
   a hand-built kit of extra geometry that changes the shape: wings and flares, a roof rack with a light bar, a food-stall awning with lanterns, tail fins, a drone pod,
   a gull canopy with diffuser, a ram plough with armour plates, and a hover skirt with underglow. The kit parts are marked "keep" so the game's high-detail
   body swap leaves them on the car.
   Like CARS+, the new rows are appended to the END of the vehicle list and registered in the same tables; they are picked on the car-select screen and do not appear in traffic.
   Everything is validated first; if anything is missing the script adds nothing and the game runs unchanged. */
(()=>{try{
 const need={CARS:()=>CARS,QL:()=>QL,BASE:()=>BASE,DUR0:()=>DUR0,DEF:()=>DEF,DUR:()=>DUR,S0:()=>S0,SUP:()=>SUP,DEM:()=>DEM,OWN:()=>OWN,PRICE:()=>PRICE,cl01:()=>cl01,ARMD:()=>ARMD,PRES:()=>PRES,JUNK:()=>JUNK,TANK:()=>TANK,RARE:()=>RARE,UTIL:()=>UTIL,hx:()=>hx,pick:()=>pick,mk:()=>mk,THREE:()=>THREE};
 const miss=[];for(const [n,f] of Object.entries(need))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length||!document.getElementById('grid')){console.warn('[kits+] skipped, missing:',miss.join(','));return}
 const T3=THREE,PI=Math.PI;
 // ---- shared kit geometry / materials (never disposed by the game: every mesh is marked keep)
 const matCache=new Map();
 const std=(c,o)=>{const k=c+'|'+JSON.stringify(o||{});let m=matCache.get(k);if(!m){m=new T3.MeshStandardMaterial(Object.assign({color:c,roughness:.45,metalness:.55},o||{}));matCache.set(k,m)}return m};
 const glow=(c,op)=>{const k='g'+c+'|'+(op||1);let m=matCache.get(k);if(!m){m=new T3.MeshBasicMaterial({color:c,transparent:op!=null&&op<1,opacity:op==null?1:op,fog:false});if(op!=null&&op<1){m.blending=T3.AdditiveBlending;m.depthWrite=false}matCache.set(k,m)}return m};
 const BOX=new T3.BoxGeometry(1,1,1),CYL=new T3.CylinderGeometry(1,1,1,10),SPH=new T3.SphereGeometry(1,10,8);
 const mkKit=(g,c)=>{const [,col,ne,L,W,H,cH,cl,,,,s,cs]=c;
  const gc=s==12?1:s==11?.55:s==9||s==4||s==14||s==15?.5:.3,hb=gc+H*.62,hr=hb+cH,uc=L*(.5+cs)-L/2,K=new T3.Group();K.userData.keep=1;
  const add=(geo,mat,x,y,z,sx,sy,sz,rx,ry,rz)=>{const m=new T3.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);if(rx||ry||rz)m.rotation.set(rx||0,ry||0,rz||0);m.userData.keep=1;m.castShadow=true;K.add(m);return m};
  const box=(mat,x,y,z,w,h,d,rx,ry,rz)=>add(BOX,mat,x,y,z,w,h,d,rx,ry,rz),cyl=(mat,x,y,z,r,h,rx,ry,rz,r2)=>add(CYL,mat,x,y,z,r,h,r2||r,rx,ry,rz),sph=(mat,x,y,z,r)=>add(SPH,mat,x,y,z,r,r,r);
  const body=std(col,{roughness:.3,metalness:.6}),acc=std(ne,{roughness:.4,metalness:.5}),dark=std(0x14161d,{roughness:.6,metalness:.4}),chr=std(0xd6dbe8,{roughness:.2,metalness:.95}),gnd=gc;
  return{g,K,gc,hb,hr,uc,box,cyl,sph,body,acc,dark,chr,glow,std,L,W,H,cH,ne,col,gnd}};
 const KITS={
  // widebody drift coupe: big wing, canards, fender flares, side skirts, bonnet vents
  wing(k){const {box,cyl,body,acc,dark,L,W,gc,hb,hr}=k,zr=L/2-.15,y=hr+.32;
   box(body,0,y,zr,W*1.02,.06,.6);box(acc,0,y+.045,zr,W*1.02,.012,.5);for(const sd of[-1,1]){box(acc,sd*W*.52,y+.08,zr,.05,.3,.62);box(dark,sd*W*.36,y-.17,zr-.05,.06,.34,.14)}
   for(const sd of[-1,1]){box(body,sd*(W/2+.06),gc+.34,-L*.29,.17,.26,1.1);box(body,sd*(W/2+.06),gc+.34,L*.29,.17,.26,1.2);box(dark,sd*(W/2-.02),gc+.1,0,.1,.12,L*.52);box(acc,sd*(W/2-.02),gc+.045,0,.05,.025,L*.5)}
   for(const sd of[-1,1])box(acc,sd*W*.42,gc+.2,-L/2-.04,.34,.04,.4,0,0,sd*.35);
   for(const sd of[-1,1])for(let i=0;i<3;i++)box(dark,sd*W*.2,hb+.01,-L*.3+i*.14,.32,.015,.06)},
  // rally/overland: roof rack, light bar, spare, snorkel, bull bar
  rack(k){const {box,cyl,sph,body,acc,dark,chr,glow,L,W,H,hr,hb,uc,gc,std}=k,y=hr+.1,w=W*.82,z0=uc-L*.14,z1=uc+L*.18;
   for(const sd of[-1,1]){box(dark,sd*w/2,y,(z0+z1)/2,.04,.04,z1-z0);box(dark,sd*w/2,y-.05,z0,.04,.1,.04);box(dark,sd*w/2,y-.05,z1,.04,.1,.04)}
   for(let i=0;i<5;i++)box(dark,0,y,z0+(z1-z0)*i/4,w,.035,.035);
   cyl(std(0x15161a,{roughness:.9,metalness:.1}),0,y+.2,z1-.34,.3,.22,PI/2,0,0);cyl(chr,0,y+.2,z1-.34,.17,.24,PI/2,0,0);
   box(dark,0,y+.06,z0+.1,w*.9,.1,.1);for(let i=0;i<5;i++)sph(glow(0xfff6d0),-w*.36+i*w*.18,y+.08,z0+.04,.08);
   cyl(dark,W/2-.08,hb+.05,uc-L*.2,.05,cH_(k)+.5,0,0,0);box(dark,W/2-.08,hr+.52,uc-L*.2+.06,.09,.09,.18);
   box(dark,0,gc+.38,-L/2-.12,W*.8,.07,.08);for(const sd of[-1,1]){box(dark,sd*W*.32,gc+.5,-L/2-.1,.07,.5,.07);box(dark,sd*W*.4,gc+.7,-L/2-.1,.06,.06,.18)}
   for(const sd of[-1,1]){box(dark,sd*(W/2+.03),gc+.1,uc,.06,.08,L*.36);box(dark,sd*(W/2+.1),gc+.2,uc,.08,.04,.5)}},
  // yatai noodle truck: awning over a lit serving hatch, lanterns, chimney, roof sign
  stall(k){const {box,cyl,sph,body,acc,dark,glow,L,W,H,hr,hb,gc,uc,std,ne}=k,x=W/2,za=uc,len=L*.34;
   box(glow(0xffd88a),x+.02,gc+H*.55,za,.03,H*.3,len*.9);
   box(acc,x+.55,gc+H*.8,za,1.1,.06,len,0,0,-.28);for(let i=0;i<5;i++)box(std(i%2?0xffffff:0xe0202a,{roughness:.7,metalness:0}),x+.55,gc+H*.8+.002,za-len/2+len*(i+.5)/5,1.1,.065,len/5*.96,0,0,-.28);
   box(dark,x+.35,gc+H*.5,za,.7,.05,len*.9);for(const z of[-1,1])cyl(dark,x+.9,gc+H*.42,za+z*len*.45,.025,H*.72,0,0,0);
   for(let i=0;i<5;i++){const z=za-len*.4+i*len*.2;sph(glow(i%2?0xff3b3b:0xffc24a),x+.8,gc+H*.72+(i%2?.03:0),z,.11)}
   cyl(dark,-W*.28,hr+.38,za-L*.12,.09,.7,0,0,0);cyl(std(0x32343c),-W*.28,hr+.76,za-L*.12,.12,.06,0,0,0);
   box(acc,0,hr+.45,za,W*.7,.34,.07);box(glow(0xffffff,.55),0,hr+.45,za+.04,W*.64,.28,.02)},
  // retro-future fins and chrome
  fins(k){const {box,cyl,sph,body,acc,dark,chr,glow,L,W,hr,hb,gc,H}=k,z=L/2-.45;
   for(const sd of[-1,1]){box(body,sd*(W/2-.1),hb+.17,z+.1,.05,.3,.9,.32,0,0);box(acc,sd*(W/2-.1),hb+.3,z+.3,.07,.03,.42,.32,0,0);sph(glow(0xff2a3a),sd*(W/2-.14),hb+.1,L/2+.02,.1)}
   box(chr,0,gc+.22,L/2+.05,W*.9,.14,.1);box(chr,0,gc+.22,-L/2-.05,W*.9,.14,.1);for(const sd of[-1,1])box(chr,sd*(W/2+.02),gc+.35,-L*.05,.03,.05,L*.7);
   cyl(chr,0,hb+.12,-L/2+.65,.04,.28,0,0,0);sph(chr,0,hb+.28,-L/2+.65,.08)},
  // courier with a roof drone pod
  drone(k){const {box,cyl,sph,body,acc,dark,glow,L,W,hr,gc,uc,std}=k,y=hr+.08,z=uc+.05;
   box(dark,0,y+.06,z,W*.62,.14,L*.34);box(acc,0,y+.15,z,W*.5,.04,L*.3);
   for(const sx of[-1,1])for(const sz of[-1,1]){const x=sx*W*.26,zz=z+sz*L*.11;cyl(dark,x,y+.22,zz,.03,.12,0,0,0);cyl(std(0x20232b),x,y+.29,zz,.2,.012,0,0,0);sph(glow(0x2ff3ff),x,y+.3,zz,.03)}
   box(dark,-W*.3,hr+.35,uc-L*.2,.03,.6,.03);box(dark,W*.3,hr+.28,uc-L*.2,.03,.45,.03);sph(glow(0xff3b3b),-W*.3,hr+.66,uc-L*.2,.04);
   for(const sd of[-1,1])box(glow(0x2ff3ff,.7),sd*(W/2+.02),gc+.55,uc,.02,.3,L*.3)},
  // gullwing GT: diffuser, side intakes, glowing canopy rim, underglow
  gull(k){const {box,cyl,sph,body,acc,dark,glow,L,W,hb,hr,gc,uc}=k;
   box(dark,0,gc+.1,L/2-.1,W*.8,.16,.5);for(let i=-3;i<=3;i++)box(acc,i*W*.11,gc+.1,L/2-.12,.02,.15,.48);
   for(const sd of[-1,1]){box(dark,sd*(W/2+.02),hb-.05,uc+L*.12,.05,.2,.7);box(glow(0xff9a3a,.9),sd*(W/2+.03),hb-.05,uc+L*.12,.02,.04,.62);box(glow(0x2ff3ff,.9),sd*(W*.36),hr+.015,uc,.03,.012,L*.3)}
   box(body,0,hr+.1,uc+L*.2,W*.5,.1,.5,.12,0,0);box(acc,0,hb+.15,L/2-.03,W*.9,.05,.05);
   box(glow(0x2ff3ff,.35),0,gc+.04,0,W*.95,.02,L*.85)},
  // ram plough enforcer: plough, side plates, turret mount, light bar
  plow(k){const {box,cyl,sph,body,acc,dark,chr,glow,L,W,H,hb,hr,gc,uc,std}=k,arm=std(0x2a2d36,{roughness:.55,metalness:.7});
   const p=box(arm,0,gc+.38,-L/2-.28,W*1.02,.62,.22);p.rotation.x=.25;for(const sd of[-1,1]){const w=box(arm,sd*W*.46,gc+.42,-L/2-.12,.04,.65,.7,0,sd*.35,0)}box(acc,0,gc+.62,-L/2-.4,W*.9,.05,.04);
   for(const sd of[-1,1]){box(arm,sd*(W/2+.03),gc+.42,uc,.06,.28,L*.34);box(acc,sd*(W/2+.065),gc+.36,uc,.012,.04,L*.3)}
   cyl(arm,0,hr+.06,uc+.2,.26,.1,0,0,0);box(arm,0,hr+.17,uc+.2,.34,.14,.4);cyl(dark,0,hr+.17,uc-.1,.035,.7,PI/2,0,0);
   box(dark,0,hr+.04,uc-L*.14,W*.7,.08,.12);for(let i=0;i<4;i++){box(glow(i<2?0xff2a3a:0x2a6bff),-W*.27+i*W*.18,hr+.1,uc-L*.14,W*.16,.07,.1)}},
  // hover lowrider: skirts, intake rings, glow plane, tail fin
  hover(k){const {box,cyl,sph,body,acc,dark,glow,L,W,hb,hr,gc,uc,std}=k;
   for(const sd of[-1,1]){box(dark,sd*(W/2+.02),gc+.05,0,.08,.14,L*.8);box(acc,sd*(W/2+.065),gc+.05,0,.01,.03,L*.76);cyl(dark,sd*W*.34,gc+.12,-L*.34,.22,.08,0,0,0);cyl(glow(0x2ff3ff,.8),sd*W*.34,gc+.17,-L*.34,.18,.01,0,0,0);cyl(dark,sd*W*.34,gc+.12,L*.34,.22,.08,0,0,0);cyl(glow(0xff4fd8,.8),sd*W*.34,gc+.17,L*.34,.18,.01,0,0,0)}
   box(glow(0xff4fd8,.45),0,gc+.02,0,W*1.1,.015,L*1.05);box(glow(0x2ff3ff,.35),0,gc+.012,0,W*1.3,.01,L*1.25);
   box(body,0,hb+.2,L/2-.4,.05,.3,.8,.3,0,0);box(acc,0,hb+.33,L/2-.2,.07,.03,.36,.3,0,0)}};
 const cH_=k=>k.cH;
 // ---- the eight vehicles: [maker, base vehicle, model, kit, overrides]
 const V=[
  ['Ryujin','Razor GT','Zero-Drift Widebody','wing',{c1:0x14161f,c2:0xff2a3a,top:1.02,ac:1.08,gr:1.12,W:1.04}],
  ['Tetsuo Heavy','Cobalt Rally','Overlander','rack',{c1:0xd9a21b,c2:0x23262e,top:.96,ac:1.0,gr:1.0}],
  ['Sakurazaka Transit','Courier Panel','Yatai Noodle Truck','stall',{c1:0xf4f1ff,c2:0xe0202a,top:.8,ac:.9}],
  ['Kitsune','Chrome Wraith','Fin Royale','fins',{c1:0xf2d5e0,c2:0x2ff3ff,top:.98}],
  ['Nova Dynamics','Volt Hatch','Skyhopper Courier','drone',{c1:0xe9f6ff,c2:0x2ff3ff,top:1.05,ac:1.1}],
  ['Gensui Racing','Razor GT','Gullwing GT','gull',{c1:0xf2f2f2,c2:0xffe14a,top:1.03,ac:1.0,L:1.03}],
  ['Ramhorn','Shogun SUV','Enforcer','plow',{c1:0x23262e,c2:0xff2a3a,top:.95,ac:.95,L:1.04,W:1.04}],
  ['Umi Marine','Ghost Sedan','Tide Glider','hover',{c1:0x1b6fd1,c2:0xfff1a8,top:1.0,gr:.9}]];
 const have=new Set(CARS.map(c=>c[0])),added=[];
 for(const [mk_,base,model,kit,o] of V){
  const src=CARS.find(c=>c[0]===base);if(!src)continue;const name=mk_+' '+model;if(have.has(name))continue;
  const r=JSON.parse(JSON.stringify(src));r[0]=name;r[1]=o.c1;r[2]=o.c2;
  if(o.L)r[3]=Math.round(r[3]*o.L*100)/100;if(o.W||o.L)r[4]=Math.round(r[4]*(o.W||o.L)*100)/100;
  if(o.top)r[8]=Math.round(r[8]*o.top*10)/10;if(o.ac)r[9]=Math.round(r[9]*o.ac*10)/10;if(o.gr)r[10]=Math.round(r[10]*o.gr*100)/100;
  const sp=r[13];if(sp&&typeof sp==='object'){sp.ac=o.c2;sp.sup=3}
  r.__kit=kit;added.push(r)}
 if(!added.length){console.warn('[kits+] nothing to add');return}
 // wrap the builder: base body first, then the hand-built kit on top
 const mk0=mk;
 mk=function(c,det,hi){const g=mk0.apply(this,arguments);if(c&&c.__kit&&KITS[c.__kit]&&!g.__kit){g.__kit=1;try{const k=mkKit(g,c);KITS[c.__kit](k);g.add(k.K)}catch(e){console.warn('[kits+] kit failed',c[0],e)}}return g};
 const first=CARS.length;
 added.forEach(c=>{const i=CARS.length;CARS.push(c);
  QL.push(cl01(.55*cl01((c[8]-28)/58)+.3*cl01((c[9]-10)/32)+.15*cl01((c[10]-.5)/.9)));
  BASE.push(Math.max((ARMD[c[0]]&&ARMD[c[0]][1])||0,Math.round((250+Math.pow(QL[i],2.2)*9600)*(PRES[c[0]]||1)/10)*10));
  DUR0.push((.75+.7*QL[i])*(JUNK.includes(c[0])?.65:1)*(TANK.includes(c[0])?1.5:1));
  DEF.push(Math.max(8,Math.min(60,Math.round(12+(DUR0[i]-.45)*25))));DUR.push(DUR0[i]);
  S0.push(3);SUP.push(S0[i]);DEM.push(S0[i]*(.9+.5*QL[i]));
  if(!PRICE(i))OWN.add(i)});
 const grid=document.getElementById('grid');
 for(let i=first;i<CARS.length;i++){const c=CARS[i],b=document.createElement('button');
  b.innerHTML='<i style="background:'+hx(c[1])+';box-shadow:0 0 10px '+hx(c[2])+'"></i><b>'+c[0]+'</b><em>'+Math.round(c[8]*3.6)+' km/h'+(OWN.has(i)?'':'  🔒 $'+PRICE(i))+'</em><span style="width:'+Math.round(c[10]/1.3*100)+'%"></span>';
  b.onclick=()=>{if(OWN.has(i)){try{audio()}catch(e){}pick(i);document.getElementById('menu').style.display='none';run=1;reset()}
   else if(cash>=PRICE(i)){cash-=PRICE(i);OWN.add(i);try{save()}catch(e){}try{refreshMenu()}catch(e){}}
   else{const mc=document.getElementById('mc');if(mc)mc.textContent='NOT ENOUGH CASH · need $'+PRICE(i)}};
  grid.appendChild(b)}
 try{const rm0=refreshMenu;refreshMenu=function(){rm0.apply(this,arguments);for(let i=first;i<CARS.length;i++){const b=grid.children[grid.children.length-(CARS.length-i)];if(b&&b.querySelector('em'))b.querySelector('em').textContent=Math.round(CARS[i][8]*3.6)+' km/h'+(OWN.has(i)?'':'  🔒 $'+PRICE(i))}}}catch(e){}
 window.__kits={first,added:added.map(c=>c[0]),n:added.length,KITS};
 console.log('[kits+] '+added.length+' hand-built silhouettes');
}catch(e){console.warn('[kits+] disabled:',e)}})();
