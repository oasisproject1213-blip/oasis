/* The game: owns the renderer, the current city and its simulations, the player on
   foot and the car, and runs one frame loop for all of it. Boots on window load. */
namespace ND {
  export type GameMode = 'walk' | 'drive' | 'spectate';
  export interface Settings { quality: Quality; sens: number; fov: number; vol: number; invert: boolean; refl: boolean; music: boolean; fps: boolean; }
  export interface Params {
    seed: string; density: number; heightVar: number; neon: number; rain: number; fog: number; traffic: number; peds: number; day: boolean;
    fly: boolean; traf: boolean; pedsOn: boolean; rainOn: boolean; amb: boolean; paint: number; accent: number;
  }
  export const PAINTS = ['#15171f', '#e9ebf1', '#a8102f', '#0b5cff', '#ff6a00', '#14c79a', '#5a2cff', '#b8932a'];
  export const ACCENTS = ['#1fe0ff', '#ff2fb8', '#38ffb0', '#ffb020', '#9a5bff', '#f4f7ff'];
  export const CAR_NAME = 'VEYRA R';
  const STORE = 'neon-district.v1';
  const SYL = ['KA', 'RO', 'MI', 'NE', 'ZU', 'TA', 'LU', 'VO', 'SHI', 'EN', 'DA', 'KO', 'RI', 'SA', 'YU'];
  export function randomSeed(): string { const p = () => SYL[Math.floor(Math.random() * SYL.length)]; return p() + p() + p() + '-' + String(Math.floor(Math.random() * 9000) + 1000); }

  const NIGHT = { fog: new THREE.Color(0.035, 0.042, 0.072), hor: new THREE.Color(0.2, 0.105, 0.15), top: new THREE.Color(0.008, 0.011, 0.028) };
  const DAY = { fog: new THREE.Color(0.6, 0.66, 0.76), hor: new THREE.Color(0.7, 0.74, 0.82), top: new THREE.Color(0.26, 0.42, 0.7) };

  interface LightCand { x: number; y: number; z: number; c: THREE.Color; k: number; }
  export class Game {
    readonly canvas = document.getElementById('view') as HTMLCanvasElement;
    readonly renderer: Renderer;
    readonly scene = new THREE.Scene();
    readonly rig: CameraRig;
    readonly input: Input;
    readonly hud = new Hud();
    readonly sound = new Sound();
    ui!: Panels;
    readonly atlas = new SignAtlas();
    readonly mats: CityMats;
    private npcMat = npcMaterial();
    private npcGeos = [0, 1, 2, 3].map((k) => npcGeometry(k));
    readonly sky = new Sky();
    readonly rain = new Rain(16000);
    readonly smoke = new Particles(2400, false, true);
    readonly glow = new Particles(1600, true, false);
    readonly vehicle: Vehicle;
    readonly walker = new Walker();
    readonly avatar = new Avatar();
    city!: City; signals!: Signals; traffic!: Traffic; flyers!: Flyers; peds!: Peds;
    mode: GameMode = 'walk'; private specFrom: 'walk' | 'drive' = 'walk';
    footCam: 'fp' | 'tp' = 'fp'; carCam = 1;
    playing = false; busy = false;
    settings: Settings = { quality: 'high', sens: 1, fov: 72, vol: 0.8, invert: false, refl: true, music: true, fps: true };
    params: Params = { seed: 'KAGERO-2077', density: 0.75, heightVar: 0.6, neon: 1, rain: 0.75, fog: 0.5, traffic: 0.6, peds: 0.6, day: false, fly: true, traf: true, pedsOn: true, rainOn: true, amb: true, paint: 0, accent: 0 };
    t = 0; private baseFog = 0.0035;
    private last = 0;
    private hemi = new THREE.HemisphereLight(0x3a3f7a, 0x1a0c18, 0.7);
    private moon = new THREE.DirectionalLight(0x8fa4ff, 0.35);
    private pool: THREE.PointLight[] = [];
    private poolT = 0;
    private cands: LightCand[] = [];
    private env: THREE.Texture | null = null; private envDay = -1; private envT = 0;
    private obstacles: Obstacle[] = [{ x: 0, y: 0, z: 0, vx: 0, vz: 0, r: 2.3 }, { x: 0, y: 0, z: 0, vx: 0, vz: 0, r: 0.7 }];
    private near: { x: number; z: number; yaw: number }[] = [];
    private camPrev = new THREE.Vector3(); private camVel = new THREE.Vector3();
    private avYaw = 0; private ventT = 0; private wiper = 0;
    private focus: Interactable | null = null;
    private v = new THREE.Vector3();
    private hitCool = 0;

    constructor() {
      this.renderer = new Renderer(this.canvas);
      this.rig = new CameraRig(innerWidth / innerHeight);
      this.input = new Input(this.canvas);
      this.loadStore();
      const prop = new THREE.MeshStandardMaterial({ color: 0x262a35, roughness: 0.45, metalness: 0.65 });
      const carM = new THREE.MeshStandardMaterial({ color: 0x9aa3b5, roughness: 0.3, metalness: 0.8 });
      this.mats = { facade: facadeMaterial(), neon: neonMaterial(), blink: blinkMaterial(), prop, car: carM, sign: signMaterial(this.atlas), screen: screenMaterial(this.atlas), beam: beamMaterial() };
      this.vehicle = new Vehicle(null, this.smoke, this.glow);
      const S = this.scene;
      S.fog = new THREE.FogExp2(NIGHT.fog.getHex(), G.uFog.value);
      S.add(this.sky.mesh, this.sky.beams, this.rain.mesh, this.rain.splash, this.smoke.points, this.glow.points, this.vehicle.model.root, this.avatar.root, this.hemi, this.moon);
      this.vehicle.trails.forEach((tr) => S.add(tr.mesh));
      for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffffff, 0, 30, 2); S.add(l); this.pool.push(l); }
      this.moon.position.copy(G.uMoonDir.value).multiplyScalar(400);
      this.renderer.attach(S, this.rig.cam);
      this.renderer.setQuality(this.settings.quality);
      this.onResize(); addEventListener('resize', () => this.onResize());
      this.applyLook();
      this.vehicle.model.setColor(new THREE.Color(PAINTS[this.params.paint]));
      this.vehicle.model.setAccent(new THREE.Color(ACCENTS[this.params.accent]));
      this.walker.onStep = (sp) => { if (this.mode === 'walk' && this.playing) this.sound.step(G.uWet.value, sp > 5.5); };
      this.input.onLockChange = (locked) => this.ui.lockChanged(locked);
      this.ui = new Panels(this);
    }

    /* ---------- persistence ---------- */
    private loadStore(): void {
      try {
        const raw = localStorage.getItem(STORE); if (!raw) return;
        const d = JSON.parse(raw);
        if (d.settings) Object.assign(this.settings, d.settings);
        if (d.params) Object.assign(this.params, d.params);
      } catch (_) { /* storage blocked: defaults */ }
    }
    save(): void { try { localStorage.setItem(STORE, JSON.stringify({ settings: this.settings, params: this.params })); } catch (_) { /* ignore */ } }

    /** push dashboard values into the shared uniforms and systems */
    applyLook(): void {
      const p = this.params;
      G.uNeon.value = p.neon;
      G.uRain.value = p.rainOn ? p.rain : 0;
      this.baseFog = 0.001 + p.fog * 0.005;
      this.rain.setCount(p.rain);
      this.sound.ambientOn = p.amb; this.sound.musicOn = this.settings.music; this.sound.setVolume(this.settings.vol);
      this.renderer.reflections = this.settings.refl;
      this.rig.baseFov = this.settings.fov;
      this.hud.showFps = this.settings.fps;
      if (this.traffic) this.traffic.enabled = p.traf;
      if (this.flyers) this.flyers.enabled = p.fly;
      if (this.peds) this.peds.enabled = p.pedsOn;
    }

    private onResize(): void {
      const w = innerWidth, h = innerHeight;
      this.renderer.resize(w, h);
      this.rig.cam.aspect = w / h; this.rig.cam.updateProjectionMatrix();
      const sc = h * 0.9;
      for (const ps of [this.smoke, this.glow]) ((ps.points.material as THREE.ShaderMaterial).uniforms.uScale.value = sc);
    }

    /* ---------- city generation ---------- */
    async generate(seed: string): Promise<void> {
      if (this.busy) return;
      this.busy = true;
      const wasPlaying = this.playing;
      this.ui.loading(true, 0.02, 'Clearing the streets');
      await wait(30);
      // dispose the previous city and everything that lives on it
      if (this.city) {
        for (const o of [this.city.group, this.traffic.group, this.flyers.group, this.peds.group]) this.scene.remove(o);
        this.city.dispose(); this.traffic.dispose(); this.flyers.dispose(); this.peds.dispose();
        this.smoke.clear(); this.glow.clear();
      }
      this.params.seed = seed;
      const city = new City({ seed: seedFromString(seed), density: this.params.density, heightVar: this.params.heightVar }, this.mats, this.atlas);
      await city.build(async (k, label) => { this.ui.loading(true, k, label); await wait(16); });
      this.city = city; this.scene.add(city.group);
      const L = city.layout;
      this.ui.loading(true, 0.86, 'Filling the streets with traffic and people');
      await wait(16);
      this.signals = new Signals(L, city.streets);
      this.traffic = new Traffic(L, this.signals, city.highway, this.npcMat, this.npcGeos.slice(0, 3));
      this.flyers = new Flyers(L, this.npcMat, this.npcGeos[3]);
      this.peds = new Peds(L, this.signals);
      this.scene.add(this.traffic.group, this.flyers.group, this.peds.group);
      this.sky.placeBeams(city.signs.beacons);
      // spawn
      this.walker.place(L.playerSpawn.x, L.playerSpawn.z, L.playerSpawn.yaw, city.col);
      this.vehicle.occupied = false; this.vehicle.place(L.carSpawn.x, L.carSpawn.z, L.carSpawn.yaw, city.col);
      this.traffic.density = this.params.traffic; this.traffic.reset(this.walker.x, this.walker.z);
      this.peds.density = this.params.peds; this.peds.reset();
      this.applyLook();
      this.hud.bakeMap(city);
      this.cands = [];
      for (const s of city.streets.splats) this.cands.push({ x: s.x, y: 4.5, z: s.z, c: s.c, k: s.k });
      for (const s of city.signs.splats) this.cands.push({ x: s.x, y: 6, z: s.z, c: s.c, k: s.k * 1.2 });
      for (const s of city.buildings.splats) this.cands.push({ x: s.x, y: 3, z: s.z, c: s.c, k: s.k });
      this.ui.loading(true, 0.92, 'Capturing reflections');
      await wait(16);
      this.bakeEnv();
      this.ui.loading(true, 0.97, 'Compiling shaders');
      await wait(16);
      this.rig.set(this.playing ? this.rig.mode : 'menu', true);
      try { this.renderer.gl.compile(this.scene, this.rig.cam); } catch (_) { /* compile lazily */ }
      this.mode = 'walk';
      if (wasPlaying) this.rig.set(this.footCam, true);
      this.ui.loading(false, 1, 'Ready');
      this.ui.syncDash();
      this.save();
      this.busy = false;
    }

    /** a reflection probe from the plaza for the car paint and glass */
    private bakeEnv(): void {
      const gl = this.renderer.gl, L = this.city.layout;
      const type = gl.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
      const rt = new THREE.WebGLCubeRenderTarget(128, { type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter } as any);
      const cc = new THREE.CubeCamera(0.5, 3000, rt);
      cc.children.forEach((c) => c.layers.enable(LAYER_NOREFLECT));
      cc.position.set(L.carSpawn.x, 9, L.carSpawn.z - 10);
      const hide = [this.vehicle.model.root, this.rain.mesh, this.rain.splash, this.avatar.root];
      const vis = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false));
      this.sky.update(this.t, cc as any);
      this.sky.mesh.position.copy(cc.position);
      this.scene.add(cc); cc.update(gl, this.scene); this.scene.remove(cc);
      hide.forEach((o, i) => (o.visible = vis[i]));
      const pm = new THREE.PMREMGenerator(gl);
      const env = pm.fromCubemap(rt.texture).texture;
      pm.dispose(); rt.dispose();
      if (this.env) this.env.dispose();
      this.env = env; this.envDay = G.uDay.value;
      this.vehicle.model.root.traverse((o) => {
        const m = (o as THREE.Mesh).material as any;
        if (m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) { m.envMap = env; m.needsUpdate = true; }
      });
    }

    /* ---------- flow ---------- */
    play(): void {
      if (!this.city || this.busy) return;
      this.playing = true;
      this.sound.start();
      this.ui.menu(false); this.hud.show(true);
      this.setMode('walk');
      this.input.lock();
      this.hud.toast('Welcome to ' + DISTRICT_NAMES[this.city.layout.districtAt(this.walker.x, this.walker.z)] + '. Your ' + CAR_NAME + ' waits on the plaza pad.', 4);
    }
    toMenu(): void {
      this.playing = false; this.input.unlock();
      if (this.vehicle.occupied) { this.vehicle.occupied = false; }
      this.mode = 'walk'; this.rig.set('menu');
      this.hud.show(false); this.ui.menu(true);
    }

    setMode(m: GameMode): void {
      this.mode = m;
      if (m === 'walk') this.rig.set(this.footCam);
      else if (m === 'drive') this.rig.set(CAR_CAMS[this.carCam]);
    }

    /** camera buttons on the dashboard */
    camButton(which: 'aerial' | 'fp' | 'tp' | 'cinematic'): void {
      if (!this.playing) return;
      const driving = this.mode === 'drive' || (this.mode === 'spectate' && this.specFrom === 'drive');
      if (which === 'aerial' || which === 'cinematic') {
        if (this.mode !== 'spectate') this.specFrom = this.mode === 'drive' ? 'drive' : 'walk';
        this.mode = 'spectate';
        if (which === 'aerial') { const A = this.rig.aerial; A.tx = driving ? this.vehicle.phys.x : this.walker.x; A.tz = driving ? this.vehicle.phys.z : this.walker.z; }
        this.rig.set(which);
        this.hud.toast(which === 'aerial' ? 'Aerial view. Drag to orbit, wheel to zoom, WASD to pan, V to return.' : 'Cinematic camera on the ' + CAR_NAME + '. Press V to return.', 3.5);
        return;
      }
      if (driving) { this.mode = 'drive'; this.carCam = which === 'fp' ? 0 : 1; this.rig.set(CAR_CAMS[this.carCam]); }
      else { this.mode = 'walk'; this.footCam = which; this.rig.set(which); }
    }
    leaveSpectate(): void { this.mode = this.specFrom; this.setMode(this.mode); }

    cycleCarCam(): void {
      if (this.mode === 'drive') { this.carCam = (this.carCam + 1) % CAR_CAMS.length; this.rig.set(CAR_CAMS[this.carCam]); this.hud.toast(CAM_NAMES[CAR_CAMS[this.carCam]] + ' camera', 1.2); }
      else if (this.mode === 'walk') this.toggleFoot();
    }
    toggleFoot(): void { this.footCam = this.footCam === 'fp' ? 'tp' : 'fp'; this.rig.set(this.footCam); }

    toggleHover(): void {
      if (this.mode !== 'drive') { this.hud.toast('Get in the ' + CAR_NAME + ' first (E)'); return; }
      const P = this.vehicle.phys;
      if (P.hover && P.y - P.ground > 3) { this.hud.toast('Descend before landing (Ctrl or Q)'); }
      P.hover = !P.hover; this.sound.hoverToggle(P.hover);
      this.hud.toast(P.hover ? 'Hover mode: Space climbs, Ctrl or Q descends' : 'Hover off: wheels down', 2);
    }

    spawnCarHere(): void {
      if (this.mode === 'drive') { this.hud.toast('You are already driving it'); return; }
      const W = this.walker, col = this.city.col;
      for (const d of [5, 7, 4]) for (const a of [0, 0.6, -0.6, 1.2, -1.2, Math.PI]) {
        const yaw = W.yaw + a, x = W.x + Math.sin(yaw) * d, z = W.z + Math.cos(yaw) * d;
        const g = col.groundAt(x, z, W.y + 1.5, 0);
        if (Math.abs(g - W.y) > 1.2) continue;
        let ok = true;
        for (const s of [-1.5, 0, 1.5]) if (!col.free(x + Math.sin(W.yaw + Math.PI / 2) * s, z + Math.cos(W.yaw + Math.PI / 2) * s, 1.1, g + 0.3, g + 1.4)) ok = false;
        if (!ok) continue;
        this.vehicle.place(x, z, W.yaw + Math.PI / 2, col); this.sound.ui();
        this.hud.toast(CAR_NAME + ' delivered next to you'); return;
      }
      this.hud.toast('No room for the car here. Try an open street.');
    }
    resetCar(): void {
      const P = this.vehicle.phys, col = this.city.col;
      if (this.mode === 'drive') { const x = P.x, z = P.z, yaw = P.yaw; this.vehicle.place(x, z, yaw, col); this.hud.toast('Car reset on its wheels'); }
      else { const s = this.city.layout.carSpawn; this.vehicle.place(s.x, s.z, s.yaw, col); this.hud.toast(CAR_NAME + ' returned to the plaza pad'); }
      this.sound.ui();
    }
    setPaint(i: number): void { this.params.paint = i; this.vehicle.model.setColor(new THREE.Color(PAINTS[i])); this.save(); }
    setAccent(i: number): void { this.params.accent = i; this.vehicle.model.setAccent(new THREE.Color(ACCENTS[i])); this.save(); }

    /* ---------- car entry / exit ---------- */
    private enterCar(): void {
      const P = this.vehicle.phys;
      if (P.speed > 2) { this.hud.toast('Wait for it to stop'); return; }
      this.vehicle.occupied = true; this.sound.door();
      this.setMode('drive');
      this.hud.toast(CAR_NAME + '. W to drive, C for cameras, H to hover', 2.6);
    }
    private exitCar(): void {
      const P = this.vehicle.phys, col = this.city.col;
      if (P.speed > 4) { this.hud.toast('Slow down to get out'); return; }
      if (P.hoverK > 0.3 && P.y - P.ground > 1.8) { this.hud.toast('Land first: hold Ctrl or Q, then H'); return; }
      const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
      // left door, right door, behind, in front
      const spots: [number, number][] = [[cy * 2.1, -sy * 2.1], [-cy * 2.1, sy * 2.1], [-sy * 3.6, -cy * 3.6], [sy * 3.6, cy * 3.6], [cy * 3.2 - sy * 1.2, -sy * 3.2 - cy * 1.2], [-cy * 3.2 - sy * 1.2, sy * 3.2 - cy * 1.2]];
      for (const [ox, oz] of spots) {
        const x = P.x + ox, z = P.z + oz;
        const g = col.groundAt(x, z, P.y + 1.2, 0);
        if (Math.abs(g - P.y) > 1.3) continue;
        if (!col.free(x, z, 0.36, g + 0.42, g + 1.8)) continue;
        this.vehicle.occupied = false; if (P.hover) P.hover = false;
        this.walker.place(x, z, P.yaw, col); this.walker.y = g;
        this.sound.door();
        this.setMode('walk');
        return;
      }
      this.hud.toast('No room to open the door here');
    }

    /* ---------- interactions on foot ---------- */
    private findFocus(): Interactable | null {
      const W = this.walker; let best: Interactable | null = null, bd = 2.4;
      for (const it of this.city.streets.interactables) {
        const d = Math.hypot(it.x - W.x, it.z - W.z);
        if (d < bd && Math.abs(it.y - 1.2 - W.y) < 1.6) { bd = d; best = it; }
      }
      const P = this.vehicle.phys, dc = Math.hypot(P.x - W.x, P.z - W.z);
      if (dc < 3.4 && Math.abs(P.y - W.y) < 2 && (!best || dc - 1.2 < bd)) best = { x: P.x, y: P.y, z: P.z, kind: 'car', label: 'Get in the ' + CAR_NAME, id: -1 };
      return best;
    }
    private interact(it: Interactable): void {
      switch (it.kind) {
        case 'car': this.enterCar(); break;
        case 'vending':
          this.sound.vend(); this.walker.sprintBoost = 30;
          this.hud.toast('VOLT-UP can: sprint boosted for 30 seconds', 3); break;
        case 'stall':
          this.sound.sizzle();
          for (let i = 0; i < 26; i++) this.smoke.emit({ x: it.x + (Math.random() - 0.5) * 1.2, y: 1.6, z: it.z + (Math.random() - 0.5) * 1.2, vx: (Math.random() - 0.5) * 0.4, vy: 0.8 + Math.random(), vz: (Math.random() - 0.5) * 0.4, life: 2.6, size: 0.5, grow: 4, r: 0.85, g: 0.85, b: 0.9, a: 0.35, drag: 0.6 });
          this.hud.toast(['Grilled skewers, extra glaze', 'Hot noodle cup, steam everywhere', 'Rice crackers in a paper cone'][it.id % 3], 3); break;
        case 'kiosk': this.ui.openGuide(); break;
        case 'arcade': this.ui.openArcade(); break;
      }
    }

    /* ---------- the frame ---------- */
    start(): void {
      const loop = (now: number) => {
        requestAnimationFrame(loop);
        const dt = Math.min(0.05, Math.max(0.0001, (now - (this.last || now)) / 1000)); this.last = now;
        this.frame(dt);
      };
      requestAnimationFrame(loop);
    }

    frame(dt: number, draw = true): void {
      if (!this.city || this.busy) { this.input.endFrame(); return; }
      this.t += dt; G.uTime.value = this.t;
      const I = this.input, P = this.vehicle.phys, W = this.walker, col = this.city.col;
      const live = this.playing && !this.busy && !this.ui.modalOpen();

      // ---- keys
      if (live) {
        if (I.hit('Tab')) this.ui.toggleDash();
        if (I.hit('F1')) this.ui.openModal('controls');
        if (I.hit('KeyM')) this.hud.toggleMap();
        if (I.hit('KeyL') && this.mode === 'drive') { this.vehicle.headlights = !this.vehicle.headlights; this.sound.ui(); }
        if (I.hit('KeyH')) this.toggleHover();
        if (I.hit('KeyC')) this.cycleCarCam();
        if (I.hit('KeyV')) { if (this.mode === 'spectate') this.leaveSpectate(); else if (this.mode === 'walk') this.toggleFoot(); else this.cycleCarCam(); }
        if (I.hit('KeyE')) { if (this.mode === 'drive') this.exitCar(); else if (this.mode === 'walk' && this.focus) this.interact(this.focus); }
      }
      const look = I.locked || I.dragging;
      // ---- player on foot
      if (this.mode === 'walk' && live) {
        if (look) W.look(I.mouseDX, I.mouseDY, this.settings.sens, this.settings.invert);
        W.update(dt, I, col);
        // the parked car is solid
        for (const s of [-1.5, 0, 1.5]) {
          const cx = P.x + Math.sin(P.yaw) * s, cz = P.z + Math.cos(P.yaw) * s, dx = W.x - cx, dz = W.z - cz, d = Math.hypot(dx, dz);
          if (d < 1.35 && d > 1e-4 && Math.abs(W.y - P.y) < 1.4) { W.x = cx + (dx / d) * 1.35; W.z = cz + (dz / d) * 1.35; }
        }
      } else W.update(dt, NO_INPUT, col);

      // ---- car
      const driving = this.mode === 'drive' && live;
      const ci = driving ? {
        throttle: I.key('KeyW') || I.key('ArrowUp') ? 1 : 0, brake: I.key('KeyS') || I.key('ArrowDown') ? 1 : 0,
        steer: (I.key('KeyA') || I.key('ArrowLeft') ? 1 : 0) - (I.key('KeyD') || I.key('ArrowRight') ? 1 : 0),
        handbrake: I.key('Space'), nitro: I.key('ShiftLeft') || I.key('ShiftRight'), up: I.key('Space'), down: I.key('ControlLeft') || I.key('ControlRight') || I.key('KeyQ')
      } : IDLE_CAR;
      const wasNitro = P.nitroOn;
      this.vehicle.update(dt, ci, col, this.t);
      if (P.nitroOn && !wasNitro) { this.sound.nitroKick(); this.rig.shake = Math.max(this.rig.shake, 0.6); }
      if (P.impact > 2.5) { this.sound.impact(P.impact); this.rig.shake = Math.max(this.rig.shake, clamp(P.impact * 0.12, 0, 1.4)); }
      this.npcCollide(dt);

      // ---- world simulation
      const ob = this.obstacles;
      ob[0].x = P.x; ob[0].y = P.y - P.ground < 3 ? P.y : 99; ob[0].z = P.z; ob[0].vx = P.vx; ob[0].vz = P.vz;
      const onFoot = this.mode !== 'drive' && !(this.mode === 'spectate' && this.specFrom === 'drive');
      ob[1].x = W.x; ob[1].y = onFoot ? W.y : 99; ob[1].z = W.z; ob[1].vx = W.vx; ob[1].vz = W.vz;
      this.signals.update(dt);
      this.traffic.update(dt, ob, (x, z, r) => this.peds.crossingNear(x, z, r) || (onFoot && Math.abs(W.x - x) < r && Math.abs(W.z - z) < r && W.y < 2));
      this.peds.update(dt, onFoot ? { x: W.x, z: W.z, active: this.playing } : { x: P.x, z: P.z, active: this.playing && P.y - P.ground < 2 });
      this.flyers.update(dt);
      this.city.update(dt, this.t);

      // ---- spectator controls
      if (this.mode === 'spectate' && live && this.rig.mode === 'aerial') {
        const A = this.rig.aerial, f = I.axis('KeyS', 'KeyW'), s = I.axis('KeyA', 'KeyD'), k = A.dist * 0.9 * dt;
        A.tx += (-Math.sin(A.yaw) * f + Math.cos(A.yaw) * s) * k; A.tz += (-Math.cos(A.yaw) * f - Math.sin(A.yaw) * s) * k;
        const lim = this.city.layout.half + 150; A.tx = clamp(A.tx, -lim, lim); A.tz = clamp(A.tz, -lim, lim);
      }

      // ---- environment (day / night blend)
      this.environment(dt);

      // ---- camera
      const camLook = this.mode === 'walk' ? 0 : look ? 1 : 0;
      this.rig.update(dt, this.t, { walker: W, car: this.vehicle, city: this.city.layout, mouseDX: I.mouseDX * camLook, mouseDY: I.mouseDY * camLook, wheel: I.wheel, col, avatar: this.avatar });
      const cam = this.rig.cam;
      this.camVel.subVectors(cam.position, this.camPrev).divideScalar(Math.max(dt, 1e-3)); this.camPrev.copy(cam.position);
      if (this.camVel.lengthSq() > 40000) this.camVel.set(0, 0, 0);

      // ---- bodies
      const showAv = this.playing && (this.mode === 'walk' ? this.rig.mode === 'tp' : this.mode === 'spectate' && this.specFrom === 'walk');
      this.avatar.root.visible = showAv;
      if (showAv) {
        if (W.speed > 0.4) this.avYaw = dampAngle(this.avYaw, Math.atan2(W.vx, W.vz), 10, dt); else if (this.rig.mode === 'tp') this.avYaw = dampAngle(this.avYaw, W.yaw, 3, dt);
        this.avatar.animate(W.x, W.y, W.z, this.avYaw, W.speed, W.bobPhase, W.onGround);
      }
      const cockpit = this.rig.mode === 'cockpit';
      this.vehicle.model.showInterior(cockpit);
      this.vehicle.model.driver.visible = this.vehicle.occupied && !cockpit;

      // ---- effects
      this.rain.update(cam.position, this.camVel, col.groundAt(cam.position.x, cam.position.z, cam.position.y, 0));
      this.ventT -= dt;
      if (this.ventT <= 0) {
        this.ventT = 0.08;
        for (const v of this.city.streets.vents) {
          if (Math.abs(v.x - cam.position.x) > 70 || Math.abs(v.z - cam.position.z) > 70) continue;
          this.smoke.emit({ x: v.x + (Math.random() - 0.5) * 0.6, y: v.y + 0.1, z: v.z + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 0.3, vy: 1.2 + Math.random() * 0.8, vz: (Math.random() - 0.5) * 0.3, life: 3.2, size: 0.9, grow: 3.5, r: 0.7, g: 0.72, b: 0.8, a: 0.22, drag: 0.5 });
        }
      }
      this.smoke.update(dt); this.glow.update(dt);
      this.sky.update(this.t, cam);
      this.lightPool(dt, cam.position);

      // ---- focus / prompt
      if (this.mode === 'walk' && this.playing) {
        this.focus = this.findFocus();
        this.hud.prompt(this.focus ? this.focus.label : null);
      } else { this.focus = null; this.hud.prompt(null); }

      // ---- post
      const fu = (this.renderer.final.uniforms as any);
      fu.uTime.value = this.t;
      const sp = P.speed, inCar = this.vehicle.occupied && this.mode === 'drive';
      fu.uSpeed.value = damp(fu.uSpeed.value, inCar && this.rig.mode !== 'top' ? clamp((sp - 28) / 55, 0, 1) * 0.55 + (P.nitroOn ? 0.45 : 0) : 0, 4, dt);
      const drops = cockpit && inCar ? G.uRain.value * clamp(1 - sp / 70, 0.25, 1) : 0;
      fu.uDrops.value = damp(fu.uDrops.value, drops, 2, dt);
      if (fu.uDrops.value > 0.02) { this.wiper += dt; const ph = this.wiper % 2.4; fu.uWiper.value = ph < 1.2 ? Math.sin((ph / 1.2) * Math.PI - Math.PI / 2) * 1.25 : -9; } else fu.uWiper.value = -9;
      fu.uCA.value = 0.0015 + (P.nitroOn && inCar ? 0.004 : 0);

      // ---- audio
      if (this.sound.ctx) {
        this.traffic.near(cam.position.x, cam.position.z, 60, this.near);
        const nTraf = this.near.length; this.near.length = 0;
        this.city.rail.head(this.v);
        const dTrain = this.v.distanceTo(cam.position);
        this.sound.update(dt, {
          rain: G.uRain.value, traffic: clamp(nTraf / 10, 0, 1), inCar, cockpit, rpm: P.rpm, throttle: ci.throttle, speed: inCar ? sp : 0,
          skid: inCar ? Math.max(P.skid[2], P.skid[3]) * (P.airborne ? 0 : 1) : 0, nitro: inCar && P.nitroOn, hover: inCar ? P.hoverK : 0, train: clamp(1 - dTrain / 220, 0, 1)
        });
      }

      // ---- draw
      if (draw) this.renderer.render(this.scene, cam);
      if (this.playing && draw) {
        this.hud.update(dt, this);
        const label = this.mode === 'drive' ? (P.hoverK > 0.5 ? 'HOVER' : 'DRIVE') + ' · ' + CAM_NAMES[this.rig.mode] : this.mode === 'walk' ? 'WALK · ' + CAM_NAMES[this.rig.mode] : CAM_NAMES[this.rig.mode];
        const px = this.mode === 'drive' ? P.x : W.x, pz = this.mode === 'drive' ? P.z : W.z;
        this.hud.mode(label.toUpperCase(), DISTRICT_NAMES[this.city.layout.districtAt(px, pz)]);
        this.hud.hint(this.hintFor());
        this.hud.cross(this.mode === 'walk' && this.rig.mode === 'fp');
      }
      I.endFrame();
    }

    private hintFor(): string {
      const k = (s: string) => '<kbd>' + s + '</kbd>';
      if (this.mode === 'spectate') return this.rig.mode === 'aerial' ? 'Drag to orbit · Wheel zoom · ' + k('W') + k('A') + k('S') + k('D') + ' pan · ' + k('V') + ' return' : k('V') + ' return';
      if (this.mode === 'drive') {
        if (this.vehicle.phys.hoverK > 0.5) return k('Space') + ' climb · ' + k('Q') + ' descend · ' + k('W') + k('S') + ' thrust · ' + k('A') + k('D') + ' turn · ' + k('H') + ' wheels down';
        return k('W') + k('S') + ' drive · ' + k('Space') + ' drift · ' + k('Shift') + ' nitro · ' + k('C') + ' camera · ' + k('H') + ' hover · ' + k('E') + ' exit';
      }
      return k('W') + k('A') + k('S') + k('D') + ' move · ' + k('Shift') + ' sprint · ' + k('Space') + ' jump · ' + k('E') + ' interact · ' + k('V') + ' view · ' + k('Tab') + ' city controls';
    }

    /** blend sky, fog, lights and post between night and day */
    private environment(dt: number): void {
      const target = this.params.day ? 1 : 0;
      G.uDay.value = damp(G.uDay.value, target, 1.6, dt);
      if (Math.abs(G.uDay.value - target) < 0.002) G.uDay.value = target;
      const d = G.uDay.value;
      G.uFogCol.value.copy(NIGHT.fog).lerp(DAY.fog, d);
      G.uHorizon.value.copy(NIGHT.hor).lerp(DAY.hor, d);
      G.uSkyTop.value.copy(NIGHT.top).lerp(DAY.top, d);
      G.uFog.value = this.baseFog * lerp(1, 0.45, d);
      const fog = this.scene.fog as THREE.FogExp2; fog.color.copy(G.uFogCol.value); fog.density = G.uFog.value;
      // wet streets dry slowly when the rain stops, but stay damp
      G.uWet.value = damp(G.uWet.value, Math.max(G.uRain.value > 0 ? 0.55 + G.uRain.value * 0.45 : 0.3, 0), G.uRain.value > G.uWet.value ? 0.8 : 0.05, dt);
      this.hemi.color.setRGB(lerp(0.23, 0.75, d), lerp(0.25, 0.78, d), lerp(0.48, 0.85, d));
      this.hemi.groundColor.setRGB(lerp(0.1, 0.3, d), lerp(0.05, 0.3, d), lerp(0.09, 0.32, d));
      this.hemi.intensity = lerp(0.32, 1.1, d);
      this.moon.color.setRGB(lerp(0.56, 1, d), lerp(0.64, 0.95, d), lerp(1, 0.86, d));
      this.moon.intensity = lerp(0.35, 1.8, d);
      this.moon.position.copy(d > 0.5 ? G.uSunDir.value : G.uMoonDir.value).multiplyScalar(400);
      this.renderer.bloom.strength = lerp(0.7, 0.25, d) * (0.75 + 0.25 * Math.min(1, G.uNeon.value));
      (this.renderer.final.uniforms as any).uExposure.value = lerp(0.95, 0.85, d);
      this.vehicle.model.spot.intensity = this.vehicle.headlights ? lerp(60, 20, d) : 0;
      // re-capture reflections after the sky settles
      if (Math.abs(this.envDay - d) > 0.5 && d === target) { this.envT += dt; if (this.envT > 0.3) { this.envT = 0; this.bakeEnv(); } }
    }

    /** four real point lights follow the player through the brightest nearby neon */
    private lightPool(dt: number, cam: THREE.Vector3): void {
      this.poolT -= dt;
      const P = this.vehicle.phys, fx = this.mode === 'drive' ? P.x : cam.x, fz = this.mode === 'drive' ? P.z : cam.z;
      if (this.poolT <= 0) {
        this.poolT = 0.25;
        const best: { s: number; c: LightCand }[] = [];
        for (const c of this.cands) {
          const dx = c.x - fx, dz = c.z - fz, d2 = dx * dx + dz * dz;
          if (d2 > 3600) continue;
          const s = c.k / (1 + d2 * 0.01);
          if (best.length < 4) best.push({ s, c }); else { let mi = 0; for (let i = 1; i < 4; i++) if (best[i].s < best[mi].s) mi = i; if (s > best[mi].s) best[mi] = { s, c }; }
        }
        this.pool.forEach((l, i) => { const b = best[i]; (l as any)._t = b ? b.c : null; });
      }
      const night = 1 - G.uDay.value;
      for (const l of this.pool) {
        const c = (l as any)._t as LightCand | null;
        if (!c) { l.intensity = damp(l.intensity, 0, 6, dt); continue; }
        const d = Math.hypot(c.x - fx, c.z - fz), k = clamp(1 - d / 60, 0, 1);
        if (l.intensity < 0.05) { l.position.set(c.x, c.y, c.z); l.color.copy(c.c); }
        else { l.position.lerp(V1.set(c.x, c.y, c.z), 1 - Math.exp(-dt * 6)); l.color.lerp(c.c, 1 - Math.exp(-dt * 6)); }
        l.intensity = damp(l.intensity, 5 * k * k * night * G.uNeon.value * clamp(c.k, 0.3, 1.2), 5, dt);
      }
    }

    /** the player's car against NPC cars: push apart, bounce, sparks */
    private npcCollide(dt: number): void {
      this.hitCool -= dt;
      const P = this.vehicle.phys;
      if (P.hoverK > 0.5 && P.y - P.ground > 3) return;
      this.traffic.near(P.x, P.z, 9, this.near);
      this.traffic.nearHw(P.x, P.z, P.y, 9, this.near);
      const bx = Math.sin(P.yaw), bz = Math.cos(P.yaw);
      for (const n of this.near) {
        const ny = (n as any).y; if (ny !== undefined ? Math.abs(ny - P.y) > 2.5 : P.y - P.ground > 2.5 || P.y > 3) continue;
        const ax = Math.sin(n.yaw), az = Math.cos(n.yaw);
        let best = 1e9, nx = 0, nz = 0;
        for (const sa of [-1.5, 0, 1.5]) for (const sb of [-1.5, 0, 1.5]) {
          const px = P.x + bx * sb - (n.x + ax * sa), pz = P.z + bz * sb - (n.z + az * sa), d2 = px * px + pz * pz;
          if (d2 < best) { best = d2; nx = px; nz = pz; }
        }
        const d = Math.sqrt(best), R = 2.0;
        if (d >= R || d < 1e-4) continue;
        nx /= d; nz /= d;
        P.x += nx * (R - d); P.z += nz * (R - d);
        const vn = P.vx * nx + P.vz * nz;
        if (vn < 0) {
          P.vx -= vn * nx * 1.45; P.vz -= vn * nz * 1.45; P.r += (bx * nz - bz * nx) * -vn * 0.04;
          if (-vn > 2.5 && this.hitCool <= 0) {
            this.hitCool = 0.25; this.sound.impact(-vn); this.rig.shake = Math.max(this.rig.shake, clamp(-vn * 0.1, 0, 1.2));
            for (let q = 0; q < Math.min(30, -vn * 2.5); q++) this.glow.emit({ x: P.x - nx * 1.1, y: P.y + 0.6, z: P.z - nz * 1.1, vx: nx * 3 + (Math.random() - 0.5) * 7, vy: Math.random() * 4, vz: nz * 3 + (Math.random() - 0.5) * 7, life: 0.5, size: 0.12, r: 2.2, g: 1.1, b: 0.3, a: 1, grav: 14 });
          }
        }
      }
      this.near.length = 0;
    }
  }

  const NO_INPUT = { key: () => false, hit: () => false, axis: () => 0 } as unknown as Input;
  const IDLE_CAR: CarInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false, up: false, down: false };
  export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

  /* ---------- boot ---------- */
  window.addEventListener('load', () => {
    let game: Game;
    try { game = new Game(); }
    catch (e) {
      const s = document.getElementById('load-step'); if (s) s.textContent = 'This browser could not start WebGL. Try Chrome or Edge with hardware acceleration on.';
      console.warn(e); return;
    }
    (window as any).ND_DEBUG = {
      game,
      state: () => {
        const g = game, P = g.vehicle.phys, W = g.walker, info = g.renderer.gl.info;
        return { mode: g.mode, cam: g.rig.mode, playing: g.playing, busy: g.busy, walker: [W.x, W.y, W.z].map((v) => Math.round(v * 10) / 10), car: { x: Math.round(P.x), y: Math.round(P.y * 10) / 10, z: Math.round(P.z), kmh: Math.round(P.speed * 3.6), gear: P.gearLabel, hover: P.hoverK, occupied: g.vehicle.occupied }, fps: Math.round(g.hud.fps), calls: info.render.calls, tris: info.render.triangles, buildings: g.city ? g.city.buildings.buildings.length : 0 };
      },
      down: (code: string) => game.input.press(code), up: (code: string) => game.input.release(code),
      tap: (code: string) => { game.input.press(code); setTimeout(() => game.input.release(code), 60); },
      /** advance the simulation without drawing (tests on slow software GL) */
      sim: (secs: number, hold: string[] = []) => { hold.forEach((c) => game.input.press(c)); for (let i = 0; i < Math.round(secs * 60); i++) { hold.forEach((c) => game.input.press(c)); game.frame(1 / 60, false); } hold.forEach((c) => game.input.release(c)); }
    };
    game.ui.loading(true, 0.01, 'Starting the engine');
    game.start();
    game.generate(game.params.seed).then(() => game.ui.menu(true)).catch((e) => { console.warn(e); const s = document.getElementById('load-step'); if (s) s.textContent = 'The city failed to build: ' + (e && e.message); });
  });
}
