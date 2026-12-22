/* Neon signage and holograms. One 2048² canvas atlas holds every sign design (all
   invented names), drawn as glowing tubes. Signs, screens and the hologram koi each
   render as a single merged mesh with animated shaders. */
namespace ND {
  const JP = ['ラーメン', 'ホテル', 'カラオケ', '居酒屋', '薬局', '電気街', '未来', '夢', '龍', '喫茶', '占い', '酒', '寿司', '電脳', '夜市', '銀河'];
  const EN = ['NOODLES', 'OPEN 24H', 'HOTEL', 'KARAOKE', 'CLINIC', 'ARCADE', 'SYNTH BAR', 'IMPLANTS', 'NOVA PHARM', 'MIRAI-DO', 'VOLTRA', 'HELIX', 'LUMEN', 'SOLACE', 'NEKO NOODLE', 'DREAMLINK', 'QUASAR', 'KITSUNE BAR', 'SYNAPSE', 'ROBOTA', 'OBSIDIAN', 'PAWN & PARTS', 'CAPSULE INN', 'BYTE CAFE', 'RIDE NOW', 'NO SIGNAL', 'TEA HOUSE', 'MEMORIES', 'DATA DEN', 'CHROME', 'LIVE MUSIC', 'TATTOO'];
  const CSS = ['#0de0ff', '#ff1fb8', '#9a3cff', '#ff7a12', '#ff3a6e', '#cfe6ff', '#38ffb0', '#ffd21f'];

  export interface SignDesign { u: number; v: number; w: number; h: number; color: THREE.Color; kind: 'v' | 'h' | 's'; }

  export class SignAtlas {
    readonly canvas: HTMLCanvasElement;
    readonly tex: THREE.CanvasTexture;
    vert: SignDesign[] = []; horiz: SignDesign[] = []; square: SignDesign[] = [];
    glyphRow = 1792 / 2048; // 32 glyphs of 64x64 at y 1792
    constructor() {
      const c = document.createElement('canvas'); c.width = 2048; c.height = 2048; this.canvas = c;
      const g = c.getContext('2d')!;
      g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 2048);
      const jp = '"Yu Gothic","Meiryo","MS Gothic","IPAGothic","Noto Sans CJK JP",sans-serif';
      const en = '"Bahnschrift","Segoe UI","DIN Alternate","Arial Narrow",sans-serif';
      const r = new Rng(9137);
      const tube = (text: string, x: number, y: number, size: number, col: string, font: string, vertical = false) => {
        g.save(); g.font = `600 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = col; g.strokeStyle = col; g.lineJoin = 'round';
        const draw = (t: string, px: number, py: number) => {
          g.shadowBlur = size * 0.45; g.lineWidth = Math.max(2, size * 0.09); g.strokeText(t, px, py);
          g.shadowBlur = size * 0.2; g.fillStyle = col; g.fillText(t, px, py);
          g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.85)'; g.globalAlpha = 0.65; g.fillText(t, px, py); g.globalAlpha = 1;
        };
        if (vertical) { const chars = Array.from(text); const step = size * 1.05; const y0 = y - ((chars.length - 1) * step) / 2; chars.forEach((ch, i) => draw(ch, x, y0 + i * step)); }
        else draw(text, x, y);
        g.restore();
      };
      const frame = (x: number, y: number, w: number, h: number, col: string, rad: number) => {
        g.save(); g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 14; g.lineWidth = 4;
        g.beginPath(); (g as any).roundRect ? (g as any).roundRect(x, y, w, h, rad) : g.rect(x, y, w, h); g.stroke(); g.restore();
      };
      const col = (i: number) => CSS[i % CSS.length];
      // 16 vertical banners 128x512
      for (let i = 0; i < 16; i++) {
        const x = i * 128, cc = col(r.int(0, 7)), t = JP[i % JP.length];
        g.fillStyle = '#05030a'; g.fillRect(x + 4, 4, 120, 504);
        frame(x + 10, 10, 108, 492, cc, 10);
        const n = Array.from(t).length, size = Math.min(92, 440 / n / 1.05);
        tube(t, x + 64, 256, size, cc, jp, true);
        this.vert.push({ u: x / 2048, v: 0, w: 128 / 2048, h: 512 / 2048, color: new THREE.Color(cc), kind: 'v' });
      }
      // 32 horizontal signs 512x128
      for (let i = 0; i < 32; i++) {
        const x = (i % 4) * 512, y = 512 + Math.floor(i / 4) * 128, cc = col(r.int(0, 7)), t = EN[i % EN.length];
        g.fillStyle = '#05030a'; g.fillRect(x + 4, y + 4, 504, 120);
        if (r.chance(0.6)) frame(x + 12, y + 12, 488, 104, cc, 18);
        g.font = `600 70px ${en}`; const tw = g.measureText(t).width; const size = Math.min(72, 70 * 430 / Math.max(tw, 1));
        tube(t, x + 256, y + 66, size, cc, en);
        if (r.chance(0.4)) tube(JP[r.int(0, JP.length - 1)], x + 470, y + 26, 22, col(r.int(0, 7)), jp);
        this.horiz.push({ u: x / 2048, v: y / 2048, w: 512 / 2048, h: 128 / 2048, color: new THREE.Color(cc), kind: 'h' });
      }
      // 8 square logos 256x256
      for (let i = 0; i < 8; i++) {
        const x = i * 256, y = 1536, cc = col(i), c2 = col(i + 3);
        g.fillStyle = '#05030a'; g.fillRect(x + 4, y + 4, 248, 248);
        g.save(); g.strokeStyle = cc; g.shadowColor = cc; g.shadowBlur = 20; g.lineWidth = 7;
        const cx = x + 128, cy = y + 128;
        if (i % 4 === 0) { g.beginPath(); g.arc(cx, cy, 92, 0, TAU); g.stroke(); g.beginPath(); g.arc(cx, cy, 58, 0.6, TAU - 0.6); g.stroke(); }
        else if (i % 4 === 1) { g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * 95, cy + Math.sin(a) * 95); } g.closePath(); g.stroke(); }
        else if (i % 4 === 2) { g.beginPath(); g.moveTo(cx, cy - 98); g.lineTo(cx + 90, cy + 70); g.lineTo(cx - 90, cy + 70); g.closePath(); g.stroke(); }
        else { g.strokeRect(cx - 88, cy - 88, 176, 176); g.beginPath(); g.moveTo(cx - 88, cy); g.lineTo(cx + 88, cy); g.stroke(); }
        g.restore();
        tube(JP[(i * 3) % JP.length].slice(0, 2), cx, cy + 4, 70, c2, jp);
        this.square.push({ u: x / 2048, v: y / 2048, w: 256 / 2048, h: 256 / 2048, color: new THREE.Color(cc), kind: 's' });
      }
      // glyph strip for katakana-rain screens: 32 glyphs 64x64
      const glyphs = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミ';
      for (let i = 0; i < 32; i++) {
        g.save(); g.font = `600 52px ${jp}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
        g.fillText(glyphs[i], i * 64 + 32, 1792 + 34); g.restore();
      }
      // big brand lines for screens (1024x128 each) at y 1856..2048 (1 row = 2 brands)
      const brands = ['VOLTRA  ·  RIDE THE CURRENT', 'NOVA PHARM  ·  FEEL NEW', 'DREAMLINK  ·  SLEEP DEEPER', 'HELIX  ·  UPGRADE YOU'];
      for (let i = 0; i < 4; i++) {
        const x = (i % 2) * 1024, y = 1856 + Math.floor(i / 2) * 96;
        g.save(); g.font = `700 60px ${en}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
        g.shadowColor = '#fff'; g.shadowBlur = 10; g.fillText(brands[i], x + 512, y + 50); g.restore();
      }
      this.tex = new THREE.CanvasTexture(c);
      this.tex.flipY = false; this.tex.anisotropy = 4; // canvas rows map straight to v (v = canvasY / 2048)
      this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.generateMipmaps = true;
    }
    dispose(): void { this.tex.dispose(); }
  }

  export function signMaterial(atlas: SignAtlas): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { ...G, uAtlas: { value: atlas.tex } } as any,
      vertexShader: `
attribute vec4 aRect; attribute vec4 aP;
varying vec2 vUv; varying vec4 vRect; varying vec4 vP; varying vec3 vWP;
void main(){ vUv = uv; vRect = aRect; vP = aP; vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: GLSL_UNIFORMS + GLSL_NOISE + GLSL_LIGHT + `
uniform sampler2D uAtlas;
varying vec2 vUv; varying vec4 vRect; varying vec4 vP; varying vec3 vWP;
void main(){
  float ph = vP.x, mode = vP.y, inten = vP.w;
  vec2 uv = vUv;
  if (mode > 3.5 && mode < 4.5) uv.x = fract(uv.x + uTime*.08 + ph); // marquee
  vec3 t = texture2D(uAtlas, vRect.xy + uv*vRect.zw).rgb;
  t = pow(t, vec3(2.2));
  float k = 1.;
  if (mode > .5 && mode < 1.5) k = step(.06, fract(uTime*.29 + ph)) * (.4 + .6*step(.04, hash11(floor(uTime*17.) + ph*91.)));
  else if (mode > 1.5 && mode < 2.5) k = .6 + .4*sin(uTime*2.2 + ph*6.28);
  else if (mode > 2.5 && mode < 3.5) { float s = step(.5, fract(uTime*.5 + ph)); k = mix(1., .25, s*step(.5, uv.y)); }
  vec3 col = t * inten * 4.2 * uNeon * k * mix(1., .35, uDay) + vec3(.012,.01,.018);
  gl_FragColor = vec4(applyFog(col, vWP, cameraPosition), 1.);
}`
    });
  }

  /** animated billboard programmes (all procedural) */
  export function screenMaterial(atlas: SignAtlas): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { ...G, uAtlas: { value: atlas.tex } } as any,
      vertexShader: `
attribute vec4 aP; attribute vec2 aSize;
varying vec2 vUv; varying vec4 vP; varying vec3 vWP; varying vec2 vSize;
void main(){ vUv = uv; vP = aP; vSize = aSize; vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: GLSL_UNIFORMS + GLSL_NOISE + GLSL_LIGHT + GLSL_PAL + `
uniform sampler2D uAtlas;
varying vec2 vUv; varying vec4 vP; varying vec3 vWP; varying vec2 vSize;
vec3 tex(vec2 uv){ return pow(texture2D(uAtlas, uv).rgb, vec3(2.2)); }
void main(){
  float prog = vP.x, seed = vP.y; vec3 c1 = neonPal(vP.z), c2 = neonPal(vP.w);
  vec2 uv = vUv; float t = uTime + seed*10.;
  // occasional glitch tear
  float gl = step(.985, hash11(floor(t*6.) + seed)) ;
  uv.x += gl * (hash11(floor(uv.y*20.) + floor(t*30.)) - .5) * .08;
  float asp = vSize.x / max(vSize.y, .001);
  vec2 p = (uv - .5) * vec2(asp, 1.);
  vec3 col = vec3(0.);
  float cycle = floor(mod(t/9., 4.));
  float pr = mod(prog + cycle, 4.);
  if (pr < .5) {
    // liquid gradient + brand line
    float n = fbm(p*2.2 + vec2(t*.15, -t*.1));
    col = mix(c1, c2, smoothstep(.3,.7,n)) * (.35 + .65*n);
    float bi = floor(mod(seed*7., 4.));
    vec2 bu = vec2((bi < 1.5 ? mod(bi,2.) : mod(bi,2.))*.5, (1856. + floor(bi/2.)*96.)/2048.);
    vec2 tuv = vec2(clamp((uv.x - .05)/.9, 0., 1.), clamp((uv.y - .38)/.24, 0., 1.));
    col += tex(bu + vec2(tuv.x*.5, (1. - tuv.y)*(96./2048.))) * 1.6 * step(.38, uv.y) * step(uv.y, .62);
  } else if (pr < 1.5) {
    // rotating rings
    float r = length(p), a = atan(p.y, p.x);
    float rings = smoothstep(.04, .0, abs(fract(r*5. - t*.4) - .5) - .18) * step(.5, fract(a*3./6.283 + t*.2 + floor(r*5.)*.37));
    col = mix(c1, c2, r) * rings * 1.5 + c1 * exp(-r*6.) * (1. + .5*sin(t*4.));
  } else if (pr < 2.5) {
    // katakana rain
    vec2 g = vec2(uv.x * vSize.x / 1.6, uv.y * vSize.y / 1.6);
    vec2 id = floor(g); vec2 f = fract(g);
    float sp = .6 + hash11(id.x + seed)*1.4;
    float head = fract(-t*sp*.08 + hash11(id.x*3.1));
    float yy = fract(uv.y);
    float trail = smoothstep(.35, 0., fract(yy - head)) ;
    float gi = floor(hash21(id + floor(t*sp*2.))*32.);
    vec3 gly = tex(vec2((gi + f.x)/32., (1792. + (1. - f.y)*64.)/2048.));
    col = c1 * gly.r * (trail*1.6 + .08) + vec3(.8,1.,.9)*gly.r*smoothstep(.03,.0, abs(fract(yy-head)-.01));
  } else {
    // pulse logo + equaliser bars
    float beat = pow(.5 + .5*sin(t*3.2), 6.);
    float r = length(p);
    col = c2 * smoothstep(.36 + beat*.05, .33 + beat*.05, r) * smoothstep(.27, .3, r) * 2.;
    float bx = floor(uv.x*24.); float bh = .15 + .5*vnoise(vec2(bx*.7, t*2.));
    col += c1 * step(uv.y, bh) * step(.15, fract(uv.x*24.)) * step(uv.y, .45) * (.4 + uv.y);
  }
  // scanlines, edge frame, flicker
  col *= .82 + .18*sin(vUv.y*vSize.y*18.);
  float edge = min(min(vUv.x, 1. - vUv.x)*asp, min(vUv.y, 1. - vUv.y));
  col += c1 * smoothstep(.035, .0, edge) * 1.5;
  col *= (.92 + .08*sin(t*50.)) * (1. - gl*.4);
  col = col * 2.6 * uNeon * mix(1., .45, uDay) + vec3(.01,.012,.02);
  gl_FragColor = vec4(applyFog(col, vWP, cameraPosition), 1.);
}`
    });
  }

  function holoMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { ...G, uTint: { value: new THREE.Color(1, 0.45, 0.15) }, uTint2: { value: new THREE.Color(0.1, 0.9, 1) }, uSwim: { value: 0 } } as any,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `
uniform float uTime, uSwim; varying vec3 vN; varying vec3 vWP; varying vec2 vUv;
void main(){
  vec3 p = position; vUv = uv;
  float s = p.z; // body runs along +z, head at +z
  p.x += sin(s*.16 - uTime*2.4 + uSwim) * (1. - smoothstep(-14., 15., s)) * 3.2;
  vec4 wp = modelMatrix*vec4(p,1.); vWP = wp.xyz; vN = normalize(mat3(modelMatrix)*normal);
  gl_Position = projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: GLSL_UNIFORMS + GLSL_NOISE + `
uniform vec3 uTint, uTint2; varying vec3 vN; varying vec3 vWP; varying vec2 vUv;
void main(){
  vec3 V = normalize(cameraPosition - vWP);
  float f = 1. - abs(dot(normalize(vN), V));
  float rim = pow(f, 2.2);
  float scan = .65 + .35*sin(vWP.y*3. - uTime*6.);
  vec2 sc = vec2(vUv.x*24., vUv.y*60.); vec2 cid = floor(sc + vec2(0., mod(floor(sc.x),2.)*.5));
  float scales = smoothstep(.45, .3, length(fract(sc + vec2(0., mod(floor(sc.x),2.)*.5)) - .5));
  vec3 c = mix(uTint, uTint2, smoothstep(.3, .9, vnoise(vUv*vec2(4.,9.) + uTime*.2)));
  float a = (rim*1.6 + .12 + scales*.12) * scan * (.85 + .15*sin(uTime*23.));
  gl_FragColor = vec4(c * a * 1.4 * uNeon * (1. - uDay*.6), 1.);
}`
    });
  }

  /** a koi built as a lofted tube with fins, head toward +z, ~30 m long */
  function koiGeometry(): THREE.BufferGeometry {
    const gb = new GeoBuilder();
    const N = 28, M = 14, len = 30;
    const prof = (t: number) => { // t 0 tail .. 1 head
      const w = Math.sin(Math.pow(t, 0.75) * Math.PI) * 3.2 + 0.2;
      return w * (t > 0.92 ? 1 - (t - 0.92) * 6 : 1);
    };
    const pts: THREE.Vector3[][] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, z = -len / 2 + t * len, r = prof(t);
      const ring: THREE.Vector3[] = [];
      for (let j = 0; j <= M; j++) { const a = (j / M) * TAU; ring.push(new THREE.Vector3(Math.cos(a) * r * 0.75, Math.sin(a) * r, z)); }
      pts.push(ring);
    }
    const n = new THREE.Vector3();
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = pts[i][j], b = pts[i + 1][j], c = pts[i + 1][j + 1], d = pts[i][j + 1];
      n.set(a.x + c.x, a.y + c.y, 0).normalize();
      gb.quad(a, b, c, d, n, [[j / M, i / N], [j / M, (i + 1) / N], [(j + 1) / M, (i + 1) / N], [(j + 1) / M, i / N]]);
    }
    // tail fin + pectorals + dorsal
    const fin = (pa: number[], pb: number[], pc: number[]) => {
      const A = new THREE.Vector3(...pa), B = new THREE.Vector3(...pb), C = new THREE.Vector3(...pc);
      const nn = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A)).normalize();
      gb.tri(A, B, C, nn, [0, 0], [1, 0], [0.5, 1]);
    };
    fin([0, 0, -len / 2 + 0.5], [0, 5, -len / 2 - 6], [0, 0.5, -len / 2 - 3]);
    fin([0, 0, -len / 2 + 0.5], [0, -5, -len / 2 - 6], [0, -0.5, -len / 2 - 3]);
    fin([1.8, -1, 6], [7, -2.5, 2], [2, -1, 2]); fin([-1.8, -1, 6], [-7, -2.5, 2], [-2, -1, 2]);
    fin([0, 3, 6], [0, 5.5, -2], [0, 3, -6]);
    return gb.build();
  }

  export class CitySigns {
    readonly group = new THREE.Group();
    koi: { mesh: THREE.Mesh; r: number; y: number; sp: number; ph: number; cx: number; cz: number }[] = [];
    ring: THREE.Mesh | null = null;
    splats: Splat[] = [];
    beacons: { x: number; y: number; z: number }[] = [];
    private disposables: { dispose(): void }[] = [];
    constructor(private L: Layout, private B: CityBuildings, private atlas: SignAtlas, private mats: { sign: THREE.Material; screen: THREE.Material; prop: THREE.Material }) {}

    generate(): void {
      const r = new Rng(this.L.p.seed ^ 0xa11ce), A = this.atlas;
      const sg = new GeoBuilder().attr('aRect', 4).attr('aP', 4);
      const sc = new GeoBuilder().attr('aP', 4).attr('aSize', 2);
      const frames = new GeoBuilder();
      const c = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), nn = new THREE.Vector3();
      const addSign = (d: SignDesign, cx: number, cy: number, cz: number, rx: number, rz: number, hw: number, hh: number, nx: number, nz: number, mode: number, twoSided: boolean) => {
        sg.set('aRect', d.u, d.v + d.h, d.w, -d.h).set('aP', r.next(), mode, 0, r.range(0.7, 1.15));
        c.set(cx, cy, cz); rt.set(nz * hw, 0, -nx * hw); // reader's right = up x normal up.set(0, hh, 0); nn.set(nx, 0, nz);
        sg.panel(c, rt, up, nn);
        if (twoSided) { c.set(cx - nx * 0.12, cy, cz - nz * 0.12); rt.negate(); nn.negate(); sg.panel(c, rt, up, nn); }
        this.splats.push({ x: cx + nx * 3, z: cz + nz * 3, r: 4 + hw * 1.4 + (cy < 9 ? 3 : 0), c: d.color, k: clamp(0.55 * (hw * hh) / 4, 0.25, 0.9) * (cy < 14 ? 1 : 0.45) });
      };
      for (const s of this.B.slots) {
        const len = Math.hypot(s.bx - s.ax, s.bz - s.az); const tx = (s.bx - s.ax) / len, tz = (s.bz - s.az) / len;
        const dens = s.district === District.Market ? 1 : s.district === District.Residential ? 0.6 : s.district === District.Core ? 0.35 : 0.3;
        if (s.big) {
          if (!r.chance(s.district === District.Core ? 0.75 : 0.45)) continue;
          const w = Math.min(len * 0.8, r.range(14, 34)), h = clamp(w * r.range(0.45, 1.4), 8, s.y1 - s.y0);
          const t = r.range(w / 2 + 1, len - w / 2 - 1); if (t < w / 2) continue;
          const cx = s.ax + tx * t + s.nx * 0.5, cz = s.az + tz * t + s.nz * 0.5, cy = r.range(s.y0 + h / 2, s.y1 - h / 2);
          sc.set('aP', r.int(0, 3), r.range(0, 9), r.next(), r.next()).set('aSize', w, h);
          sc.panel(new THREE.Vector3(cx, cy, cz), new THREE.Vector3(s.nz * w / 2, 0, -s.nx * w / 2), new THREE.Vector3(0, h / 2, 0), new THREE.Vector3(s.nx, 0, s.nz));
          frames.obox(cx - s.nx * 0.25, cy, cz - s.nz * 0.25, (w / 2 + 0.4), h / 2 + 0.4, 0.2, Math.atan2(tx, tz) - Math.PI / 2);
          this.splats.push({ x: cx + s.nx * 10, z: cz + s.nz * 10, r: 14 + w * 0.4, c: neonColor(r.next()), k: 0.35 });
          continue;
        }
        let t = r.range(2, 6);
        while (t < len - 2) {
          if (!r.chance(dens)) { t += r.range(5, 10); continue; }
          const k = r.next();
          if (k < 0.4 && s.y1 - s.y0 > 8) {
            // projecting vertical banner over the sidewalk
            const d = r.pick(A.vert), hh = r.range(2.6, 4.2), hw = hh / 4;
            const cy = s.y0 + hh + r.range(0, Math.max(0, s.y1 - s.y0 - hh * 2 - 1));
            const cx = s.ax + tx * t + s.nx * (hw * 2 * 0 + 1.3), cz = s.az + tz * t + s.nz * 1.3;
            // panel faces along the wall tangent, right vector = wall normal
            addSign(d, cx, cy, cz, s.nx, s.nz, hw, hh, tx, tz, r.chance(0.18) ? 1 : r.chance(0.2) ? 2 : 0, true);
            frames.obox(s.ax + tx * t + s.nx * 0.35, cy + hh * 0.7, s.az + tz * t + s.nz * 0.35, 0.08, 0.08, 0.5, Math.atan2(s.nx, s.nz));
            frames.obox(s.ax + tx * t + s.nx * 0.35, cy - hh * 0.7, s.az + tz * t + s.nz * 0.35, 0.08, 0.08, 0.5, Math.atan2(s.nx, s.nz));
            t += r.range(5, 9);
          } else if (k < 0.82) {
            const d = r.pick(A.horiz), hw = r.range(2.4, 4.6), hh = hw / 4;
            if (t + hw * 2 > len - 1) { t += 3; continue; }
            const cy = s.y0 + 0.4 + hh + (r.chance(0.5) ? 0 : r.range(0, Math.max(0, s.y1 - s.y0 - hh * 2 - 1)));
            const cx = s.ax + tx * (t + hw) + s.nx * 0.18, cz = s.az + tz * (t + hw) + s.nz * 0.18;
            addSign(d, cx, cy, cz, tx, tz, hw, hh, s.nx, s.nz, r.chance(0.15) ? 4 : r.chance(0.12) ? 1 : 0, false);
            t += hw * 2 + r.range(2, 6);
          } else {
            const d = r.pick(A.square), hw = r.range(1.2, 2.2);
            if (t + hw * 2 > len - 1) { t += 3; continue; }
            const cy = s.y0 + hw + r.range(1, Math.max(1.5, s.y1 - s.y0 - hw * 2));
            addSign(d, s.ax + tx * (t + hw) + s.nx * 0.18, cy, s.az + tz * (t + hw) + s.nz * 0.18, tx, tz, hw, hw, s.nx, s.nz, r.chance(0.3) ? 2 : 0, false);
            t += hw * 2 + r.range(3, 8);
          }
        }
      }
      // rooftop billboards on low/mid rises facing a street
      for (const b of this.B.buildings) {
        if (b.h > 70 || b.h < 14 || !r.chance(0.22)) continue;
        const s = this.B.slots.find((q) => q.b === b && !q.big && q.y0 > 4); if (!s) continue;
        const len = Math.hypot(s.bx - s.ax, s.bz - s.az); if (len < 12) continue;
        const tx = (s.bx - s.ax) / len, tz = (s.bz - s.az) / len, w = Math.min(len * 0.75, 18), h = w * 0.42;
        const cx = (s.ax + s.bx) / 2 - s.nx * 1.5, cz = (s.az + s.bz) / 2 - s.nz * 1.5, cy = b.h + 2.5 + h / 2;
        sc.set('aP', r.int(0, 3), r.range(0, 9), r.next(), r.next()).set('aSize', w, h);
        sc.panel(new THREE.Vector3(cx, cy, cz), new THREE.Vector3(s.nz * w / 2, 0, -s.nx * w / 2), new THREE.Vector3(0, h / 2, 0), new THREE.Vector3(s.nx, 0, s.nz));
        frames.obox(cx - s.nx * 0.3, cy, cz - s.nz * 0.3, w / 2 + 0.3, h / 2 + 0.3, 0.2, Math.atan2(tx, tz) - Math.PI / 2);
        for (const f of [-0.35, 0.35]) frames.box(cx + tx * w * f - 0.2, b.h + 1.1, cz + tz * w * f - 0.2, cx + tx * w * f + 0.2, cy - h / 2, cz + tz * w * f + 0.2);
        if (this.beacons.length < 6 && r.chance(0.5)) this.beacons.push({ x: cx, y: b.h + 1.2, z: cz });
      }
      const add = (gb: GeoBuilder, mat: THREE.Material, name: string, layer = 0) => { if (!gb.count) return; const g = gb.build(); const m = new THREE.Mesh(g, mat); m.name = name; if (layer) m.layers.set(layer); this.group.add(m); this.disposables.push(g); };
      add(sg, this.mats.sign, 'signs'); add(sc, this.mats.screen, 'screens'); add(frames, this.mats.prop, 'sign-frames');
      this.holograms(r);
    }

    private holograms(r: Rng): void {
      const P = this.L.blocks.find((b) => b.kind === 'plaza'); if (!P) return;
      const arc = this.B.buildings.find((b) => b.seed === 77.7); if (!arc) return;
      const kg = koiGeometry(); this.disposables.push(kg);
      const tints: [THREE.Color, THREE.Color][] = [[new THREE.Color(1, 0.45, 0.12), new THREE.Color(1, 0.95, 0.9)], [new THREE.Color(0.1, 0.85, 1), new THREE.Color(0.6, 0.3, 1)], [new THREE.Color(1, 0.15, 0.6), new THREE.Color(1, 0.6, 0.2)]];
      for (let i = 0; i < 3; i++) {
        const m = holoMaterial(); (m.uniforms.uTint.value as THREE.Color).copy(tints[i][0]); (m.uniforms.uTint2.value as THREE.Color).copy(tints[i][1]); m.uniforms.uSwim.value = i * 2.1;
        const mesh = new THREE.Mesh(kg, m); mesh.frustumCulled = false; mesh.layers.set(LAYER_NOREFLECT);
        const sc = 1 - i * 0.18; mesh.scale.setScalar(sc);
        this.group.add(mesh); this.disposables.push(m);
        this.koi.push({ mesh, r: 34 + i * 13, y: 70 + i * 34, sp: (0.11 - i * 0.02) * (i % 2 ? -1 : 1), ph: i * 2.1, cx: arc.cx, cz: arc.cz });
      }
      // revolving holo ring of brand lines around the Arcology
      const rg = new THREE.CylinderGeometry(30, 30, 9, 64, 1, true);
      const rm = new THREE.ShaderMaterial({
        uniforms: { ...G, uAtlas: { value: this.atlas.tex } } as any, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; varying vec3 vWP; void main(){ vUv = uv; vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: GLSL_UNIFORMS + `uniform sampler2D uAtlas; varying vec2 vUv; varying vec3 vWP;
void main(){ float u = fract(vUv.x*2. + uTime*.02); float bi = floor(u*2.); float lu = fract(u*2.);
  vec3 t = texture2D(uAtlas, vec2(bi*.5 + lu*.5, (1856. + (1.-vUv.y)*96.)/2048.)).rgb;
  float scan = .7 + .3*sin(vWP.y*8. - uTime*5.);
  vec3 c = mix(vec3(.1,.85,1.), vec3(1.,.2,.7), .5 + .5*sin(vUv.x*6.283*2. + uTime*.5));
  gl_FragColor = vec4(c * (t.r*1.8 + .04) * scan * uNeon * (1. - uDay*.6), 1.); }`
      });
      this.ring = new THREE.Mesh(rg, rm); this.ring.position.set(arc.cx, 150, arc.cz); this.ring.layers.set(LAYER_NOREFLECT);
      this.group.add(this.ring); this.disposables.push(rg, rm);
      void r;
    }

    update(t: number): void {
      for (const k of this.koi) {
        const a = t * k.sp + k.ph;
        k.mesh.position.set(k.cx + Math.cos(a) * k.r, k.y + Math.sin(t * 0.4 + k.ph) * 6, k.cz + Math.sin(a) * k.r);
        // heading along the circle (tangent)
        const dir = k.sp > 0 ? 1 : -1;
        k.mesh.rotation.set(Math.sin(t * 0.4 + k.ph) * 0.12, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), 0);
        (k.mesh.material as THREE.ShaderMaterial).uniforms.uSwim.value = k.ph;
      }
      if (this.ring) this.ring.rotation.y = t * 0.08;
    }
    dispose(): void { this.disposables.forEach((d) => d.dispose()); this.disposables.length = 0; this.group.clear(); }
  }
}
