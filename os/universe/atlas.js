/* =====================================================================================
   THE ATLAS  ·  the living map of OASIS, and everything about you in it
   A shell app ('atlas'): tray icon on every linked page, key O in worlds, Alt+A anywhere.
   The map is its own small WebGL scene: eight worlds as living globes on one Möbius strip, lanes with
   real traffic, wayfarers moving where the simulation says they are. It renders only while open.
   Tabs: Worlds · You · Letters · Market · History
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var U = OASIS.universe, T = OASIS.traveller, W = U.WORLDS, IDS = U.IDS, esc = OASIS.util.esc, doc = document, S = OASIS.settings;
  var inWorld = !!OASIS.Kit, root, stageEl, side, tab = 'worlds', sel = null, map = null, isOpen = false;
  function pct(v) { return Math.round(v * 100) + '%'; }
  function ago(t) { var m = (Date.now() - t) / 60000; return m < 60 ? Math.max(1, Math.round(m)) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
  function hrs(h) { return h < 1 ? 'under an hour' : h < 1.5 ? 'about an hour' : 'about ' + Math.round(h) + ' hours'; }
  function meter(l, v, hint) { return '<div class="a-m" title="' + esc(hint) + '"><span>' + l + '</span><i><u style="width:' + Math.round(v) + '%"></u></i><b>' + Math.round(v) + '</b></div>'; }
  function oc(n) { return '<span class="a-oc"><i></i>' + n.toLocaleString('en-IN') + '</span>'; }

  /* ================================================================ the map */
  var PV = 'varying vec3 vN; varying vec3 vO; varying vec3 vE; varying vec2 vU; void main(){ vU = uv; vO = position; vec4 w = modelMatrix*vec4(position,1.0); vN = normalize(mat3(modelMatrix)*normal); vE = cameraPosition - w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }';
  var N3 = [
    'float h3(vec3 p){ p = fract(p*.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
    'float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }',
    'float f3(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+vec3(3.1,1.7,5.3); a*=.5; } return s; }'].join('\n');
  // one shader, nine worlds. K picks the surface at compile time, so each globe only pays for its own look.
  var PF = [N3,
    'uniform float uT, uStorm, uPick; uniform vec3 uA, uB, uSun; varying vec3 vN; varying vec3 vO; varying vec3 vE;',
    'float hgt(vec3 p){',
    '#if K==0', ' return f3(p*2.2)*.5;',
    '#elif K==1', ' return f3(p*1.9+f3(p*3.0)*.6);',
    '#elif K==2', ' float d = f3(p*vec3(1.6,4.0,1.6)); return .5+.18*sin(p.y*34.0+d*16.0)*d + d*.25;',
    '#elif K==3', ' return f3(p*2.0+1.7)*.85 + pow(1.0-abs(n3(p*4.0)-.5)*2.0,3.0)*.22;',
    '#elif K==4', ' return f3(p*2.6+4.0);',
    '#elif K==5', ' return f3(p*vec3(2.2,3.4,2.2)+vec3(uT*.02,0.,0.));',
    '#elif K==6', ' float b = f3(vec3(p.x*1.2,p.y*6.0,p.z*1.2)+f3(p*3.0+uT*.01)*.7); return b;',
    '#elif K==8', ' return f3(p*2.4+7.0)*.8 + pow(1.0-abs(n3(p*3.0+2.0)-.5)*2.0,4.0)*.25;',
    '#else', ' return f3(p*2.1)*.7 + smoothstep(.1,.95,p.y)*.45;', '#endif', '}',
    'void main(){ vec3 p = normalize(vO), n = normalize(vN), e = normalize(vE); float h = hgt(p); vec2 q = vec2(.012,0.);',
    ' vec3 gr = vec3(hgt(p+q.xyy)-h, hgt(p+q.yxy)-h, hgt(p+q.yyx)-h)/.012; vec3 col = vec3(0.), em = vec3(0.); float gloss = 0., bump = .16;',
    '#if K==0',   // a city that covers its world: dark blocks, warm windows, two colours of neon, rain haze
    ' vec3 ap = abs(p); vec2 uvc = ap.x>ap.y&&ap.x>ap.z ? p.yz/ap.x : ap.y>ap.z ? p.xz/ap.y : p.xy/ap.z; float fc = ap.x>ap.y&&ap.x>ap.z ? 1.+step(0.,p.x) : ap.y>ap.z ? 3.+step(0.,p.y) : 5.+step(0.,p.z); vec2 g = uvc*11.0, f = abs(fract(g)-.5); vec3 id = vec3(floor(g),fc); float bl = h3(id), dens = smoothstep(.24,.42,h); float street = smoothstep(.43,.48,max(f.x,f.y));',
    ' col = mix(vec3(.010,.012,.026), vec3(.045,.045,.075), bl)*(.6+dens); vec2 wg = uvc*66.0; vec3 w = vec3(floor(wg),fc); vec2 wf = abs(fract(wg)-.5); float win = step(.58, h3(w))*dens*smoothstep(.42,.25,max(wf.x,wf.y))*step(.18,bl); em = mix(vec3(1.,.62,.28), mix(uA,uB,step(.5,h3(id+3.0))), step(.62,h3(w+9.0)))*win*(.4+.8*h3(w+2.0)); em += mix(uB,uA,smoothstep(.35,.65,n3(p*3.0)))*street*dens*(.45+.35*sin(uT*2.0+bl*40.0)); em += mix(uA,uB,.5)*exp(-abs(n3(p*2.2+5.)-.5)*60.)*dens*1.3; gloss=.35; bump=.0;',
    '#elif K==1',  // wild country: steppe, glass forest, lava, ice
    ' vec3 land = mix(vec3(.10,.20,.07), vec3(.42,.30,.12), smoothstep(.42,.62,h)); land = mix(land, vec3(.30,.13,.08), smoothstep(.60,.70,h)); col = mix(vec3(.03,.13,.16), land, smoothstep(.40,.43,h)); float gl = smoothstep(.55,.7,n3(p*5.0+3.0))*smoothstep(.43,.5,h); col = mix(col, vec3(.25,.62,.5), gl*.7); em = vec3(1.,.28,.05)*smoothstep(.70,.76,h+n3(p*24.0)*.05)*1.6 + vec3(.2,.9,.7)*gl*pow(n3(p*28.0+uT*.2),4.0); col = mix(col, vec3(.85,.9,.95), smoothstep(.72,.86,abs(p.y)+h*.12)); gloss = 1.0-smoothstep(.40,.43,h);',
    '#elif K==2',
    ' col = mix(vec3(.52,.24,.10), vec3(.93,.66,.36), h); col = mix(col, vec3(.35,.13,.09), smoothstep(.62,.8,f3(p*3.0+9.0))); float o = smoothstep(.74,.78,n3(p*9.0)); col = mix(col, vec3(.08,.35,.30), o); bump=.10;',
    '#elif K==3',
    ' col = mix(vec3(.13,.30,.08), vec3(.25,.36,.11), n3(p*14.0)); col = mix(col, vec3(.55,.46,.18), smoothstep(.62,.7,n3(p*8.0))*.8); col = mix(col, vec3(.25,.23,.22), smoothstep(.58,.68,h)); col = mix(col, vec3(.95), smoothstep(.70,.76,h)); float sea = 1.0-smoothstep(.37,.385,h); col = mix(col, vec3(.03,.12,.25), sea); gloss=sea; vec3 w = floor(p*60.0); em = vec3(1.,.6,.2)*step(.965,h3(w))*smoothstep(.40,.45,h)*(1.0-smoothstep(.55,.6,h));',
    '#elif K==4',
    ' float land = smoothstep(.615,.63,h); col = mix(vec3(.005,.05,.12), vec3(.02,.42,.42), smoothstep(.42,.615,h)); col = mix(col, vec3(.85,.78,.55), smoothstep(.605,.62,h)); col = mix(col, vec3(.12,.30,.10), smoothstep(.63,.65,h)); gloss = 1.0-land; em = vec3(.1,.9,.8)*pow(smoothstep(.55,.9,n3(p*6.0+uT*.05)),3.0)*(1.0-land)*.6; bump = land*.16+.02;',
    '#elif K==5',  // cloud sea with isles standing out of it
    ' float cl = smoothstep(.36,.62,h); col = mix(vec3(.16,.36,.72), vec3(.96,.95,.98), cl); float is = smoothstep(.72,.75,n3(p*6.5+2.0)); col = mix(col, mix(vec3(.20,.36,.12), vec3(.42,.33,.26), n3(p*30.0)), is); em = vec3(.4,.8,1.)*is*pow(n3(p*40.0),6.0)*2.0; bump=.2;',
    '#elif K==6',
    ' col = mix(vec3(.10,.09,.24), vec3(.55,.50,.78), h); col = mix(col, vec3(.95,.62,.60), smoothstep(.58,.78,h)); col = mix(col, vec3(.93,.90,.98), smoothstep(.10,.0,length((p-normalize(vec3(.6,-.25,.7)))*vec3(1.,1.8,1.)))*.8); bump=.03;',
    '#elif K==8',  // a burnt country: ash, black ridges, rivers of fire and one white-hot wound
    ' col = mix(vec3(.20,.16,.13), vec3(.40,.32,.24), n3(p*9.0)); col = mix(col, vec3(.05,.045,.05), smoothstep(.48,.66,h)); float ri = smoothstep(.045,.0,abs(n3(p*2.6+f3(p*4.0)*.5+3.0)-.5))*(1.0-smoothstep(.5,.62,h)); float kn = exp(-pow(length(p-normalize(vec3(.35,.30,.88)))*6.5,2.0)); em = vec3(3.2,.75,.10)*ri*(.6+.5*n3(p*30.0+uT*.3)) + vec3(3.4,1.5,.5)*kn*(.8+.2*sin(uT*2.0)); em += vec3(1.,.7,.4)*step(.985,h3(floor(p*30.0)+floor(uT*3.0+h3(floor(p*30.0))*9.)))*1.5; col *= 1.0-.8*max(ri,kn);',
    '#else',
    ' col = mix(vec3(.16,.28,.12), vec3(.52,.38,.18), smoothstep(.35,.6,h)); col = mix(col, vec3(.06,.25,.34), 1.0-smoothstep(.30,.32,h)); col = mix(col, vec3(1.0,.95,.88), smoothstep(.62,.80,h)); gloss = 1.0-smoothstep(.30,.32,h); em = vec3(1.,.62,.18)*step(.955,h3(floor(p*46.0)))*(1.0-smoothstep(.6,.7,h))*1.4;',
    '#endif',
    ' vec3 nn = normalize(n - (gr - dot(gr,p)*p)*bump); float dl = dot(nn,uSun), day = smoothstep(-.08,.35,dl); vec3 L = vec3(1.18,1.06,.92)*pow(max(dl,0.0),.85)*1.05 + vec3(.012,.018,.040);',
    ' vec3 c = col*L; vec3 hv = normalize(uSun+e); c += vec3(1.,.95,.85)*pow(max(dot(nn,hv),0.),70.)*gloss*day*.9;',
    '#if K!=0 && K!=5 && K!=6', ' float cd = smoothstep(.52-uStorm*.14,.74-uStorm*.1,f3(p*2.6+vec3(uT*.02,0.,uT*.013)+f3(p*4.0)*.5)); c = mix(c, vec3(.92,.94,1.)*(L*.8), cd*.85);', '#endif',
    ' c += em*mix(1.35,.22,day);',
    '#if K==0', ' c += em*.5;', '#endif',
    ' float fl = step(.985, h3(vec3(floor(uT*7.0),2.,floor(uSun.x*9.)+float(K))))*uStorm; c += vec3(.7,.8,1.)*fl*smoothstep(.5,.8,n3(p*3.0+floor(uT*7.0)))*1.8;',
    ' float fr = pow(1.0-max(dot(n,e),0.),4.5); c += mix(uA,vec3(1.),.2)*fr*(.05+.9*smoothstep(-.3,.6,dot(n,uSun))); c += uA*uPick*fr*.9;',
    ' gl_FragColor = vec4(1.0-exp(-c*1.05), 1.0); gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(.4545)); }'].join('\n');
  var AIR = 'uniform vec3 uA, uSun; uniform float uPick; varying vec3 vN; varying vec3 vE; void main(){ float d = max(0.,dot(normalize(vN),normalize(vE))); float a = pow(1.0-abs(d-.0),1.0); float g = pow(clamp(1.0-(1.0-d)*1.0,0.,1.),2.6)*1.5; float l = smoothstep(-.5,.7,dot(normalize(vN),uSun)); gl_FragColor = vec4(uA*g*(.04+l*.6+uPick*.35), 1.0); }';

  function Map3(canvas) {
    var R = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' }); R.setClearColor(0x04050a, 1);
    var sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36, 1, 0.1, 200), un = { uT: { value: 0 } }, sun = new THREE.Vector3(-0.72, 0.42, 0.42).normalize(), group = new THREE.Group(); sc.add(group);
    // the sky behind: deep, quiet, a little dust
    var sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: un, vertexShader: 'varying vec3 vO; void main(){ vO = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: N3 + 'varying vec3 vO; uniform float uT; void main(){ vec3 d = normalize(vO); float b = exp(-pow((d.y*.9+d.x*.35)*2.6,2.)); float n = f3(d*3.0), m = f3(d*7.0+4.); vec3 c = vec3(.010,.013,.026) + vec3(.050,.058,.115)*b*n*1.5 + vec3(.13,.075,.10)*b*pow(m,3.)*1.5; vec3 g = floor(d*210.); float s = h3(g); vec3 f = fract(d*210.)-.5; c += step(.9965,s)*smoothstep(.45,.0,length(f))*(.35+.65*fract(s*917.))*mix(vec3(.75,.85,1.),vec3(1.,.86,.7),fract(s*331.)); gl_FragColor = vec4(c,1.); }' }));
    sc.add(sky);
    // the strip itself: one side, all the way round
    var bandG = OASIS.makeMobiusBandGeometry ? OASIS.makeMobiusBandGeometry(3.75, 0.5, 0.03, 480, 14) : new THREE.TorusGeometry(3.75, 0.05, 8, 200);
    var band = new THREE.Mesh(bandG, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { uT: un.uT, uW: { value: 0 } }, vertexShader: PV,
      fragmentShader: 'uniform float uT,uW; varying vec3 vN; varying vec3 vE; varying vec2 vU; vec3 sp(float x){ return .5+.5*cos(6.28318*(x+vec3(0.,.33,.67))); } void main(){ float f = pow(1.-abs(dot(normalize(vN),normalize(vE))),1.6); float ed = smoothstep(.06,.0,min(vU.y,1.-vU.y)); float run = pow(.5+.5*sin(vU.x*25.13-uT*.5),12.)*.5; vec3 c = mix(vec3(.62,.70,.86), sp(vU.x+f*.6+uT*.01), .22+.4*uW); gl_FragColor = vec4(c, .03 + f*.17 + ed*(.22+run) ); }' }));
    band.rotation.x = 0.1; group.add(band);
    var cur = [], objs = {}, picks = [];
    var geo = new THREE.SphereGeometry(1, 96, 64), SZ = { 'neon-city': .52, 'digital-wilds': .5, 'shattered-expanse': .46, 'crownlands': .47, 'pelagic-frontier': .52, 'aetherreach': .47, 'farpoint': .42, 'land-of-the-gods': .5, 'balemarch': .44 };
    IDS.forEach(function (id, k) {
      var w = W[id], A = new THREE.Color(w.hue), B = new THREE.Color(w.hue2), g = new THREE.Group(), u = { uT: un.uT, uStorm: { value: 0 }, uPick: { value: 0 }, uA: { value: A }, uB: { value: B }, uSun: { value: sun } };
      g.position.set(w.pos[0], w.pos[1] * 0.62, w.pos[2]).multiplyScalar(1.12);
      var m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ defines: { K: k }, uniforms: u, vertexShader: PV, fragmentShader: PF })); m.userData.id = id; picks.push(m); g.add(m);
      var air = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: PV, fragmentShader: AIR, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); air.scale.setScalar(1.22); g.add(air);
      if (id === 'farpoint') { var rg = new THREE.Mesh(new THREE.RingGeometry(1.45, 2.35, 128, 1), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 vO; void main(){ vO = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: N3 + 'varying vec3 vO; uniform vec3 uA; void main(){ float r = length(vO.xy); float b = n3(vec3(r*22.,1.,1.))*.6+n3(vec3(r*70.,2.,1.))*.4; b *= smoothstep(1.45,1.55,r)*smoothstep(2.35,2.2,r)*(1.-smoothstep(.03,.0,abs(r-1.97))); gl_FragColor = vec4(mix(vec3(.75,.72,.9),vec3(1.,.8,.78),n3(vec3(r*9.))), b*.62); }' })); rg.rotation.set(1.25, 0.25, 0); g.add(rg); }
      if (id === 'aetherreach') for (var q = 0; q < 26; q++) { var a = q * 2.4, y = Math.sin(q * 1.7) * .5, rr = 1.22 + (q % 5) * .06, is = new THREE.Mesh(new THREE.ConeGeometry(.045 + (q % 3) * .02, .11 + (q % 4) * .03, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(.3 - (q % 3) * .07, .3, .34) })); is.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); is.rotation.x = Math.PI; g.add(is); }
      var halo = new THREE.Mesh(new THREE.RingGeometry(1.36, 1.40, 96), new THREE.MeshBasicMaterial({ color: A, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); g.add(halo);
      g.scale.setScalar(SZ[id]); group.add(g);
      objs[id] = { g: g, m: m, u: u, halo: halo, r: SZ[id], label: null };
    });
    // lanes with traffic: more light, faster, where trade is good
    var lanes = [], seen = {};
    IDS.forEach(function (a) { W[a].lanes.forEach(function (b) {
      var k = [a, b].sort().join(); if (seen[k]) return; seen[k] = 1;
      var p = objs[a].g.position, q = objs[b].g.position, mid = p.clone().add(q).multiplyScalar(.5); mid.addScaledVector(mid.clone().setY(0).normalize(), .5); mid.y += .35;
      var c = new THREE.QuadraticBezierCurve3(p.clone(), mid, q.clone()), M = 70, pos = new Float32Array(M * 3), ph = new Float32Array(M); for (var i = 0; i < M; i++) { pos[i * 3] = i / M; ph[i] = Math.random(); }
      var ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(c.getPoints(60)), new THREE.LineBasicMaterial({ color: 0x9fb0d0, transparent: true, opacity: .16, depthWrite: false })); group.add(ln);
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
      var u = { uT: un.uT, uP: { value: p }, uM: { value: mid }, uQ: { value: q }, uA: { value: new THREE.Color(W[a].hue) }, uB: { value: new THREE.Color(W[b].hue) }, uF: { value: .5 }, uS: { value: 1 } };
      var pt = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'attribute float ph; uniform float uT,uF,uS; uniform vec3 uP,uM,uQ,uA,uB; varying vec3 vC; void main(){ float dirn = ph>.5?1.:-1.; float t = fract(position.x + ph*.13 + uT*(.018+.03*fract(ph*7.))*dirn); vec3 p = mix(mix(uP,uM,t),mix(uM,uQ,t),t); p += (vec3(fract(ph*31.),fract(ph*57.),fract(ph*83.))-.5)*.07; float on = step(fract(ph*13.),uF); vC = mix(uA,uB,dirn>0.?t:1.-t)*on*smoothstep(0.,.12,t)*smoothstep(1.,.88,t); vec4 m = modelViewMatrix*vec4(p,1.); gl_PointSize = uS*(.8+fract(ph*3.))*16./-m.z; gl_Position = projectionMatrix*m; }',
        fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(vC*smoothstep(.5,0.,d)*1.3,1.); }' })); pt.frustumCulled = false; group.add(pt); lanes.push({ a: a, b: b, u: u, line: ln, curve: c });
    }); });
    // wayfarers: one light each, orbiting where they are or crossing where they are going
    var WN = U.PEOPLE.length, wp = new Float32Array(WN * 3), wc = new Float32Array(WN * 3), wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wp, 3)); wg.setAttribute('color', new THREE.BufferAttribute(wc, 3));
    U.PEOPLE.forEach(function (p, i) { var c = new THREE.Color(W[p[1]].hue).lerp(new THREE.Color(1, 1, 1), .35); wc.set([c.r, c.g, c.b], i * 3); });
    var way = new THREE.Points(wg, new THREE.ShaderMaterial({ vertexColors: true, transparent: true, depthWrite: false, uniforms: { uS: { value: 1 } }, vertexShader: 'varying vec3 vC; uniform float uS; void main(){ vC = color; vec4 m = modelViewMatrix*vec4(position,1.); gl_PointSize = uS*46./-m.z; gl_Position = projectionMatrix*m; }', fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord-.5)*2.; float a = smoothstep(.42,.30,d) + .35*smoothstep(1.,.3,d); if (a<.02) discard; gl_FragColor = vec4(vC,a); }' })); way.frustumCulled = false; group.add(way);
    var here = new THREE.Mesh(new THREE.RingGeometry(1.52, 1.60, 96, 1, 0, 5.2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85, side: THREE.DoubleSide, depthWrite: false })); group.add(here);
    // camera: orbit by dragging, ease to a chosen world
    var yaw = 0.12, pit = 0.42, dist = 13, yt = yaw, ptc = pit, dt_ = dist, look = new THREE.Vector3(), lt = new THREE.Vector3(), drag = null, hover = null, W2 = 1, H2 = 1, ray = new THREE.Raycaster(), nd = new THREE.Vector2(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), persons = [], pAt = 0;
    function size() { var r = canvas.parentNode.getBoundingClientRect(); W2 = Math.max(1, r.width); H2 = Math.max(1, r.height); var pr = Math.min(window.devicePixelRatio || 1, 2); R.setPixelRatio(pr); R.setSize(W2, H2, false); cam.aspect = W2 / H2; cam.updateProjectionMatrix(); way.material.uniforms.uS.value = pr; lanes.forEach(function (l) { l.u.uS.value = pr; }); }
    function pick(e) { var r = canvas.getBoundingClientRect(); nd.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(nd, cam); var h = ray.intersectObjects(picks, false)[0]; return h ? h.object.userData.id : null; }
    canvas.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, m: 0 }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) { if (drag) { var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.m += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; yt -= dx * .005; ptc = Math.max(-.25, Math.min(1.25, ptc + dy * .004)); } else { hover = pick(e); canvas.style.cursor = hover ? 'pointer' : 'grab'; } });
    canvas.addEventListener('pointerup', function (e) { if (drag && drag.m < 6) { var id = pick(e); api.onPick(id); } drag = null; });
    canvas.addEventListener('wheel', function (e) { e.preventDefault(); dt_ = Math.max(3.2, Math.min(20, dt_ * Math.exp(e.deltaY * .001))); }, { passive: false });
    window.addEventListener('resize', function () { if (isOpen) size(); });
    var labels = doc.createElement('div'); labels.className = 'a-labels'; canvas.parentNode.appendChild(labels);
    IDS.forEach(function (id) { var l = doc.createElement('button'); l.className = 'a-label'; l.style.setProperty('--c', W[id].hue); l.addEventListener('click', function () { api.onPick(id); }); labels.appendChild(l); objs[id].label = l; });
    var tip = doc.createElement('div'); tip.className = 'a-tip'; labels.appendChild(tip);
    var raf = 0, lastT = 0, api = {
      onPick: function () {}, size: size,
      focus: function (id) { if (id) { lt.copy(objs[id].g.position); dt_ = 4.4; } else { lt.set(0, 0, 0); dt_ = 13; } },
      state: function () {
        IDS.forEach(function (id) { var s = U.world(id), o = objs[id], ev = s.event, m = ev && ev.mods; o.ev = ev; o.u.uStorm.value = m && (m.weather === 'storm' || m.weather === 'dust') ? 1 : 0;
          o.label.innerHTML = '<b>' + esc(s.name) + '</b>' + (ev ? '<small>' + esc(ev.title) + '</small>' : '<small class="q">' + s.mood + '</small>'); o.label.classList.toggle('ev', !!ev); });
        lanes.forEach(function (l) { var f = (U.world(l.a).vigor + U.world(l.b).vigor) / 200; l.u.uF.value = .25 + f * .75; l.line.material.opacity = .08 + f * .16; });
      },
      start: function () { size(); api.state(); lastT = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }, stop: function () { cancelAnimationFrame(raf); raf = 0; },
      frame: function (dt) { draw(dt); }, objs: objs
    };
    function frame(n) { raf = requestAnimationFrame(frame); var dt = Math.min(.05, (n - lastT) / 1000); lastT = n; if (!doc.hidden) draw(dt); }
    function draw(dt) {
      un.uT.value += dt; var t = un.uT.value, k = 1 - Math.exp(-dt * 4.5); if (!drag && !sel && !S.get('reducedMotion')) yt += dt * .018;
      yaw += (yt - yaw) * k; pit += (ptc - pit) * k; dist += (dt_ - dist) * (1 - Math.exp(-dt * 3)); look.lerp(lt, 1 - Math.exp(-dt * 3.2));
      cam.position.set(Math.sin(yaw) * Math.cos(pit) * dist, Math.sin(pit) * dist, Math.cos(yaw) * Math.cos(pit) * dist).add(look); cam.lookAt(look);
      band.material.uniforms.uW.value = T.seam().index / 8; band.rotation.y = t * .015;
      var hid = T.here(); here.visible = !!hid && !!objs[hid]; if (here.visible) { here.position.copy(objs[hid].g.position); here.quaternion.copy(cam.quaternion); here.rotateZ(t * .4); here.scale.setScalar(objs[hid].r); }
      IDS.forEach(function (id, i) {
        var o = objs[id]; o.m.rotation.y += dt * (.05 + i * .006); o.g.position.y = W[id].pos[1] * .62 * 1.12 + Math.sin(t * .4 + i * 1.7) * .04; o.u.uPick.value += (((hover === id || sel === id) ? 1 : 0) - o.u.uPick.value) * k;
        o.halo.quaternion.copy(cam.quaternion); if (o.ev) { var p = (t * .35 + i * .2) % 1; o.halo.scale.setScalar(.9 + p * .7); o.halo.material.opacity = (1 - p) * .55; } else o.halo.material.opacity = 0;
        v.copy(o.g.position); v2.copy(v).project(cam); var dd = cam.position.distanceTo(v), off = o.r / dd / Math.tan(cam.fov * Math.PI / 360) * H2 / 2 * 1.3, far = sel && sel !== id;
        o.label.style.transform = 'translate(-50%,0) translate(' + ((v2.x * .5 + .5) * W2).toFixed(1) + 'px,' + ((-v2.y * .5 + .5) * H2 + off).toFixed(1) + 'px)'; o.label.style.opacity = v2.z > 1 ? 0 : far ? .0 : Math.max(.35, Math.min(1, 1.9 - dd / 13)); o.label.style.pointerEvents = far ? 'none' : '';
      });
      if (t - pAt > 2 || !persons.length) { pAt = t; persons = U.PEOPLE.map(function (_, i) { return U.person(i); }); }
      persons.forEach(function (p, i) {
        var a = objs[p.at]; if (p.to) { var b = objs[p.to], f = Math.max(0, Math.min(1, 1 - (p.arrives - Date.now()) / (3 * U.HOUR))); v.copy(a.g.position).add(b.g.position).multiplyScalar(.5); v.addScaledVector(v2.copy(v).setY(0).normalize(), .5); v.y += .35; var q = 1 - f; v2.copy(a.g.position).multiplyScalar(q * q).addScaledVector(v, 2 * q * f).addScaledVector(b.g.position, f * f); wp.set([v2.x, v2.y, v2.z], i * 3); }
        else { var an = i * 2.399 + t * (.10 + (i % 5) * .02), rr = a.r * (1.55 + (i % 4) * .13), tl = (i % 7 - 3) * .14; wp.set([a.g.position.x + Math.cos(an) * rr, a.g.position.y + Math.sin(an) * rr * tl, a.g.position.z + Math.sin(an) * rr], i * 3); }
      });
      wg.attributes.position.needsUpdate = true; R.render(sc, cam);
    }
    return api;
  }

  /* ================================================================ panels */
  function panelWorld(id) {
    var s = U.world(id), w = W[id], ev = s.event, who = U.residents(id), a = T.attune(id), h = T.hold(id), m = OASIS.worlds && OASIS.worlds.get(id), playable = U.open(id) && (!m || m.status === 'playable'), isHere = inWorld && T.here() === id;
    return '<button class="a-back" data-a="all">All worlds</button><h2 style="--c:' + w.hue + '">' + esc(s.name) + '</h2><p class="a-lead">' + esc(w.people.charAt(0).toUpperCase() + w.people.slice(1)) + ' ' + (/s$|folk/.test(w.people.split(' ').slice(-1)[0]) || /folk|crews|Companies|houses|camps|wards|isles|pilgrims/.test(w.people) ? 'are ' : 'is ') + s.mood + '.</p>' +
      (ev ? '<div class="a-ev ' + (ev.good ? 'good' : 'bad') + '"><b>' + esc(ev.title) + '</b><p>' + esc(ev.text) + '</p>' + (ev.cause ? '<small>Set off by "' + esc(ev.cause.title) + '" in ' + esc(W[ev.cause.world].name) + '</small>' : '') + '<i><u style="width:' + pct(ev.progress) + '"></u></i><small>Ends in ' + hrs(ev.left) + (ev.mods.bounty > 1 ? '. Deeds here pay ' + Math.round((ev.mods.bounty - 1) * 100) + '% more' : '') + '</small></div>' + (isHere && U.rite && U.rite(ev) ? goalRow(U.rite(ev)) : '') : '') +
      '<div class="a-meters">' + meter('Vigor', s.vigor, 'Trade, food, work') + meter('Peace', s.peace, 'How safe people feel') + meter('Wonder', s.wonder, 'How strange things are getting') + '</div>' +
      '<div class="a-att"><span>' + esc(T.rank(id)) + '</span><i><u style="width:' + pct(a) + ';background:' + w.hue + '"></u></i><b>' + pct(a) + '</b></div>' +
      '<div class="a-acts">' + (playable && !isHere ? '<button class="a-btn hi" data-go="' + id + '">' + (inWorld && U.openGateway ? 'Open a gateway here' : 'Travel there') + '</button>' : isHere ? '<span class="a-here">You are here</span>' : !U.open(id) ? '<span class="a-here">No road there yet. The news still gets out</span>' : '') + '<button class="a-btn" data-under="' + id + '">Descend to its Underside</button></div>' +
      (h ? '<div class="a-hold"><b>' + esc(h.name) + '</b><p>' + esc(h.text) + '</p>' + (h.owned ? (h.pressed ? '<small class="warn">Pressed by "' + esc(h.pressed.title) + '". One deed in this world will steady it.</small>' : '<small>Yours. It pays a little every day.</small>') + '<button class="a-btn s" data-collect="' + id + '"' + (h.tribute < 1 ? ' disabled' : '') + '>Collect ' + h.tribute + ' OC</button>' : '<button class="a-btn s" data-claim="' + id + '"' + (h.can ? '' : ' disabled') + '>Claim for ' + h.cost + ' OC</button>' + (h.can ? '' : '<small>Needs the rung Kindled, and to be a familiar face here</small>')) + '</div>' : '') +
      (who.length ? '<h3>Wayfarers here</h3><ul class="a-who">' + who.map(function (p) { return '<li style="--c:' + p.hue + '"><b>' + esc(p.name) + '</b><span>' + esc(p.line) + '</span></li>'; }).join('') + '</ul>' : '');
  }
  function panelAll() {
    var ev = U.events(), se = T.seam(), hot = T.crossingReady();
    return '<h2>The state of things</h2><p class="a-lead">It carries on whether or not you are watching.</p>' +
      (hot ? '<button class="a-row hot" data-under="' + (T.here() || 'neon-city') + '" data-cross="1"><b>A crossing is waiting</b><span>You have filled the rung ' + esc(T.rungInfo().t) + '. Pass the trial to climb.</span></button>' : '') +
      '<h3>Happening now</h3>' + ev.map(function (e) { return '<button class="a-row" data-w="' + e.world + '" style="--c:' + W[e.world].hue + '"><b>' + esc(e.title) + '</b><span>' + esc(W[e.world].name) + ', ends in ' + hrs(e.left) + '</span></button>'; }).join('') +
      '<h3>The Seam <small>' + Math.min(se.index + 1, se.total) + ' of ' + se.total + '</small></h3><div class="a-seam"><b>' + esc(se.title) + '</b><p>' + esc(se.text) + '</p>' + se.goals.map(goalRow).join('') + (se.ready ? '<button class="a-btn hi" data-a="weave">Weave it in</button>' : '') + '</div>' +
      '<h3>Worlds</h3>' + IDS.map(function (id) { var s = U.world(id); return '<button class="a-row w" data-w="' + id + '" style="--c:' + W[id].hue + '"><b>' + esc(s.name) + '</b><span>' + esc(s.mood) + '</span><em>' + pct(T.attune(id)) + '</em></button>'; }).join('');
  }
  function goalRow(g) { return '<div class="a-goal' + (g.done ? ' on' : '') + '"><i></i><span>' + esc(g.text) + '</span><b>' + g.have + '/' + g.want + '</b></div>'; }
  function panelYou() {
    var p = T.progress(), b = U.boons(), c = T.calling(), worn = T.worn(), keep = T.keepsakes(), se = T.seam(), G = T.GRADE;
    return '<div class="a-id"><div class="a-ring" style="--f:' + p.f + '"><b>' + T.level() + '</b></div><div><h2>' + esc(OASIS.account ? OASIS.account.current().name : 'Guest') + '</h2><p>' + esc(T.title()) + '. ' + esc(T.rungInfo().x) + '</p></div></div>' +
      '<div class="a-ladder">' + T.RUNGS.map(function (r, i) { return '<span class="' + (i < T.rung() ? 'past' : i === T.rung() ? 'now' : '') + '" title="' + esc(r.x) + '">' + r.t + '</span>'; }).join('') + '</div>' +
      (T.crossingReady() ? '<button class="a-row hot" data-under="' + (T.here() || 'neon-city') + '" data-cross="1"><b>A crossing is waiting</b><span>Pass the trial to become ' + esc(T.RUNGS[T.rung() + 1].t) + '.</span></button>' : '<p class="a-dim">' + (T.rung() < T.RUNGS.length - 1 ? 'Reach resonance ' + T.rungInfo().cap + ' to be called to a crossing.' : 'There is nothing above you.') + '</p>') +
      '<h3>Calling</h3>' + (c ? '<div class="a-call" style="--c:' + W[c.from].hue + '"><b>' + esc(c.t) + '</b><p>' + esc(c.x) + '</p><small>' + esc(c.y) + '</small></div>' : '<p class="a-dim">Shown to you at your first crossing, by the world that knows you best.</p>') +
      '<h3>What you carry between worlds</h3><div class="a-boons">' + Object.keys(b).map(function (k) { var d = T.BOON[k]; return '<div title="' + esc(d.x) + '"><b>+' + Math.round(b[k] * 100) + '%</b><span>' + d.t + '</span><small>' + d.x + '</small></div>'; }).join('') + '</div>' +
      '<h3>Keepsakes <small>wear up to three</small></h3>' + (keep.length ? '<div class="a-keep">' + keep.map(function (k) { return '<button data-wear="' + k.id + '" class="' + (worn.indexOf(k) >= 0 ? 'on' : '') + '" style="--c:' + G[k.g][1] + '"><b>' + esc(k.name) + '</b><span>' + G[k.g][0] + ', +' + (k.v * 100).toFixed(1) + '% ' + T.BOON[k.b].t.toLowerCase() + (k.warden ? '. Rings up an ally below' : '') + '</span></button>'; }).join('') + '</div>' : '<p class="a-dim">Won on the Underside. They stay with you in every world.</p>') +
      (se.past.length ? '<h3>The Seam so far</h3>' + se.past.map(function (x) { return '<div class="a-past"><b>' + esc(x.title) + '</b><p>' + esc(x.text) + '</p></div>'; }).join('') : '') +
      '<h3>Lately</h3><ul class="a-log">' + (T.log(12).map(function (l) { return '<li><span>' + esc(l.t) + '</span><small>' + ago(l.at) + '</small></li>'; }).join('') || '<li class="a-dim">Nothing yet. Go and do something.</li>') + '</ul>';
  }
  function panelLetters() {
    return '<h2>Letters</h2><p class="a-lead">Wayfarers write to people who go places. They remember who answers.</p>' + T.letters().map(function (l) {
      var p = T.letterProgress(l), person = U.person(l.who), bond = T.bond(l.who); return '<div class="a-letter ' + l.st + '"><p class="hello">' + esc(l.hello) + '</p><p>' + esc(l.body) + '</p><p class="sig">' + esc(l.name) + ', ' + esc(l.trade) + '<small>' + (person.to ? 'on the lane to ' : 'last seen in ') + esc(W[person.to || person.at].name) + (bond ? ', helped ' + bond + (bond > 1 ? ' times' : ' time') : '') + '</small></p>' +
        '<div class="a-goal' + (l.ready || l.st === 'done' ? ' on' : '') + '"><i></i><span>' + esc(l.goal) + '</span><b>' + (l.st === 'done' ? 'done' : p[0] + '/' + p[1]) + '</b></div>' + (l.st === 'new' ? '<button class="a-btn s" data-accept="' + l.id + '">Say yes</button>' : l.st === 'open' ? '<button class="a-btn s' + (l.ready ? ' hi' : '') + '" data-finish="' + l.id + '"' + (l.ready ? '' : ' disabled') + '>Finish, ' + l.pay + ' OC</button>' : '') + '</div>'; }).join('');
  }
  function panelMarket() {
    var h = T.here(), c = T.cargo(); if (!h) return '<h2>Market</h2><p class="a-lead">Prices follow the news. Visit any world to trade in it.</p>';
    var sealed = W[h].gift, G = U.GOODS;
    return '<h2>Market</h2><p class="a-lead">' + (sealed ? 'Nothing is sold in ' + esc(W[h].name) + '. Some places are better for it. Things you carry can still be brought here, if a letter asks for them.' : 'You are trading in ' + esc(W[h].name) + '. Buy where a thing is made, sell where it is wanted.') + '</p><div class="a-pack"><span>Pack ' + T.held() + '/' + T.cap() + '</span><span>' + oc(OASIS.wallet.balance()) + '</span><span>Profit so far ' + (T.profit() >= 0 ? '+' : '') + T.profit().toLocaleString('en-IN') + '</span></div>' +
      (sealed ? '' : '<table class="a-mkt"><thead><tr><th>Goods</th><th>Best buyer</th><th>Buy</th><th>Sell</th></tr></thead><tbody>' + Object.keys(G).map(function (g) {
        var q = T.quote(h, g), n = c[g] || 0, best = IDS.filter(function (i) { return i !== h && !W[i].gift; }).map(function (i) { return [U.price(i, g), i]; }).sort(function (a, b) { return b[0] - a[0]; })[0], up = best[0] / q.buy;
        return '<tr class="' + (G[g].from === h ? 'home' : '') + '"><td><i style="background:' + G[g].hue + '"></i>' + G[g].name + (n ? '<b>' + n + '</b>' : '') + '</td><td class="' + (up > 1.35 ? 'up' : '') + '">' + esc(W[best[1]].name) + '<small>' + best[0] + '</small></td><td><button data-buy="' + g + '">' + q.buy + '</button></td><td><button data-sell="' + g + '"' + (n ? '' : ' disabled') + '>' + q.sell + '</button></td></tr>'; }).join('') + '</tbody></table><p class="a-dim">Hold Shift for five at a time.</p>');
  }
  function panelHistory() {
    return '<h2>History</h2><p class="a-lead">The same for everyone in OASIS. This is what happened.</p><ol class="a-hist">' + U.chronicle(60).map(function (c) { return '<li class="' + c.kind + '" style="--c:' + W[c.world].hue + '"><small>' + ago(c.at) + ', ' + esc(W[c.world].name) + '</small><b>' + esc(c.title) + '</b>' + (c.text ? '<p>' + esc(c.text) + '</p>' : '') + (c.because ? '<em>Because of: ' + esc(c.because) + '</em>' : '') + '</li>'; }).join('') + '</ol>';
  }
  var TABS = [['worlds', 'Worlds'], ['you', 'You'], ['letters', 'Letters'], ['market', 'Market'], ['history', 'History']];
  function render(keep) {
    if (!side) return; var y = side.scrollTop;
    root.querySelector('.a-tabs').innerHTML = TABS.map(function (t) { var n = t[0] === 'letters' ? T.letters().filter(function (l) { return l.ready && l.st === 'open'; }).length : t[0] === 'you' && T.crossingReady() ? 1 : t[0] === 'worlds' && T.seam().ready ? 1 : 0; return '<button data-tab="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + (n ? '<i></i>' : '') + '</button>'; }).join('');
    side.innerHTML = tab === 'worlds' ? (sel ? panelWorld(sel) : panelAll()) : tab === 'you' ? panelYou() : tab === 'letters' ? panelLetters() : tab === 'market' ? panelMarket() : panelHistory(); side.scrollTop = keep ? y : 0;
  }
  function choose(id) { sel = id || null; tab = 'worlds'; if (map) map.focus(sel); render(); }
  function say(t) { var e = root.querySelector('.a-say'); e.textContent = t; e.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(function () { e.classList.remove('on'); }, 3600); }
  function sfx(n) { var s = OASIS.shell && OASIS.shell.sfx; if (s && s[n]) s[n](); }
  function reading(title, text, foot) { var r = root.querySelector('.a-read'); r.innerHTML = '<div><small>' + esc(foot || '') + '</small><b>' + esc(title) + '</b><p>' + esc(text) + '</p><button class="a-btn">Go on</button></div>'; r.classList.add('on'); r.querySelector('button').focus(); r.querySelector('button').onclick = function () { r.classList.remove('on'); render(); }; }
  function travel(id) {
    if (inWorld && U.openGateway) { OASIS.shell.close(); setTimeout(function () { U.openGateway(id); }, 250); return; }
    if (U.travel) return U.travel(id);
    var m = OASIS.worlds.get(id); OASIS.shell.close(true); if (OASIS.ui && m) { try { sessionStorage.setItem('oasis.gate', JSON.stringify({ from: null, to: id, at: Date.now() })); } catch (e) {} T.arrive(id); OASIS.ui.launch(m); }
  }
  function descend(id, cross) { try { sessionStorage.setItem('oasis.under', JSON.stringify({ world: id, crossing: !!cross, back: location.href.replace(/#.*$/, ''), at: Date.now() })); sessionStorage.setItem('oasis.returning', '1'); } catch (e) {} doc.body.classList.add('uni-sink'); setTimeout(function () { location.href = OASIS.shell.base + 'os/underside/index.html'; }, 700); }

  function build(body, el) {
    root = body; el.classList.add('uni-atlas');
    body.innerHTML = '<div class="a-stage"><canvas></canvas></div><header class="a-head"><b>Atlas</b><nav class="a-tabs"></nav><button class="a-x" aria-label="Close">' + OASIS.GLYPH.x + '</button></header><aside class="a-side"></aside><div class="a-say" role="status"></div><div class="a-read"></div>';
    stageEl = body.querySelector('.a-stage'); side = body.querySelector('.a-side');
    function flat() { var c = body.querySelector('canvas'), n = doc.createElement('canvas'); c.replaceWith(n); body.querySelectorAll('.a-labels').forEach(function (l) { l.remove(); }); return OASIS.AtlasFlat(n); }
    try { map = OASIS.atlasFlat && OASIS.AtlasFlat ? flat() : Map3(body.querySelector('canvas')); } catch (e) { console.warn('[atlas] no second WebGL scene here, using the flat map', e && e.message); if (OASIS.AtlasFlat) map = flat(); else stageEl.classList.add('flat'); }
    if (map) map.onPick = function (id) { choose(id); sfx('tick'); };
    body.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var d = b.dataset, r;
      if (b.classList.contains('a-x')) { OASIS.shell.close(); return; }
      if (d.tab) { tab = d.tab; if (tab !== 'worlds' && sel) { sel = null; map && map.focus(null); } render(); sfx('tick'); return; }
      if (d.under) return descend(d.under, d.cross); if (d.w) return choose(d.w); if (d.a === 'all') return choose(null); if (d.go) return travel(d.go);
      if (d.a === 'weave') { r = T.weave(); if (r) { sfx('chime'); reading(r.title, r.text, 'The Seam'); render(); } return; }
      if (d.accept) { T.accept(+d.accept); sfx('ok'); render(true); return; } if (d.finish) { r = T.finish(+d.finish); if (r) { sfx('chime'); say(r.name + ' will remember this.'); } render(true); return; }
      if (d.wear) { T.wear(d.wear); sfx('tap'); render(true); return; }
      if (d.claim) { r = T.claim(d.claim); say(r || T.hold(d.claim).name + ' is yours.'); sfx(r ? 'tap' : 'chime'); render(true); return; } if (d.collect) { r = T.collect(d.collect); if (r) { say(r + ' OC collected.'); sfx('ok'); } render(true); return; }
      if (d.buy) { r = T.buy(d.buy, e.shiftKey ? 5 : 1); if (r) say(r); else sfx('tap'); render(true); return; } if (d.sell) { r = T.sell(d.sell, e.shiftKey ? 5 : 1); if (r) say(r); else sfx('ok'); render(true); }
    });
    setInterval(function () { if (isOpen && tab !== 'market' && !root.querySelector('.a-read.on')) { if (map) map.state(); render(true); } }, 20000);
  }
  var show = function () {};
  function register() {
    var sh = OASIS.shell; if (!sh || !sh.app) return false;
    sh.app('atlas', { title: 'Atlas', kind: 'full', build: build,
      open: function (arg) { isOpen = true; OASIS.emit('atlas', true); T.sync(); if (OASIS.stage) OASIS.stage.paused = true; if (arg && W[arg]) { sel = arg; tab = 'worlds'; } else if (arg) { tab = arg; sel = null; } else sel = null; setTimeout(function () { if (map) { map.focus(sel); map.start(); } }, 30); render(); },
      close: function () { isOpen = false; OASIS.emit('atlas', false); if (map) map.stop(); if (OASIS.stage) OASIS.stage.paused = false; } });
    var rail = doc.querySelector('#o-tray .o-rail'), tries = 0;
    (show = function add() {
      if (OASIS.atlasLater) return;                     // a world that asked for no new icon until the Atlas has been opened once
      rail = doc.querySelector('#o-tray .o-rail'); if (!rail) { if (tries++ < 40) setTimeout(add, 250); return; } if (rail.querySelector('[data-app="atlas"]')) return;
      var d = doc.createElement('div'); d.innerHTML = OASIS.metalIcon('o-big', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M3 14.8C1.8 12 6 8.2 11.4 6.4S21.600 5.600 21.400 8.600 17.600 15.400 12.200 17.400 3.900 17.300 3 14.800z"/><circle class="f" cx="19.600" cy="6.800" r="1.500"/></svg>', inWorld ? 'Atlas (O)' : 'Atlas (Alt+A)', 'atlas', 0.4);
      rail.insertBefore(d.firstChild, rail.querySelector('[data-app="store"]')); badge();
    })();
    window.addEventListener('keydown', function (e) { if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyA' && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) { e.preventDefault(); e.stopImmediatePropagation(); sh.toggle('atlas'); } }, true);
    return true;
  }
  function badge() { if (!OASIS.shell || !OASIS.shell.badge) return; var n = (T.seam().ready ? 1 : 0) + (T.crossingReady() ? 1 : 0) + T.letters().filter(function (l) { return l.ready && l.st === 'open'; }).length; OASIS.shell.badge('atlas', n ? String(n) : ''); }
  OASIS.on('universe', badge); setInterval(badge, 15000);
  OASIS.Atlas = { choose: choose, travel: travel, descend: descend, show: function () { OASIS.atlasLater = false; show(); }, get map() { return map; } };
  if (!register()) { var n = 0, iv = setInterval(function () { if (register() || ++n > 100) clearInterval(iv); }, 100); }
})(window.OASIS);
