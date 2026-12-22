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
    'vec3 livingSky(vec2 uv, vec2 p, float t){',
    '  float asp=uRes.x/uRes.y, e=uSun.x; gDay=smoothstep(-.1,.28,e); gGold=exp(-pow((e-.02)/.15,2.)); gNight=1.-smoothstep(-.22,.03,e);',
    '  vec2 sunPos=vec2(mix(.06,.94,uSun.y), HZ+e*.5), moonPos=vec2(mix(.08,.92,uMoon.y), HZ+uMoon.x*.46);',
    '  gSD=skyDir(sunPos,asp); gMD=skyDir(moonPos,asp); gMoon=smoothstep(-.05,.06,uMoon.x)*gNight; gSC=mix(vec3(1.,.42,.13), vec3(1.,.93,.82), smoothstep(0.,.4,e));',
    '  vec3 d=skyDir(uv,asp); float y=clamp((uv.y-HZ)/(1.-HZ),0.,1.); vec2 ds=(uv-sunPos)*vec2(asp,1.), dm=(uv-moonPos)*vec2(asp,1.); float dsun=length(ds), dmo=length(dm), sunUp=smoothstep(-.12,.02,e);',
    '  vec3 col;',
    '  if(uv.y>=HZ){ col=air(d);',
    '    if(gNight>.001){ float sv=smoothstep(0.,.12,y)*gNight*uFlags.y*(1.-uLife.z*.6);',
    '      vec2 q=vec2(p.x*.86+p.y*.5, p.y*.86-p.x*.5+.1); float band=exp(-pow(q.y*3.0+.35*sin(q.x*2.0),2.)); float neb=fbm(q*2.6+vec2(t*.003,0.)), fine=fbm(q*11.+2.), dust=fbm(q*vec2(5.,9.)+4.);',
    '      vec3 mw=mix(vec3(.20,.17,.42),vec3(.15,.32,.52),neb)*band*(.10+.55*neb*neb*2.); mw+=vec3(.92,.74,.72)*exp(-pow(q.y*7.+.8*sin(q.x*2.),2.))*pow(fine,2.)*.75; mw*=1.-band*smoothstep(.46,.68,dust)*.85; col+=mw*sv*.85;',
    '      for(int i=0;i<3;i++){ float fi=float(i), cs=mix(3.2,11.,fi*.5); vec2 g=uv*uRes/cs+fi*31.; vec2 id=floor(g), f=fract(g)-.5; float s=h21(id); vec2 o=(vec2(h21(id+3.),h21(id+8.))-.5)*.6; float on=step(mix(.955,.990,fi*.5)-band*.02,s); float r=length(f-o); float tw=.62+.38*sin(t*(1.+h21(id+1.)*3.)+s*90.); vec3 sc=mix(vec3(.66,.80,1.),vec3(1.,.80,.60),h21(id+5.)); float core=smoothstep(mix(.42,.20,fi*.5),0.,r); core+=fi>1.5?(smoothstep(.5,0.,abs(f.x-o.x)*16.+abs(f.y-o.y))+smoothstep(.5,0.,abs(f.y-o.y)*16.+abs(f.x-o.x)))*.4:0.; col+=sc*core*on*tw*sv*mix(.45,1.5,fi*.5); }',
    '      col+=aurora(d)*uLife.y*sv;',
    '      if(uFlags.z>.5){ for(int k=0;k<2;k++){ float fk=float(k), per=7.+fk*4., id=floor((t+fk*3.1)/per), ph=fract((t+fk*3.1)/per); vec2 a=vec2(h21(vec2(id,1.+fk))*.8+.1, .62+h21(vec2(id,5.+fk))*.33); vec2 dir=normalize(vec2(-.8+h21(vec2(id,9.))*.4,-.45)); float L=ph/.18; if(L<1.){ vec2 rel=(uv-a-dir*L*.35)*vec2(asp,1.); vec2 dd=normalize(dir*vec2(asp,1.)); float al=dot(rel,-dd), ac=length(rel+dd*al); col+=vec3(.85,.92,1.)*(step(0.,al)*smoothstep(.16,0.,al)*smoothstep(.0025,0.,ac)*2.2+exp(-length(rel)*260.)*2.5)*(1.-L)*sv; } } }',
    '    }',
    '    float MR=.036; if(gMoon>.001){ float disk=smoothstep(MR,MR-.002,dmo); vec2 mq=dm/MR; vec3 n3=vec3(mq,sqrt(max(0.,1.-dot(mq,mq)))); float mr=smoothstep(.42,.66,fbm(dm*52.+3.)), cr=fbm(dm*190.); vec2 mg=mq*4.5; vec2 mi=floor(mg), mf=fract(mg)-.5; float rr=length(mf-(vec2(h21(mi),h21(mi+4.))-.5)*.4)/(.16+h21(mi+7.)*.22); float cra=smoothstep(1.25,1.,rr)*smoothstep(.72,1.,rr)*.35-smoothstep(1.,.4,rr)*.16; float lit=smoothstep(-.12,.45,dot(n3,normalize(vec3(-.55,.25,.72)))+cra*.25); vec3 mc=vec3(.95,.93,.88)*(.86-mr*.34+(cr-.5)*.30+cra)*(.05+1.15*lit); col=mix(col,mc*1.15,disk*gMoon); }',
    '    col+=mix(gSC,vec3(1.),.6)*smoothstep(.040,.035,dsun)*2.6*sunUp*(1.-uLife.z*.6);',
    '    if(uFlags.x>.5){ vec4 k=clouds(d,h21(uv*uRes+fract(t)*61.)); col=col*(1.-k.a)+k.rgb; float ci=smoothstep(.50,.82,fbm(d.xz/(d.y+.10)*vec2(.55,1.5)+vec2(t*.004,0.)))*smoothstep(.05,.3,y)*(1.-k.a); col=mix(col, mix(mix(vec3(1.),vec3(1.,.50,.36),gGold),vec3(.05,.07,.12),gNight), ci*.32); }',
    '    if(uFlags.w>.5){ for(int i=0;i<3;i++){ float fi=float(i); float x=uv.x*asp*(2.2+fi*1.1)+11.+fi*23.; float r=fbm(vec2(x*1.4,fi)); float ih=HZ+(.075-.018*fi)*smoothstep(.42,.80,fbm(vec2(x*.55,3.+fi)))*(.45+.9*r)*smoothstep(0.,.16,abs(uv.x-.5)-.03*fi); if(uv.y<ih){ vec3 f=air(normalize(vec3(d.x,.02,d.z))); vec3 rk=f*mix(.18,.34,gDay)+vec3(.004,.006,.012); col=mix(f,rk,.88-fi*.22+.1*gNight); float w=step(.9925,h21(floor(vec2(uv.x*uRes.x/1.6,uv.y*uRes.y/1.6))+fi))*smoothstep(ih,HZ,uv.y)*gNight; col+=vec3(1.,.66,.32)*w*.8; } } }',
    '    col=mix(col, air(normalize(vec3(d.x,.012,d.z)))*1.04, exp(-y*46.)*.55);',
    '  } else {',
    // the sea: real perspective, wave normals, the sky looked up along each reflection
    '    vec3 r=normalize(vec3(d.x,min(d.y,-.0016),d.z)); float k=1./-r.y; vec2 w=r.xz*k; float dist=k; vec2 q=w*vec2(1.35,1.35)+vec2(0.,t*.10); float ep=.012+dist*.0035; int oc=dist>26.?4:7; float h=seaH(q,t,oc), amp=(.34+uLife.z*.30)*exp(-dist*.012); vec3 n=normalize(vec3((h-seaH(q+vec2(ep,0.),t,oc))*amp/ep*1., 1.6, (h-seaH(q+vec2(0.,ep),t,oc))*amp/ep));',
    '    float fr=.02+.98*pow(1.-max(dot(n,-r),0.),5.); vec3 rf=reflect(r,n); rf.y=abs(rf.y)+.01; rf=normalize(rf); vec3 sk=air(rf);',
    '    if(uFlags.x>.5){ float c2=smoothstep(.46-uLife.x*.10,.78,f31(vec3(rf.xz/(rf.y+.12)*.85+vec2(7.+t*.018,3.),1.))); sk=mix(sk, mix(mix(vec3(.95,.96,1.),vec3(1.,.48,.30),gGold),vec3(.03,.04,.07),gNight), c2*.45); }',
    '    vec3 deep=mix(vec3(.002,.007,.018), vec3(.006,.075,.135), gDay); deep=mix(deep, vec3(.035,.022,.050), gGold*.7); vec3 sss=mix(vec3(.01,.16,.17)*gDay, vec3(.26,.10,.07), gGold)*pow(h,2.)*exp(-dist*.05)*.55;',
    '    col=deep+sss; col=mix(col,sk,fr); col+=aurora(rf)*uLife.y*gNight*uFlags.y*fr*.8;',
    '    float sg=max(dot(rf,gSD),0.), mg2=max(dot(rf,gMD),0.); col+=gSC*(pow(sg,900.)*9.+pow(sg,90.)*.55)*sunUp*smoothstep(.95,-.05,e); col+=vec3(.72,.80,1.)*(pow(mg2,700.)*3.2+pow(mg2,60.)*.10)*gMoon;',
    '    float fo=smoothstep(.70,.95,h)*exp(-dist*.09)*(.25+uLife.z); col=mix(col, mix(vec3(.75,.82,.88),vec3(1.,.66,.52),gGold)*(.06+.94*max(gDay,gGold*.7)), clamp(fo,0.,.6));',
    '    col=mix(col, air(normalize(vec3(d.x,.014,d.z))), 1.-exp(-dist*.010));',
    '  }',
    '  if(uLife.z>.55){ float tk=t*.6, id=floor(tk); float fl=step(.90,h21(vec2(id,4.)))*exp(-fract(tk)*7.); col+=vec3(.5,.6,.85)*fl*(uLife.z-.4)*exp(-abs(uv.x-h21(vec2(id,8.)))*3.)*smoothstep(-.1,.4,uv.y-HZ)*.5; }',
    '  col=1.-exp(-col*1.35); col=pow(max(col,0.),vec3(.72)); return mix(vec3(dot(col,vec3(.3,.55,.15))),col,1.12);',
    '}'
  ].join('\n');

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
  OASIS.livingSky = { glsl: SKY_FN, now: skyNow, life: skyLife };

  OASIS.Stage = function (canvas) {
    var tier = OASIS.deviceTier();
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: tier !== 'low', alpha: false, powerPreference: 'high-performance' });
    var maxDpr = tier === 'high' ? 2 : tier === 'balanced' ? 1.5 : 1;
    var dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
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
    var wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), wallMat);
    wall.frustumCulled = false; wall.renderOrder = -10;
    scene.add(wall);

    var composer = null, bloom = null;
    function setupPost() {
      composer = null;
      if (OASIS.deviceTier() === 'low' || !THREE.EffectComposer || !THREE.UnrealBloomPass) return;
      // 4x MSAA render target (WebGL2): the post chain otherwise renders without anti-aliasing,
      // which is what made the Möbius edges look jagged and "degraded".
      var rt;
      if (renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget) {
        var sz = renderer.getDrawingBufferSize(new THREE.Vector2());
        rt = new THREE.WebGLMultisampleRenderTarget(sz.x, sz.y, { format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        rt.samples = OASIS.deviceTier() === 'high' ? 8 : 4;
      }
      composer = new THREE.EffectComposer(renderer, rt);
      composer.addPass(new THREE.RenderPass(scene, camera));
      bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.6, 0.72);
      composer.addPass(bloom);
      applyBloom();
    }
    function applyBloom() {
      if (!bloom) return;
      bloom.enabled = OASIS.settings.get('bloom') !== false;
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
      updaters: [], paused: false, scale: 1,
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
        wallMat.uniforms.uRes.value.set(w * dpr * api.scale, h * dpr * api.scale);
        if (composer) { composer.setPixelRatio ? composer.setPixelRatio(dpr * api.scale) : 0; composer.setSize(w, h); }
        OASIS.emit('resize', { w: w, h: h });
      }
    };
    api.setWallpaper(OASIS.settings.get('wallpaper'));
    OASIS.on('settings', function (s) {
      if (s.key === 'wallpaper' || s.key === 'skyMode' || s.key === '*') { api.setWallpaper(OASIS.settings.get('wallpaper')); skyTarget(); }
      if (s.key === 'skyClock') skyTarget();
      if (/^bloom/.test(s.key)) applyBloom();
      if (s.key === 'quality' || s.key === '*') { tier = OASIS.deviceTier(); maxDpr = tier === 'high' ? 2 : tier === 'balanced' ? 1.5 : 1; dpr = Math.min(window.devicePixelRatio || 1, maxDpr); setupPost(); api.resize(); }
    });
    window.addEventListener('resize', api.resize);
    api.resize();

    // frame loop with adaptive resolution (keeps it smooth on weaker GPUs)
    var last = performance.now(), slow = 0, fast = 0, elapsed = window.OASIS_ARRIVE ? OASIS_ARRIVE.t : 0;   // coming out of the opening: the same clouds, still drifting
    function frame(now) {
      requestAnimationFrame(frame);
      if (api.paused || document.hidden) { last = now; return; }
      var dt = Math.min(0.05, (now - last) / 1000); last = now; elapsed += dt;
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
      if (composer) composer.render(); else renderer.render(scene, camera);
      if (OASIS._capture && OASIS._capture.length) { var url = renderer.domElement.toDataURL('image/png'); OASIS._capture.splice(0).forEach(function (cb) { cb(url); }); }
      // adapt: >24 ms frames for ~1.5 s -> drop render scale; consistently <13 ms -> raise it back
      if (dt > 0.024) { slow++; fast = 0; } else if (dt < 0.013) { fast++; slow = 0; }
      if (slow > 90 && api.scale > 0.75) { api.scale = Math.max(0.75, api.scale - 0.1); slow = 0; api.resize(); }
      if (fast > 240 && api.scale < 1) { api.scale = Math.min(1, api.scale + 0.1); fast = 0; api.resize(); }
    }
    requestAnimationFrame(frame);
    // leaving for a world: hand the graphics memory over at once. If the browser brings this page back as it was, start it fresh
    window.addEventListener('pagehide', function () { api.paused = true; try { renderer.dispose(); renderer.forceContextLoss(); } catch (e) {} });
    window.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });
    return api;
  };
})(window.OASIS);
