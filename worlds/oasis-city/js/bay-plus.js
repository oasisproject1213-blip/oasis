/* NEON DRIVE classic · BAY+ (0.5.8-dev) · plain script after ridge-plus.js and before race-plus.js; js/game.js is unchanged. Original design.
   KAIWAN LINE 海湾線: a 6 km elevated bullet-train loop out in the bay, south of the harbour: two 2.6 km straight viaducts joined by two half-circle turns, on concrete
   T-piers standing in the sea, with glowing rails, parapet lamps and blinking aviation lights. Three 8-car limited expresses (the game's own streamlined train car
   geometry and livery textures, re-used) run it non-stop at about 175 km/h. You can sail under it; the piers are solid for boats (added to the harbour's collision boxes).
   Scenery only: you cannot board these trains (the game's metro boarding is not reachable from outside its own code) and there are no stations. Nothing here pays cash;
   sailing under the bridge gives a small XP reward and an achievement. Validated first; if anything is missing the script adds nothing. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({sc:()=>sc,HB:()=>HB,dzTick:()=>dzTick,TRG:()=>TRG,trainMats:()=>trainMats,pl:()=>pl,msg:()=>msg,T:()=>T}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[bay+] skipped, missing:',miss.join(','));return}
 const T3=THREE,PI=Math.PI,WL=HB.WL,XC=1300,R=140,Z1=2800,Z2=3080,ZC=(Z1+Z2)/2,DY=17,LEG=2*XC,ARC=PI*R,PER=2*LEG+2*ARC;
 // position + heading at arc length s (clockwise seen from above: east along Z1, round the east end, west along Z2, round the west end)
 const at=s=>{s=((s%PER)+PER)%PER;
  if(s<LEG)return[-XC+s,Z1,1,0];s-=LEG;
  if(s<ARC){const a=-PI/2+s/R;return[XC+R*Math.cos(a),ZC+R*Math.sin(a),-Math.sin(a),Math.cos(a)]}s-=ARC;
  if(s<LEG)return[XC-s,Z2,-1,0];s-=LEG;
  const a=PI/2+s/R;return[-XC+R*Math.cos(a),ZC+R*Math.sin(a),-Math.sin(a),Math.cos(a)]};
 const grp=new T3.Group();grp.name='bay';sc.add(grp);
 // ---------------------------------------------------------------- deck + rails (ribbon along the path)
 const DS=6,N=Math.round(PER/DS),pts=[];for(let i=0;i<N;i++)pts.push(at(i*PER/N));
 const Bd=()=>({pos:[],col:[],idx:[]});
 const strip=(B,o0,o1,y,col)=>{const base=B.pos.length/3;for(let i=0;i<N;i++){const p=pts[i];for(const o of[o0,o1]){B.pos.push(p[0]-p[3]*o,y,p[1]+p[2]*o);B.col.push(col[0],col[1],col[2])}}
  for(let i=0;i<N;i++){const a=base+i*2,b=base+((i+1)%N)*2;B.idx.push(a,a+1,b,a+1,b+1,b)}};
 const side=(B,o,y0,y1,col)=>{const base=B.pos.length/3;for(let i=0;i<N;i++){const p=pts[i];B.pos.push(p[0]-p[3]*o,y0,p[1]+p[2]*o,p[0]-p[3]*o,y1,p[1]+p[2]*o);B.col.push(col[0],col[1],col[2],col[0],col[1],col[2])}
  for(let i=0;i<N;i++){const a=base+i*2,b=base+((i+1)%N)*2;B.idx.push(a,a+1,b,a+1,b+1,b);B.idx.push(a,b,a+1,a+1,b,b+1)}};
 const mesh=(B,mat,smooth)=>{const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(B.pos,3));g.setAttribute('color',new T3.Float32BufferAttribute(B.col,3));g.setIndex(B.idx);g.computeVertexNormals();const m=new T3.Mesh(g,mat);m.frustumCulled=false;return m};
 const conc=new T3.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.1,side:T3.DoubleSide}),glow=new T3.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T3.DoubleSide});
 const D=Bd(),G=Bd();
 strip(D,-6.2,6.2,DY,[.3,.3,.36]);                       // deck top
 side(D,-6.2,DY-1.8,DY+.9,[.24,.24,.3]);side(D,6.2,DY-1.8,DY+.9,[.24,.24,.3]);   // parapets / fascia
 strip(D,-6.2,6.2,DY-1.8,[.16,.16,.2]);                  // underside
 for(const o of[-1.2,1.2])strip(G,o-.12,o+.12,DY+.04,[.6,.95,1]);                   // rails
 for(const o of[-6.2,6.2])strip(G,o-.1,o+.1,DY+.92,[1,.2,.85]);                      // parapet neon
 strip(G,-6.15,-5.95,DY-1.78,[.1,.9,1]);strip(G,5.95,6.15,DY-1.78,[.1,.9,1]);        // under-fascia light line
 grp.add(mesh(D,conc),mesh(G,glow));
 // ---------------------------------------------------------------- piers, lamps, aviation lights
 const piers=[];for(let s=0;s<PER;s+=48){const p=at(s);piers.push(p)}
 const o3=new T3.Object3D(),pm=new T3.MeshStandardMaterial({color:0x4a4a56,roughness:.85,metalness:.05});
 const iCol=new T3.InstancedMesh(new T3.CylinderGeometry(1.5,2.1,DY+8,10),pm,piers.length),iCap=new T3.InstancedMesh(new T3.BoxGeometry(15,1.8,3.6),pm,piers.length);
 piers.forEach((p,i)=>{const yaw=Math.atan2(-p[3],p[2]);o3.position.set(p[0],4.2,p[1]);o3.rotation.set(0,0,0);o3.scale.set(1,1,1);o3.updateMatrix();iCol.setMatrixAt(i,o3.matrix);
  o3.position.set(p[0],DY-2.7,p[1]);o3.rotation.set(0,yaw,0);o3.updateMatrix();iCap.setMatrixAt(i,o3.matrix)});
 const lampsP=[];for(let s=0;s<PER;s+=24){const p=at(s);for(const o of[-6.2,6.2])lampsP.push([p[0]-p[3]*o,p[1]+p[2]*o])}
 const iLamp=new T3.InstancedMesh(new T3.BoxGeometry(.35,2.6,.35),new T3.MeshBasicMaterial({color:0xffe2b0,toneMapped:false}),lampsP.length);
 lampsP.forEach((p,i)=>{o3.position.set(p[0],DY+2.2,p[1]);o3.rotation.set(0,0,0);o3.updateMatrix();iLamp.setMatrixAt(i,o3.matrix)});
 const beaconMat=new T3.MeshBasicMaterial({color:0xff2020,toneMapped:false}),beacons=piers.filter((p,i)=>i%4===0),iBea=new T3.InstancedMesh(new T3.SphereGeometry(.7,8,6),beaconMat,beacons.length);
 beacons.forEach((p,i)=>{o3.position.set(p[0],DY+5.5,p[1]);o3.updateMatrix();iBea.setMatrixAt(i,o3.matrix)});
 // a tall pylon at each turn so the loop reads from far away
 for(const sx of[-1,1]){const px=sx*(XC+R+20),m=new T3.Mesh(new T3.CylinderGeometry(1.2,2.4,70,8),pm);m.position.set(px,30,ZC);grp.add(m);const t=new T3.Mesh(new T3.SphereGeometry(2.2,10,8),new T3.MeshBasicMaterial({color:0x5ae6ff,toneMapped:false}));t.position.set(px,66,ZC);grp.add(t)}
 for(const m of[iCol,iCap,iLamp,iBea]){m.frustumCulled=false;m.instanceMatrix.needsUpdate=true;grp.add(m)}
 // piers are solid for boats (and are validated against the race courses by race-plus.js)
 let added=0;try{if(Array.isArray(HB.land))for(const p of piers){HB.land.push([p[0]-3.4,p[0]+3.4,p[1]-3.4,p[1]+3.4]);added++}}catch(e){}
 // ---------------------------------------------------------------- trains (instanced, re-using the metro car geometry)
 const NC=8,CL=19.5,NT=3,SP=48;
 const stripe='#00ffd0',mats=trainMats(stripe);
 const CI=new T3.InstancedMesh(TRG.mid,mats,NT*(NC-2)),CH=new T3.InstancedMesh(TRG.head,mats,NT*2);CI.frustumCulled=CH.frustumCulled=false;CI.castShadow=CH.castShadow=false;grp.add(CI,CH);
 const trains=[];for(let k=0;k<NT;k++)trains.push({s:k*PER/NT,v:SP});
 const D3=new T3.Object3D();
 const place=(t)=>{let mi=0;for(let i=0;i<NC;i++){const p=at(t.s-(NC-1-i)*CL),ry=Math.atan2(-p[3],p[2]);
   D3.position.set(p[0],DY+2.05,p[1]);D3.rotation.set(0,i===0?ry+PI:ry,0);D3.scale.set(1,1,1);D3.updateMatrix();
   if(i===0)CH.setMatrixAt(t.i*2,D3.matrix);else if(i===NC-1)CH.setMatrixAt(t.i*2+1,D3.matrix);else CI.setMatrixAt(t.i*(NC-2)+i-1,D3.matrix)}};
 trains.forEach((t,i)=>{t.i=i;place(t)});CI.instanceMatrix.needsUpdate=CH.instanceMatrix.needsUpdate=true;
 let blink=0;
 dzTick.push((dt,t)=>{try{for(const tr of trains){tr.s=(tr.s+tr.v*dt)%PER;place(tr)}CI.instanceMatrix.needsUpdate=true;CH.instanceMatrix.needsUpdate=true;
  blink+=dt;beaconMat.color.setRGB(Math.sin(blink*3.2)>0?1:.12,.06,.06);
  // sail under the bridge
  if(typeof BT!=='undefined'&&BT&&!S.under&&Math.abs(BT.x)<XC&&(Math.abs(BT.z-Z1)<10||Math.abs(BT.z-Z2)<10)){S.under=1;sv();try{PRG.xp(30)}catch(e){}msg('UNDER THE KAIWAN LINE 海湾線  +30 XP','#5ae6ff')}}catch(e){if(!window.__bay.err)console.warn('[bay+] frame error',e);window.__bay.err=(window.__bay.err||0)+1}});
 const S=(()=>{const d={under:0};try{Object.assign(d,JSON.parse(localStorage.getItem('nd_bay')||'{}'))}catch(e){}return d})();
 const sv=()=>{try{localStorage.setItem('nd_bay',JSON.stringify(S))}catch(e){}};
 try{const PL=window.__plus;if(PL&&PL.AC){PL.AC.push(['by1','Under the Bay Line','Sail a boat under the Kaiwan Line viaduct.',()=>!!S.under]);if(PL.lab)PL.lab()}}catch(e){}
 window.__bay={at,PER,Z1,Z2,XC,R,DY,piers:piers.length,added,trains,S,err:0,grp};
 console.log('[bay+] Kaiwan Line '+Math.round(PER)+' m, '+piers.length+' piers, '+NT+' trains of '+NC+' cars');
}catch(e){console.warn('[bay+] disabled:',e)}})();
