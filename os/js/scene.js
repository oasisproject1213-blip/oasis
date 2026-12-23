/* =====================================================================================
   OASIS STAGE  ·  one WebGL renderer for the whole OS shell
   - live wallpaper (one full-screen shader, several themes)
   - optional bloom (Settings › Graphics)
   - frame loop that pauses when the window is hidden, and adapts resolution if frames get slow
   ===================================================================================== */
(function (OASIS) {
  'use strict';

  var WALLPAPERS = OASIS.WALLPAPERS = [
    { id: 'prism',   name: 'Prism Silk',   mode: 0, price: 0 },
    { id: 'space',   name: 'Deep Space',   mode: 1, price: 0 },
    { id: 'rain',    name: 'Neon Rain',    mode: 2, price: 150 },
    { id: 'horizon', name: 'Horizon Grid', mode: 3, price: 300 },
    { id: 'aurora',  name: 'Aurora',       mode: 4, price: 200 }
  ];


  /* ---------------------------------------------------------------- THE LIVING SKY (mode 5)
     Follows the real clock (India Standard Time by default): sunrise 06:00, noon high sun, sunset 18:00, then night.
     A real view ray per pixel: lit clouds with depth, a sea that reflects the sky above it, the milky way, a cratered
     moon with its path on the water. It also follows the universe: uLife = (cloud cover, aurora, storm, spare).
     uSun = (elevation -1..1, progress 0..1 east->west), uMoon the same for the moon, uFlags = clouds, stars, shooting, islands */
  var SKY_FN = [
    'uniform vec2 uSun; uniform vec2 uMoon; uniform vec4 uFlags; uniform vec4 uLife;',
    'float n31(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); vec2 o=vec2(37.,17.)*i.z; return mix(noise(i.xy+f.xy+o), noise(i.xy+f.xy+o+vec2(37.,17.)), f.z); }',
    'float f31(vec3 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*n31(p); p=p*2.07+vec3(3.1,1.3,2.7); a*=.5; } return s; }',
    'vec3 gSD, gMD, gSC; float gDay, gGold, gNight, gMoon;',
    '#ifdef CLOUDTEX', 'uniform sampler2D tCl0, tCl1; uniform vec3 uCl;', '#endif',   // clouds drawn beforehand (SkyClouds below): lowest and highest point covered, how far between the last two
    'const float HZ=.34;',
    'vec3 skyDir(vec2 s, float asp){ return normalize(vec3((s.x-.5)*asp*1.25, (s.y-HZ)*1.12, 1.)); }',
    // the air itself, with sun and moon glow: cheap, so the sea can look it up too
    'vec3 air(vec3 d){ float y=clamp(d.y*1.75,0.,1.), s=max(dot(d,gSD),0.);',
    '  vec3 day=mix(vec3(.50,.70,.90), vec3(.035,.17,.50), pow(y,.55));',
    '  vec3 gol=mix(vec3(1.05,.44,.15), vec3(.10,.10,.32), pow(y,.42)); gol=mix(gol, vec3(.86,.30,.42), exp(-pow((y-.20)/.14,2.))*.6);',
    '  gol=mix(gol, mix(vec3(.42,.24,.40),vec3(.08,.10,.30),pow(y,.5)), smoothstep(.95,.35,s)*.55);',
    '  vec3 ngt=mix(vec3(.022,.038,.085), vec3(.003,.007,.024), pow(y,.45));',
    '  vec3 c=mix(ngt,day,gDay); c=mix(c,gol,gGold*.9); c=mix(c, vec3(dot(c,vec3(.3,.5,.2)))*vec3(.62,.70,.82), uLife.z*.45);',
    '  float up=smoothstep(-.12,.02,uSun.x); c+=gSC*(pow(s,6.)*.10+pow(s,40.)*.20+pow(s,400.)*.5)*up;',
    '  float m=max(dot(d,gMD),0.); c+=vec3(.42,.52,.85)*(pow(m,14.)*.07+pow(m,160.)*.22)*gMoon; return c; }',
    // clouds with real depth: a slab marched front to back, lit from the sun or the moon
    'float cl(vec3 p){ float h=(p.y-1.0)/.62; float b=f31(p*vec3(1.45,1.7,1.45)+vec3(uTime*.018,0.,uTime*.006)); float cov=mix(.52,.385,uLife.x); return clamp((b-cov-.20*abs(h-.32)*1.6)*5.5,0.,1.)*smoothstep(0.,.12,h)*smoothstep(1.,.55,h); }',
    'vec4 clouds(vec3 d, float j){ if(d.y<.025) return vec4(0.); float t0=1.0/d.y, t1=1.62/d.y, dt=(t1-t0)/18., t=t0+dt*j; vec3 L=gNight>.6?gMD:gSD; L=normalize(vec3(L.x,max(L.y,.10),L.z)); vec3 a=vec3(0.); float T=1.;',
    '  float s=max(dot(d,gNight>.6?gMD:gSD),0.); float ph=.45+.55*pow(s,5.)+1.6*pow(s,40.);',
    '  vec3 lit=mix(vec3(1.25,1.18,1.08), gSC*1.55+vec3(.18,.03,.05), gGold); lit=mix(lit, vec3(.24,.30,.46)*gMoon+.012, gNight); vec3 sh=mix(vec3(.36,.45,.60), vec3(.30,.16,.29), gGold); sh=mix(sh, vec3(.014,.020,.042), gNight); lit*=1.-uLife.z*.45; sh*=1.-uLife.z*.45;',
    '  for(int i=0;i<18;i++){ vec3 p=d*t; p.xz+=vec2(7.,3.); float e=cl(p); if(e>.01){ float o=cl(p+L*.16)+.6*cl(p+L*.38); float sd=exp(-o*1.9); vec3 c=mix(sh, lit*ph+sh*.4, sd)+lit*pow(s,24.)*(1.-e)*.8; float al=1.-exp(-e*dt*7.5); a+=c*al*T; T*=1.-al; if(T<.03) break; } t+=dt; }',
    '  float f=exp(-t0*.055); return vec4(a*f, (1.-T)*f); }',
    'vec3 aurora(vec3 d){ vec3 c=vec3(0.); for(int i=0;i<3;i++){ float fi=float(i); vec2 q=d.xz/(d.y+.22)*(1.+fi*.35); float r=noise(vec2(q.x*1.1+uTime*.03,q.y*.4+fi*7.)); float b=exp(-pow((q.y-1.9-r*1.6-fi*.5)*1.7,2.)); float ray=.45+.55*noise(vec2(q.x*9.+uTime*.15,fi*3.+uTime*.05)); c+=mix(vec3(.12,.85,.52),vec3(.48,.25,.92),clamp(d.y*2.2+fi*.15,0.,1.))*b*ray; } return c*smoothstep(.03,.2,d.y)*.30; }',
    'float seaH(vec2 p, float t, int o){ float a=.55,s=0.; for(int i=0;i<7;i++){ if(i>=o) break; float n=noise(p+vec2(t*.55,t*.32)*(mod(float(i),2.)<.5?1.:-1.)); n=1.-abs(n*2.-1.); s+=a*n*n; p=mat2(.8,.6,-.6,.8)*p*1.93; a*=.48; } return s; }',
    'vec2 skySun(){ return vec2(mix(.06,.94,uSun.y), HZ+uSun.x*.5); } vec2 skyMoon(){ return vec2(mix(.08,.92,uMoon.y), HZ+uMoon.x*.46); }',
    'void skySetup(float asp){ float e=uSun.x; gDay=smoothstep(-.1,.28,e); gGold=exp(-pow((e-.02)/.15,2.)); gNight=1.-smoothstep(-.22,.03,e);',
    '  gSD=skyDir(skySun(),asp); gMD=skyDir(skyMoon(),asp); gMoon=smoothstep(-.05,.06,uMoon.x)*gNight; gSC=mix(vec3(1.,.42,.13), vec3(1.,.93,.82), smoothstep(0.,.4,e)); }',
    'vec3 livingSky(vec2 uv, vec2 p, float t){',
    '  float asp=uRes.x/uRes.y, e=uSun.x; skySetup(asp); vec2 sunPos=skySun(), moonPos=skyMoon();',
    '  vec3 d=skyDir(uv,asp); float y=clamp((uv.y-HZ)/(1.-HZ),0.,1.); vec2 ds=(uv-sunPos)*vec2(asp,1.), dm=(uv-moonPos)*vec2(asp,1.); float dsun=length(ds), dmo=length(dm), sunUp=smoothstep(-.12,.02,e);',
    '  vec3 col;',
    '  if(uv.y>=HZ){ col=air(d);',
    '    if(gNight>.001){ float sv=smoothstep(0.,.12,y)*gNight*uFlags.y*(1.-uLife.z*.6);',
    '      vec2 q=vec2(p.x*.86+p.y*.5, p.y*.86-p.x*.5+.1); float band=exp(-pow(q.y*3.0+.35*sin(q.x*2.0),2.)); if(band>.002){ float neb=fbm(q*2.6+vec2(t*.003,0.)), fine=fbm(q*11.+2.), dust=fbm(q*vec2(5.,9.)+4.);',
    '      vec3 mw=mix(vec3(.20,.17,.42),vec3(.15,.32,.52),neb)*band*(.10+.55*neb*neb*2.); mw+=vec3(.92,.74,.72)*exp(-pow(q.y*7.+.8*sin(q.x*2.),2.))*pow(fine,2.)*.75; mw*=1.-band*smoothstep(.46,.68,dust)*.85; col+=mw*sv*.85; }',
    '      for(int i=0;i<3;i++){ float fi=float(i), cs=mix(3.2,11.,fi*.5); vec2 g=uv*uRes/cs+fi*31.; vec2 id=floor(g), f=fract(g)-.5; float s=h21(id); vec2 o=(vec2(h21(id+3.),h21(id+8.))-.5)*.6; float on=step(mix(.955,.990,fi*.5)-band*.02,s); float r=length(f-o); float tw=.62+.38*sin(t*(1.+h21(id+1.)*3.)+s*90.); vec3 sc=mix(vec3(.66,.80,1.),vec3(1.,.80,.60),h21(id+5.)); float core=smoothstep(mix(.42,.20,fi*.5),0.,r); core+=fi>1.5?(smoothstep(.5,0.,abs(f.x-o.x)*16.+abs(f.y-o.y))+smoothstep(.5,0.,abs(f.y-o.y)*16.+abs(f.x-o.x)))*.4:0.; col+=sc*core*on*tw*sv*mix(.45,1.5,fi*.5); }',
    '      if(uLife.y>.002) col+=aurora(d)*uLife.y*sv;',
    '      if(uFlags.z>.5){ for(int k=0;k<2;k++){ float fk=float(k), per=7.+fk*4., id=floor((t+fk*3.1)/per), ph=fract((t+fk*3.1)/per); vec2 a=vec2(h21(vec2(id,1.+fk))*.8+.1, .62+h21(vec2(id,5.+fk))*.33); vec2 dir=normalize(vec2(-.8+h21(vec2(id,9.))*.4,-.45)); float L=ph/.18; if(L<1.){ vec2 rel=(uv-a-dir*L*.35)*vec2(asp,1.); vec2 dd=normalize(dir*vec2(asp,1.)); float al=dot(rel,-dd), ac=length(rel+dd*al); col+=vec3(.85,.92,1.)*(step(0.,al)*smoothstep(.16,0.,al)*smoothstep(.0025,0.,ac)*2.2+exp(-length(rel)*260.)*2.5)*(1.-L)*sv; } } }',
    '    }',
    '    float MR=.036; if(gMoon>.001 && dmo<MR){ float disk=smoothstep(MR,MR-.002,dmo); vec2 mq=dm/MR; vec3 n3=vec3(mq,sqrt(max(0.,1.-dot(mq,mq)))); float mr=smoothstep(.42,.66,fbm(dm*52.+3.)), cr=fbm(dm*190.); vec2 mg=mq*4.5; vec2 mi=floor(mg), mf=fract(mg)-.5; float rr=length(mf-(vec2(h21(mi),h21(mi+4.))-.5)*.4)/(.16+h21(mi+7.)*.22); float cra=smoothstep(1.25,1.,rr)*smoothstep(.72,1.,rr)*.35-smoothstep(1.,.4,rr)*.16; float lit=smoothstep(-.12,.45,dot(n3,normalize(vec3(-.55,.25,.72)))+cra*.25); vec3 mc=vec3(.95,.93,.88)*(.86-mr*.34+(cr-.5)*.30+cra)*(.05+1.15*lit); col=mix(col,mc*1.15,disk*gMoon); }',
    '    col+=mix(gSC,vec3(1.),.6)*smoothstep(.040,.035,dsun)*2.6*sunUp*(1.-uLife.z*.6);',
    '    if(uFlags.x>.5){ ',
    '#ifdef CLOUDTEX', ' vec2 cu=vec2(uv.x,(uv.y-uCl.x)/(uCl.y-uCl.x)); vec4 k=mix(texture2D(tCl0,cu),texture2D(tCl1,cu),uCl.z);', '#else', ' vec4 k=clouds(d,h21(uv*uRes+fract(t)*61.));', '#endif',
    ' col=col*(1.-k.a)+k.rgb; float ci=smoothstep(.50,.82,fbm(d.xz/(d.y+.10)*vec2(.55,1.5)+vec2(t*.004,0.)))*smoothstep(.05,.3,y)*(1.-k.a); col=mix(col, mix(mix(vec3(1.),vec3(1.,.50,.36),gGold),vec3(.05,.07,.12),gNight), ci*.32); }',
    '    if(uFlags.w>.5 && uv.y<HZ+.11){ for(int i=0;i<3;i++){ float fi=float(i); float x=uv.x*asp*(2.2+fi*1.1)+11.+fi*23.; float r=fbm(vec2(x*1.4,fi)); float ih=HZ+(.075-.018*fi)*smoothstep(.42,.80,fbm(vec2(x*.55,3.+fi)))*(.45+.9*r)*smoothstep(0.,.16,abs(uv.x-.5)-.03*fi); if(uv.y<ih){ vec3 f=air(normalize(vec3(d.x,.02,d.z))); vec3 rk=f*mix(.18,.34,gDay)+vec3(.004,.006,.012); col=mix(f,rk,.88-fi*.22+.1*gNight); float w=step(.9925,h21(floor(vec2(uv.x*uRes.x/1.6,uv.y*uRes.y/1.6))+fi))*smoothstep(ih,HZ,uv.y)*gNight; col+=vec3(1.,.66,.32)*w*.8; } } }',
    '    col=mix(col, air(normalize(vec3(d.x,.012,d.z)))*1.04, exp(-y*46.)*.55);',
    '  } else {',
    // the sea: real perspective, wave normals, the sky looked up along each reflection
    '    vec3 r=normalize(vec3(d.x,min(d.y,-.0016),d.z)); float k=1./-r.y; vec2 w=r.xz*k; float dist=k; vec2 q=w*vec2(1.35,1.35)+vec2(0.,t*.10); float ep=.012+dist*.0035; int oc=dist>26.?4:7; float h=seaH(q,t,oc), amp=(.34+uLife.z*.30)*exp(-dist*.012); vec3 n=normalize(vec3((h-seaH(q+vec2(ep,0.),t,oc))*amp/ep*1., 1.6, (h-seaH(q+vec2(0.,ep),t,oc))*amp/ep));',
    '    float fr=.02+.98*pow(1.-max(dot(n,-r),0.),5.); vec3 rf=reflect(r,n); rf.y=abs(rf.y)+.01; rf=normalize(rf); vec3 sk=air(rf);',
    '    if(uFlags.x>.5){ float c2=smoothstep(.46-uLife.x*.10,.78,f31(vec3(rf.xz/(rf.y+.12)*.85+vec2(7.+t*.018,3.),1.))); sk=mix(sk, mix(mix(vec3(.95,.96,1.),vec3(1.,.48,.30),gGold),vec3(.03,.04,.07),gNight), c2*.45); }',
    '    vec3 deep=mix(vec3(.002,.007,.018), vec3(.006,.075,.135), gDay); deep=mix(deep, vec3(.035,.022,.050), gGold*.7); vec3 sss=mix(vec3(.01,.16,.17)*gDay, vec3(.26,.10,.07), gGold)*pow(h,2.)*exp(-dist*.05)*.55;',
    '    col=deep+sss; col=mix(col,sk,fr); if(uLife.y*gNight>.002) col+=aurora(rf)*uLife.y*gNight*uFlags.y*fr*.8;',
    '    float sg=max(dot(rf,gSD),0.), mg2=max(dot(rf,gMD),0.); col+=gSC*(pow(sg,900.)*9.+pow(sg,90.)*.55)*sunUp*smoothstep(.95,-.05,e); col+=vec3(.72,.80,1.)*(pow(mg2,700.)*3.2+pow(mg2,60.)*.10)*gMoon;',
    '    float fo=smoothstep(.70,.95,h)*exp(-dist*.09)*(.25+uLife.z); col=mix(col, mix(vec3(.75,.82,.88),vec3(1.,.66,.52),gGold)*(.06+.94*max(gDay,gGold*.7)), clamp(fo,0.,.6));',
    '    col=mix(col, air(normalize(vec3(d.x,.014,d.z))), 1.-exp(-dist*.010));',
    '  }',
    '  if(uLife.z>.55){ float tk=t*.6, id=floor(tk); float fl=step(.90,h21(vec2(id,4.)))*exp(-fract(tk)*7.); col+=vec3(.5,.6,.85)*fl*(uLife.z-.4)*exp(-abs(uv.x-h21(vec2(id,8.)))*3.)*smoothstep(-.1,.4,uv.y-HZ)*.5; }',
    '  col=1.-exp(-col*1.35); col=pow(max(col,0.),vec3(.72)); return mix(vec3(dot(col,vec3(.3,.55,.15))),col,1.12);',
    '}'
  ].join('\n');

  var NOISE = [
    'float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }',
    'float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);',
    '  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }',
    'float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }'
  ].join('\n');

  /* The clouds are most of the cost of the sky (five sixths of it by day), and they are soft and slow. So they are drawn on their own,
     smaller than the screen, a strip each frame, gathered over a few rounds, and the sky glides from one finished round to the next.
     like: the sky material whose sun, moon and weather to follow. top: how far up to cover (1 = top of the screen) */
  function SkyClouds(renderer, like, top) {
    var U = like.uniforms, H0 = 0.34, make = function () { return new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: false }); };
    var T = [make(), make(), make()], a = 0, b = 1, c = 2, at = 0, n = 6, w = 4, h = 4, time = 0, round = 0;   // a: shown before, b: shown now, c: being drawn
    var mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uTime: { value: 0 }, uRes: U.uRes, uSun: U.uSun, uMoon: U.uMoon, uFlags: U.uFlags, uLife: U.uLife, uB: { value: new THREE.Vector4(H0, top || 1, 1, 0) }, tOld: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: ['precision highp float; varying vec2 vUv; uniform vec2 uRes; uniform float uTime; uniform vec4 uB; uniform sampler2D tOld;', NOISE, SKY_FN,
        'void main(){ float asp=uRes.x/uRes.y; skySetup(asp); vec3 d=skyDir(vec2(vUv.x,mix(uB.x,uB.y,vUv.y)),asp); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uB.w*.61803399); vec4 k=clouds(d,j); gl_FragColor=mix(texture2D(tOld,vUv),k,uB.z); }'].join('\n') });
    var scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
    U.tCl0 = { value: null }; U.tCl1 = { value: null }; U.uCl = { value: new THREE.Vector3(H0, top || 1, 1) }; like.defines = like.defines || {}; like.defines.CLOUDTEX = 1;
    function strip(k, of) { var y0 = Math.floor(h * k / of), y1 = Math.floor(h * (k + 1) / of), t = T[c]; mat.uniforms.uTime.value = time; mat.uniforms.tOld.value = T[b].texture; t.scissorTest = true; t.scissor.set(0, y0, w, y1 - y0); var ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(t); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.autoClear = ac; }
    function turn(t) { var o = a; a = b; b = c; c = o; at = 0; time = t; round++; mat.uniforms.uB.value.w = round % 64; mat.uniforms.uB.value.z = 0.34; }
    var self = {
      mat: mat, frames: n,
      size: function (W, H, k) { var nw = Math.max(64, Math.round(W * k)), nh = Math.max(48, Math.round(H * k * ((top || 1) - H0))); if (nw === w && nh === h) return; w = nw; h = nh; T.forEach(function (t) { t.setSize(w, h); }); self.fresh = true; },
      // everything at once, for the first picture and after a change of size
      all: function (t) { time = t; mat.uniforms.uB.value.z = 1; strip(0, 1); turn(t); for (var i = 0; i < 3; i++) { strip(0, 1); turn(t); } self.fresh = false; show(1); },
      step: function (t) { if (self.fresh) return self.all(t); strip(at, self.frames); at++; var k = at / self.frames; if (at >= self.frames) { turn(t); k = 0; } show(k); },
      dispose: function () { T.forEach(function (t) { t.dispose(); }); mat.dispose(); }, fresh: true
    };
    function show(k) { U.tCl0.value = T[a].texture; U.tCl1.value = T[b].texture; U.uCl.value.z = k; }
    return self;
  }

  var WALL_FRAG = [
    'precision highp float;',
    'uniform float uTime; uniform float uMode; uniform vec2 uRes; uniform float uVel; uniform float uFade;',
    'varying vec2 vUv;',
    'float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }',
    'float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);',
    '  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }',
    'float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }',
    'vec3 spectrum(float x){ return .5+.5*cos(6.28318*(x+vec3(0.,.33,.67))); }',
    'SKY_FN',
    'void main(){',
    '  vec2 uv = vUv; vec2 p = (uv-.5)*vec2(uRes.x/uRes.y,1.);',
    '  float t = uTime; vec3 col = vec3(0.);',
    '  if (uMode < .5) {',
    // PRISM SILK: soft iridescent folds drifting through black (the brand look)
    '    float f = 0.;',
    '    for (int i=0;i<3;i++){ float fi=float(i);',
    '      float y = p.y + .25*sin(p.x*1.6 + t*.12 + fi*2.1) + .12*sin(p.x*3.1 - t*.09 + fi);',
    '      float band = exp(-pow((y - (-.35+fi*.32))*7., 2.));',
    '      col += spectrum(p.x*.35 + t*.03 + fi*.27 + uVel*.4) * band * (.16 - fi*.03); }',
    '    col += vec3(.02,.02,.035);',
    '  } else if (uMode < 1.5) {',
    // DEEP SPACE
    '    vec2 q = p*1.4 + vec2(t*.004,0.);',
    '    float n = fbm(q*1.5 + fbm(q*2.+t*.01));',
    '    col = mix(vec3(.01,.01,.03), vec3(.18,.06,.32), smoothstep(.35,.9,n));',
    '    col += vec3(.05,.18,.35)*smoothstep(.55,1.,fbm(q*3.-3.))*.7;',
    '    vec2 g = floor(uv*uRes/2.); float s = h21(g); float tw = .6+.4*sin(t*2.+s*40.);',
    '    col += vec3(1.)*step(.9975,s)*tw;',
    '  } else if (uMode < 2.5) {',
    // NEON RAIN
    '    col = mix(vec3(.02,.01,.06), vec3(.16,.03,.2), uv.y*.2 + (1.-uv.y)*.9*.4);',
    '    for (int i=0;i<10;i++){ float fi=float(i); vec2 c=vec2(h21(vec2(fi,1.)), h21(vec2(fi,7.)));',
    '      c.x = fract(c.x + t*.006*(fi+1.)); vec3 bc = fi<5. ? vec3(.2,.9,1.) : vec3(1.,.25,.8);',
    '      col += bc * .035 / (length((uv-c)*vec2(uRes.x/uRes.y,1.))*6.+.06); }',
    '    vec2 rp = vec2(uv.x*uRes.x/uRes.y*90., uv.y*3. + t*2.2);',
    '    float col_id = floor(rp.x); float r = h21(vec2(col_id, 3.));',
    '    float drop = fract(rp.y + r*10.); drop = smoothstep(.0,.02,drop)*smoothstep(.12,.02,drop);',
    '    col += vec3(.45,.6,.9)*drop*step(.6,r)*.22;',
    '  } else if (uMode < 3.5) {',
    // HORIZON GRID
    '    float hz = .42; vec3 sky = mix(vec3(.25,.05,.35), vec3(.02,.01,.05), smoothstep(hz, 1., uv.y));',
    '    vec2 sc = vec2(.5, hz+.13); float d = length((uv-sc)*vec2(uRes.x/uRes.y,1.));',
    '    float sun = smoothstep(.2,.19,d) * step(.0, sin((uv.y-sc.y)*120. - t) + (uv.y-hz)*14.);',
    '    sky += mix(vec3(1.,.3,.55), vec3(1.,.85,.3), smoothstep(hz, hz+.25, uv.y)) * sun;',
    '    sky += vec3(1.,.3,.6)*.25*exp(-d*5.);',
    '    if (uv.y < hz) { float z = 1./(hz-uv.y+.001); vec2 gp = vec2((uv.x-.5)*z*1.2, z + t*1.5);',
    '      vec2 gl = abs(fract(gp)-.5); float line = smoothstep(.05,.0,min(gl.x,gl.y)/fwidthFallback(z));',
    '      col = mix(vec3(.03,.0,.06), vec3(.95,.25,.85), line*clamp(1.-z*.03,0.,1.)) + vec3(.3,.05,.3)*exp(-(hz-uv.y)*8.); }',
    '    else col = sky;',
    '  } else if (uMode > 4.5) {',
    '    col = livingSky(uv, p, t);',
    '  } else {',
    // AURORA
    '    col = mix(vec3(.0,.02,.05), vec3(.02,.05,.12), uv.y);',
    '    for (int i=0;i<3;i++){ float fi=float(i);',
    '      float x = p.x*1.2 + fi*1.7; float curtain = fbm(vec2(x*1.3, t*.05+fi));',
    '      float y0 = .15 + .25*curtain - fi*.12; float a = smoothstep(y0-.02, y0+.35, p.y) * smoothstep(y0+.6, y0+.2, p.y);',
    '      col += mix(vec3(.1,1.,.6), vec3(.6,.3,1.), fi*.5 + curtain*.3) * a * (.35 - fi*.08) * (.6+.4*sin(x*8.+t*.4)); }',
    '    vec2 g = floor(uv*uRes/2.); col += step(.998, h21(g))*.8;',
    '  }',
    '  col *= 1. - (uMode > 4.5 ? .16 : .35)*length(uv-.5);',                                  // vignette
    '  col += (h21(uv*uRes + t) - .5) * .015;',                         // film grain kills banding
    '  gl_FragColor = vec4(col * uFade, 1.);',
    '}'
  ].join('\n').replace('fwidthFallback(z)', '(z*0.02+0.02)').replace('SKY_FN', SKY_FN);

  /* living sky state: computed from the clock. Shared, because the opening flight ends in this same sky (os/opening) */
  var SKY_PRESET = { day: 10.5 * 60, sunrise: 6 * 60 + 14, sunset: 17 * 60 + 46, night: 21 * 60 + 40 };
  function skyMinutes() {
    var mode = OASIS.settings.get('skyMode');
    if (SKY_PRESET[mode] != null) return SKY_PRESET[mode];
    var d = new Date();
    if (OASIS.settings.get('skyClock') === 'local') return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
    return ((d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60) + 330) % 1440;   // IST = UTC+5:30
  }
  function skyNow(o) {
    var m = skyMinutes(), mm = (m - 1080 + 1440) % 1440, C = OASIS.util.clamp; o = o || {};
    o.se = Math.sin(Math.PI * (m - 360) / 720); o.sp = C((m - 360) / 720, -0.1, 1.1); o.me = Math.sin(Math.PI * mm / 720); o.mp = C(mm / 720, -0.1, 1.1); return o;
  }
  /* the weather here is the weather out there: trouble in the worlds brings cloud, wonder brings the aurora */
  function skyLife(v) {
    var U = OASIS.universe, C = OASIS.util.clamp; if (!U) return v; var w = 0, bad = 0, ids = U.IDS; ids.forEach(function (id) { w += U.world(id).wonder; });
    U.events().forEach(function (e) { bad += e.good ? -0.12 : 0.2; }); bad = C(bad, 0, 1); w /= ids.length;
    return v.set(C(0.25 + bad * 0.7, 0, 1), C((w - 50) / 26, 0, 1), C(bad * 1.3 - 0.35, 0, 1), 0);
  }
  OASIS.livingSky = { glsl: SKY_FN, now: skyNow, life: skyLife, Clouds: SkyClouds };
  // graphics built into the processor: plenty for this, as long as it isn't asked to draw every pixel anew every frame
  OASIS.lightGpu = function (gl) { try { var x = gl.getExtension('WEBGL_debug_renderer_info'), n = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; return /Intel(?!.*Arc)|Radeon(\(TM\))? (Vega|Graphics|\d{3}M)|Vega \d|Adreno|Mali|PowerVR|SwiftShader|Basic Render|llvmpipe/i.test(n); } catch (e) { return false; } };

  OASIS.Stage = function (canvas) {
    var tier = OASIS.deviceTier();   // edges are smoothed in setupPost; smoothing the canvas as well only doubled the cost
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    var maxDpr = tier === 'high' ? 2 : tier === 'balanced' ? 1.5 : 1;
    var light = OASIS.lightGpu(renderer.getContext());
    function ratio() { maxDpr = tier === 'high' ? 2 : tier === 'balanced' ? 1.5 : 1; if (light) maxDpr = Math.min(maxDpr, 1.25); return Math.min(window.devicePixelRatio || 1, maxDpr); }
    var dpr = ratio();
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 1);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

    // wallpaper: a full-screen quad drawn first, without depth
    var wallMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMode: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uVel: { value: 0 }, uFade: { value: 1 },
        uSun: { value: new THREE.Vector2(0.5, 0.5) }, uMoon: { value: new THREE.Vector2(-1, 0.5) }, uFlags: { value: new THREE.Vector4(1, 1, 1, 1) }, uLife: { value: new THREE.Vector4(0.35, 0.4, 0, 0) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.999, 1.); }',
      fragmentShader: WALL_FRAG, depthTest: false, depthWrite: false
    });
    // The sky is drawn into a picture of its own (wallRT) and laid behind everything. That way it can take turns, one half a frame,
    // or be drawn a little smaller on a slow machine, while the Möbius in front stays sharp and moves on every frame.
    var clouds = SkyClouds(renderer, wallMat, 1), wallRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: false });
    var skyScene = new THREE.Scene(), skyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), skyQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), wallMat); skyQuad.frustumCulled = false; skyScene.add(skyQuad);
    var layMat = new THREE.ShaderMaterial({ uniforms: { tSky: { value: wallRT.texture }, uTime: wallMat.uniforms.uTime }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,.999,1.); }',
      fragmentShader: 'precision highp float; varying vec2 vUv; uniform sampler2D tSky; uniform float uTime; void main(){ vec2 q=gl_FragCoord.xy+fract(uTime)*61.; gl_FragColor=vec4(texture2D(tSky,vUv).rgb+(fract(52.9829189*fract(dot(q,vec2(.06711056,.00583715))))-.5)*.008,1.); }', depthTest: false, depthWrite: false });
    var wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), layMat), skyK = 1, skyParts = light ? 2 : 1, skyAt = 0, skyFresh = true, skyT = 0;
    wall.frustumCulled = false; wall.renderOrder = -10;
    scene.add(wall);
    function skySize() { var W = window.innerWidth * dpr * api.scale, H = window.innerHeight * dpr * api.scale; wallRT.setSize(Math.max(4, Math.round(W * skyK)), Math.max(4, Math.round(H * skyK))); wallMat.uniforms.uRes.value.set(wallRT.width, wallRT.height); clouds.size(window.innerWidth, window.innerHeight, light ? 0.34 : 0.5); clouds.frames = light ? 8 : 4; skyFresh = true; }
    function drawSky(t) {
      var living = wallMat.uniforms.uMode.value > 4.5; if (living && wallMat.uniforms.uFlags.value.x > 0.5) clouds.step(t);
      var parts = skyFresh ? 1 : skyParts; if (skyFresh || skyAt >= parts) skyAt = 0; if (skyAt === 0) skyT = t; wallMat.uniforms.uTime.value = skyT;
      var h = wallRT.height, y0 = Math.floor(h * skyAt / parts), y1 = Math.floor(h * (skyAt + 1) / parts), ac = renderer.autoClear; wallRT.scissorTest = true; wallRT.scissor.set(0, y0, wallRT.width, y1 - y0); renderer.autoClear = false; renderer.setRenderTarget(wallRT); renderer.render(skyScene, skyCam); renderer.setRenderTarget(null); renderer.autoClear = ac; skyAt++; var whole = skyFresh || skyAt >= parts; skyFresh = false; if (whole && api.afterSky) api.afterSky(parts > 1);
    }

    var composer = null, bloom = null, plain = null;
    function setupPost() {
      composer = null;
      if (OASIS.deviceTier() === 'low' || !THREE.EffectComposer || !THREE.UnrealBloomPass) return;
      // 4x MSAA render target (WebGL2): the post chain otherwise renders without anti-aliasing,
      // which is what made the Möbius edges look jagged and "degraded".
      var rt;
      if (renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget) {
        var sz = renderer.getDrawingBufferSize(new THREE.Vector2());
        rt = new THREE.WebGLMultisampleRenderTarget(sz.x, sz.y, { format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        rt.samples = OASIS.deviceTier() === 'high' && !light ? 8 : 4;
      }
      composer = new THREE.EffectComposer(renderer, rt);
      composer.addPass(new THREE.RenderPass(scene, camera));
      bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.6, 0.72);
      // on built-in graphics the glow is worked out at half the size with half the reach: as wide on the screen, for a quarter of the work
      if (light) { bloom.separableBlurMaterials = [2, 3, 4, 5, 6].map(function (k) { return bloom.getSeperableBlurMaterial(k); }); var full = bloom.setSize; bloom.setSize = function (w, h) { full.call(bloom, w / 2, h / 2); }; }
      composer.addPass(bloom); plain = new THREE.ShaderPass(THREE.CopyShader); composer.addPass(plain);   // plain: only when the glow is off, so the edges stay smooth without it
      applyBloom();
    }
    function applyBloom() {
      if (!bloom) return;
      bloom.enabled = OASIS.settings.get('bloom') !== false; plain.enabled = !bloom.enabled;
      var k = OASIS.settings.get('bloomStrength'); k = k == null ? 1 : k;
      bloom.strength = 0.38 * k * (1 - skyDay * 0.55);   // gentle: the dock should glow, not glare
      bloom.threshold = 0.8 + skyDay * 0.18;       // a bright day sky must not glow like neon
    }
    var skyDay = 0;
    setupPost();

    // the living sky, eased so mode switches glide
    OASIS.skyInfo = function () {   // used by the calendar and the greeting
      var m = skyMinutes(), e = Math.sin(Math.PI * (m - 360) / 720);
      return { minutes: m, elevation: e, phase: e > 0.3 ? 'day' : e > -0.12 ? (m < 720 ? 'sunrise' : 'sunset') : 'night' };
    };
    var skyGoal = { se: 0, sp: 0, me: 0, mp: 0 }, skyCur = null;
    function skyTarget() {
      skyNow(skyGoal); if (!skyCur) skyCur = Object.assign({}, skyGoal);
    }
    skyTarget(); setInterval(skyTarget, 5000);
    var life = new THREE.Vector4(0.35, 0.4, 0, 0); function lifeTarget() { skyLife(life); }
    lifeTarget(); setInterval(lifeTarget, 60000); wallMat.uniforms.uLife.value.copy(life); OASIS.skyLife = life;

    var api = {
      bloomBoost: 0, _bb: 0,
      renderer: renderer, scene: scene, camera: camera, wallMat: wallMat,
      updaters: [], paused: false, scale: 1, light: light,
      sky: function () { return wallRT.texture; }, afterSky: null,   // the finished background, and a call each time it has been drawn (os/js/dock-look.js)
      setWallpaper: function (id) {
        if (OASIS.settings.get('skyMode') !== 'off') { wallMat.uniforms.uMode.value = 5; return; }
        var w = WALLPAPERS.find(function (x) { return x.id === id; }) || WALLPAPERS[0]; wallMat.uniforms.uMode.value = w.mode;
      },
      skyDay: function () { return skyDay; },
      resize: function () {
        var w = window.innerWidth, h = window.innerHeight;
        renderer.setPixelRatio(dpr * api.scale);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        skySize();
        if (composer) { composer.setPixelRatio ? composer.setPixelRatio(dpr * api.scale) : 0; composer.setSize(w, h); }
        OASIS.emit('resize', { w: w, h: h });
      }
    };
    api.setWallpaper(OASIS.settings.get('wallpaper'));
    OASIS.on('settings', function (s) {
      if (s.key === 'wallpaper' || s.key === 'skyMode' || s.key === '*') { api.setWallpaper(OASIS.settings.get('wallpaper')); skyTarget(); }
      if (s.key === 'skyClock') skyTarget();
      if (/^bloom/.test(s.key)) applyBloom();
      if (s.key === 'quality' || s.key === '*') { tier = OASIS.deviceTier(); dpr = ratio(); setupPost(); api.resize(); }
    });
    window.addEventListener('resize', api.resize);
    api.resize();

    // frame loop with adaptive resolution (keeps it smooth on weaker GPUs)
    var last = performance.now(), seen = 0, pace = 1 / 60, best = 0, climbed = false, elapsed = window.OASIS_ARRIVE ? OASIS_ARRIVE.t : 0;   // coming out of the opening: the same clouds, still drifting
    function adapt(real) {   // called before drawing: a change of size empties the canvas, so it must be filled again in the same frame
      // keep it smooth. The sky gives way first (in more turns, then a little smaller), the whole picture only after that. A quarter of a second of slow
      // frames is enough to act; going back up takes a few seconds of fast ones, and a step that did not hold is not tried again
      if (++seen < 40) return; if (real > 0.4) return; pace += (real - pace) * (real > 0.04 ? 0.15 : 0.06);
      if (pace > 0.0215 && seen > 55) { if (skyParts < 3) skyParts++; else if (skyK > 0.75) skyK = Math.max(0.75, skyK - 0.125); else if (api.scale > 0.65) api.scale = Math.max(0.65, api.scale - 0.12); else { seen = 41; return; } if (climbed && seen < 400) best++; climbed = false; seen = 30; pace = 1 / 60; api.resize(); }
      else if (pace < 0.0172 && seen > 420 + best * 600 && best < 4) { climbed = true; seen = 41; if (api.scale < 1) api.scale = Math.min(1, api.scale + 0.12); else if (skyK < 1) skyK = Math.min(1, skyK + 0.125); else if (skyParts > (light ? 2 : 1)) skyParts--; else return; api.resize(); }
    }
    function frame(now) {
      requestAnimationFrame(frame);
      if (api.paused || document.hidden) { last = now; return; }
      var real = (now - last) / 1000, dt = Math.min(0.05, real); last = now; elapsed += dt;
      wallMat.uniforms.uTime.value = OASIS.settings.get('reducedMotion') ? 0 : elapsed;
      // sky easing (about 2 s to glide from one time of day to another)
      var U2 = wallMat.uniforms, S = OASIS.settings, isSky = U2.uMode.value > 4.5;
      if (skyCur) {
        ['se', 'sp', 'me', 'mp'].forEach(function (k) { skyCur[k] = OASIS.util.damp(skyCur[k], skyGoal[k], 1.6, dt); });
        U2.uSun.value.set(skyCur.se, skyCur.sp); U2.uMoon.value.set(skyCur.me, skyCur.mp);
        U2.uFlags.value.set(S.get('skyClouds') ? 1 : 0, S.get('skyStars') ? 1 : 0, S.get('skyShooting') ? 1 : 0, S.get('skyIslands') ? 1 : 0);
        U2.uLife.value.lerp(life, 1 - Math.exp(-0.5 * dt));
        var dayNow = isSky ? OASIS.util.clamp((skyCur.se + 0.1) / 0.38, 0, 1) : 0;
        if (Math.abs(dayNow - skyDay) > 0.01) { skyDay = dayNow; applyBloom(); document.documentElement.classList.toggle('sky-bright', skyDay > 0.45); }
      }
      for (var i = 0; i < api.updaters.length; i++) api.updaters[i](dt, elapsed);
      if (bloom && bloom.enabled) { var bb = api.bloomBoost || 0; if (bb !== api._bb) { api._bb = bb; applyBloom(); bloom.strength += bb * 0.5; bloom.threshold = Math.max(0.5, bloom.threshold - bb * 0.08); bloom.radius = 0.6 + bb * 0.2; } }
      adapt(real); drawSky(wallMat.uniforms.uTime.value); if (composer) composer.render(); else renderer.render(scene, camera);
      if (OASIS._capture && OASIS._capture.length) { var url = renderer.domElement.toDataURL('image/png'); OASIS._capture.splice(0).forEach(function (cb) { cb(url); }); }
    }
    requestAnimationFrame(frame);
    // leaving for a world: hand the graphics memory over at once. If the browser brings this page back as it was, start it fresh
    window.addEventListener('pagehide', function () { api.paused = true; try { renderer.dispose(); renderer.forceContextLoss(); } catch (e) {} });
    window.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });
    return api;
  };
})(window.OASIS);
