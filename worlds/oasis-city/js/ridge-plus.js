/* NEON DRIVE classic · RIDGE+ (0.5.7-dev) · plain script after air-plus.js; js/game.js is unchanged. Original design.
   KAZE RIDGE ROAD (風嶺): a winding two-lane hill road that leaves the city's north-west edge (street x=-640), curves and climbs through the Kagero foothills
   for about 1.4 km and ends at KAZE RIDGE CIRCUIT, a closed 1.4 km loop of sweeping bends, a hairpin and a chicane. The road follows the game's own terrain
   height (TER.h), so it rises and falls with the hills, with edge lines, a dashed centre line, glowing alternating kerbs, lamp poles, bend marker posts and
   neon gateway signs. Trees inside the road corridor are cleared (hidden and made non-solid by wrapping TER.tree); the route itself is placed at start-up where the hills are gentlest and the forest thinnest. The new road is a driving surface only: the cars and hero already follow TER.h there.
   RACE+ (race-plus.js) uses the circuit for a sixth race. Rewards: street-cred XP and achievements only; no cash.
   Everything is validated first; if anything is missing the script adds nothing and the game runs unchanged. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({sc:()=>sc,TER:()=>TER,pl:()=>pl,dzTick:()=>dzTick,T:()=>T,msg:()=>msg,blkd:()=>blkd}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[ridge+] skipped, missing:',miss.join(','));return}
 const T3=THREE,PI=Math.PI,HW=7;
 const hgt=(x,z)=>(z<-1560||x<-1560)?TER.h(x,z):0;
 // height of the rendered terrain MESH (20 m grid, linear triangles) so the road sits on it exactly: grid 1 covers z<-1600 (nodes on multiples of 20), grid 2 covers x<-1604 for z>=-1604 (z nodes at -1604+20k)
 const mh=(x,z)=>{let z0=-3400;if(z>=-1600){if(x>=-1604)return 0;z0=-1604}
  const fx=(x+3400)/20,fz=(z-z0)/20,i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j,H=TER.h,x0=-3400+i*20,z1=z0+j*20,a=H(x0,z1),b=H(x0+20,z1),c=H(x0,z1+20),d=H(x0+20,z1+20);
  return .04+(u+v<=1?a+u*(b-a)+v*(c-a):d+(1-u)*(c-d)+(1-v)*(b-d))};
 // ---------------------------------------------------------------- centre lines
 const LINK0=[[-640,-1440],[-640,-1530],[-650,-1620],[-690,-1690],[-780,-1740],[-900,-1760],[-1040,-1730],[-1180,-1700],[-1320,-1720],[-1440,-1770],[-1540,-1800],[-1620,-1800],[-1690,-1800]];
 const LOOP0=[[-1690,-1800],[-1700,-1880],[-1790,-1925],[-1910,-1930],[-2030,-1905],[-2130,-1850],[-2170,-1760],[-2120,-1685],[-2020,-1660],[-1940,-1700],[-1890,-1660],[-1800,-1640],[-1720,-1670]];
 // ---------------------------------------------------------------- route tuning: the game's trees are solid (blkd -> TER.tree), so nudge the control points until no tree stands on or beside the road
 const cr=(a,b,c,d,t)=>.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
 const tree0=TER.tree,treeAt=(x,z)=>{try{return !!tree0(x,z)}catch(e){return false}};
 const localCost=(W,closed,i)=>{const n=W.length;let c=0;const g=k=>W[closed?((k%n)+n)%n:Math.max(0,Math.min(n-1,k))];
  for(let j=i-2;j<=i+1;j++){if(!closed&&(j<0||j>n-2))continue;const a=g(j-1),b=g(j),cc=g(j+1),d=g(j+2);let pp=null,ph=0;
   for(let k=0;k<=24;k++){const t=k/24,x=cr(a[0],b[0],cc[0],d[0],t),z=cr(a[1],b[1],cc[1],d[1],t),h=hgt(x,z);
    if(pp){const dx=x-pp[0],dz=z-pp[1],l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l;for(const o of[-9.5,-5,0,5,9.5])if(treeAt(x+nx*o,z+nz*o))c+=3;c+=Math.max(0,Math.abs(h-ph)/l-.22)*60}
    pp=[x,z];ph=h}}
  return c};
 const tune=(W,closed,fixed)=>{const n=W.length;for(let pass=0;pass<4;pass++)for(let i=0;i<n;i++){if(fixed.includes(i))continue;let best=null,bc=1e9;const o=W[i].slice();
   for(let dx=-48;dx<=48;dx+=8)for(let dz=-48;dz<=48;dz+=8){const x=o[0]+dx,z=o[1]+dz;if(x<-2230||x>-600||z<-2300||z>-1450)continue;W[i][0]=x;W[i][1]=z;
    let near=0;for(let k=0;k<n;k++)if(k!==i&&Math.hypot(W[k][0]-x,W[k][1]-z)<45)near=1;
    const c=localCost(W,closed,i)+(near?50:0)+Math.hypot(dx,dz)*.04;if(c<bc){bc=c;best=[x,z]}}
   W[i][0]=best[0];W[i][1]=best[1]}};
 const spline=(W,closed,ds)=>{const n=W.length,dense=[];const segs=closed?n:n-1;
  for(let i=0;i<segs;i++){const g=k=>W[closed?((k%n)+n)%n:Math.max(0,Math.min(n-1,k))],a=g(i-1),b=g(i),c=g(i+1),d=g(i+2);for(let k=0;k<48;k++){const t=k/48;dense.push([cr(a[0],b[0],c[0],d[0],t),cr(a[1],b[1],c[1],d[1],t)])}}
  if(!closed)dense.push(W[n-1].slice());else dense.push(dense[0].slice());
  const cum=[0];for(let i=1;i<dense.length;i++)cum.push(cum[i-1]+Math.hypot(dense[i][0]-dense[i-1][0],dense[i][1]-dense[i-1][1]));
  const L=cum[cum.length-1],m=Math.max(2,Math.round(L/ds)),out=[];let j=0;
  for(let i=0;i<=m;i++){const s=L*i/m;while(j<cum.length-2&&cum[j+1]<s)j++;const f=(s-cum[j])/((cum[j+1]-cum[j])||1);out.push([dense[j][0]+(dense[j+1][0]-dense[j][0])*f,dense[j][1]+(dense[j+1][1]-dense[j][1])*f])}
  if(closed)out.pop();return{pts:out,L}};
 // the loop template is placed where the fewest trees stand on it: slide/rotate/mirror it over the foothills and keep the best spot
 const S0=LINK0[0],cx0=LOOP0.reduce((a,p)=>a+p[0],0)/LOOP0.length,cz0=LOOP0.reduce((a,p)=>a+p[1],0)/LOOP0.length;
 const place=(rot,mir,cx,cz)=>LOOP0.map(p=>{let x=p[0]-cx0,z=p[1]-cz0;if(mir)x=-x;for(let r=0;r<rot;r++){const t=x;x=-z;z=t}return[x+cx,z+cz]});
 const evalLoop=W=>{const P=spline(W,true,6).pts,n=P.length;let c=0,pg=0,ph=hgt(P[0][0],P[0][1]);for(let i=0;i<n;i++){const a=P[(i+n-1)%n],b=P[(i+1)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/l,nz=(b[0]-a[0])/l;for(const o of[-9.5,-4.5,0,4.5,9.5])if(treeAt(P[i][0]+nx*o,P[i][1]+nz*o)){c+=3;break}
   const h=hgt(P[i][0],P[i][1]);if(i)c+=Math.max(0,Math.abs(h-ph)/6-.2)*40;ph=h}return c};
 let bestL=null,bestC=1e18;
 for(let rot=0;rot<4;rot++)for(let mir=0;mir<2;mir++)for(let cx=-2000;cx<=-1100;cx+=40)for(let cz=-2100;cz<=-1750;cz+=35){const W=place(rot,mir,cx,cz);let ok=true;for(const p of W)if(p[0]<-2230||p[0]>-900||p[1]<-2300||p[1]>-1640){ok=false;break}if(!ok)continue;
   const c=evalLoop(W)+Math.hypot(cx+1500,cz+1800)*.004;if(c<bestC){bestC=c;bestL=W}}
 let LOOP=bestL||LOOP0.map(p=>p.slice());
 // junction = the loop node nearest the city; rotate the list so it is node 0
 {let k=0,bd=1e18;LOOP.forEach((p,i)=>{const d=Math.hypot(p[0]-S0[0],p[1]-S0[1]);if(d<bd){bd=d;k=i}});LOOP=LOOP.slice(k).concat(LOOP.slice(0,k))}
 tune(LOOP,true,[]);
 // link: straight out of the city on street x=-640 for ~180 m, then a winding line to the junction
 const E0=LOOP[0],LINK=[S0.slice(),[S0[0],S0[1]-70],[S0[0],S0[1]-140],[S0[0],S0[1]-210]];
 {const A=LINK[3],N=11,dx=E0[0]-A[0],dz=E0[1]-A[1],l=Math.hypot(dx,dz),nx=-dz/l,nz=dx/l;for(let k=1;k<=N;k++){const t=k/(N+1),w=70*Math.sin(t*Math.PI*3.1)*Math.sin(t*Math.PI);LINK.push([A[0]+dx*t+nx*w,A[1]+dz*t+nz*w])}LINK.push(E0.slice())}
 tune(LINK,false,[0,1,2,3,LINK.length-1]);
 const link=spline(LINK,false,4),loop=spline(LOOP,true,4);
 // ---------------------------------------------------------------- mesh builders
 const hz=m=>{m.onBeforeCompile=s=>{s.uniforms.uHz={value:sc.fog.color};s.fragmentShader='uniform vec3 uHz;\n'+s.fragmentShader.replace('#include <dithering_fragment>','float dh_=length(vViewPosition);gl_FragColor.rgb=mix(gl_FragColor.rgb,uHz,1.-exp(-pow(dh_*.0004,2.)));\n#include <dithering_fragment>')};return m};
 const frame=(P,closed,i)=>{const n=P.length,a=P[closed?(i-1+n)%n:Math.max(0,i-1)],b=P[closed?(i+1)%n:Math.min(n-1,i+1)],tx=b[0]-a[0],tz=b[1]-a[1],l=Math.hypot(tx,tz)||1;return[tx/l,tz/l,-tz/l,tx/l]};
 const Bd=()=>({pos:[],col:[],idx:[]});
 // strip between lateral offsets o0..o1 along path P; seg(i) decides if segment i->i+1 is drawn; colour(i)->[r,g,b]
 const strip=(B,P,closed,o0,o1,dy,colour,seg)=>{const n=P.length,base=B.pos.length/3;
  for(let i=0;i<n;i++){const f=frame(P,closed,i),c=colour(i);for(const o of[o0,o1]){const x=P[i][0]+f[2]*o,z=P[i][1]+f[3]*o;B.pos.push(x,mh(x,z)+dy,z);B.col.push(c[0],c[1],c[2])}}
  const m=closed?n:n-1;for(let i=0;i<m;i++){if(seg&&!seg(i))continue;const a=base+i*2,b=base+((i+1)%n)*2;B.idx.push(a,a+1,b,a+1,b+1,b)}};
 const mesh=(B,mat)=>{const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(B.pos,3));g.setAttribute('color',new T3.Float32BufferAttribute(B.col,3));g.setIndex(B.idx);g.computeVertexNormals();const m=new T3.Mesh(g,mat);m.frustumCulled=false;return m};
 const grp=new T3.Group();grp.name='ridge';sc.add(grp);
 const asph=hz(new T3.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.14,fog:false,emissive:0x14102a,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));
 const trim=new T3.MeshBasicMaterial({vertexColors:true,fog:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-8,polygonOffsetUnits:-8});
 const road=Bd(),lines=Bd();
 const grey=i=>{const v=.2+(Math.sin(i*1.7)*.5+.5)*.03;return[v,v*.96,v*1.3]};
 const CY=[.1,.9,1],MG=[1,.17,.84],WH=[.85,.85,.95];
 const addRoad=(P,closed,dy)=>{
  strip(road,P,closed,-HW,HW,dy,grey);
  strip(lines,P,closed,-HW+.9,-HW+1.15,dy+.03,()=>WH);strip(lines,P,closed,HW-1.15,HW-.9,dy+.03,()=>WH);
  strip(lines,P,closed,-.12,.12,dy+.03,()=>[1,.85,.4],i=>i%3===0);
  strip(lines,P,closed,-HW-.55,-HW,dy+.02,i=>(Math.floor(i/3)%2?CY:MG));strip(lines,P,closed,HW,HW+.55,dy+.02,i=>(Math.floor(i/3)%2?MG:CY))};
 addRoad(loop.pts,true,.15);addRoad(link.pts,false,.2);
 grp.add(mesh(road,asph),mesh(lines,trim));
 // ---------------------------------------------------------------- poles, lamps, marker posts
 const all=[];const walk=(P,closed,every,fn)=>{let acc=every,k=0;const n=P.length;for(let i=0;i<n;i++){if(!closed&&i===n-1)break;const j=(i+1)%n;acc+=Math.hypot(P[j][0]-P[i][0],P[j][1]-P[i][1]);if(acc>=every){acc=0;const f=frame(P,closed,i);fn(P[i],f,k++)}}};
 const poles=[],marks=[];
 for(const [P,closed] of[[loop.pts,true],[link.pts,false]]){walk(P,closed,44,(p,f,k)=>{const sd=k%2?1:-1,o=HW+2.2,x=p[0]+f[2]*o*sd,z=p[1]+f[3]*o*sd;poles.push([x,mh(x,z),z,f,sd])});
  walk(P,closed,20,(p,f,k)=>{for(const sd of[-1,1]){const o=HW+1.3,x=p[0]+f[2]*o*sd,z=p[1]+f[3]*o*sd;marks.push([x,mh(x,z),z,(k+(sd>0?1:0))%2])}})}
 const o3=new T3.Object3D();
 const iPole=new T3.InstancedMesh(new T3.CylinderGeometry(.11,.16,7.4,6),new T3.MeshStandardMaterial({color:0x22222c,roughness:.6,metalness:.5}),poles.length);
 const iArm=new T3.InstancedMesh(new T3.BoxGeometry(.18,.18,2.4),new T3.MeshStandardMaterial({color:0x22222c,roughness:.6,metalness:.5}),poles.length);
 const iLamp=new T3.InstancedMesh(new T3.BoxGeometry(1.2,.22,.55),new T3.MeshBasicMaterial({color:0xffe2b0,toneMapped:false,fog:false}),poles.length);
 const iHalo=new T3.InstancedMesh(new T3.SphereGeometry(.45,8,6),new T3.MeshBasicMaterial({color:0x5ae6ff,toneMapped:false,fog:false}),poles.length);
 poles.forEach((p,i)=>{const f=p[3],sd=p[4],yaw=Math.atan2(f[0],f[1]);
  o3.position.set(p[0],p[1]+3.7,p[2]);o3.rotation.set(0,0,0);o3.scale.set(1,1,1);o3.updateMatrix();iPole.setMatrixAt(i,o3.matrix);
  const ax=p[0]-f[2]*sd*1.1,az=p[2]-f[3]*sd*1.1;o3.position.set(ax,p[1]+7.3,az);o3.rotation.set(0,Math.atan2(-f[2]*sd,-f[3]*sd),0);o3.updateMatrix();iArm.setMatrixAt(i,o3.matrix);
  const lx=p[0]-f[2]*sd*2.2,lz=p[2]-f[3]*sd*2.2;o3.position.set(lx,p[1]+7.2,lz);o3.rotation.set(0,yaw,0);o3.updateMatrix();iLamp.setMatrixAt(i,o3.matrix);
  o3.position.set(p[0],p[1]+7.85,p[2]);o3.rotation.set(0,0,0);o3.updateMatrix();iHalo.setMatrixAt(i,o3.matrix)});
 const iMark=new T3.InstancedMesh(new T3.CylinderGeometry(.07,.07,.95,5),new T3.MeshBasicMaterial({color:0xffffff,toneMapped:false,fog:false}),marks.length);
 iMark.setColorAt(0,new T3.Color(1,1,1));
 marks.forEach((p,i)=>{o3.position.set(p[0],p[1]+.5,p[2]);o3.rotation.set(0,0,0);o3.updateMatrix();iMark.setMatrixAt(i,o3.matrix);iMark.setColorAt(i,new T3.Color(p[3]?0x19e6ff:0xff2bd6))});
 for(const m of[iPole,iArm,iLamp,iHalo,iMark]){m.frustumCulled=false;m.instanceMatrix.needsUpdate=true;grp.add(m)}
 if(iMark.instanceColor)iMark.instanceColor.needsUpdate=true;
 // ---------------------------------------------------------------- neon gateway signs
 const sign=(w,h,t1,t2,c1,c2)=>{const cw=512,ch=Math.round(512*h/w),cv=document.createElement('canvas');cv.width=cw;cv.height=ch;const x=cv.getContext('2d');x.fillStyle='#07040f';x.fillRect(0,0,cw,ch);x.strokeStyle=c1;x.lineWidth=6;x.strokeRect(5,5,cw-10,ch-10);x.textAlign='center';x.fillStyle=c1;x.font='bold 54px sans-serif';x.fillText(t1,cw/2,ch*.5);x.fillStyle=c2;x.font='bold 34px sans-serif';x.fillText(t2,cw/2,ch*.82);
  const tx=new T3.CanvasTexture(cv);const m=new T3.Mesh(new T3.PlaneGeometry(w,h),new T3.MeshBasicMaterial({map:tx,toneMapped:false,fog:false,side:T3.DoubleSide}));return m};
 const gate=(x,z,yaw,t1,t2,c1,c2)=>{const y=mh(x,z),s=sign(15,4,t1,t2,c1,c2);s.position.set(x,y+9.5,z);s.rotation.y=yaw;grp.add(s);
  const pm=new T3.MeshStandardMaterial({color:0x22222c,roughness:.5,metalness:.6});for(const sx of[-1,1]){const px=x+Math.cos(yaw)*sx*(HW+2.4),pz=z-Math.sin(yaw)*sx*(HW+2.4);const p=new T3.Mesh(new T3.CylinderGeometry(.25,.3,11.5,8),pm);p.position.set(px,mh(px,pz)+5.4,pz);grp.add(p)}};
 const gi=(P,i)=>{const f=frame(P,false,i);return Math.atan2(f[0],f[1])},nl=link.pts.length,fi=Math.min(nl-1,30),ji=nl-9;
 gate(link.pts[fi][0],link.pts[fi][1],gi(link.pts,fi),'風嶺 KAZE RIDGE ROAD','▲ WINDING HILL ROAD · CIRCUIT 1.4 km','#ff2e88','#5ae6ff');
 gate(link.pts[ji][0],link.pts[ji][1],gi(link.pts,ji),'KAZE RIDGE CIRCUIT','サーキット ▶ 2 LAP RACE · RACE+','#5ae6ff','#ffd04a');
 // trees: the game's trees are solid (blkd -> TER.tree) and drawn as instances. Inside the road corridor (centre line +/- HW+3 m) make them non-solid and hide them.
 let hidden=0;const cell=16,HC=new Map(),R2=HW+3;
 try{for(const P of[loop.pts,link.pts])for(const p of P){const k=Math.floor(p[0]/cell)+','+Math.floor(p[1]/cell);(HC.get(k)||HC.set(k,[]).get(k)).push(p)}
  const onRoad=(x,z)=>{for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){const a=HC.get((Math.floor(x/cell)+dx)+','+(Math.floor(z/cell)+dz));if(a)for(const p of a)if((p[0]-x)*(p[0]-x)+(p[1]-z)*(p[1]-z)<R2*R2)return 1}return 0};
  TER.tree=(x,z)=>tree0(x,z)&&!onRoad(x,z);
  const tg=sc.children.find(o=>o.name==='terrain'),mm=new T3.Matrix4(),zero=new T3.Matrix4().makeScale(0,0,0);
  if(tg)for(const m of tg.children){if(!m.isInstancedMesh||m.count<50)continue;let ch=0;for(let i=0;i<m.count;i++){m.getMatrixAt(i,mm);const e=mm.elements;if(onRoad(e[12],e[14])){m.setMatrixAt(i,zero);ch++}}if(ch){m.instanceMatrix.needsUpdate=true;hidden+=ch}}
 }catch(e){console.warn('[ridge+] tree clearing failed',e)}

 // ---------------------------------------------------------------- stats / achievements / radar
 const S=(()=>{const d={ran:0,sect:[],circ:0};try{Object.assign(d,JSON.parse(localStorage.getItem('nd_ridge')||'{}'))}catch(e){}return d})();
 const sv=()=>{try{localStorage.setItem('nd_ridge',JSON.stringify(S))}catch(e){}};
 const xp=n=>{try{PRG.xp(n)}catch(e){}};
 const J=link.pts[link.pts.length-1],G0=link.pts[0],NS=24;
 const near2=(P,x,z)=>{let bd=1e9,bi=-1;for(let i=0;i<P.length;i++){const d=(P[i][0]-x)**2+(P[i][1]-z)**2;if(d<bd){bd=d;bi=i}}return[Math.sqrt(bd),bi]};
 let tmr=0;
 dzTick.push((dt,t)=>{try{tmr+=dt;if(tmr<.5)return;tmr=0;if(pl.z>-1500&&pl.x>-600)return;
  if(typeof run!=='undefined'&&(!run||pl.dead))return;
  const q=near2(link.pts,pl.x,pl.z);if(q[0]<HW+3&&q[1]>link.pts.length-40&&!S.ran){S.ran=1;sv();xp(40);msg('KAZE RIDGE ROAD — you made it up. +40 XP','#ffd04a')}
  const c=near2(loop.pts,pl.x,pl.z);if(c[0]<HW+3){const s=Math.floor(c[1]/loop.pts.length*NS);if(!S.sect.includes(s)){S.sect.push(s);sv();if(S.sect.length>=NS&&!S.circ){S.circ=1;sv();xp(80);msg('FULL CIRCUIT — every sector driven. +80 XP','#00ff9c')}}}}catch(e){}});
 try{if(typeof EV!=='undefined'&&EV.blips){const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{if(Math.hypot(G0[0]-pl.x,G0[1]-pl.z)<1100)blip(G0[0],G0[1],'#ffb060',4,'d',1);if(Math.hypot(J[0]-pl.x,J[1]-pl.z)<1100)blip(J[0],J[1],'#ffb060',4,'d',1)}catch(e){}}}}catch(e){}
 try{const PL=window.__plus;if(PL&&PL.AC){PL.AC.push(
  ['rg1','Ridge Runner','Drive up KAZE RIDGE ROAD to the circuit.',()=>!!S.ran],
  ['rg2','Full Circuit','Drive every sector of KAZE RIDGE CIRCUIT.',()=>!!S.circ]);if(PL.lab)PL.lab()}}catch(e){}
 // validation: the line must not run through buildings/solids and should be climbable
 const bad=[];let maxG=0,maxH=0,minH=1e9;
 for(const [nm,P] of[['loop',loop.pts],['link',link.pts]])for(let i=0;i<P.length;i++){const p=P[i];for(const o of[-HW-1.5,-HW/2,0,HW/2,HW+1.5]){const f=frame(P,nm==='loop',i),x=p[0]+f[2]*o,z=p[1]+f[3]*o;if(z<-1450&&blkd(x,z))bad.push(nm+'@'+Math.round(x)+','+Math.round(z))}
  const h=hgt(p[0],p[1]);maxH=Math.max(maxH,h);minH=Math.min(minH,h);const q=P[(i+1)%P.length],h2=hgt(q[0],q[1]),dl=Math.hypot(q[0]-p[0],q[1]-p[1])||1;if(nm==='loop'||i<P.length-1)maxG=Math.max(maxG,Math.abs(h2-h)/dl)}
 let startIdx=0;{const P=loop.pts,n=P.length;let bc=1e18;for(let i=0;i<n;i++){let c=0;for(let k=-10;k<=10;k+=2){const a=P[(i+k-2+n*3)%n],b=P[(i+k+n*3)%n],d=P[(i+k+2+n*3)%n];const a1=Math.atan2(b[0]-a[0],b[1]-a[1]),a2=Math.atan2(d[0]-b[0],d[1]-b[1]);c+=Math.abs(((a2-a1+3*PI)%(2*PI))-PI)}c+=Math.abs(hgt(P[(i+10)%n][0],P[(i+10)%n][1])-hgt(P[(i-10+n)%n][0],P[(i-10+n)%n][1]))*.05;if(c<bc){bc=c;startIdx=i}}}
 window.__ridge={startIdx,link:link.pts,loop:loop.pts,loopLen:loop.L,linkLen:link.L,HW,J,G0,S,bad,maxGrade:+maxG.toFixed(3),maxH:+maxH.toFixed(1),minH:+minH.toFixed(1),hidden,grp,hgt,poles:poles.length,marks:marks.length};
 console.log('[ridge+] link '+Math.round(link.L)+' m, circuit '+Math.round(loop.L)+' m, grade max '+(maxG*100).toFixed(1)+'%, '+hidden+' tree instances cleared'+(bad.length?' · WARNING solids on line: '+bad.slice(0,4).join(' '):''));
}catch(e){console.warn('[ridge+] disabled:',e)}})();
