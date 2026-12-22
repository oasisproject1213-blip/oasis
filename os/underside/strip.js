/* =====================================================================================
   THE UNDERSIDE · the strip itself
   A colossal Möbius band you walk on. All play happens in band coordinates (s along, v across, h above
   the surface): flat, simple numbers. This file turns them into the twisted world, and paints it.
   One lap (s = 2πR) brings you back to where you began, on the other face.
   ===================================================================================== */
window.US = window.US || {};
(function (US) {
  'use strict';
  var R = 72, HW = 9.5, TH = 0.55, LAP = Math.PI * 2 * R;
  US.R = R; US.HW = HW; US.LAP = LAP; US.EDGE = HW - 1.5;
  var V = THREE.Vector3;
  function Frame() { this.c = new V(); this.t = new V(); this.a = new V(); this.n = new V(); }
  US.Frame = Frame;
  US.frame = function (s, f) {
    f = f || new Frame(); var u = s / R, cu = Math.cos(u), su = Math.sin(u), tw = u / 2, ct = Math.cos(tw), st = Math.sin(tw);
    f.c.set(R * cu, 9 * Math.sin(u), R * su); f.t.set(-su, 9 / R * Math.cos(u), cu).normalize();
    f.a.set(cu * ct, st, su * ct); f.a.addScaledVector(f.t, -f.a.dot(f.t)).normalize(); f.n.crossVectors(f.t, f.a).normalize(); return f;
  };
  var F0 = new Frame();
  US.point = function (s, v, h, out) { US.frame(s, F0); return (out || new V()).copy(F0.c).addScaledVector(F0.a, v).addScaledVector(F0.n, h + TH); };
  /* stand an object on the strip facing angle yaw (0 = along +s, positive turns toward +v) */
  var X = new V(), Y = new V(), Z = new V();
  US.stand = function (o, s, v, h, yaw, pitch) {
    US.frame(s, F0); o.position.copy(F0.c).addScaledVector(F0.a, v).addScaledVector(F0.n, h + TH);
    Z.copy(F0.t).multiplyScalar(Math.cos(yaw)).addScaledVector(F0.a, Math.sin(yaw)); Y.copy(F0.n); X.crossVectors(Y, Z);
    o.matrix.makeBasis(X, Y, Z); o.quaternion.setFromRotationMatrix(o.matrix); if (pitch) o.rotateX(pitch); return o;
  };
  US.dirToWorld = function (s, ds, dv, dh, out) { US.frame(s, F0); return (out || new V()).copy(F0.t).multiplyScalar(ds).addScaledVector(F0.a, dv).addScaledVector(F0.n, dh || 0); };

  /* ---------------------------------------------------------------- how each world looks turned over
     k: floor pattern · sky low/high/glow · accent colours come from the universe table */
  US.THEMES = {
    'neon-city':         { k: 0, lo: '#2a0f3c', hi: '#04040c', glow: '#ff4fc8', warden: 'The Last Tenant',  line: 'The rain falls upward here. Every window is lit and nobody is home.' },
    'digital-wilds':     { k: 1, lo: '#4d3a24', hi: '#0b1410', glow: '#ff9a4c', warden: 'Old Hunger',       line: 'The grass leans toward you. The herds left no tracks, only the sound.' },
    'shattered-expanse': { k: 2, lo: '#5a2414', hi: '#0c0508', glow: '#ffb45e', warden: 'The Dry King',     line: 'This is where the water went. It did not go willingly.' },
    'crownlands':        { k: 3, lo: '#2c3f6b', hi: '#070b18', glow: '#ffc98a', warden: 'Grief-in-Armour',  line: 'The banners hang downward into a sky full of snow. Someone is still on watch.' },
    'pelagic-frontier':  { k: 4, lo: '#06363f', hi: '#02060c', glow: '#54f0dc', warden: 'The Drowned Bell', line: 'You can breathe. Do not think about why.' },
    'aetherreach':       { k: 5, lo: '#5f7ba6', hi: '#0a0f24', glow: '#ffd9a0', warden: 'The Unlanded',     line: 'There was never a bottom to the sky. This is the proof.' },
    'farpoint':          { k: 6, lo: '#1c1440', hi: '#020208', glow: '#8fa8ff', warden: 'The Tenth Second', line: 'No air, no sound, and still you can hear it counting.' },
    'balemarch':         { k: 7, lo: '#5a2410', hi: '#0c0709', glow: '#ff8a3a', warden: 'The First Forged',  line: 'The guns stopped a long time ago down here. Nobody told the ground.' },
    // no gods down here, and nobody fights one: the warden is a bell cast for a temple that was never built
    'land-of-the-gods':  { k: 8, lo: '#4c2b34', hi: '#070716', glow: '#ffbf6e', warden: 'The Unrung Bell',   line: 'A thousand steps go down to a river that is only lamps. One bell here has never been rung.' }
  };

  US.GLSL = [
    '#define PI 3.14159265',
    'float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }',
    'float h31(vec3 p){ p=fract(p*.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
    'float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }',
    'float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }',
    'float f2(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*n2(p); p=p*2.03+7.1; a*=.5; } return s; }',
    'float f3(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*n3(p); p=p*2.03+5.3; a*=.5; } return s; }',
    'uniform float uT, uPulse; uniform vec3 uLo, uHi, uGlow, uA, uB, uSun; uniform vec4 uLP[8]; uniform vec3 uLC[8];',
    // the sky is lit from beneath: light pools below, darkness gathers overhead, and one eclipse hangs in it
    'vec3 skyLite(vec3 d){ float y=d.y*.5+.5; vec3 c=mix(uLo*1.9,uHi*1.6+uLo*.28,smoothstep(.10,.80,y)); float s=max(dot(d,uSun),0.); c+=mix(uGlow,vec3(dot(uGlow,vec3(.33))),.25)*(pow(s,5.)*.10+pow(s,36.)*.42); return c; }',
    'vec3 lamps(vec3 p, vec3 n, vec3 e, float gl){ vec3 c=vec3(0.); for(int i=0;i<8;i++){ if(uLP[i].w<=0.) continue; vec3 l=uLP[i].xyz-p; float d2=dot(l,l); float a=uLP[i].w/(1.+d2*.32)*smoothstep(260.,80.,d2); l=normalize(l); float nl=max(dot(n,l),0.); c+=uLC[i]*a*(nl*.8+.10+gl*pow(max(dot(n,normalize(l+e)),0.),46.)*2.2); } return c; }',
    'vec3 haze(vec3 c, vec3 p){ vec3 v=p-cameraPosition; float d=length(v); float f=1.-exp(-d*d*.000042-d*.0022); return mix(c, skyLite(v/d)*.92, f); }'
  ].join('\n');

  US.uniforms = function (theme, world) {
    function col(h) { return { value: new THREE.Color(h).convertSRGBToLinear() }; }
    var lp = [], lc = []; for (var i = 0; i < 8; i++) { lp.push(new THREE.Vector4(0, 0, 0, 0)); lc.push(new THREE.Vector3()); }
    return { uT: { value: 0 }, uPulse: { value: 0 }, uLo: col(theme.lo), uHi: col(theme.hi), uGlow: col(theme.glow), uA: col(world.hue), uB: col(world.hue2), uSun: { value: new V(-0.35, 0.16, 0.92).normalize() }, uLP: { value: lp }, uLC: { value: lc } };
  };

  var FLOOR = [
    'uniform vec4 uCap[16]; uniform vec2 uYou; uniform vec4 uRing[4]; uniform float uGate; varying vec3 vW, vNn, vTt, vAa; varying vec2 vSV;',
    'float tile(vec2 p, vec2 s, float g, out vec2 id){ vec2 q=p/s; q.x+=.5*mod(floor(q.y),2.); id=floor(q); vec2 f=abs(fract(q)-.5)*s; vec2 e=s*.5-f; float w=min(e.x,e.y); return smoothstep(0.,g,w); }',
    'float hgt(vec2 p){ vec2 id;',
    '#if K==0', ' float t=tile(p,vec2(2.4,1.6),.05,id); return t*.05+h21(id)*.015+f2(p*3.)*.02;',
    '#elif K==1', ' return f2(p*.9)*.35+f2(p*vec2(7.,5.))*.12;',
    '#elif K==2', ' float w=p.x*2.6+f2(p*.7)*7.; return (sin(w)*.5+.5)*.055+f2(p*.35)*.5;',
    '#elif K==3', ' float t=tile(p+f2(p*.6)*.25,vec2(1.5,1.0),.10,id); return t*(.09+h21(id)*.07)+f2(p*6.)*.03;',
    '#elif K==4', ' return f2(p*.8+uT*.05)*.18+f2(p*2.4-uT*.09)*.07;',
    '#elif K==5', ' return f2(p*.55)*.4+pow(f2(p*2.2),2.)*.22;',
    '#elif K==7', ' vec2 c=p/4.2; vec2 l=fract(c)-.5; float r=length(l)*2.2; return f2(p*1.1)*.30+f2(p*4.)*.06-smoothstep(1.,.1,r)*.35*step(.55,h21(floor(c)));',
    '#elif K==8', ' float t=tile(p,vec2(2.0,1.15),.05,id); vec2 q=vec2(mod(p.x,17.)-8.5,p.y); float r=length(q), a=atan(q.y,q.x); float l=smoothstep(.07,.0,abs(r-1.5-1.1*abs(cos(a*4.))))+smoothstep(.06,.0,abs(r-2.95))+smoothstep(.06,.0,abs(r-.42)); return t*.06+h21(id)*.012-l*.035+f2(p*5.)*.015;',
    '#else', ' float t=tile(p,vec2(3.2,3.2),.06,id); float r=smoothstep(.10,.07,length(fract(p/.8)-.5))*step(.6,h21(id)); return t*.06+r*.02;', '#endif', '}',
    'void main(){ vec2 p=vSV; vec3 e=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW);',
    ' float edge=abs(p.y)-(HWF-.9+(f2(vec2(p.x*.7,sign(p.y)*9.))-.5)*1.9); if(edge>0.) discard;',
    ' float eps=.02+dist*.0012; float h=hgt(p); vec2 g=vec2(hgt(p+vec2(eps,0.))-h,hgt(p+vec2(0.,eps))-h)/eps; g*=smoothstep(70.,12.,dist);',
    ' vec3 n=normalize(vNn-(vTt*g.x+vAa*g.y)*1.1); vec3 col; float gl=.2, mir=.10; vec3 em=vec3(0.); vec2 id; float big=f2(p*.13+3.), mid=f2(p*.9);',
    '#if K==0', ' float t=tile(p,vec2(2.4,1.6),.05,id); col=vec3(.030,.030,.042)*(.6+h21(id)*.7)*mix(.35,1.,t); float wet=smoothstep(.42,.60,f2(p*.32+1.)); gl=mix(.35,1.,wet); mir=mix(.10,.85,wet); n=normalize(mix(n,vNn,wet*.92)); n=normalize(n+(vTt*(n2(p*9.+uT*3.)-.5)+vAa*(n2(p*9.-uT*2.6)-.5))*.05*wet); em=(step(.93,h21(id+4.))*mix(uA,uB,step(.5,h21(id+8.))))*((1.-t)*1.1+t*.07*smoothstep(.3,.7,n2(p*4.)));',
    '#elif K==1', ' col=mix(vec3(.030,.040,.014),vec3(.115,.070,.022),smoothstep(.3,.7,mid)); col=mix(col,vec3(.02,.016,.012),smoothstep(.55,.75,big)); float v=smoothstep(.035,.0,abs(n2(p*1.1)-.5)); em=mix(uB,uGlow,big)*v*.55*(.6+.4*sin(uT+p.x)); gl=.15;',
    '#elif K==2', ' col=mix(vec3(.23,.095,.042),vec3(.42,.21,.085),smoothstep(.25,.75,mid+big*.4)); float gz=smoothstep(.60,.66,f2(p*.55+12.)); col=mix(col,vec3(.04,.05,.05),gz); gl=mix(.10,1.,gz); mir=mix(.03,.6,gz); n=normalize(mix(n,vNn,gz*.8)); em=uGlow*gz*pow(n2(p*5.),5.)*.8;',
    '#elif K==3', ' vec2 q=p+f2(p*.6)*.25; float t=tile(q,vec2(1.5,1.0),.10,id); col=mix(vec3(.020,.022,.028),vec3(.105,.105,.118)*(.6+h21(id)*.65),t); float sn=smoothstep(.50,.68,f2(p*.5)+n.y*0.+mid*.18); col=mix(col,vec3(.50,.55,.66),sn*.85); gl=.28*(1.-sn); em=uGlow*step(.965,h21(id+2.))*(1.-t)*1.4;',
    '#elif K==4', ' col=mix(vec3(.004,.022,.030),vec3(.02,.10,.11),mid); float ca=pow(1.-abs(n2(p*1.3+vec2(uT*.3,-uT*.2))-n2(p*1.5-vec2(uT*.25,uT*.1))),14.); em=uA*ca*.38+uB*pow(n2(p*3.1),9.)*.7; gl=1.; mir=.55;',
    '#elif K==5', ' col=mix(vec3(.17,.23,.38),vec3(.62,.60,.62),smoothstep(.35,.68,f2(p*.55+vec2(uT*.02,0.)))); em=uGlow*pow(max(0.,1.-abs(p.y)/HWF),3.)*.03; gl=.12; float is=smoothstep(.60,.63,f2(p*.4+31.)); col=mix(col,mix(vec3(.05,.10,.035),vec3(.16,.13,.05),mid),is);',
    '#elif K==7', ' col=mix(vec3(.070,.056,.045),vec3(.20,.155,.115),smoothstep(.3,.7,mid)); col=mix(col,vec3(.018,.016,.018),smoothstep(.52,.70,big)); float cr=smoothstep(.045,.0,abs(n2(p*.55+f2(p*.9)*1.6)-.5))*smoothstep(.40,.62,f2(p*.22+6.)); em=vec3(3.0,.72,.10)*cr*(.55+.5*n2(p*3.+vec2(uT*.4,0.))); col*=1.-.7*cr; gl=.12;',
    '#elif K==8', ' float t=tile(p,vec2(2.0,1.15),.05,id); vec2 q=vec2(mod(p.x,17.)-8.5,p.y); float r=length(q), a=atan(q.y,q.x); float l=max(max(smoothstep(.09,.02,abs(r-1.5-1.1*abs(cos(a*4.)))),smoothstep(.07,.02,abs(r-2.95))),smoothstep(.07,.02,abs(r-.42))); col=mix(vec3(.085,.055,.040),vec3(.23,.155,.100),mid*.6+h21(id)*.5)*mix(.30,1.,t); col=mix(col,vec3(.62,.36,.10),l*.8); em=uGlow*l*(.10+.16*n2(p*1.4+uT*.5)); float wet=smoothstep(.50,.62,f2(p*.30+5.)); gl=mix(.22,1.,wet); mir=mix(.06,.62,wet); col*=1.-.45*wet; vec2 lc=floor(p/1.55), lf=fract(p/1.55)-.5-(vec2(h21(lc+2.),h21(lc+7.))-.5)*.5; float on=step(.80-.30*smoothstep(HWF*.45,HWF*.9,abs(p.y)),h21(lc+11.)); float d2=dot(lf,lf); em+=vec3(3.4,1.5,.42)*on*(.8+.2*sin(uT*9.+h21(lc)*40.))*(exp(-d2*150.)*1.4+exp(-d2*16.)*.16);',
    '#else', ' float t=tile(p,vec2(3.2,3.2),.06,id); float br=n2(vec2(p.x*60.,p.y*1.5)); col=vec3(.075,.078,.095)*(.55+h21(id)*.6)*(.85+br*.3)*mix(.25,1.,t); gl=.85; mir=.32; em=mix(uA,uB,step(.8,h21(id+6.)))*(1.-t)*step(.70,h21(id+1.))*(.8+.8*sin(uT*2.+id.x))*1.5;', '#endif',
    // contact shadows for everyone standing here
    ' float ao=1.; for(int i=0;i<16;i++){ vec4 c=uCap[i]; if(c.z<=0.) continue; vec2 d=p-c.xy; float r=c.z*(1.+c.w*.35); ao*=1.-.72*exp(-dot(d,d)/(r*r)*1.6)/(1.+c.w*1.3); vec2 l=vec2(-.75,.66); float al=clamp(dot(d,l),0.,c.z*5.5); ao*=1.-.42*exp(-dot(d-l*al,d-l*al)/(r*r)*2.4)*(1.-al/(c.z*5.5))/(1.+c.w); }',
    ' float nl=max(dot(n,uSun),0.); vec3 L=uGlow*nl*1.05+skyLite(n)*1.4+uLo*.7; L=mix(L,vec3(dot(L,vec3(.25,.6,.15))),.34); vec3 c=col*L*ao*1.5; float fr=pow(1.-max(dot(n,e),0.),5.);',
    ' vec3 rf=reflect(-e,n); c+=skyLite(rf)*(mir*.8+fr*.55)*ao*mix(.4,1.,gl); c+=uGlow*pow(max(dot(rf,uSun),0.),90.)*gl*1.3*ao; c+=(col*2.4+.012)*lamps(vW,n,e,gl)*mix(ao,1.,.35); c+=em*mix(.6,1.,ao);',
    // light runs outward from your feet, and along the frayed edge
    ' float yd=length(p-uYou); c+=mix(uA,uB,.5+.5*sin(yd))*exp(-yd*.55)*.05; c+=mix(uA,uGlow,.5+.5*sin(p.x*.2+uT))*exp(edge*3.2)*(.55+.45*n2(vec2(p.x*2.,uT*1.4)))*1.25; c+=uA*uPulse*exp(-abs(yd-(1.-uPulse)*26.)*.7)*1.6;',
    ' for(int i=0;i<4;i++){ vec4 q=uRing[i]; if(q.w<=0.) continue; float d=length(p-q.xy); c+=(q.w>1.5?vec3(1.,.16,.07):mix(uA,vec3(1.),.4))*(exp(-abs(d-q.z)*3.2)*1.6 + (q.w>1.5?smoothstep(q.z,q.z*.2,d)*.35*step(d,q.z):0.)); }',
    ' gl_FragColor=vec4(haze(c,vW),1.); }'
  ].join('\n');

  US.buildStrip = function (scene, theme, G) {
    var N = 1500, M = 14, P = [], NN = [], TT = [], AA = [], SV = [], ix = [], f = new Frame(), i, j;
    for (i = 0; i <= N; i++) { var s = i / N * LAP * 2; US.frame(s, f);
      for (j = 0; j <= M; j++) { var v = (j / M * 2 - 1) * HW; P.push(f.c.x + f.a.x * v + f.n.x * TH, f.c.y + f.a.y * v + f.n.y * TH, f.c.z + f.a.z * v + f.n.z * TH); NN.push(f.n.x, f.n.y, f.n.z); TT.push(f.t.x, f.t.y, f.t.z); AA.push(f.a.x, f.a.y, f.a.z); SV.push(s, v); } }
    for (i = 0; i < N; i++) for (j = 0; j < M; j++) { var a = i * (M + 1) + j, b = a + M + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    var g = new THREE.BufferGeometry(); [['position', P, 3], ['normal', NN, 3], ['tt', TT, 3], ['aa', AA, 3], ['sv', SV, 2]].forEach(function (x) { g.setAttribute(x[0], new THREE.Float32BufferAttribute(x[1], x[2])); }); g.setIndex(ix);
    var caps = [], rings = []; for (i = 0; i < 16; i++) caps.push(new THREE.Vector4()); for (i = 0; i < 4; i++) rings.push(new THREE.Vector4());
    var u = Object.assign({ uCap: { value: caps }, uYou: { value: new THREE.Vector2() }, uRing: { value: rings }, uGate: { value: 0 } }, G);
    var mat = new THREE.ShaderMaterial({ defines: { K: theme.k, HWF: HW.toFixed(1) }, uniforms: u, side: THREE.DoubleSide, vertexShader: 'attribute vec3 tt, aa; attribute vec2 sv; varying vec3 vW, vNn, vTt, vAa; varying vec2 vSV; void main(){ vSV=sv; vNn=normal; vTt=tt; vAa=aa; vW=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: US.GLSL + '\n' + FLOOR });
    mat.side = THREE.FrontSide; var m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m);
    if (new V().fromArray(P, 0).sub(new V().fromArray(P, 3)).cross(new V().fromArray(P, (M + 1) * 3).sub(new V().fromArray(P, 0))).dot(new V().fromArray(NN, 0)) < 0) mat.side = THREE.BackSide;
    // torn threads of the band drifting off its edges
    var tg = new THREE.BufferGeometry(), tp = [], ts = [], tn = 2600; for (i = 0; i < tn; i++) { var ss = Math.random() * LAP * 2, sd = Math.random() < .5 ? -1 : 1, q = US.point(ss, sd * (HW - 1 + Math.random() * 3.2), -Math.random() * 2 + .6); tp.push(q.x, q.y, q.z); ts.push(Math.random()); }
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute('sd', new THREE.Float32BufferAttribute(ts, 1));
    var pts = new THREE.Points(tg, new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float sd; uniform float uT; varying float vS; varying float vA; void main(){ vS=sd; vec3 p=position; float k=fract(uT*(.03+sd*.05)+sd*7.); p+=vec3(sin(uT*.5+sd*40.),k*5.*(sd>.5?1.:-1.),cos(uT*.4+sd*31.))*.8; vA=sin(k*3.1416); vec4 m=modelViewMatrix*vec4(p,1.); gl_PointSize=clamp((18.+sd*50.)/max(1.,-m.z),1.,9.); gl_Position=projectionMatrix*m; }', fragmentShader: 'uniform vec3 uA,uGlow; varying float vS; varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(mix(uA,uGlow,vS)*smoothstep(.5,.0,d)*vA*1.5,1.); }' })); pts.frustumCulled = false; scene.add(pts);
    return { mesh: m, uniforms: u, caps: caps, rings: rings };
  };

  US.buildSky = function (scene, theme, G) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: G, vertexShader: 'varying vec3 vO; void main(){ vO=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: US.GLSL + ['varying vec3 vO; void main(){ vec3 d=normalize(vO); vec3 c=skyLite(d); float n=f3(d*2.4+vec3(uT*.004)), m=f3(d*5.5+n*2.+vec3(0.,uT*.006,0.));',
        ' float veil=smoothstep(.42,.80,m)*smoothstep(-.5,.5,d.y+n*.6); c+=mix(uA,uB,n)*veil*.10; c*=.78+.5*smoothstep(.3,.7,n); float below=smoothstep(.05,-.7,d.y); c+=mix(uGlow,uA,.4)*below*(.05+.26*pow(f3(vec3(d.xz*3.4/(abs(d.y)+.25),uT*.03)),2.));',
        ' vec3 g=floor(d*170.); float st=step(.9955,h31(g))*smoothstep(.5,.05,length(fract(d*170.)-.5)); c+=st*smoothstep(-.1,.4,d.y)*(.4+.8*h31(g+3.));',
        // the eclipse: a black disc, a thin burning rim and slow streamers
        ' float a=acos(clamp(dot(d,uSun),-1.,1.)); vec3 px=normalize(cross(uSun,vec3(0.,1.,0.))), py=cross(px,uSun); float an=atan(dot(d,py),dot(d,px)); float R0=.135; float str=f2(vec2(an*2.5,a*5.-uT*.05)); c+=uGlow*exp(-max(a-R0,0.)*(9.-str*7.))*(.14+str*.95)*step(R0*.9,a); c+=(uGlow*.6+.5)*exp(-abs(a-R0)*170.)*3.2; c=mix(c,uHi*.35,smoothstep(R0+.001,R0-.003,a));',
        ' gl_FragColor=vec4(c,1.); }'].join('\n') })); m.frustumCulled = false; m.renderOrder = -10; scene.add(m); return m;
  };

  /* the same dark, light-catching surface for everything that stands: figures, stones, ruins.
     vertex colour: r glow · g polish · b cloth (moves) */
  US.inkMaterial = function (G, o) {
    o = o || {}; var u = Object.assign({ uCol: { value: new THREE.Color(o.col || '#15161d').convertSRGBToLinear() }, uEm: { value: new THREE.Color(o.em || '#ffffff').convertSRGBToLinear() }, uEmK: { value: o.emk == null ? 2.2 : o.emk }, uHit: { value: 0 }, uDis: { value: 0 }, uSway: { value: 0 }, uFade: { value: 1 } }, G);
    return new THREE.ShaderMaterial({ uniforms: u, defines: Object.assign({}, o.win ? { WIN: 1 } : {}, o.ruin != null ? { RUIN: o.ruin } : {}), side: o.side || THREE.FrontSide,
      vertexShader: ['attribute vec3 color; varying vec3 vC, vN, vW, vL; uniform float uT, uSway; void main(){ vC=color; vec3 p=position, n=normal; float w=color.b; p.z-=w*w*uSway*1.05; p.y+=w*w*abs(uSway)*.30; p.z+=sin(uT*4.6+p.x*3.+w*5.)*w*(.03+abs(uSway)*.07); p.x+=sin(uT*3.1+w*4.)*w*.03;',
        '#ifdef USE_INSTANCING', ' mat4 mm=modelMatrix*instanceMatrix;', '#else', ' mat4 mm=modelMatrix;', '#endif', ' vL=p; vec4 q=mm*vec4(p,1.); vW=q.xyz; vN=mat3(mm)*n; gl_Position=projectionMatrix*viewMatrix*q; }'].join('\n'),
      fragmentShader: US.GLSL + '\n' + ['uniform vec3 uCol,uEm; uniform float uEmK,uHit,uDis,uFade; varying vec3 vC,vN,vW,vL; void main(){ vec3 n=normalize(vN), e=normalize(cameraPosition-vW); if(!gl_FrontFacing) n=-n;',
        ' float ds=0.; if(uDis>0.){ ds=f3(vL*3.4)*1.15+vL.y*.06; if(ds<uDis) discard; } float gr=f3(vL*7.); n=normalize(n+(vec3(n3(vL*18.),n3(vL*18.+7.),n3(vL*18.+13.))-.5)*.16*(1.-vC.g));',
        ' float nl=dot(n,uSun); vec3 L=uGlow*(smoothstep(-.2,1.,nl)*1.5)+skyLite(n)*2.+uLo*1.3+uA*.10*max(0.,.5-n.y*.5); vec3 base=uCol*(.65+gr*.8);',
        '#ifdef RUIN', ' { vec3 q=vL*vec3(1.,3.4,1.)*2.6; float cou=floor(q.y); float an=(abs(vN.y)<.6)?atan(vL.z,vL.x)*5.+mod(cou,2.)*.5:q.x+q.z; vec2 f=vec2(fract(an),fract(q.y)); float j=min(min(f.x,1.-f.x)*1.4,min(f.y,1.-f.y)); float id=h31(vec3(floor(an),cou,3.)); \n#if RUIN==1 || RUIN==4 || RUIN==5\n base*=.55+f3(vL*vec3(5.,1.6,5.))*.9; n=normalize(n+(vec3(n3(vL*6.),n3(vL*6.+7.),n3(vL*6.+13.))-.5)*.75);\n#else\n base*=mix(.35,1.,smoothstep(.02,.09,j))*(.62+id*.75); n=normalize(n+vec3(id-.5,h31(vec3(cou,floor(an),9.))-.5,.5-id)*.28);\n#endif\n base*=.7+.6*smoothstep(.3,.7,f3(vL*2.2)); }', '#endif',
        ' L=mix(L,vec3(dot(L,vec3(.25,.6,.15))),.25); vec3 c=base*L*1.5; float fr=pow(1.-max(dot(n,e),0.),3.);',
        ' vec3 r=reflect(-e,n); c+=skyLite(r)*(vC.g*.65+fr*.55); c+=uGlow*pow(max(dot(r,uSun),0.),mix(14.,70.,vC.g))*(.25+vC.g*1.7); c+=(base*2.6+.02)*lamps(vW,n,e,vC.g); c+=mix(uGlow,uA,.45)*fr*(.22+.75*smoothstep(-.3,.6,nl));',
        '#ifdef WIN', ' vec3 q=floor(vL*vec3(9.,26.,9.)); float w=step(.74,h31(q))*step(abs(n.y),.5); c+=mix(uA,uB,step(.6,h31(q+3.)))*w*(.35+.9*h31(q+8.));', '#endif',
        ' c+=uEm*vC.r*uEmK*(.85+.15*sin(uT*3.+vL.y*4.)); c+=uHit*(uEm*.8+.25)*(.25+fr*2.); if(uDis>0.) c+=uEm*smoothstep(.10,.0,ds-uDis)*5.; gl_FragColor=vec4(haze(c,vW)*uFade,1.); }'].join('\n') });
  };
  US.paint = function (g, r, m, c) { var n = g.attributes.position.count, a = new Float32Array(n * 3); for (var i = 0; i < n; i++) { a[i * 3] = r || 0; a[i * 3 + 1] = m == null ? .25 : m; a[i * 3 + 2] = c || 0; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
  US.join = function (list) {
    var P = [], N = [], C = [], n3 = new THREE.Matrix3(), v = new V(); list.forEach(function (g) { if (g.index) g = g.toNonIndexed(); P.push(g.attributes.position.array); N.push(g.attributes.normal.array); C.push(g.attributes.color.array); });
    function cat(L) { var n = 0; L.forEach(function (a) { n += a.length; }); var o = new Float32Array(n), k = 0; L.forEach(function (a) { o.set(a, k); k += a.length; }); return o; }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(cat(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(cat(N), 3)); g.setAttribute('color', new THREE.BufferAttribute(cat(C), 3)); return g;
  };

  /* the ruins of the upper world, hanging the wrong way up, and the stones on the strip you fight between */
  US.buildRuins = function (scene, theme, G, rnd) {
    var P = US.paint, J = US.join, box = function (w, h, d, y, e, m) { var g = new THREE.BoxGeometry(w, h, d); g.translate(0, y || 0, 0); return P(g, e, m); }, cone = function (r0, r1, h, y, seg, e) { var g = new THREE.CylinderGeometry(r1, r0, h, seg || 7, 3); g.translate(0, y, 0); return P(g, e || 0, .2); };
    function rough(g, k) { var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = Math.sin(x * 9.1 + y * 5.3) * Math.cos(z * 8.7 - y * 3.1) * k; p.setXYZ(i, x * (1 + q), y, z * (1 + q)); } g.computeVertexNormals(); return g; }
    var k = theme.k, far, near;
    if (k === 0) { far = J([box(1, 6, 1, 3, 0, .7), box(.72, 2, .72, 7, 0, .7), box(.06, 2.2, .06, 9, .8), box(1.03, .05, 1.03, 5.4, 1)]); near = J([box(.9, 2.6, .5, 1.3, 0, .6), box(.94, .08, .54, 2.1, 1.0, .6), box(.5, .9, .1, 2.9, .55, .6), box(1.3, .3, .9, .15)]); }
    else if (k === 1) { var ribs = []; for (var i = 0; i < 6; i++) { var t = P(new THREE.TorusGeometry(1.5 - Math.abs(i - 2.5) * .16, .09, 7, 18, 2.5), 0, .5); t.rotateZ(.32); t.translate(0, .1, i * .55 - 1.4); ribs.push(t); } near = J(ribs); far = J([rough(cone(.9, .15, 7, 3.5, 7), .16), rough(cone(1.5, .3, 3, 1.5, 7), .2), P(new THREE.IcosahedronGeometry(1.0, 1).translate(.2, 7.2, 0), .12, .5)]); }
    else if (k === 2) { near = J([cone(.52, .44, 3.1, 1.55, 14), box(1.3, .28, 1.3, .14), box(1.15, .24, 1.15, 3.1), box(1.16, .05, 1.16, 2.92, .7)]); far = J([rough(cone(1.6, .7, 7, 3.5, 6), .10), rough(cone(.9, .02, 3, 8.4, 5), .1), box(2.2, .16, 2.2, 5)]); }
    else if (k === 3) { near = J([box(1.1, 2.3, 1.1, 1.15), box(1.4, .3, 1.4, 2.4), box(.34, .4, .34, 2.75).translate(.45, 0, .45), box(.34, .4, .34, 2.75).translate(-.45, 0, -.45), box(.12, .5, .02, 1.5, 1).translate(0, 0, .56)]); far = J([cone(1, .92, 7, 3.5, 12), cone(1.25, .02, 2.2, 8.4, 12), box(.16, .6, 2.02, 5, .9), box(2.02, .6, .16, 3.6, .9)]); }
    else if (k === 4) { var br = []; for (i = 0; i < 7; i++) { var b = cone(.16, .03, 1.7 + (i % 3) * .5, 1, 6); b.rotateZ((i % 3 - 1) * .5); b.rotateY(i * .9); b.translate(0, .1, 0); br.push(b); var tp = P(new THREE.SphereGeometry(.09, 8, 6), 1.1, .5); tp.translate(0, 1.85 + (i % 3) * .5, 0).translate(0, 0, 0); tp.rotateZ((i % 3 - 1) * .5); tp.rotateY(i * .9); br.push(tp); } near = J(br); far = J([rough(cone(1.3, .5, 8, 4, 8), .22), P(new THREE.TorusGeometry(1.3, .08, 6, 30).rotateX(1.4).translate(0, 5, 0), .8, .5)]); }
    else if (k === 5) { near = rough(P(new THREE.IcosahedronGeometry(1.05, 2), 0, .1), .22); near.scale(1, .85, 1); near.translate(0, .7, 0); near = J([near, box(.05, 1.4, .05, 2), box(.5, .3, .02, 2.5, .6).translate(.26, 0, 0)]); far = J([rough(cone(.05, 1.6, 4, 2, 8), .2), P(new THREE.CylinderGeometry(1.6, 1.6, .25, 10).translate(0, 4.1, 0), 0, .1), cone(.3, .02, 1.6, 5, 6)]); }
    else if (k === 7) { var hh = []; [[1, 1], [-1, 1], [1, -1]].forEach(function (d, q) { var b = box(.2, 3.4, .2, 0, 0, .9); b.rotateZ(.82 * d[0]); b.rotateX(.5 * d[1]); b.rotateY(q * 2.1); b.translate(0, 1.0, 0); hh.push(b); }); hh.push(box(1.7, .5, .7, .2, 0, .5)); near = J(hh); far = J([box(3.2, 5.2, 2.4, 2.6, 0, .8), box(2.2, 3.4, 1.8, 6.6, 0, .8), box(3.26, .16, 1.2, 3.4, 1), box(2.26, .16, .9, 6.9, 1), cone(.34, .26, 4.2, 9.2, 10).translate(.7, 0, 0), cone(.34, .26, 3.2, 8.8, 10).translate(-.6, 0, .2), box(.36, .1, .36, 11.3, 1.1).translate(.7, 0, 0)]); }
    else if (k === 8) { near = J([box(1.2, .3, 1.2, .15), box(.9, .22, .9, .4), cone(.20, .15, 2.5, 1.7, 10), cone(.62, .66, .09, .95, 14), cone(.50, .54, .09, 1.55, 14), cone(.38, .42, .09, 2.15, 14), cone(.26, .30, .09, 2.75, 14), cone(.60, .60, .04, 1.02, 14, 1), cone(.48, .48, .04, 1.62, 14, 1), cone(.36, .36, .04, 2.22, 14, 1), cone(.12, .02, .34, 3.05, 8, 1)]); var sh = []; for (i = 0; i < 9; i++) { var f8 = i / 9, wd = 2.5 * (1 - .86 * Math.pow(f8, 2.1)); sh.push(box(wd, .78, wd, .4 + i * .86), box(wd * .72, .74, wd * 1.12, .4 + i * .86), box(wd * 1.12, .74, wd * .72, .4 + i * .86)); if (i % 2) sh.push(box(wd * .3, .3, wd * 1.14, .4 + i * .86, .9)); } sh.push(cone(.42, .42, .34, 8.2, 14), cone(.20, .05, .9, 8.8, 10, .8)); far = J(sh); }
    else { near = J([box(.18, 3, .18, 1.5, 0, .9), box(1.5, .9, .08, 2.6, 0, .9), box(1.4, .05, .1, 2.6, 1, .9), box(.8, .3, .8, .15, 0, .8)]); far = J([P(new THREE.TorusGeometry(1.7, .16, 8, 40).translate(0, 3, 0), 0, .9), P(new THREE.TorusGeometry(1.7, .03, 6, 40).translate(0, 3, .17), 1.1, .9), box(.14, 7, .14, 3, 0, .9), box(3.4, .1, .5, 3, 0, .9)]); }
    var cols = ['#1b1824', '#231f18', '#3a2318', '#23252e', '#0d2329', '#4a5266', '#24262f', '#1d1816', '#33231b'];
    var mat = US.inkMaterial(G, { col: cols[k], win: k === 0, ruin: k, emk: 1.7 }); mat.uniforms.uEm = G.uGlow;
    var stones = [], NEAR = 130, im = new THREE.InstancedMesh(near, mat, NEAR), o = new THREE.Object3D();
    for (i = 0; i < NEAR; i++) { var s = 16 + i * (LAP * 2 - 40) / NEAR + rnd() * 4, sd = rnd() < .5 ? -1 : 1, v = sd * (4.4 + rnd() * 3.6), sc = .75 + rnd() * .65; US.stand(o, s, v, -.08, rnd() * 6.28, (rnd() - .5) * .18); o.scale.setScalar(sc); o.updateMatrix(); im.setMatrixAt(i, o.matrix); stones.push({ s: s, v: v, r: (k === 1 ? .5 : k === 4 ? .5 : .72) * sc }); }
    im.frustumCulled = false; scene.add(im);
    var mf = US.inkMaterial(G, { col: cols[k], win: k === 0, ruin: k, emk: 1.2 }); mf.uniforms.uEm = G.uGlow; var FAR = 240, fm = new THREE.InstancedMesh(far, mf, FAR), q = new V(), c = 0, tries = 0;
    while (c < FAR && tries++ < 4000) { var a = rnd() * 6.283, r = 20 + rnd() * 240, y = (rnd() - .42) * 190; q.set(Math.cos(a) * r, y, Math.sin(a) * r); var z = 2.2 + rnd() * rnd() * 10, sy = .8 + rnd() * .9, dr = Math.abs(Math.hypot(q.x, q.z) - R), y0 = 9 * Math.sin(Math.atan2(q.z, q.x)), top = y + 2, bot = y - z * sy * 10, dy = y0 > top ? y0 - top : y0 < bot ? bot - y0 : 0; if (Math.hypot(Math.max(0, dr - z * 3.2), dy) < 17) continue;
      o.position.copy(q); o.rotation.set(Math.PI + (rnd() - .5) * .35, rnd() * 6.28, (rnd() - .5) * .35); o.scale.set(z, z * sy, z); o.updateMatrix(); fm.setMatrixAt(c++, o.matrix); }
    fm.count = c; fm.frustumCulled = false; scene.add(fm); return stones;
  };
})(window.US);
