/* NEON DRIVE classic · CARS+ (p105) · plain script, loaded after carrier-plus.js and before clean-plus.js; js/game.js is unchanged. Original names and liveries (fictional companies).
   Adds new vehicles from nine fictional makers ("companies"). Each new vehicle is a BRANDED VARIANT of one of the game's existing body designs: a new maker name and model name,
   new paint, trim, proportions (a few percent), performance character and, for fleet vehicles, a company logo on the body. They are NOT new 3D body shapes.
   They are appended to the END of the game's vehicle list, so saved games keep working, and are registered in the same tables the game builds for its own vehicles
   (quality, price, defense, durability, supply/demand) plus the car-select grid (with the same buy-to-unlock rule for fast ones).
   Not added: random traffic and the used-car market use a fixed count inside game.js, so the new vehicles do not spawn in traffic or in the market stock; you choose them on the car-select screen.
   Everything is validated first: if a table is missing the script adds nothing and the game runs unchanged. */
(()=>{try{
 const need={CARS:()=>CARS,QL:()=>QL,BASE:()=>BASE,DUR0:()=>DUR0,DEF:()=>DEF,DUR:()=>DUR,S0:()=>S0,SUP:()=>SUP,DEM:()=>DEM,OWN:()=>OWN,PRICE:()=>PRICE,cl01:()=>cl01,ARMD:()=>ARMD,PRES:()=>PRES,JUNK:()=>JUNK,TANK:()=>TANK,RARE:()=>RARE,UTIL:()=>UTIL,hx:()=>hx,pick:()=>pick};
 const miss=[];for(const [n,f] of Object.entries(need))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length||!document.getElementById('grid')){console.warn('[cars+] skipped, missing:',miss.join(','));return}
 const COMP={
  hoshikawa:{n:'Hoshikawa',jp:'星川',c:[0xf2f0e8,0x2bb673],logo:'HOSHIKAWA 星川',lc:'#1f8f5a'},
  ryujin:{n:'Ryujin',jp:'龍神',c:[0x14161f,0xff2a3a],logo:'RYUJIN 龍神',lc:'#ff2a3a'},
  kitsune:{n:'Kitsune',jp:'狐',c:[0x2a1f3d,0xffc24a],logo:'KITSUNE 狐',lc:'#ffc24a'},
  sakura:{n:'Sakurazaka Transit',jp:'桜坂',c:[0xf4f1ff,0xff7ab8],logo:'SAKURAZAKA 桜坂 TRANSIT',lc:'#d6246e'},
  tetsuo:{n:'Tetsuo Heavy',jp:'鉄雄',c:[0xd9a21b,0x23262e],logo:'TETSUO HEAVY 鉄雄',lc:'#23262e'},
  umi:{n:'Umi Marine',jp:'海',c:[0x1b6fd1,0xfff1a8],logo:'UMI MARINE 海',lc:'#fff1a8'},
  nova:{n:'Nova Dynamics',jp:'新星',c:[0xe9f6ff,0x2ff3ff],logo:'NOVA DYNAMICS',lc:'#00b9d1'},
  gensui:{n:'Gensui Racing',jp:'玄水',c:[0x0d1b2a,0xffe14a],logo:'GENSUI 玄水',lc:'#ffe14a'},
  oasis:{n:'OASIS Motors',jp:'',c:[0x6a2cff,0x2ff3ff],logo:'OASIS MOTORS',lc:'#2ff3ff'}};
 // [company, existing vehicle to base it on, new model name, overrides]
 // o: c1/c2 colours, ac trim colour, L/W scale, top/ac/gr = performance multipliers, logo = put the company logo on the body
 const V=[
  ['hoshikawa','Kei Cube','Pico',{c1:0xfff2c4,c2:0x2bb673,top:1.04,ac:1.1}],
  ['hoshikawa','Family Minivan','Sora Wagon',{c1:0xdff3ff,c2:0x2bb673,L:1.02}],
  ['hoshikawa','Pulse Coupe','Kaze GT',{c1:0xf2f0e8,c2:0xff5a3c,top:.96,ac:1.06}],
  ['hoshikawa','Konbini Kei','Tanuki Kei Van',{c1:0xf2f0e8,c2:0x2bb673,logo:1}],
  ['hoshikawa','Scooter','Cub 50',{c1:0xfff2c4,c2:0x2bb673}],
  ['ryujin','Razor GT','R1',{c1:0xb31226,c2:0x14161f,top:1.03}],
  ['ryujin','Zenith Hyper','R2 Hyper',{c1:0x14161f,c2:0xff2a3a,top:1.02,ac:1.04}],
  ['ryujin','Tsunami Drift','Drift Spec',{c1:0xf2f0e8,c2:0xff2a3a,gr:1.06}],
  ['ryujin','Cobalt Rally','Rally Group A',{c1:0x1b3fb3,c2:0xffffff,top:1.02}],
  ['ryujin','Sport Bike','RX-4 Bike',{c1:0xb31226,c2:0x14161f}],
  ['kitsune','Sable Limo','Chairman Limo',{c1:0x14101f,c2:0xffc24a}],
  ['kitsune','Ion Cruiser','Grand Cruiser',{c1:0x2a1f3d,c2:0xffc24a,top:1.03}],
  ['kitsune','Chrome Wraith','Sovereign',{c1:0xd9d4e8,c2:0xffc24a,ac:1.05}],
  ['kitsune','Shogun SUV','Emperor SUV',{c1:0x1a1a24,c2:0xffc24a,L:1.03,W:1.02}],
  ['sakura','Courier Panel','Express Van',{c1:0xf4f1ff,c2:0xff7ab8,logo:1}],
  ['sakura','Metro Midi','City Midi Bus',{c1:0xf4f1ff,c2:0xff7ab8,logo:1}],
  ['sakura','Frostline Reefer','Cold Chain Reefer',{c1:0xf4f1ff,c2:0xff7ab8,logo:1}],
  ['sakura','Kanto Flatbed','Container Flatbed',{c1:0xf4f1ff,c2:0xff7ab8,logo:1}],
  ['sakura','Shuttle Minibus','Airport Shuttle',{c1:0xf4f1ff,c2:0x2bb6ff,logo:1}],
  ['tetsuo','Mudhog 4x4','Mudhog 7',{c1:0xd9a21b,c2:0x23262e,top:1.02}],
  ['tetsuo','Pipeline Hauler','Long Hauler',{c1:0xd9a21b,c2:0x23262e,logo:1}],
  ['tetsuo','Utility Pickup','Workhorse Ute',{c1:0xd9a21b,c2:0x23262e,ac:1.08,logo:1}],
  ['tetsuo','Monster Truck','Colossus',{c1:0xd9a21b,c2:0xff6a00,top:1.04}],
  ['tetsuo','Quarry Tipper','Quarry King',{c1:0xd9a21b,c2:0x23262e,logo:1}],
  ['umi','Dock Stacker','Reach Stacker',{c1:0x1b6fd1,c2:0xfff1a8,logo:1}],
  ['umi','Harbor Boxer','Container Runner',{c1:0x1b6fd1,c2:0xfff1a8,logo:1}],
  ['umi','Apron Tug','Quay Tug',{c1:0x1b6fd1,c2:0xfff1a8,logo:1}],
  ['nova','Arc Vektor','Arc Prime',{c1:0xe9f6ff,c2:0x2ff3ff,top:1.02}],
  ['nova','Drift Pod','Lumen Pod',{c1:0xe9f6ff,c2:0x2ff3ff}],
  ['nova','Halo Aeris','Halo Zero',{c1:0xf4fbff,c2:0x2ff3ff,top:1.01}],
  ['nova','Strato Wedge','Strato Lite',{c1:0xe9f6ff,c2:0xff4fd8}],
  ['gensui','Endurance LM-X','LM-Z Prototype',{c1:0x0d1b2a,c2:0xffe14a,top:1.01}],
  ['gensui','Rail Burner','Strip Burner',{c1:0xffe14a,c2:0x0d1b2a}],
  ['gensui','Afterburn Turbine','Turbine MkII',{c1:0xf2f2f2,c2:0xffe14a}],
  ['oasis','Volt Hatch','Founders Hatch',{c1:0x6a2cff,c2:0x2ff3ff}],
  ['oasis','Ghost Sedan','Founders Sedan',{c1:0x120a2e,c2:0x2ff3ff}],
  ['oasis','Hex Runner','Pathfinder',{c1:0x6a2cff,c2:0xff4fd8,gr:1.04}]];
 const have=new Set(CARS.map(c=>c[0])),added=[];
 for(const [ck,base,model,o] of V){
  const src=CARS.find(c=>c[0]===base);if(!src)continue;
  const comp=COMP[ck],name=comp.n+' '+model;if(have.has(name))continue;
  const r=JSON.parse(JSON.stringify(src));r[0]=name;
  if(o.c1!=null)r[1]=o.c1;if(o.c2!=null)r[2]=o.c2;
  if(o.L)r[3]=Math.round(r[3]*o.L*100)/100;if(o.W||o.L)r[4]=Math.round(r[4]*(o.W||o.L)*100)/100;
  if(o.top)r[8]=Math.round(r[8]*o.top*10)/10;if(o.ac)r[9]=Math.round(r[9]*o.ac*10)/10;if(o.gr)r[10]=Math.round(r[10]*o.gr*100)/100;
  const sp=r[13];if(sp&&typeof sp==='object'){if(o.c2!=null&&sp.ac!=null)sp.ac=o.c2;if(o.logo){sp.logo=comp.logo;sp.lc=comp.lc}sp.sup=Math.max(2,Math.round((sp.sup||8)*.6))}
  r.__co=ck;added.push(r)}
 if(!added.length){console.warn('[cars+] nothing to add');return}
 // register: same maths the game uses for its own vehicles (game.js, "const NCAR=...")
 const first=CARS.length;
 added.forEach(c=>{const i=CARS.length;CARS.push(c);
  QL.push(cl01(.55*cl01((c[8]-28)/58)+.3*cl01((c[9]-10)/32)+.15*cl01((c[10]-.5)/.9)));
  BASE.push(Math.max((ARMD[c[0]]&&ARMD[c[0]][1])||0,Math.round((250+Math.pow(QL[i],2.2)*9600)*(PRES[c[0]]||1)/10)*10));
  DUR0.push((.75+.7*QL[i])*(JUNK.includes(c[0])?.65:1)*(TANK.includes(c[0])?1.5:1));
  DEF.push(Math.max(8,Math.min(60,Math.round(12+(DUR0[i]-.45)*25))));DUR.push(DUR0[i]);
  S0.push(c[13]&&c[13].sup!=null?c[13].sup:Math.max(3,Math.round(240*Math.pow(260/BASE[i],1.05)*(RARE.includes(c[0])?.12:UTIL.includes(c[0])?.5:1)*(c[11]==13?.45:1))));
  SUP.push(S0[i]);DEM.push(S0[i]*(.9+.5*QL[i]));
  if(!PRICE(i))OWN.add(i)});
 // car-select grid buttons (same markup and the same buy-to-unlock click rule as the game's own)
 const grid=document.getElementById('grid');
 for(let i=first;i<CARS.length;i++){const c=CARS[i],b=document.createElement('button');
  b.innerHTML='<i style="background:'+hx(c[1])+';box-shadow:0 0 10px '+hx(c[2])+'"></i><b>'+c[0]+'</b><em>'+Math.round(c[8]*3.6)+' km/h'+(OWN.has(i)?'':'  🔒 $'+PRICE(i))+'</em><span style="width:'+Math.round(c[10]/1.3*100)+'%"></span>';
  b.onclick=()=>{if(OWN.has(i)){try{audio()}catch(e){}pick(i);document.getElementById('menu').style.display='none';run=1;reset()}
   else if(cash>=PRICE(i)){cash-=PRICE(i);OWN.add(i);try{save()}catch(e){}try{refreshMenu()}catch(e){}}
   else{const mc=document.getElementById('mc');if(mc)mc.textContent='NOT ENOUGH CASH · need $'+PRICE(i)}};
  grid.appendChild(b)}
 // the game's own refreshMenu() labels grid button k with CARS[k]; the new buttons sit after the game's grid, so relabel them with the right vehicle
 try{const rm0=refreshMenu;refreshMenu=function(){rm0.apply(this,arguments);for(let i=first;i<CARS.length;i++){const b=grid.children[grid.children.length-(CARS.length-i)];if(b&&b.querySelector('em'))b.querySelector('em').textContent=Math.round(CARS[i][8]*3.6)+' km/h'+(OWN.has(i)?'':'  🔒 $'+PRICE(i))}}}catch(e){}
 window.__cars={first,added:added.map(c=>c[0]),n:added.length,companies:COMP};
 console.log('[cars+] '+added.length+' new vehicles from '+new Set(added.map(c=>c.__co)).size+' companies');
}catch(e){console.warn('[cars+] disabled:',e)}})();
