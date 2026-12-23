/* NEON DRIVE classic · CARRIER+ (p100) · plain script, loaded after act-plus.js; js/game.js is unchanged. Original design (fictional ship "KAISEI 海星 CV-07").
   An aircraft carrier is moored in the bay south of the harbour quay, bow out to sea. A wide ramp climbs from the quay to the flight deck, and the deck is
   lined with parked cars (real models from the game's own list) plus a few jets and a helicopter. You can drive or walk up the ramp and around the deck:
    - the harbour's own "where may cars go" rules (HB.ext) get the ramp and deck added, the hull is added to HB.land so boats keep clear,
      the ship's island and the parked cars are added to HB.sol as solid boxes;
    - the height of the car, the camera and the walking hero on the ramp/deck comes from wrapping TER.cy / TER.pitch / TER.h (the game's heightfield hooks).
   Radar blip for the carrier, a flight-deck welcome line, three achievements (Anchors Aweigh, Top Deck, Flight Deck Cruise).
   Everything is try/catch'd; if a game internal is missing the script logs a warning and does nothing. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({dzTick:()=>dzTick,pl:()=>pl,sc:()=>sc,HB:()=>HB,TER:()=>TER,CARS:()=>CARS,mkc:()=>mkc,E:()=>E}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[carrier+] skipped, missing:',miss.join(','));return}
 const T3=THREE;
 const ok=()=>typeof run!=='undefined'&&run&&!(typeof inShop!=='undefined'&&inShop);
 const flying=()=>(typeof FLY!=='undefined'&&FLY)||(typeof BT!=='undefined'&&BT)||(typeof PLN!=='undefined'&&PLN)||(typeof PCH!=='undefined'&&PCH);
 const msg_=(t,c)=>{try{msg(t,c)}catch(e){}};
 const CC=window.__carrierCfg||{};
 // ---------------------------------------------------------------- geometry (world metres)
 const QZ=HB.QZ,CX=CC.x!=null?CC.x:0,DECK=9,RAMP0=QZ,RAMP1=QZ+90,Z0=RAMP1,Z1=Z0+226,ZB=Z1+66,RW=7.2,HW=27,RX=CC.rx!=null?CC.rx:13.6;   // ramp quay->deck, deck rect Z0..Z1, bow taper to ZB
 const inRamp=(x,z)=>Math.abs(x-RX)<RW+.6&&z>RAMP0&&z<RAMP1;
 const inDeck=(x,z)=>(z>=RAMP1-.01&&z<=Z1&&Math.abs(x-CX)<HW-1)||(z>Z1&&z<ZB-4&&Math.abs(x-CX)<(HW-1)*Math.max(.18,1-(z-Z1)/(ZB-Z1)*.95));
 const hAt=(x,z)=>{if(z<RAMP0||z>ZB)return 0;if(inRamp(x,z))return DECK*(z-RAMP0)/(RAMP1-RAMP0);if(inDeck(x,z)||(z>=RAMP1&&z<=ZB&&Math.abs(x-CX)<HW))return DECK;return 0};
 // ---------------------------------------------------------------- walkable area, boats keep clear, solids
 HB.ext.push([RX-RW,RX+RW,RAMP0-3,RAMP1+.5],[CX-HW+1.5,CX+HW-1.5,RAMP1,Z1],[CX-15,CX+15,Z1-.5,Z1+20],[CX-10,CX+10,Z1+20,Z1+40],[CX-6,CX+6,Z1+40,ZB-14]);
 HB.land.push([RX-RW-.6,RX+RW+.6,RAMP0,RAMP1],[CX-HW-2,CX+HW+2,RAMP1-2,ZB+3]);
 // ---------------------------------------------------------------- textures (canvas, original artwork)
 const cv=(w,h,fn)=>{const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new T3.CanvasTexture(c);t.anisotropy=8;t.wrapS=t.wrapT=T3.RepeatWrapping;return t};
 const PX=5,DWm=HW*2,DLm=ZB-Z0;   // deck texture: 5 px per metre
 const deckTex=cv(DWm*PX,DLm*PX,(g,w,h)=>{g.fillStyle='#2a2e37';g.fillRect(0,0,w,h);
  for(let i=0;i<9000;i++){const v=36+Math.random()*30|0;g.fillStyle='rgba('+v+','+v+','+(v+6)+',.55)';g.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*7,1+Math.random()*3)}
  // everything is drawn with +z (bow) at the bottom of the canvas
  g.strokeStyle='#f4f4f0';g.lineWidth=5;g.strokeRect(14,0,w-28,h-6);                                   // deck edge line
  g.strokeStyle='#ffd23f';g.lineWidth=6;g.setLineDash([34,26]);g.beginPath();g.moveTo(w/2,0);g.lineTo(w/2,h*.82);g.stroke();g.setLineDash([]);   // centreline
  g.strokeStyle='#ffffff';g.lineWidth=3;for(let k=0;k<4;k++){const y=(.18+k*.07)*h;g.beginPath();g.moveTo(w*.3,y);g.lineTo(w*.7,y);g.stroke()}  // arrester wires
  // angled landing lane and elevator squares
  g.strokeStyle='#e8e8e8';g.lineWidth=4;g.beginPath();g.moveTo(w*.18,h*.12);g.lineTo(w*.62,h*.74);g.moveTo(w*.3,h*.1);g.lineTo(w*.74,h*.72);g.stroke();
  const hatch=(x,y,ww,hh)=>{g.save();g.beginPath();g.rect(x,y,ww,hh);g.clip();g.fillStyle='#16181e';g.fillRect(x,y,ww,hh);g.strokeStyle='#ffd23f';g.lineWidth=7;for(let q=-hh;q<ww+hh;q+=24){g.beginPath();g.moveTo(x+q,y);g.lineTo(x+q+hh,y+hh);g.stroke()}g.restore();g.strokeStyle='#ffd23f';g.lineWidth=5;g.strokeRect(x,y,ww,hh);g.fillStyle='rgba(22,24,30,.82)';g.fillRect(x+14,y+14,ww-28,hh-28)};
  hatch(w*.06,h*.40,w*.20,h*.10);hatch(w*.74,h*.52,w*.20,h*.10);hatch(w*.06,h*.70,w*.20,h*.10);
  g.save();g.translate(w*.5,h*.9);g.fillStyle='#f4f4f0';g.font='900 '+Math.round(w*.34)+'px sans-serif';g.textAlign='center';g.fillText('07',0,0);g.restore();
  g.fillStyle='#ff4fd8';g.font='900 '+Math.round(w*.075)+'px sans-serif';g.textAlign='center';g.fillText('KAISEI 海星',w*.5,h*.965);
  // parking bays for the cars (faint)
  g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=2;for(let r=0;r<7;r++)for(let c=0;c<2;c++){g.strokeRect(w*.06+c*w*.115,h*.52+r*h*.062,w*.1,h*.052)}});
 deckTex.wrapS=deckTex.wrapT=T3.ClampToEdgeWrapping;
 const hullTex=cv(1024,64,(g,w,h)=>{g.fillStyle='#4b5260';g.fillRect(0,0,w,h);g.fillStyle='#303641';g.fillRect(0,h*.62,w,h*.38);g.fillStyle='#7a1b2b';g.fillRect(0,h*.78,w,h*.22);
  for(let i=0;i<90;i++){g.fillStyle='rgba(255,255,255,'+(.04+Math.random()*.05)+')';g.fillRect(Math.random()*w,0,1+Math.random()*3,h*.62)}
  for(let i=0;i<40;i++){g.fillStyle='#ffe3a2';g.fillRect(30+i*24,h*.18,8,5)}});
 hullTex.wrapS=T3.RepeatWrapping;hullTex.repeat.set(2,1);
 // ---------------------------------------------------------------- build
 const grp=new T3.Group();grp.name='carrier';const W0=HB.WL||-1.15;
 const std=(c,o)=>new T3.MeshStandardMaterial(Object.assign({color:c,roughness:.7,metalness:.25},o||{}));
 const bm=(c,o)=>new T3.MeshBasicMaterial(Object.assign({color:c},o||{}));
 // hull: polygon (x across, z along) extruded from below the waterline up to the deck
 {const sh=new T3.Shape();const hw=HW+1.5;sh.moveTo(CX-hw+3,Z0);sh.lineTo(CX+hw-3,Z0);sh.lineTo(CX+hw,Z0+14);sh.lineTo(CX+hw,Z1+10);sh.lineTo(CX+hw*.55,ZB-16);sh.lineTo(CX+5,ZB+4);sh.lineTo(CX-5,ZB+4);sh.lineTo(CX-hw*.55,ZB-16);sh.lineTo(CX-hw,Z1+10);sh.lineTo(CX-hw,Z0+14);sh.lineTo(CX-hw+3,Z0);
  const g=new T3.ExtrudeGeometry(sh,{depth:DECK+9,bevelEnabled:false});g.rotateX(Math.PI/2);   // shape y -> world -z? rotate so the extrusion runs downward
  // after rotateX(+90deg): shape (x,y) -> (x,0,y), extrusion (0..depth) -> world y 0..-depth... (z axis -> -y after rotation)
  g.translate(0,DECK,0);
  const uv=g.attributes.uv;const pos=g.attributes.position;for(let i=0;i<uv.count;i++){uv.setXY(i,(pos.getX(i)+pos.getZ(i))*.012,(DECK-pos.getY(i))/(DECK+9))}
  const m=new T3.Mesh(g,[std(0xffffff,{map:hullTex,roughness:.55,metalness:.2,side:T3.DoubleSide,emissive:0xffffff,emissiveMap:hullTex,emissiveIntensity:.3}),std(0x4b5260,{map:hullTex,side:T3.DoubleSide})]);grp.add(m)}
 // flight deck surface (slightly above the hull top)
 {const sh=new T3.Shape();const hw=HW,M=(x,z)=>[x,-z],pts=[[CX-hw,Z0],[CX+hw,Z0],[CX+hw,Z1+10],[CX+hw*.55,ZB-16],[CX+5,ZB+2],[CX-5,ZB+2],[CX-hw*.55,ZB-16],[CX-hw,Z1+10]].map(q=>M(q[0],q[1]));sh.moveTo(pts[0][0],pts[0][1]);for(let k=1;k<pts.length;k++)sh.lineTo(pts[k][0],pts[k][1]);sh.lineTo(pts[0][0],pts[0][1]);
  const g=new T3.ShapeGeometry(sh);g.rotateX(-Math.PI/2);g.translate(0,DECK+.04,0);
  const uv=g.attributes.uv,pos=g.attributes.position;for(let i=0;i<uv.count;i++){uv.setXY(i,(pos.getX(i)-CX+HW)/DWm,1-(pos.getZ(i)-Z0)/DLm)}
  const m=new T3.Mesh(g,std(0xffffff,{map:deckTex,roughness:.8,metalness:.1,side:T3.DoubleSide,emissive:0xffffff,emissiveMap:deckTex,emissiveIntensity:.35}));m.receiveShadow=true;grp.add(m)}
 // ramp from the quay
 {const len=RAMP1-RAMP0,ang=Math.atan2(DECK,len),L=Math.hypot(len,DECK);
  const slab=new T3.Mesh(new T3.BoxGeometry(RW*2,.7,L+1),std(0x2a2e37,{roughness:.85}));slab.position.set(RX,DECK/2-.37,(RAMP0+RAMP1)/2);slab.rotation.x=-ang;grp.add(slab);
  const edgeM=bm(0xffd23f);for(const s of[-1,1]){const r=new T3.Mesh(new T3.BoxGeometry(.5,1.0,L+1),std(0x9aa0ad));r.position.set(RX+s*(RW+.2),DECK/2+.2,(RAMP0+RAMP1)/2);r.rotation.x=-ang;grp.add(r)}
  // chevrons (lit strips) every 6 m
  const ch=new T3.InstancedMesh(new T3.BoxGeometry(RW*1.2,.05,.5),bm(0x2ff3ff),Math.floor(len/6)),o=new T3.Object3D();let n=0;for(let z=RAMP0+4;z<RAMP1-2&&n<ch.count;z+=6){o.position.set(RX,hAt(RX,z)+.03,z);o.rotation.set(-ang,0,0);o.updateMatrix();ch.setMatrixAt(n++,o.matrix)}ch.count=n;ch.frustumCulled=false;grp.add(ch);
  // support piers under the ramp
  for(let z=RAMP0+20;z<RAMP1;z+=22){const h=hAt(RX,z)+W0*-1+.4;const p=new T3.Mesh(new T3.BoxGeometry(RW*2-1,h,1.4),std(0x303641));p.position.set(RX,hAt(RX,z)-h/2-.2,z);grp.add(p)}
  // gate sign over the ramp mouth
  const sg=cv(512,96,(g,w,h)=>{g.fillStyle='#07040f';g.fillRect(0,0,w,h);g.strokeStyle='#ff4fd8';g.lineWidth=6;g.strokeRect(4,4,w-8,h-8);g.fillStyle='#2ff3ff';g.font='bold 42px sans-serif';g.textAlign='center';g.fillText('CV-07 KAISEI 海星',w/2,46);g.fillStyle='#ffd23f';g.font='bold 26px sans-serif';g.fillText('FLIGHT DECK ▲ 甲板',w/2,80)});
  const sgn=new T3.Mesh(new T3.PlaneGeometry(RW*2+2,(RW*2+2)*96/512),bm(0xffffff,{map:sg,side:T3.DoubleSide}));sgn.position.set(RX,hAt(RX,RAMP0+8)+8.2,RAMP0+8);sgn.rotation.y=Math.PI;grp.add(sgn);
  for(const s of[-1,1]){const p=new T3.Mesh(new T3.CylinderGeometry(.22,.28,hAt(RX,RAMP0+8)+8.6,8),std(0x22222c));p.position.set(RX+s*(RW+1),(hAt(RX,RAMP0+8)+8.6)/2-.2,RAMP0+8);grp.add(p)}}
 // island (starboard side) — kept simple: stacked boxes, bridge windows, mast, radar dish
 const ISL={x:CX+HW-6.4,z:Z0+112,w:11,l:34};
 {const bx=(w,h,l,x,y,z,c,o)=>{const m=new T3.Mesh(new T3.BoxGeometry(w,h,l),std(c,Object.assign({emissive:0x1b2438,emissiveIntensity:1},o||{})));m.position.set(ISL.x+x,DECK+y+h/2,ISL.z+z);grp.add(m);return m};
  bx(ISL.w,7,ISL.l,0,0,0,0x5b6272);bx(ISL.w-2,5,ISL.l-10,-.2,7,-2,0x656d7e);
  const win=cv(256,32,(g,w,h)=>{g.fillStyle='#07101a';g.fillRect(0,0,w,h);for(let i=0;i<16;i++){g.fillStyle=i%5?'#ffe3a2':'#7fe9ff';g.fillRect(6+i*15.5,8,11,16)}});
  const bridge=new T3.Mesh(new T3.BoxGeometry(ISL.w+1,2.4,ISL.l-6),[std(0x2a303c),std(0x2a303c),std(0x2a303c),std(0x2a303c),new T3.MeshBasicMaterial({map:win}),new T3.MeshBasicMaterial({map:win})]);bridge.position.set(ISL.x,DECK+12+1.2,ISL.z-2);grp.add(bridge);
  bx(ISL.w-3,2,ISL.l-14,-.3,14.4,-2,0x4a5160);
  const mast=new T3.Mesh(new T3.CylinderGeometry(.35,.55,18,8),std(0x9aa0ad));mast.position.set(ISL.x,DECK+16.4+9,ISL.z-6);grp.add(mast);
  const dish=new T3.Group();const dm=new T3.Mesh(new T3.BoxGeometry(9,.5,1.2),std(0xc7ccd6));dm.position.y=0;dish.add(dm);const sup=new T3.Mesh(new T3.CylinderGeometry(.3,.3,2,6),std(0x777f90));sup.position.y=-1;dish.add(sup);dish.position.set(ISL.x,DECK+16.4+19.6,ISL.z-6);grp.add(dish);ISL.dish=dish;
  const beacon=new T3.Mesh(new T3.SphereGeometry(.5,8,6),bm(0xff2a3a));beacon.position.set(ISL.x,DECK+16.4+18.5+2.5,ISL.z-6);grp.add(beacon);ISL.beacon=beacon;
  const fun=bx(5,5,9,0,7,12,0x3a404d);for(const s of[-1,1])bx(.3,.3,.3,s*3,12,12,0xff2a3a)}
 HB.sol.push([ISL.x-ISL.w/2-.5,ISL.x+ISL.w/2+.5,ISL.z-ISL.l/2-.5,ISL.z+ISL.l/2+.5]);
 // deck lights: edge lamps + centre runway lights + the "meatball" landing-aid at the port side
 {const n=Math.floor((Z1-Z0)/10)*2+16,lm=new T3.InstancedMesh(new T3.BoxGeometry(.9,.4,.9),bm(0xfff2c4),n),o=new T3.Object3D();let k=0;
  for(let z=Z0+4;z<Z1;z+=10)for(const s of[-1,1]){if(k<n){o.position.set(CX+s*(HW-.6),DECK+.25,z);o.updateMatrix();lm.setMatrixAt(k++,o.matrix)}}
  for(let z=Z1+4;z<ZB-14&&k<n;z+=9)for(const s of[-1,1]){if(k<n){o.position.set(CX+s*(HW-.6-(z-Z1)*.1),DECK+.25,z);o.updateMatrix();lm.setMatrixAt(k++,o.matrix)}}
  lm.count=k;lm.frustumCulled=false;grp.add(lm);
  const rl=new T3.InstancedMesh(new T3.BoxGeometry(.35,.15,.35),bm(0x2ff3ff),40),o2=new T3.Object3D();let q=0;for(let z=Z0+8;z<Z1-8&&q<40;z+=6){o2.position.set(CX,DECK+.15,z);o2.updateMatrix();rl.setMatrixAt(q++,o2.matrix)}rl.count=q;rl.frustumCulled=false;grp.add(rl);
  const navR=new T3.Mesh(new T3.SphereGeometry(.45,8,6),bm(0xff2a3a)),navG=new T3.Mesh(new T3.SphereGeometry(.45,8,6),bm(0x20ff80));navR.position.set(CX-HW+.5,DECK+1,Z0+40);navG.position.set(CX+HW-.5,DECK+1,Z0+40);grp.add(navR,navG);
  // glow pools so the deck reads at night (cheap additive discs)
  const gl=new T3.InstancedMesh(new T3.CircleGeometry(9,14).rotateX(-Math.PI/2),new T3.MeshBasicMaterial({color:0x2a8cff,transparent:true,opacity:.07,blending:T3.AdditiveBlending,depthWrite:false}),12),o3=new T3.Object3D();for(let i=0;i<12;i++){o3.position.set(CX+(i%2?10:-10),DECK+.12,Z0+16+i*18);o3.updateMatrix();gl.setMatrixAt(i,o3.matrix)}gl.frustumCulled=false;grp.add(gl)}
 // neon strips along both deck edges and a lit hull-number panel
 {for(const [s_,c_] of[[-1,0xff4fd8],[1,0x2ff3ff]]){const st=new T3.Mesh(new T3.BoxGeometry(.5,.25,Z1-Z0),bm(c_));st.position.set(CX+s_*(HW+.2),DECK+.35,(Z0+Z1)/2);grp.add(st);const st2=new T3.Mesh(new T3.BoxGeometry(.4,.4,Z1-Z0),bm(c_,{transparent:true,opacity:.9}));st2.position.set(CX+s_*(HW+1.6),DECK-3,(Z0+Z1)/2);grp.add(st2)}}
 // decorative aircraft (primitives): three jets and a helicopter, parked near the bow on the centre/port side
 const jet=(x,z,ry,col)=>{const g=new T3.Group(),mt=std(col,{roughness:.5,metalness:.4});
  const fus=new T3.Mesh(new T3.CylinderGeometry(.55,.85,9.5,10),mt);fus.rotation.x=Math.PI/2;g.add(fus);
  const nose=new T3.Mesh(new T3.ConeGeometry(.55,2.6,10),mt);nose.rotation.x=-Math.PI/2;nose.position.z=-6;g.add(nose);
  const wing=new T3.Mesh(new T3.BoxGeometry(10.5,.16,3.6),mt);wing.position.set(0,-.1,.8);g.add(wing);
  const tail=new T3.Mesh(new T3.BoxGeometry(4.4,.14,1.8),mt);tail.position.set(0,.1,4.4);g.add(tail);
  for(const s of[-1,1]){const fin=new T3.Mesh(new T3.BoxGeometry(.14,1.7,1.7),mt);fin.position.set(s*.9,.95,4.3);fin.rotation.z=s*.18;g.add(fin)}
  const can=new T3.Mesh(new T3.SphereGeometry(.55,10,8),bm(0x7fe9ff,{transparent:true,opacity:.7}));can.scale.set(.9,.8,2.1);can.position.set(0,.55,-2.2);g.add(can);
  const ab=new T3.Mesh(new T3.CircleGeometry(.5,10),bm(0xff7a2a));ab.position.set(0,0,5.0);g.add(ab);
  g.position.set(x,DECK+1.35,z);g.rotation.y=ry;grp.add(g);HB.sol.push([x-5,x+5,z-5.2,z+5.2]);return g};
 jet(CX-6,Z1+8,Math.PI,0x7b8392);jet(CX+4,Z1-20,Math.PI,0x59606f);jet(CX-9,Z1-46,Math.PI,0x7b8392);
 {const g=new T3.Group(),mt=std(0x4a5160,{roughness:.55});const b=new T3.Mesh(new T3.CylinderGeometry(1.1,1.0,6.2,10),mt);b.rotation.x=Math.PI/2;g.add(b);const tb=new T3.Mesh(new T3.BoxGeometry(.35,.4,5),mt);tb.position.z=5.2;g.add(tb);
  const rot=new T3.Mesh(new T3.BoxGeometry(11,.08,.45),bm(0x1c2028));rot.position.y=1.6;g.add(rot);const rot2=rot.clone();rot2.rotation.y=Math.PI/2;g.add(rot2);g.userData.rot=[rot,rot2];
  g.position.set(CX+HW-9,DECK+1.6,Z1+18);g.rotation.y=2.6;grp.add(g);HB.sol.push([CX+HW-14,CX+HW-4,Z1+11,Z1+25]);ISL.heli=g}
 // parked cars (real models from the game's list, fixed picks), two rows on the port side + a block aft
 const parked=[];
 {const want=['Hakuba Estate','Tsunami Rally RS','Endurance LM-X','Kaminari Custom','Showa Tokyo Cab','Konbini Kei','Afterburn Turbine','Tofu Kei Truck','Showa Sedan','Rail Burner'];
  const pick=[];for(const nm of want){const i=CARS.findIndex(c=>c[0]===nm);if(i>=0)pick.push(i)}
  for(let i=0;pick.length<14&&i<CARS.length;i+=Math.max(1,Math.floor(CARS.length/20))){const c=CARS[i];if(c[11]!==13&&c[3]<6.2&&c[3]>3&&!pick.includes(i))pick.push(i)}
  const slots=[];for(let r=0;r<7;r++)for(let c=0;c<2;c++)slots.push([CX-HW+7.5+c*5.7,Z0+(.52+r*.062)*DLm+3.2,r%2?Math.PI:Math.PI]);
  for(let k=0;k<Math.min(slots.length,pick.length);k++){const row=CARS[pick[k]];let m=null;try{m=mkc(row)}catch(e){continue}if(!m)continue;m.visible=true;const s=slots[k];m.position.set(s[0],DECK+.06,s[1]);m.rotation.y=s[2]+(k%3-1)*.02;grp.add(m);parked.push(m);HB.sol.push([s[0]-1.15,s[0]+1.15,s[1]-(row[3]||4.4)/2,s[1]+(row[3]||4.4)/2])}}
 grp.visible=false;sc.add(grp);
 // ---------------------------------------------------------------- heights: wrap the game's heightfield hooks
 {const d0=Object.getOwnPropertyDescriptor(TER,'cy'),p0=Object.getOwnPropertyDescriptor(TER,'pitch');let on=0,pitch=0;
  const slopeAt=()=>{const fx=Math.sin(pl.h),fz=-Math.cos(pl.h);return(hAt(pl.x+fx*2.2,pl.z+fz*2.2)-hAt(pl.x-fx*2.2,pl.z-fz*2.2))/4.4};
  if(d0&&d0.get&&d0.configurable){Object.defineProperty(TER,'cy',{configurable:true,get(){const h=hAt(pl.x,pl.z);return h>0?h:d0.get.call(TER)}});
   Object.defineProperty(TER,'pitch',{configurable:true,get(){const h=hAt(pl.x,pl.z);return h>0?pitch:(p0&&p0.get?p0.get.call(TER):0)}})}
  const h0=TER.h;TER.h=function(x,z){const a=hAt(x,z);return a>0?a:h0.apply(this,arguments)};
  window.__carrierY={hAt,setOn:v=>{on=v}};
  addEventListener('__carrier_tick',e=>{pitch+=(Math.atan(slopeAt())-pitch)*Math.min(1,10*e.detail)})}
 // ---------------------------------------------------------------- per frame
 let spin=0,seen=0,boarded=0,topdeck=0,lastOn=0,cruise=0,cruiseT=0;
 const S=(()=>{const d={board:0,top:0,cruise:0};try{Object.assign(d,JSON.parse(localStorage.getItem('nd_carrier')||'{}'))}catch(e){}return d})();const sv=()=>{try{localStorage.setItem('nd_carrier',JSON.stringify(S))}catch(e){}};
 dzTick.push((dt,t)=>{try{
  if(!ok())return;if(dt>.25)dt=.25;spin+=dt;
  const near=Math.hypot(pl.x-CX,pl.z-(Z0+110))<520;if(grp.visible!==near)grp.visible=near;
  window.dispatchEvent(new CustomEvent('__carrier_tick',{detail:dt}));
  if(near){if(ISL.dish)ISL.dish.rotation.y=spin*1.8;if(ISL.beacon)ISL.beacon.visible=(Math.floor(spin*1.6)%2)===0;if(ISL.heli)ISL.heli.userData.rot.forEach(r=>r.rotation.y+=dt*(r.rotation.y>5?0:0))}
  const h=hAt(pl.x,pl.z),onC=h>0.5;
  // walking hero rides the ramp/deck too (mirrors the conditions the game uses for its own height changes)
  if(typeof onFoot!=='undefined'&&onFoot&&typeof plY!=='undefined'){if(!(typeof PLF!=='undefined'&&PLF)&&!(typeof ROOF!=='undefined'&&ROOF)&&!(typeof RID!=='undefined'&&RID)&&!(typeof ELV!=='undefined'&&ELV)){if(h>0){plY=h;lastOn=1}else if(lastOn){plY=0;lastOn=0}}}
  else if(lastOn)lastOn=0;
  window.__carrierY.setOn(onC?1:0);
  if(!seen&&Math.hypot(pl.x-CX,pl.z-(QZ-60))<260&&!onC){seen=1;msg_('⚓ AIRCRAFT CARRIER KAISEI is moored in the bay  ·  drive up the ramp at the end of the quay','#7fe9ff')}
  if(onC&&!flying()){if(!boarded){boarded=1;msg_('FLIGHT DECK  ·  welcome aboard KAISEI','#ffd23f')}if(!S.board){S.board=1;sv()}
   if(!topdeck&&h>=DECK-.2&&pl.z>Z1-40){topdeck=1;if(!S.top){S.top=1;sv()}}
   if(!onFoot&&Math.abs(pl.v)>12){cruiseT+=dt;if(cruiseT>6&&!S.cruise){S.cruise=1;sv();msg_('FLIGHT DECK CRUISE','#ff4fd8')}}else cruiseT=Math.max(0,cruiseT-dt)}
  else boarded=0}catch(e){if(!window.__carrier.err)console.warn('[carrier+] frame error',e);window.__carrier.err=(window.__carrier.err||0)+1}});
 try{if(typeof EV!=='undefined'&&EV.blips){const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{blip(CX,Z0+110,'#7fe9ff',7,'d',1);blip(CX,RAMP0,'#7fe9ff',4,'d',1)}catch(e){}}}}catch(e){}
 try{const PL=window.__plus;if(PL&&PL.AC){PL.AC.push(
  ['cv1','Anchors Aweigh','Drive or walk aboard the aircraft carrier.',()=>S.board>0],
  ['cv2','Top Deck','Reach the bow of the flight deck.',()=>S.top>0],
  ['cv3','Flight Deck Cruise','Drive fast along the flight deck for six seconds.',()=>S.cruise>0]);if(PL.lab)PL.lab()}}catch(e){}
 window.__carrier={grp,hAt,inRamp,inDeck,parked,cfg:{CX,Z0,Z1,ZB,DECK,RAMP0,RAMP1},S,err:0};
 console.log('[carrier+] KAISEI CV-07 moored, '+parked.length+' cars on deck');
}catch(e){console.warn('[carrier+] disabled:',e)}})();
