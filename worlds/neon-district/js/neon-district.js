"use strict";
/* The game: owns the renderer, the current city and its simulations, the player on
   foot and the car, and runs one frame loop for all of it. Boots on window load. */
var ND;
(function (ND) {
    ND.PAINTS = ['#15171f', '#e9ebf1', '#a8102f', '#0b5cff', '#ff6a00', '#14c79a', '#5a2cff', '#b8932a'];
    ND.ACCENTS = ['#1fe0ff', '#ff2fb8', '#38ffb0', '#ffb020', '#9a5bff', '#f4f7ff'];
    ND.CAR_NAME = 'VEYRA R';
    const STORE = 'neon-district.v1';
    const SYL = ['KA', 'RO', 'MI', 'NE', 'ZU', 'TA', 'LU', 'VO', 'SHI', 'EN', 'DA', 'KO', 'RI', 'SA', 'YU'];
    function randomSeed() { const p = () => SYL[Math.floor(Math.random() * SYL.length)]; return p() + p() + p() + '-' + String(Math.floor(Math.random() * 9000) + 1000); }
    ND.randomSeed = randomSeed;
    const NIGHT = { fog: new THREE.Color(0.035, 0.042, 0.072), hor: new THREE.Color(0.2, 0.105, 0.15), top: new THREE.Color(0.008, 0.011, 0.028) };
    const DAY = { fog: new THREE.Color(0.6, 0.66, 0.76), hor: new THREE.Color(0.7, 0.74, 0.82), top: new THREE.Color(0.26, 0.42, 0.7) };
    class Game {
        constructor() {
            this.canvas = document.getElementById('view');
            this.scene = new THREE.Scene();
            this.hud = new ND.Hud();
            this.sound = new ND.Sound();
            this.atlas = new ND.SignAtlas();
            this.npcMat = ND.npcMaterial();
            this.npcGeos = [0, 1, 2, 3].map((k) => ND.npcGeometry(k));
            this.sky = new ND.Sky();
            this.rain = new ND.Rain(16000);
            this.smoke = new ND.Particles(2400, false, true);
            this.glow = new ND.Particles(1600, true, false);
            this.walker = new ND.Walker();
            this.avatar = new ND.Avatar();
            this.mode = 'walk';
            this.specFrom = 'walk';
            this.footCam = 'fp';
            this.carCam = 1;
            this.playing = false;
            this.busy = false;
            this.settings = { quality: 'high', sens: 1, fov: 72, vol: 0.8, invert: false, refl: true, music: true, fps: true };
            this.params = { seed: 'KAGERO-2077', density: 0.75, heightVar: 0.6, neon: 1, rain: 0.75, fog: 0.5, traffic: 0.6, peds: 0.6, day: false, fly: true, traf: true, pedsOn: true, rainOn: true, amb: true, paint: 0, accent: 0 };
            this.t = 0;
            this.baseFog = 0.0035;
            this.last = 0;
            this.hemi = new THREE.HemisphereLight(0x3a3f7a, 0x1a0c18, 0.7);
            this.moon = new THREE.DirectionalLight(0x8fa4ff, 0.35);
            this.pool = [];
            this.poolT = 0;
            this.cands = [];
            this.env = null;
            this.envDay = -1;
            this.envT = 0;
            this.obstacles = [{ x: 0, y: 0, z: 0, vx: 0, vz: 0, r: 2.3 }, { x: 0, y: 0, z: 0, vx: 0, vz: 0, r: 0.7 }];
            this.near = [];
            this.camPrev = new THREE.Vector3();
            this.camVel = new THREE.Vector3();
            this.avYaw = 0;
            this.ventT = 0;
            this.wiper = 0;
            this.focus = null;
            this.v = new THREE.Vector3();
            this.hitCool = 0;
            this.renderer = new ND.Renderer(this.canvas);
            this.rig = new ND.CameraRig(innerWidth / innerHeight);
            this.input = new ND.Input(this.canvas);
            this.loadStore();
            const prop = new THREE.MeshStandardMaterial({ color: 0x262a35, roughness: 0.45, metalness: 0.65 });
            const carM = new THREE.MeshStandardMaterial({ color: 0x9aa3b5, roughness: 0.3, metalness: 0.8 });
            this.mats = { facade: ND.facadeMaterial(), neon: ND.neonMaterial(), blink: ND.blinkMaterial(), prop, car: carM, sign: ND.signMaterial(this.atlas), screen: ND.screenMaterial(this.atlas), beam: ND.beamMaterial() };
            this.vehicle = new ND.Vehicle(null, this.smoke, this.glow);
            const S = this.scene;
            S.fog = new THREE.FogExp2(NIGHT.fog.getHex(), ND.G.uFog.value);
            S.add(this.sky.mesh, this.sky.beams, this.rain.mesh, this.rain.splash, this.smoke.points, this.glow.points, this.vehicle.model.root, this.avatar.root, this.hemi, this.moon);
            this.vehicle.trails.forEach((tr) => S.add(tr.mesh));
            for (let i = 0; i < 4; i++) {
                const l = new THREE.PointLight(0xffffff, 0, 30, 2);
                S.add(l);
                this.pool.push(l);
            }
            this.moon.position.copy(ND.G.uMoonDir.value).multiplyScalar(400);
            this.renderer.attach(S, this.rig.cam);
            this.renderer.setQuality(this.settings.quality);
            this.onResize();
            addEventListener('resize', () => this.onResize());
            this.applyLook();
            this.vehicle.model.setColor(new THREE.Color(ND.PAINTS[this.params.paint]));
            this.vehicle.model.setAccent(new THREE.Color(ND.ACCENTS[this.params.accent]));
            this.walker.onStep = (sp) => { if (this.mode === 'walk' && this.playing)
                this.sound.step(ND.G.uWet.value, sp > 5.5); };
            this.input.onLockChange = (locked) => this.ui.lockChanged(locked);
            this.ui = new ND.Panels(this);
        }
        /* ---------- persistence ---------- */
        loadStore() {
            try {
                const raw = localStorage.getItem(STORE);
                if (!raw)
                    return;
                const d = JSON.parse(raw);
                if (d.settings)
                    Object.assign(this.settings, d.settings);
                if (d.params)
                    Object.assign(this.params, d.params);
            }
            catch (_) { /* storage blocked: defaults */ }
        }
        save() { try {
            localStorage.setItem(STORE, JSON.stringify({ settings: this.settings, params: this.params }));
        }
        catch (_) { /* ignore */ } }
        /** push dashboard values into the shared uniforms and systems */
        applyLook() {
            const p = this.params;
            ND.G.uNeon.value = p.neon;
            ND.G.uRain.value = p.rainOn ? p.rain : 0;
            this.baseFog = 0.001 + p.fog * 0.005;
            this.rain.setCount(p.rain);
            this.sound.ambientOn = p.amb;
            this.sound.musicOn = this.settings.music;
            this.sound.setVolume(this.settings.vol);
            this.renderer.reflections = this.settings.refl;
            this.rig.baseFov = this.settings.fov;
            this.hud.showFps = this.settings.fps;
            if (this.traffic)
                this.traffic.enabled = p.traf;
            if (this.flyers)
                this.flyers.enabled = p.fly;
            if (this.peds)
                this.peds.enabled = p.pedsOn;
        }
        onResize() {
            const w = innerWidth, h = innerHeight;
            this.renderer.resize(w, h);
            this.rig.cam.aspect = w / h;
            this.rig.cam.updateProjectionMatrix();
            const sc = h * 0.9;
            for (const ps of [this.smoke, this.glow])
                (ps.points.material.uniforms.uScale.value = sc);
        }
        /* ---------- city generation ---------- */
        async generate(seed) {
            if (this.busy)
                return;
            this.busy = true;
            const wasPlaying = this.playing;
            this.ui.loading(true, 0.02, 'Clearing the streets');
            await ND.wait(30);
            // dispose the previous city and everything that lives on it
            if (this.city) {
                for (const o of [this.city.group, this.traffic.group, this.flyers.group, this.peds.group])
                    this.scene.remove(o);
                this.city.dispose();
                this.traffic.dispose();
                this.flyers.dispose();
                this.peds.dispose();
                this.smoke.clear();
                this.glow.clear();
            }
            this.params.seed = seed;
            const city = new ND.City({ seed: ND.seedFromString(seed), density: this.params.density, heightVar: this.params.heightVar }, this.mats, this.atlas);
            await city.build(async (k, label) => { this.ui.loading(true, k, label); await ND.wait(16); });
            this.city = city;
            this.scene.add(city.group);
            const L = city.layout;
            this.ui.loading(true, 0.86, 'Filling the streets with traffic and people');
            await ND.wait(16);
            this.signals = new ND.Signals(L, city.streets);
            this.traffic = new ND.Traffic(L, this.signals, city.highway, this.npcMat, this.npcGeos.slice(0, 3));
            this.flyers = new ND.Flyers(L, this.npcMat, this.npcGeos[3]);
            this.peds = new ND.Peds(L, this.signals);
            this.scene.add(this.traffic.group, this.flyers.group, this.peds.group);
            this.sky.placeBeams(city.signs.beacons);
            // spawn
            this.walker.place(L.playerSpawn.x, L.playerSpawn.z, L.playerSpawn.yaw, city.col);
            this.vehicle.occupied = false;
            this.vehicle.place(L.carSpawn.x, L.carSpawn.z, L.carSpawn.yaw, city.col);
            this.traffic.density = this.params.traffic;
            this.traffic.reset(this.walker.x, this.walker.z);
            this.peds.density = this.params.peds;
            this.peds.reset();
            this.applyLook();
            this.hud.bakeMap(city);
            this.cands = [];
            for (const s of city.streets.splats)
                this.cands.push({ x: s.x, y: 4.5, z: s.z, c: s.c, k: s.k });
            for (const s of city.signs.splats)
                this.cands.push({ x: s.x, y: 6, z: s.z, c: s.c, k: s.k * 1.2 });
            for (const s of city.buildings.splats)
                this.cands.push({ x: s.x, y: 3, z: s.z, c: s.c, k: s.k });
            this.ui.loading(true, 0.92, 'Capturing reflections');
            await ND.wait(16);
            this.bakeEnv();
            this.ui.loading(true, 0.97, 'Compiling shaders');
            await ND.wait(16);
            this.rig.set(this.playing ? this.rig.mode : 'menu', true);
            try {
                this.renderer.gl.compile(this.scene, this.rig.cam);
            }
            catch (_) { /* compile lazily */ }
            this.mode = 'walk';
            if (wasPlaying)
                this.rig.set(this.footCam, true);
            this.ui.loading(false, 1, 'Ready');
            this.ui.syncDash();
            this.save();
            this.busy = false;
        }
        /** a reflection probe from the plaza for the car paint and glass */
        bakeEnv() {
            const gl = this.renderer.gl, L = this.city.layout;
            const type = gl.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
            const rt = new THREE.WebGLCubeRenderTarget(128, { type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
            const cc = new THREE.CubeCamera(0.5, 3000, rt);
            cc.children.forEach((c) => c.layers.enable(ND.LAYER_NOREFLECT));
            cc.position.set(L.carSpawn.x, 9, L.carSpawn.z - 10);
            const hide = [this.vehicle.model.root, this.rain.mesh, this.rain.splash, this.avatar.root];
            const vis = hide.map((o) => o.visible);
            hide.forEach((o) => (o.visible = false));
            this.sky.update(this.t, cc);
            this.sky.mesh.position.copy(cc.position);
            this.scene.add(cc);
            cc.update(gl, this.scene);
            this.scene.remove(cc);
            hide.forEach((o, i) => (o.visible = vis[i]));
            const pm = new THREE.PMREMGenerator(gl);
            const env = pm.fromCubemap(rt.texture).texture;
            pm.dispose();
            rt.dispose();
            if (this.env)
                this.env.dispose();
            this.env = env;
            this.envDay = ND.G.uDay.value;
            this.vehicle.model.root.traverse((o) => {
                const m = o.material;
                if (m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) {
                    m.envMap = env;
                    m.needsUpdate = true;
                }
            });
        }
        /* ---------- flow ---------- */
        play() {
            if (!this.city || this.busy)
                return;
            this.playing = true;
            this.sound.start();
            this.ui.menu(false);
            this.hud.show(true);
            this.setMode('walk');
            this.input.lock();
            this.hud.toast('Welcome to ' + ND.DISTRICT_NAMES[this.city.layout.districtAt(this.walker.x, this.walker.z)] + '. Your ' + ND.CAR_NAME + ' waits on the plaza pad.', 4);
        }
        toMenu() {
            this.playing = false;
            this.input.unlock();
            if (this.vehicle.occupied) {
                this.vehicle.occupied = false;
            }
            this.mode = 'walk';
            this.rig.set('menu');
            this.hud.show(false);
            this.ui.menu(true);
        }
        setMode(m) {
            this.mode = m;
            if (m === 'walk')
                this.rig.set(this.footCam);
            else if (m === 'drive')
                this.rig.set(ND.CAR_CAMS[this.carCam]);
        }
        /** camera buttons on the dashboard */
        camButton(which) {
            if (!this.playing)
                return;
            const driving = this.mode === 'drive' || (this.mode === 'spectate' && this.specFrom === 'drive');
            if (which === 'aerial' || which === 'cinematic') {
                if (this.mode !== 'spectate')
                    this.specFrom = this.mode === 'drive' ? 'drive' : 'walk';
                this.mode = 'spectate';
                if (which === 'aerial') {
                    const A = this.rig.aerial;
                    A.tx = driving ? this.vehicle.phys.x : this.walker.x;
                    A.tz = driving ? this.vehicle.phys.z : this.walker.z;
                }
                this.rig.set(which);
                this.hud.toast(which === 'aerial' ? 'Aerial view. Drag to orbit, wheel to zoom, WASD to pan, V to return.' : 'Cinematic camera on the ' + ND.CAR_NAME + '. Press V to return.', 3.5);
                return;
            }
            if (driving) {
                this.mode = 'drive';
                this.carCam = which === 'fp' ? 0 : 1;
                this.rig.set(ND.CAR_CAMS[this.carCam]);
            }
            else {
                this.mode = 'walk';
                this.footCam = which;
                this.rig.set(which);
            }
        }
        leaveSpectate() { this.mode = this.specFrom; this.setMode(this.mode); }
        cycleCarCam() {
            if (this.mode === 'drive') {
                this.carCam = (this.carCam + 1) % ND.CAR_CAMS.length;
                this.rig.set(ND.CAR_CAMS[this.carCam]);
                this.hud.toast(ND.CAM_NAMES[ND.CAR_CAMS[this.carCam]] + ' camera', 1.2);
            }
            else if (this.mode === 'walk')
                this.toggleFoot();
        }
        toggleFoot() { this.footCam = this.footCam === 'fp' ? 'tp' : 'fp'; this.rig.set(this.footCam); }
        toggleHover() {
            if (this.mode !== 'drive') {
                this.hud.toast('Get in the ' + ND.CAR_NAME + ' first (E)');
                return;
            }
            const P = this.vehicle.phys;
            if (P.hover && P.y - P.ground > 3) {
                this.hud.toast('Descend before landing (Ctrl or Q)');
            }
            P.hover = !P.hover;
            this.sound.hoverToggle(P.hover);
            this.hud.toast(P.hover ? 'Hover mode: Space climbs, Ctrl or Q descends' : 'Hover off: wheels down', 2);
        }
        spawnCarHere() {
            if (this.mode === 'drive') {
                this.hud.toast('You are already driving it');
                return;
            }
            const W = this.walker, col = this.city.col;
            for (const d of [5, 7, 4])
                for (const a of [0, 0.6, -0.6, 1.2, -1.2, Math.PI]) {
                    const yaw = W.yaw + a, x = W.x + Math.sin(yaw) * d, z = W.z + Math.cos(yaw) * d;
                    const g = col.groundAt(x, z, W.y + 1.5, 0);
                    if (Math.abs(g - W.y) > 1.2)
                        continue;
                    let ok = true;
                    for (const s of [-1.5, 0, 1.5])
                        if (!col.free(x + Math.sin(W.yaw + Math.PI / 2) * s, z + Math.cos(W.yaw + Math.PI / 2) * s, 1.1, g + 0.3, g + 1.4))
                            ok = false;
                    if (!ok)
                        continue;
                    this.vehicle.place(x, z, W.yaw + Math.PI / 2, col);
                    this.sound.ui();
                    this.hud.toast(ND.CAR_NAME + ' delivered next to you');
                    return;
                }
            this.hud.toast('No room for the car here. Try an open street.');
        }
        resetCar() {
            const P = this.vehicle.phys, col = this.city.col;
            if (this.mode === 'drive') {
                const x = P.x, z = P.z, yaw = P.yaw;
                this.vehicle.place(x, z, yaw, col);
                this.hud.toast('Car reset on its wheels');
            }
            else {
                const s = this.city.layout.carSpawn;
                this.vehicle.place(s.x, s.z, s.yaw, col);
                this.hud.toast(ND.CAR_NAME + ' returned to the plaza pad');
            }
            this.sound.ui();
        }
        setPaint(i) { this.params.paint = i; this.vehicle.model.setColor(new THREE.Color(ND.PAINTS[i])); this.save(); }
        setAccent(i) { this.params.accent = i; this.vehicle.model.setAccent(new THREE.Color(ND.ACCENTS[i])); this.save(); }
        /* ---------- car entry / exit ---------- */
        enterCar() {
            const P = this.vehicle.phys;
            if (P.speed > 2) {
                this.hud.toast('Wait for it to stop');
                return;
            }
            this.vehicle.occupied = true;
            this.sound.door();
            this.setMode('drive');
            this.hud.toast(ND.CAR_NAME + '. W to drive, C for cameras, H to hover', 2.6);
        }
        exitCar() {
            const P = this.vehicle.phys, col = this.city.col;
            if (P.speed > 4) {
                this.hud.toast('Slow down to get out');
                return;
            }
            if (P.hoverK > 0.3 && P.y - P.ground > 1.8) {
                this.hud.toast('Land first: hold Ctrl or Q, then H');
                return;
            }
            const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
            // left door, right door, behind, in front
            const spots = [[cy * 2.1, -sy * 2.1], [-cy * 2.1, sy * 2.1], [-sy * 3.6, -cy * 3.6], [sy * 3.6, cy * 3.6], [cy * 3.2 - sy * 1.2, -sy * 3.2 - cy * 1.2], [-cy * 3.2 - sy * 1.2, sy * 3.2 - cy * 1.2]];
            for (const [ox, oz] of spots) {
                const x = P.x + ox, z = P.z + oz;
                const g = col.groundAt(x, z, P.y + 1.2, 0);
                if (Math.abs(g - P.y) > 1.3)
                    continue;
                if (!col.free(x, z, 0.36, g + 0.42, g + 1.8))
                    continue;
                this.vehicle.occupied = false;
                if (P.hover)
                    P.hover = false;
                this.walker.place(x, z, P.yaw, col);
                this.walker.y = g;
                this.sound.door();
                this.setMode('walk');
                return;
            }
            this.hud.toast('No room to open the door here');
        }
        /* ---------- interactions on foot ---------- */
        findFocus() {
            const W = this.walker;
            let best = null, bd = 2.4;
            for (const it of this.city.streets.interactables) {
                const d = Math.hypot(it.x - W.x, it.z - W.z);
                if (d < bd && Math.abs(it.y - 1.2 - W.y) < 1.6) {
                    bd = d;
                    best = it;
                }
            }
            const P = this.vehicle.phys, dc = Math.hypot(P.x - W.x, P.z - W.z);
            if (dc < 3.4 && Math.abs(P.y - W.y) < 2 && (!best || dc - 1.2 < bd))
                best = { x: P.x, y: P.y, z: P.z, kind: 'car', label: 'Get in the ' + ND.CAR_NAME, id: -1 };
            return best;
        }
        interact(it) {
            switch (it.kind) {
                case 'car':
                    this.enterCar();
                    break;
                case 'vending':
                    this.sound.vend();
                    this.walker.sprintBoost = 30;
                    this.hud.toast('VOLT-UP can: sprint boosted for 30 seconds', 3);
                    break;
                case 'stall':
                    this.sound.sizzle();
                    for (let i = 0; i < 26; i++)
                        this.smoke.emit({ x: it.x + (Math.random() - 0.5) * 1.2, y: 1.6, z: it.z + (Math.random() - 0.5) * 1.2, vx: (Math.random() - 0.5) * 0.4, vy: 0.8 + Math.random(), vz: (Math.random() - 0.5) * 0.4, life: 2.6, size: 0.5, grow: 4, r: 0.85, g: 0.85, b: 0.9, a: 0.35, drag: 0.6 });
                    this.hud.toast(['Grilled skewers, extra glaze', 'Hot noodle cup, steam everywhere', 'Rice crackers in a paper cone'][it.id % 3], 3);
                    break;
                case 'kiosk':
                    this.ui.openGuide();
                    break;
                case 'arcade':
                    this.ui.openArcade();
                    break;
            }
        }
        /* ---------- the frame ---------- */
        start() {
            const loop = (now) => {
                requestAnimationFrame(loop);
                const dt = Math.min(0.05, Math.max(0.0001, (now - (this.last || now)) / 1000));
                this.last = now;
                this.frame(dt);
            };
            requestAnimationFrame(loop);
        }
        frame(dt, draw = true) {
            if (!this.city || this.busy) {
                this.input.endFrame();
                return;
            }
            this.t += dt;
            ND.G.uTime.value = this.t;
            const I = this.input, P = this.vehicle.phys, W = this.walker, col = this.city.col;
            const live = this.playing && !this.busy && !this.ui.modalOpen();
            // ---- keys
            if (live) {
                if (I.hit('Tab'))
                    this.ui.toggleDash();
                if (I.hit('F1'))
                    this.ui.openModal('controls');
                if (I.hit('KeyM'))
                    this.hud.toggleMap();
                if (I.hit('KeyL') && this.mode === 'drive') {
                    this.vehicle.headlights = !this.vehicle.headlights;
                    this.sound.ui();
                }
                if (I.hit('KeyH'))
                    this.toggleHover();
                if (I.hit('KeyC'))
                    this.cycleCarCam();
                if (I.hit('KeyV')) {
                    if (this.mode === 'spectate')
                        this.leaveSpectate();
                    else if (this.mode === 'walk')
                        this.toggleFoot();
                    else
                        this.cycleCarCam();
                }
                if (I.hit('KeyE')) {
                    if (this.mode === 'drive')
                        this.exitCar();
                    else if (this.mode === 'walk' && this.focus)
                        this.interact(this.focus);
                }
            }
            const look = I.locked || I.dragging;
            // ---- player on foot
            if (this.mode === 'walk' && live) {
                if (look)
                    W.look(I.mouseDX, I.mouseDY, this.settings.sens, this.settings.invert);
                W.update(dt, I, col);
                // the parked car is solid
                for (const s of [-1.5, 0, 1.5]) {
                    const cx = P.x + Math.sin(P.yaw) * s, cz = P.z + Math.cos(P.yaw) * s, dx = W.x - cx, dz = W.z - cz, d = Math.hypot(dx, dz);
                    if (d < 1.35 && d > 1e-4 && Math.abs(W.y - P.y) < 1.4) {
                        W.x = cx + (dx / d) * 1.35;
                        W.z = cz + (dz / d) * 1.35;
                    }
                }
            }
            else
                W.update(dt, NO_INPUT, col);
            // ---- car
            const driving = this.mode === 'drive' && live;
            const ci = driving ? {
                throttle: I.key('KeyW') || I.key('ArrowUp') ? 1 : 0, brake: I.key('KeyS') || I.key('ArrowDown') ? 1 : 0,
                steer: (I.key('KeyA') || I.key('ArrowLeft') ? 1 : 0) - (I.key('KeyD') || I.key('ArrowRight') ? 1 : 0),
                handbrake: I.key('Space'), nitro: I.key('ShiftLeft') || I.key('ShiftRight'), up: I.key('Space'), down: I.key('ControlLeft') || I.key('ControlRight') || I.key('KeyQ')
            } : IDLE_CAR;
            const wasNitro = P.nitroOn;
            this.vehicle.update(dt, ci, col, this.t);
            if (P.nitroOn && !wasNitro) {
                this.sound.nitroKick();
                this.rig.shake = Math.max(this.rig.shake, 0.6);
            }
            if (P.impact > 2.5) {
                this.sound.impact(P.impact);
                this.rig.shake = Math.max(this.rig.shake, ND.clamp(P.impact * 0.12, 0, 1.4));
            }
            this.npcCollide(dt);
            // ---- world simulation
            const ob = this.obstacles;
            ob[0].x = P.x;
            ob[0].y = P.y - P.ground < 3 ? P.y : 99;
            ob[0].z = P.z;
            ob[0].vx = P.vx;
            ob[0].vz = P.vz;
            const onFoot = this.mode !== 'drive' && !(this.mode === 'spectate' && this.specFrom === 'drive');
            ob[1].x = W.x;
            ob[1].y = onFoot ? W.y : 99;
            ob[1].z = W.z;
            ob[1].vx = W.vx;
            ob[1].vz = W.vz;
            this.signals.update(dt);
            this.traffic.update(dt, ob, (x, z, r) => this.peds.crossingNear(x, z, r) || (onFoot && Math.abs(W.x - x) < r && Math.abs(W.z - z) < r && W.y < 2));
            this.peds.update(dt, onFoot ? { x: W.x, z: W.z, active: this.playing } : { x: P.x, z: P.z, active: this.playing && P.y - P.ground < 2 });
            this.flyers.update(dt);
            this.city.update(dt, this.t);
            // ---- spectator controls
            if (this.mode === 'spectate' && live && this.rig.mode === 'aerial') {
                const A = this.rig.aerial, f = I.axis('KeyS', 'KeyW'), s = I.axis('KeyA', 'KeyD'), k = A.dist * 0.9 * dt;
                A.tx += (-Math.sin(A.yaw) * f + Math.cos(A.yaw) * s) * k;
                A.tz += (-Math.cos(A.yaw) * f - Math.sin(A.yaw) * s) * k;
                const lim = this.city.layout.half + 150;
                A.tx = ND.clamp(A.tx, -lim, lim);
                A.tz = ND.clamp(A.tz, -lim, lim);
            }
            // ---- environment (day / night blend)
            this.environment(dt);
            // ---- camera
            const camLook = this.mode === 'walk' ? 0 : look ? 1 : 0;
            this.rig.update(dt, this.t, { walker: W, car: this.vehicle, city: this.city.layout, mouseDX: I.mouseDX * camLook, mouseDY: I.mouseDY * camLook, wheel: I.wheel, col, avatar: this.avatar });
            const cam = this.rig.cam;
            this.camVel.subVectors(cam.position, this.camPrev).divideScalar(Math.max(dt, 1e-3));
            this.camPrev.copy(cam.position);
            if (this.camVel.lengthSq() > 40000)
                this.camVel.set(0, 0, 0);
            // ---- bodies
            const showAv = this.playing && (this.mode === 'walk' ? this.rig.mode === 'tp' : this.mode === 'spectate' && this.specFrom === 'walk');
            this.avatar.root.visible = showAv;
            if (showAv) {
                if (W.speed > 0.4)
                    this.avYaw = ND.dampAngle(this.avYaw, Math.atan2(W.vx, W.vz), 10, dt);
                else if (this.rig.mode === 'tp')
                    this.avYaw = ND.dampAngle(this.avYaw, W.yaw, 3, dt);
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
                    if (Math.abs(v.x - cam.position.x) > 70 || Math.abs(v.z - cam.position.z) > 70)
                        continue;
                    this.smoke.emit({ x: v.x + (Math.random() - 0.5) * 0.6, y: v.y + 0.1, z: v.z + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 0.3, vy: 1.2 + Math.random() * 0.8, vz: (Math.random() - 0.5) * 0.3, life: 3.2, size: 0.9, grow: 3.5, r: 0.7, g: 0.72, b: 0.8, a: 0.22, drag: 0.5 });
                }
            }
            this.smoke.update(dt);
            this.glow.update(dt);
            this.sky.update(this.t, cam);
            this.lightPool(dt, cam.position);
            // ---- focus / prompt
            if (this.mode === 'walk' && this.playing) {
                this.focus = this.findFocus();
                this.hud.prompt(this.focus ? this.focus.label : null);
            }
            else {
                this.focus = null;
                this.hud.prompt(null);
            }
            // ---- post
            const fu = this.renderer.final.uniforms;
            fu.uTime.value = this.t;
            const sp = P.speed, inCar = this.vehicle.occupied && this.mode === 'drive';
            fu.uSpeed.value = ND.damp(fu.uSpeed.value, inCar && this.rig.mode !== 'top' ? ND.clamp((sp - 28) / 55, 0, 1) * 0.55 + (P.nitroOn ? 0.45 : 0) : 0, 4, dt);
            const drops = cockpit && inCar ? ND.G.uRain.value * ND.clamp(1 - sp / 70, 0.25, 1) : 0;
            fu.uDrops.value = ND.damp(fu.uDrops.value, drops, 2, dt);
            if (fu.uDrops.value > 0.02) {
                this.wiper += dt;
                const ph = this.wiper % 2.4;
                fu.uWiper.value = ph < 1.2 ? Math.sin((ph / 1.2) * Math.PI - Math.PI / 2) * 1.25 : -9;
            }
            else
                fu.uWiper.value = -9;
            fu.uCA.value = 0.0015 + (P.nitroOn && inCar ? 0.004 : 0);
            // ---- audio
            if (this.sound.ctx) {
                this.traffic.near(cam.position.x, cam.position.z, 60, this.near);
                const nTraf = this.near.length;
                this.near.length = 0;
                this.city.rail.head(this.v);
                const dTrain = this.v.distanceTo(cam.position);
                this.sound.update(dt, {
                    rain: ND.G.uRain.value, traffic: ND.clamp(nTraf / 10, 0, 1), inCar, cockpit, rpm: P.rpm, throttle: ci.throttle, speed: inCar ? sp : 0,
                    skid: inCar ? Math.max(P.skid[2], P.skid[3]) * (P.airborne ? 0 : 1) : 0, nitro: inCar && P.nitroOn, hover: inCar ? P.hoverK : 0, train: ND.clamp(1 - dTrain / 220, 0, 1)
                });
            }
            // ---- draw
            if (draw)
                this.renderer.render(this.scene, cam);
            if (this.playing && draw) {
                this.hud.update(dt, this);
                const label = this.mode === 'drive' ? (P.hoverK > 0.5 ? 'HOVER' : 'DRIVE') + ' · ' + ND.CAM_NAMES[this.rig.mode] : this.mode === 'walk' ? 'WALK · ' + ND.CAM_NAMES[this.rig.mode] : ND.CAM_NAMES[this.rig.mode];
                const px = this.mode === 'drive' ? P.x : W.x, pz = this.mode === 'drive' ? P.z : W.z;
                this.hud.mode(label.toUpperCase(), ND.DISTRICT_NAMES[this.city.layout.districtAt(px, pz)]);
                this.hud.hint(this.hintFor());
                this.hud.cross(this.mode === 'walk' && this.rig.mode === 'fp');
            }
            I.endFrame();
        }
        hintFor() {
            const k = (s) => '<kbd>' + s + '</kbd>';
            if (this.mode === 'spectate')
                return this.rig.mode === 'aerial' ? 'Drag to orbit · Wheel zoom · ' + k('W') + k('A') + k('S') + k('D') + ' pan · ' + k('V') + ' return' : k('V') + ' return';
            if (this.mode === 'drive') {
                if (this.vehicle.phys.hoverK > 0.5)
                    return k('Space') + ' climb · ' + k('Q') + ' descend · ' + k('W') + k('S') + ' thrust · ' + k('A') + k('D') + ' turn · ' + k('H') + ' wheels down';
                return k('W') + k('S') + ' drive · ' + k('Space') + ' drift · ' + k('Shift') + ' nitro · ' + k('C') + ' camera · ' + k('H') + ' hover · ' + k('E') + ' exit';
            }
            return k('W') + k('A') + k('S') + k('D') + ' move · ' + k('Shift') + ' sprint · ' + k('Space') + ' jump · ' + k('E') + ' interact · ' + k('V') + ' view · ' + k('Tab') + ' city controls';
        }
        /** blend sky, fog, lights and post between night and day */
        environment(dt) {
            const target = this.params.day ? 1 : 0;
            ND.G.uDay.value = ND.damp(ND.G.uDay.value, target, 1.6, dt);
            if (Math.abs(ND.G.uDay.value - target) < 0.002)
                ND.G.uDay.value = target;
            const d = ND.G.uDay.value;
            ND.G.uFogCol.value.copy(NIGHT.fog).lerp(DAY.fog, d);
            ND.G.uHorizon.value.copy(NIGHT.hor).lerp(DAY.hor, d);
            ND.G.uSkyTop.value.copy(NIGHT.top).lerp(DAY.top, d);
            ND.G.uFog.value = this.baseFog * ND.lerp(1, 0.45, d);
            const fog = this.scene.fog;
            fog.color.copy(ND.G.uFogCol.value);
            fog.density = ND.G.uFog.value;
            // wet streets dry slowly when the rain stops, but stay damp
            ND.G.uWet.value = ND.damp(ND.G.uWet.value, Math.max(ND.G.uRain.value > 0 ? 0.55 + ND.G.uRain.value * 0.45 : 0.3, 0), ND.G.uRain.value > ND.G.uWet.value ? 0.8 : 0.05, dt);
            this.hemi.color.setRGB(ND.lerp(0.23, 0.75, d), ND.lerp(0.25, 0.78, d), ND.lerp(0.48, 0.85, d));
            this.hemi.groundColor.setRGB(ND.lerp(0.1, 0.3, d), ND.lerp(0.05, 0.3, d), ND.lerp(0.09, 0.32, d));
            this.hemi.intensity = ND.lerp(0.32, 1.1, d);
            this.moon.color.setRGB(ND.lerp(0.56, 1, d), ND.lerp(0.64, 0.95, d), ND.lerp(1, 0.86, d));
            this.moon.intensity = ND.lerp(0.35, 1.8, d);
            this.moon.position.copy(d > 0.5 ? ND.G.uSunDir.value : ND.G.uMoonDir.value).multiplyScalar(400);
            this.renderer.bloom.strength = ND.lerp(0.7, 0.25, d) * (0.75 + 0.25 * Math.min(1, ND.G.uNeon.value));
            this.renderer.final.uniforms.uExposure.value = ND.lerp(0.95, 0.85, d);
            this.vehicle.model.spot.intensity = this.vehicle.headlights ? ND.lerp(60, 20, d) : 0;
            // re-capture reflections after the sky settles
            if (Math.abs(this.envDay - d) > 0.5 && d === target) {
                this.envT += dt;
                if (this.envT > 0.3) {
                    this.envT = 0;
                    this.bakeEnv();
                }
            }
        }
        /** four real point lights follow the player through the brightest nearby neon */
        lightPool(dt, cam) {
            this.poolT -= dt;
            const P = this.vehicle.phys, fx = this.mode === 'drive' ? P.x : cam.x, fz = this.mode === 'drive' ? P.z : cam.z;
            if (this.poolT <= 0) {
                this.poolT = 0.25;
                const best = [];
                for (const c of this.cands) {
                    const dx = c.x - fx, dz = c.z - fz, d2 = dx * dx + dz * dz;
                    if (d2 > 3600)
                        continue;
                    const s = c.k / (1 + d2 * 0.01);
                    if (best.length < 4)
                        best.push({ s, c });
                    else {
                        let mi = 0;
                        for (let i = 1; i < 4; i++)
                            if (best[i].s < best[mi].s)
                                mi = i;
                        if (s > best[mi].s)
                            best[mi] = { s, c };
                    }
                }
                this.pool.forEach((l, i) => { const b = best[i]; l._t = b ? b.c : null; });
            }
            const night = 1 - ND.G.uDay.value;
            for (const l of this.pool) {
                const c = l._t;
                if (!c) {
                    l.intensity = ND.damp(l.intensity, 0, 6, dt);
                    continue;
                }
                const d = Math.hypot(c.x - fx, c.z - fz), k = ND.clamp(1 - d / 60, 0, 1);
                if (l.intensity < 0.05) {
                    l.position.set(c.x, c.y, c.z);
                    l.color.copy(c.c);
                }
                else {
                    l.position.lerp(ND.V1.set(c.x, c.y, c.z), 1 - Math.exp(-dt * 6));
                    l.color.lerp(c.c, 1 - Math.exp(-dt * 6));
                }
                l.intensity = ND.damp(l.intensity, 5 * k * k * night * ND.G.uNeon.value * ND.clamp(c.k, 0.3, 1.2), 5, dt);
            }
        }
        /** the player's car against NPC cars: push apart, bounce, sparks */
        npcCollide(dt) {
            this.hitCool -= dt;
            const P = this.vehicle.phys;
            if (P.hoverK > 0.5 && P.y - P.ground > 3)
                return;
            this.traffic.near(P.x, P.z, 9, this.near);
            this.traffic.nearHw(P.x, P.z, P.y, 9, this.near);
            const bx = Math.sin(P.yaw), bz = Math.cos(P.yaw);
            for (const n of this.near) {
                const ny = n.y;
                if (ny !== undefined ? Math.abs(ny - P.y) > 2.5 : P.y - P.ground > 2.5 || P.y > 3)
                    continue;
                const ax = Math.sin(n.yaw), az = Math.cos(n.yaw);
                let best = 1e9, nx = 0, nz = 0;
                for (const sa of [-1.5, 0, 1.5])
                    for (const sb of [-1.5, 0, 1.5]) {
                        const px = P.x + bx * sb - (n.x + ax * sa), pz = P.z + bz * sb - (n.z + az * sa), d2 = px * px + pz * pz;
                        if (d2 < best) {
                            best = d2;
                            nx = px;
                            nz = pz;
                        }
                    }
                const d = Math.sqrt(best), R = 2.0;
                if (d >= R || d < 1e-4)
                    continue;
                nx /= d;
                nz /= d;
                P.x += nx * (R - d);
                P.z += nz * (R - d);
                const vn = P.vx * nx + P.vz * nz;
                if (vn < 0) {
                    P.vx -= vn * nx * 1.45;
                    P.vz -= vn * nz * 1.45;
                    P.r += (bx * nz - bz * nx) * -vn * 0.04;
                    if (-vn > 2.5 && this.hitCool <= 0) {
                        this.hitCool = 0.25;
                        this.sound.impact(-vn);
                        this.rig.shake = Math.max(this.rig.shake, ND.clamp(-vn * 0.1, 0, 1.2));
                        for (let q = 0; q < Math.min(30, -vn * 2.5); q++)
                            this.glow.emit({ x: P.x - nx * 1.1, y: P.y + 0.6, z: P.z - nz * 1.1, vx: nx * 3 + (Math.random() - 0.5) * 7, vy: Math.random() * 4, vz: nz * 3 + (Math.random() - 0.5) * 7, life: 0.5, size: 0.12, r: 2.2, g: 1.1, b: 0.3, a: 1, grav: 14 });
                    }
                }
            }
            this.near.length = 0;
        }
    }
    ND.Game = Game;
    const NO_INPUT = { key: () => false, hit: () => false, axis: () => 0 };
    const IDLE_CAR = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false, up: false, down: false };
    ND.wait = (ms) => new Promise((r) => setTimeout(r, ms));
    /* ---------- boot ---------- */
    window.addEventListener('load', () => {
        let game;
        try {
            game = new Game();
        }
        catch (e) {
            const s = document.getElementById('load-step');
            if (s)
                s.textContent = 'This browser could not start WebGL. Try Chrome or Edge with hardware acceleration on.';
            console.warn(e);
            return;
        }
        window.ND_DEBUG = {
            game,
            state: () => {
                const g = game, P = g.vehicle.phys, W = g.walker, info = g.renderer.gl.info;
                return { mode: g.mode, cam: g.rig.mode, playing: g.playing, busy: g.busy, walker: [W.x, W.y, W.z].map((v) => Math.round(v * 10) / 10), car: { x: Math.round(P.x), y: Math.round(P.y * 10) / 10, z: Math.round(P.z), kmh: Math.round(P.speed * 3.6), gear: P.gearLabel, hover: P.hoverK, occupied: g.vehicle.occupied }, fps: Math.round(g.hud.fps), calls: info.render.calls, tris: info.render.triangles, buildings: g.city ? g.city.buildings.buildings.length : 0 };
            },
            down: (code) => game.input.press(code), up: (code) => game.input.release(code),
            tap: (code) => { game.input.press(code); setTimeout(() => game.input.release(code), 60); },
            /** advance the simulation without drawing (tests on slow software GL) */
            sim: (secs, hold = []) => { hold.forEach((c) => game.input.press(c)); for (let i = 0; i < Math.round(secs * 60); i++) {
                hold.forEach((c) => game.input.press(c));
                game.frame(1 / 60, false);
            } hold.forEach((c) => game.input.release(c)); }
        };
        game.ui.loading(true, 0.01, 'Starting the engine');
        game.start();
        game.generate(game.params.seed).then(() => game.ui.menu(true)).catch((e) => { console.warn(e); const s = document.getElementById('load-step'); if (s)
            s.textContent = 'The city failed to build: ' + (e && e.message); });
    });
})(ND || (ND = {}));
/* Procedural sound (WebAudio, no files): rain bed, city hum, distant traffic, sirens,
   train pass-bys, wet footsteps, an engine that follows rpm and throttle, turbo whine,
   tyre squeal, hover hum, wind, impacts, doors and UI blips, and a soft synth pad. */
var ND;
(function (ND) {
    class Sound {
        constructor() {
            this.ctx = null;
            this.eng = [];
            this.ambientOn = true;
            this.musicOn = true;
            this.volume = 0.8;
            this.nextEvent = 4;
            this.chordT = 0;
            this.pad = [];
        }
        start() {
            if (this.ctx) {
                if (this.ctx.state === 'suspended')
                    this.ctx.resume();
                return;
            }
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC)
                return;
            const c = new AC();
            this.ctx = c;
            this.master = c.createGain();
            this.master.gain.value = this.volume;
            const comp = c.createDynamicsCompressor();
            comp.threshold.value = -14;
            comp.ratio.value = 4;
            this.master.connect(comp);
            comp.connect(c.destination);
            this.amb = c.createGain();
            this.amb.connect(this.master);
            this.sfx = c.createGain();
            this.sfx.connect(this.master);
            this.mus = c.createGain();
            this.mus.gain.value = 0.0;
            this.mus.connect(this.master);
            // noise buffers
            const n = c.sampleRate * 2;
            this.noise = c.createBuffer(1, n, c.sampleRate);
            this.brown = c.createBuffer(1, n, c.sampleRate);
            const d = this.noise.getChannelData(0), b = this.brown.getChannelData(0);
            let last = 0;
            for (let i = 0; i < n; i++) {
                d[i] = Math.random() * 2 - 1;
                last = (last + 0.02 * d[i]) / 1.02;
                b[i] = last * 3.5;
            }
            const loop = (buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 1.5); return s; };
            const chain = (src, ...nodes) => { let p = src; for (const nd of nodes) {
                p.connect(nd);
                p = nd;
            } return p; };
            const filt = (type, f, q = 0.7) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
            const gain = (v) => { const g = c.createGain(); g.gain.value = v; return g; };
            // rain bed + roof patter (heard in the cockpit)
            this.rainG = gain(0);
            chain(loop(this.noise), filt('highpass', 500), filt('lowpass', 6500), this.rainG).connect(this.amb);
            this.roofG = gain(0);
            chain(loop(this.noise), filt('bandpass', 2600, 0.6), this.roofG).connect(this.amb);
            // city hum + distant traffic
            this.humG = gain(0.22);
            chain(loop(this.brown), filt('lowpass', 180), this.humG).connect(this.amb);
            this.trafF = filt('bandpass', 420, 0.8);
            this.trafG = gain(0);
            chain(loop(this.brown), this.trafF, this.trafG).connect(this.amb);
            this.trainG = gain(0);
            chain(loop(this.brown), filt('bandpass', 900, 1.2), this.trainG).connect(this.amb);
            // engine: three detuned oscillators through a soft clipper and a throttle-opened filter
            const shaper = c.createWaveShaper();
            const curve = new Float32Array(1024);
            for (let i = 0; i < 1024; i++) {
                const x = (i / 1023) * 2 - 1;
                curve[i] = Math.tanh(x * 2.2);
            }
            shaper.curve = curve;
            this.engF = filt('lowpass', 700, 2);
            this.engG = gain(0);
            for (const [type, mul] of [['sawtooth', 1], ['square', 0.5], ['sawtooth', 2.01]]) {
                const o = c.createOscillator();
                o.type = type;
                o.frequency.value = 40 * mul;
                o._mul = mul;
                o.connect(shaper);
                o.start();
                this.eng.push(o);
            }
            chain(shaper, this.engF, this.engG).connect(this.sfx);
            this.turbo = c.createOscillator();
            this.turbo.type = 'sine';
            this.turboG = gain(0);
            chain(this.turbo, this.turboG).connect(this.sfx);
            this.turbo.start();
            this.skidG = gain(0);
            chain(loop(this.noise), filt('bandpass', 1300, 4), this.skidG).connect(this.sfx);
            this.hovO = c.createOscillator();
            this.hovO.type = 'triangle';
            this.hovO.frequency.value = 95;
            this.hovG = gain(0);
            chain(this.hovO, filt('lowpass', 600), this.hovG).connect(this.sfx);
            this.hovO.start();
            this.windF = filt('lowpass', 400);
            this.windG = gain(0);
            chain(loop(this.noise), this.windF, this.windG).connect(this.sfx);
            // synth pad
            this.padF = filt('lowpass', 900, 0.5);
            this.padF.connect(this.mus);
            for (let i = 0; i < 4; i++) {
                const o = c.createOscillator();
                o.type = 'sawtooth';
                o.detune.value = (i - 1.5) * 9;
                const g = gain(0.05);
                o.connect(g);
                g.connect(this.padF);
                o.start();
                this.pad.push(o);
            }
            this.chord(0);
        }
        chord(k) {
            if (!this.ctx)
                return;
            const roots = [[220, 261.6, 329.6, 392], [196, 246.9, 293.7, 370], [174.6, 220, 261.6, 329.6], [207.7, 261.6, 311.1, 392]][k % 4];
            this.pad.forEach((o, i) => o.frequency.setTargetAtTime(roots[i] / 2, this.ctx.currentTime, 1.5));
        }
        setVolume(v) { this.volume = v; if (this.master)
            this.master.gain.value = v; }
        update(dt, s) {
            const c = this.ctx;
            if (!c)
                return;
            const t = c.currentTime, k = (g, v, tc = 0.12) => g.setTargetAtTime(v, t, tc);
            const amb = this.ambientOn ? 1 : 0;
            k(this.rainG.gain, amb * s.rain * (s.cockpit ? 0.15 : 0.32));
            k(this.roofG.gain, amb * s.rain * (s.cockpit ? 0.12 : 0));
            k(this.humG.gain, amb * 0.2);
            k(this.trafG.gain, amb * (0.05 + s.traffic * 0.22));
            k(this.trafF.frequency, 380 + Math.sin(t * 0.3) * 120, 0.5);
            k(this.trainG.gain, amb * s.train * 0.5);
            k(this.mus.gain, this.musicOn ? 0.5 : 0, 1);
            this.chordT += dt;
            if (this.chordT > 12) {
                this.chordT = 0;
                this.chord(Math.floor(t / 12));
            }
            // engine
            const on = s.inCar ? 1 : 0;
            const f = 32 + (s.rpm / 8300) * 150;
            this.eng.forEach((o) => k(o.frequency, f * o._mul, 0.04));
            k(this.engF.frequency, 300 + s.throttle * 2600 + (s.rpm / 8300) * 900, 0.05);
            k(this.engG.gain, on * (0.07 + s.throttle * 0.11) * (1 - s.hover * 0.7) * (s.cockpit ? 1 : 0.8), 0.05);
            k(this.turbo.frequency, 1800 + s.rpm * 0.35, 0.05);
            k(this.turboG.gain, on * (s.nitro ? 0.05 : s.throttle * 0.008), 0.08);
            k(this.skidG.gain, on * ND.clamp(s.skid, 0, 1) * 0.28, 0.05);
            k(this.hovO.frequency, 85 + s.speed * 1.2, 0.1);
            k(this.hovG.gain, on * s.hover * 0.16, 0.2);
            k(this.windF.frequency, 300 + s.speed * 40, 0.2);
            k(this.windG.gain, ND.clamp(s.speed / 60, 0, 1) * 0.18 * (s.cockpit ? 0.4 : 1), 0.2);
            // distant city events
            this.nextEvent -= dt;
            if (this.nextEvent <= 0 && this.ambientOn) {
                this.nextEvent = 6 + Math.random() * 14;
                if (Math.random() < 0.45)
                    this.siren();
                else
                    this.horn();
            }
        }
        env(node, a, peak, d) {
            const c = this.ctx, g = c.createGain(), t = c.currentTime;
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(peak, t + a);
            g.gain.exponentialRampToValueAtTime(0.0005, t + a + d);
            node.connect(g);
            return g;
        }
        burst(f, q, peak, dur, type = 'bandpass', bus) {
            const c = this.ctx;
            if (!c)
                return;
            const s = c.createBufferSource();
            s.buffer = this.noise;
            const fl = c.createBiquadFilter();
            fl.type = type;
            fl.frequency.value = f;
            fl.Q.value = q;
            s.connect(fl);
            this.env(fl, 0.003, peak, dur).connect(bus || this.sfx);
            s.start(c.currentTime, Math.random());
            s.stop(c.currentTime + dur + 0.05);
        }
        tone(f0, f1, peak, dur, type = 'sine', bus) {
            const c = this.ctx;
            if (!c)
                return;
            const o = c.createOscillator();
            o.type = type;
            o.frequency.setValueAtTime(f0, c.currentTime);
            o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), c.currentTime + dur);
            this.env(o, 0.005, peak, dur).connect(bus || this.sfx);
            o.start();
            o.stop(c.currentTime + dur + 0.05);
        }
        step(wet, sprint) { this.burst(sprint ? 900 : 700, 1.2, 0.12, 0.07, 'bandpass'); if (wet > 0.2)
            this.burst(3200, 0.8, 0.06 * wet, 0.12, 'highpass'); }
        impact(k) { this.burst(140, 0.8, Math.min(0.7, k * 0.06), 0.35, 'lowpass'); this.burst(2400, 1.5, Math.min(0.3, k * 0.03), 0.25); }
        door() { this.burst(240, 1, 0.35, 0.18, 'lowpass'); setTimeout(() => this.burst(900, 2, 0.12, 0.06), 140); }
        ui() { this.tone(1400, 1900, 0.05, 0.06, 'triangle'); }
        beep(f) { this.tone(f, f, 0.08, 0.09, 'square'); }
        vend() { this.tone(880, 1320, 0.07, 0.1, 'triangle'); setTimeout(() => this.burst(200, 1, 0.4, 0.2, 'lowpass'), 420); setTimeout(() => this.burst(4000, 2, 0.06, 0.4, 'highpass'), 700); }
        sizzle() { this.burst(5000, 0.6, 0.12, 1.2, 'highpass'); }
        nitroKick() { this.burst(600, 0.7, 0.25, 0.5, 'lowpass'); this.tone(300, 900, 0.06, 0.4, 'sawtooth'); }
        hoverToggle(up) { this.tone(up ? 120 : 420, up ? 420 : 110, 0.12, 0.9, 'sawtooth'); }
        siren() { const c = this.ctx; if (!c)
            return; const o = c.createOscillator(); o.type = 'triangle'; const lfo = c.createOscillator(); lfo.frequency.value = 0.6; const lg = c.createGain(); lg.gain.value = 180; lfo.connect(lg); lg.connect(o.frequency); o.frequency.value = 760; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; o.connect(f); this.env(f, 1.5, 0.025, 4).connect(this.amb); o.start(); lfo.start(); o.stop(c.currentTime + 6); lfo.stop(c.currentTime + 6); }
        horn() { this.tone(330, 320, 0.03, 0.5, 'sawtooth', this.amb); }
    }
    ND.Sound = Sound;
})(ND || (ND = {}));
/* Procedural architecture: tiered towers with setbacks, chamfered / round / L / hex
   footprints, ledges, crowns, spires, helipads, neon edge strips and rooftop clutter.
   Output is merged per 240 m chunk (frustum culled) so the whole skyline is a few draw calls. */
var ND;
(function (ND) {
    const NEON = [new THREE.Color(0.05, 0.85, 1), new THREE.Color(1, 0.08, 0.72), new THREE.Color(0.55, 0.18, 1), new THREE.Color(1, 0.42, 0.06), new THREE.Color(1, 0.22, 0.42), new THREE.Color(0.75, 0.9, 1)];
    function neonColor(h) { return NEON[Math.floor(((h % 1) + 1) % 1 * 6) % 6]; }
    ND.neonColor = neonColor;
    function shapePoly(kind, cx, cz, hx, hz, r) {
        switch (kind) {
            case 'chamfer': {
                const c = Math.min(hx, hz) * r.range(0.16, 0.32);
                return [{ x: cx - hx + c, z: cz - hz }, { x: cx + hx - c, z: cz - hz }, { x: cx + hx, z: cz - hz + c }, { x: cx + hx, z: cz + hz - c }, { x: cx + hx - c, z: cz + hz }, { x: cx - hx + c, z: cz + hz }, { x: cx - hx, z: cz + hz - c }, { x: cx - hx, z: cz - hz + c }];
            }
            case 'round': {
                const out = [], n = 24;
                for (let i = 0; i < n; i++) {
                    const a = (i / n) * ND.TAU;
                    out.push({ x: cx + Math.cos(a) * hx, z: cz + Math.sin(a) * hz });
                }
                return out;
            }
            case 'notch': {
                const fx = r.range(0.35, 0.55), fz = r.range(0.35, 0.55), sx = r.chance(0.5) ? 1 : -1, sz = r.chance(0.5) ? 1 : -1;
                // L-shape: remove the (sx,sz) corner
                const X0 = cx - hx, X1 = cx + hx, Z0 = cz - hz, Z1 = cz + hz, mx = cx + sx * hx * (1 - 2 * fx), mz = cz + sz * hz * (1 - 2 * fz);
                const pts = sx > 0 && sz > 0 ? [{ x: X0, z: Z0 }, { x: X1, z: Z0 }, { x: X1, z: mz }, { x: mx, z: mz }, { x: mx, z: Z1 }, { x: X0, z: Z1 }]
                    : sx < 0 && sz > 0 ? [{ x: X0, z: Z0 }, { x: X1, z: Z0 }, { x: X1, z: Z1 }, { x: mx, z: Z1 }, { x: mx, z: mz }, { x: X0, z: mz }]
                        : sx > 0 && sz < 0 ? [{ x: X0, z: Z0 }, { x: mx, z: Z0 }, { x: mx, z: mz }, { x: X1, z: mz }, { x: X1, z: Z1 }, { x: X0, z: Z1 }]
                            : [{ x: mx, z: Z0 }, { x: X1, z: Z0 }, { x: X1, z: Z1 }, { x: X0, z: Z1 }, { x: X0, z: mz }, { x: mx, z: mz }];
                return pts;
            }
            case 'hex': {
                if (hx >= hz) {
                    const e = hz * 0.6;
                    return [{ x: cx - hx, z: cz }, { x: cx - hx + e, z: cz - hz }, { x: cx + hx - e, z: cz - hz }, { x: cx + hx, z: cz }, { x: cx + hx - e, z: cz + hz }, { x: cx - hx + e, z: cz + hz }];
                }
                const e = hx * 0.6;
                return [{ x: cx, z: cz - hz }, { x: cx + hx, z: cz - hz + e }, { x: cx + hx, z: cz + hz - e }, { x: cx, z: cz + hz }, { x: cx - hx, z: cz + hz - e }, { x: cx - hx, z: cz - hz + e }];
            }
            default: return [{ x: cx - hx, z: cz - hz }, { x: cx + hx, z: cz - hz }, { x: cx + hx, z: cz + hz }, { x: cx - hx, z: cz + hz }];
        }
    }
    function scalePoly(poly, cx, cz, s, grow = 0) {
        return poly.map((p) => { const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz) || 1; const k = s + grow / d; return { x: cx + dx * k, z: cz + dz * k }; });
    }
    class CityBuildings {
        constructor(L, col, mats) {
            this.L = L;
            this.col = col;
            this.mats = mats;
            this.group = new THREE.Group();
            this.buildings = [];
            this.slots = [];
            this.splats = [];
            this.roofLights = [];
            this.fac = new Map();
            this.neon = new Map();
            this.props = { tank: [], hvac: [], mast: [], dish: [] };
            this.disposables = [];
            this.rng = new ND.Rng(L.p.seed ^ 0x51f15e);
        }
        chunk(map, x, z, kind) {
            const k = Math.floor(x / 240) + ',' + Math.floor(z / 240);
            let g = map.get(k);
            if (!g) {
                g = new ND.GeoBuilder();
                if (kind === 'fac')
                    g.attr('aI', 4).attr('aI2', 4);
                else
                    g.attr('aCol', 3).attr('aP', 2);
                map.set(k, g);
            }
            return g;
        }
        generate() {
            const L = this.L, r = this.rng, dens = L.p.density;
            for (const b of L.blocks) {
                if (b.kind === 'plaza') {
                    this.plazaTower(b);
                    continue;
                }
                if (b.kind === 'park')
                    continue;
                for (const lot of b.lots) {
                    if (!r.chance(0.35 + dens * 0.65)) {
                        this.lowShops(lot);
                        continue;
                    }
                    this.tower(lot, b.district, false);
                }
            }
            for (const b of L.outer)
                for (const lot of b.lots)
                    this.tower(lot, b.district, true);
            this.skyline();
            this.finish();
        }
        heightFor(d, cx, cz, outer) {
            const r = this.rng, L = this.L, hv = L.p.heightVar;
            const centre = 1 - ND.clamp(Math.hypot(cx, cz) / (L.half * 1.1), 0, 1);
            let lo = 20, hi = 60, style = 1 /* Style.Office */;
            const t = r.next();
            switch (d) {
                case 0 /* District.Core */:
                    style = t < 0.45 ? 0 /* Style.Glass */ : t < 0.72 ? 4 /* Style.Mega */ : 1 /* Style.Office */;
                    lo = 85;
                    hi = 250;
                    break;
                case 1 /* District.Market */:
                    style = t < 0.5 ? 5 /* Style.Shop */ : t < 0.72 ? 1 /* Style.Office */ : 2 /* Style.Resi */;
                    lo = style === 5 /* Style.Shop */ ? 12 : 40;
                    hi = style === 5 /* Style.Shop */ ? 46 : 125;
                    break;
                case 2 /* District.Residential */:
                    style = t < 0.72 ? 2 /* Style.Resi */ : 5 /* Style.Shop */;
                    lo = 38;
                    hi = 150;
                    break;
                default:
                    style = t < 0.7 ? 3 /* Style.Industrial */ : 2 /* Style.Resi */;
                    lo = 14;
                    hi = 52;
                    break;
            }
            if (outer) {
                lo = 40;
                hi = 190;
                style = t < 0.5 ? 2 /* Style.Resi */ : t < 0.8 ? 1 /* Style.Office */ : 4 /* Style.Mega */;
            }
            const mean = (lo + hi) / 2;
            let h = lo + (hi - lo) * Math.pow(r.next(), 1.35) * (0.75 + centre * 0.5);
            h = mean + (h - mean) * (0.25 + hv * 1.0);
            return { h: Math.max(10, h), style };
        }
        tower(lot, d, outer) {
            const r = this.rng;
            const m = r.range(0.4, 1.6);
            const x0 = lot.x0 + m, x1 = lot.x1 - m, z0 = lot.z0 + m, z1 = lot.z1 - m;
            if (x1 - x0 < 8 || z1 - z0 < 8)
                return;
            const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
            const { h, style } = this.heightFor(d, cx, cz, outer);
            let shape = 'box';
            const s = r.next();
            if (style === 0 /* Style.Glass */ || style === 4 /* Style.Mega */)
                shape = s < 0.3 ? 'chamfer' : s < 0.5 && Math.abs(hx - hz) < hx * 0.45 ? 'round' : s < 0.68 ? 'hex' : s < 0.8 ? 'notch' : 'box';
            else if (style === 2 /* Style.Resi */)
                shape = s < 0.22 ? 'notch' : s < 0.38 ? 'chamfer' : 'box';
            else if (style === 1 /* Style.Office */)
                shape = s < 0.3 ? 'chamfer' : s < 0.4 ? 'notch' : 'box';
            const poly = shapePoly(shape, cx, cz, hx, hz, r);
            const b = { id: this.buildings.length, x0, z0, x1, z1, h, style, district: d, seed: Math.floor(r.range(1, 999)), hue: r.next(), poly, cx, cz };
            this.buildings.push(b);
            this.raise(b, shape, lot, outer);
        }
        raise(b, shape, lot, outer) {
            var _a, _b;
            const r = this.rng, h = b.h, cx = b.cx, cz = b.cz;
            const fh = b.style === 3 /* Style.Industrial */ ? r.range(5, 6.2) : b.style === 0 /* Style.Glass */ ? r.range(3.8, 4.3) : b.style === 2 /* Style.Resi */ ? r.range(3.0, 3.4) : r.range(3.5, 4.1);
            const ww = b.style === 0 /* Style.Glass */ ? r.range(1.3, 1.7) : b.style === 3 /* Style.Industrial */ ? r.range(3.5, 6) : b.style === 4 /* Style.Mega */ ? r.range(1.8, 2.6) : r.range(2.0, 3.1);
            const lit = b.style === 3 /* Style.Industrial */ ? r.range(0.08, 0.22) : r.range(0.12, 0.4);
            const band = (b.style === 4 /* Style.Mega */ || b.style === 0 /* Style.Glass */) && r.chance(0.55) ? r.int(4, 12) : b.style === 2 /* Style.Resi */ && r.chance(0.2) ? r.int(6, 10) : 0;
            const tiers = h < 45 ? 1 : h < 100 ? r.int(1, 2) : r.int(2, 4);
            const fr = [[1], [0.62, 1], [0.5, 0.78, 1], [0.42, 0.66, 0.85, 1]][tiers - 1];
            const fac = this.chunk(this.fac, cx, cz, 'fac'), neon = this.chunk(this.neon, cx, cz, 'neon');
            const nc = neonColor(b.hue);
            let y0 = 0, poly = b.poly, u0 = r.range(0, 50), sc = 1;
            const minHalf = Math.min(b.x1 - b.x0, b.z1 - b.z0) / 2;
            const edgeNeon = (b.style === 4 /* Style.Mega */ || b.style === 0 /* Style.Glass */ || (b.style === 1 /* Style.Office */ && r.chance(0.35)) || r.chance(0.12)) && shape !== 'round';
            const ringNeon = r.chance(b.style === 3 /* Style.Industrial */ ? 0.25 : 0.6);
            const mode = r.chance(0.25) ? 1 : r.chance(0.12) ? 2 : r.chance(0.2) ? 3 : 0;
            for (let t = 0; t < tiers; t++) {
                const y1 = h * fr[t];
                const smooth = shape === 'round';
                fac.set('aI', b.seed, b.style, fh, ww).set('aI2', b.hue, lit, band, 0);
                u0 = fac.prism(poly, y0, y1, { smooth, top: true, u0, onTop: () => fac.set('aI2', b.hue, lit, band, 2) });
                // collider for this tier (walkable roof)
                let px0 = 1e9, px1 = -1e9, pz0 = 1e9, pz1 = -1e9;
                for (const p of poly) {
                    px0 = Math.min(px0, p.x);
                    px1 = Math.max(px1, p.x);
                    pz0 = Math.min(pz0, p.z);
                    pz1 = Math.max(pz1, p.z);
                }
                if (shape === 'round')
                    this.col.addCircle((px0 + px1) / 2, (pz0 + pz1) / 2, Math.min(px1 - px0, pz1 - pz0) / 2, 0, y1);
                else if (shape === 'notch') {
                    // two boxes covering the L
                    const xs = poly.map((p) => p.x), zs = poly.map((p) => p.z);
                    const midx = (_a = xs.filter((x) => x > px0 + 0.01 && x < px1 - 0.01)[0]) !== null && _a !== void 0 ? _a : (px0 + px1) / 2;
                    const midz = (_b = zs.filter((z) => z > pz0 + 0.01 && z < pz1 - 0.01)[0]) !== null && _b !== void 0 ? _b : (pz0 + pz1) / 2;
                    // full box minus the missing quadrant: split along x at midx
                    const cntIn = (x, z) => this.pointInPoly(poly, x, z);
                    const qa = cntIn((px0 + midx) / 2, (pz0 + midz) / 2), qb = cntIn((midx + px1) / 2, (pz0 + midz) / 2), qc = cntIn((px0 + midx) / 2, (midz + pz1) / 2), qd = cntIn((midx + px1) / 2, (midz + pz1) / 2);
                    if (qa && qc)
                        this.col.addBox(px0, pz0, midx, pz1, 0, y1, true);
                    else {
                        if (qa)
                            this.col.addBox(px0, pz0, midx, midz, 0, y1, true);
                        if (qc)
                            this.col.addBox(px0, midz, midx, pz1, 0, y1, true);
                    }
                    if (qb && qd)
                        this.col.addBox(midx, pz0, px1, pz1, 0, y1, true);
                    else {
                        if (qb)
                            this.col.addBox(midx, pz0, px1, midz, 0, y1, true);
                        if (qd)
                            this.col.addBox(midx, midz, px1, pz1, 0, y1, true);
                    }
                }
                else
                    this.col.addBox(px0, pz0, px1, pz1, 0, y1, true);
                // ledge / parapet
                fac.set('aI2', b.hue, lit, band, 1);
                const lp = scalePoly(poly, cx, cz, 1, t < tiers - 1 ? 0.7 : 0.25);
                fac.prism(lp, y1 - (t < tiers - 1 ? 0.9 : 0.2), y1 + (t < tiers - 1 ? 0 : 1.1), { top: true, bottom: t < tiers - 1, onTop: () => fac.set('aI2', b.hue, lit, band, 1) });
                // neon: vertical corner strips + crown ring per tier
                neon.set('aCol', nc.r, nc.g, nc.b).set('aP', b.seed % 1, mode);
                if (edgeNeon && poly.length <= 8) {
                    for (let i = 0; i < poly.length; i++) {
                        if (poly.length === 8 && i % 2 === 1)
                            continue;
                        const p = poly[i], dx = p.x - cx, dz = p.z - cz, dd = Math.hypot(dx, dz) || 1;
                        const ox = p.x + (dx / dd) * 0.22, oz = p.z + (dz / dd) * 0.22;
                        neon.box(ox - 0.14, y0 + (t === 0 ? 5 : 0.5), oz - 0.14, ox + 0.14, y1 - 1, oz + 0.14);
                    }
                }
                if (ringNeon) {
                    const rp = scalePoly(poly, cx, cz, 1, 0.75 + (t < tiers - 1 ? 0.7 : 0.25));
                    neon.prism(rp, y1 - 0.5 + (t < tiers - 1 ? -0.9 : 0), y1 - 0.25 + (t < tiers - 1 ? -0.9 : 0), { top: false });
                }
                // rooftop clutter on this tier
                this.roofClutter(b, poly, y1 + (t < tiers - 1 ? 0 : 0), t === tiers - 1);
                if (t < tiers - 1) {
                    y0 = y1;
                    sc *= r.range(0.7, 0.86);
                    const nextShape = r.chance(0.25) && shape === 'box' ? 'chamfer' : shape;
                    const nhx = (b.x1 - b.x0) / 2 * sc, nhz = (b.z1 - b.z0) / 2 * sc;
                    const ox = r.range(-0.2, 0.2) * (b.x1 - b.x0) * (1 - sc), oz = r.range(-0.2, 0.2) * (b.z1 - b.z0) * (1 - sc);
                    poly = shapePoly(nextShape === 'notch' ? 'box' : nextShape, cx + ox, cz + oz, nhx, nhz, r);
                    if (nextShape !== shape && nextShape === 'chamfer')
                        shape = 'chamfer';
                    if (shape === 'notch')
                        shape = 'box';
                }
            }
            // crown on tall towers
            const top = h + 1.1;
            if (h > 110)
                this.crown(b, poly, top, nc);
            // sign / screen slots on street-facing walls of the lowest tier
            this.facadeSlots(b, outer);
            // shop glow splats for the street lightmap
            if (b.style === 5 /* Style.Shop */ || b.style === 2 /* Style.Resi */ || b.style === 1 /* Style.Office */) {
                for (let i = 0; i < b.poly.length; i++) {
                    const p = b.poly[i], q = b.poly[(i + 1) % b.poly.length], len = Math.hypot(q.x - p.x, q.z - p.z);
                    for (let s = 3; s < len - 2; s += 6.5) {
                        const t = s / len, x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t;
                        const c = r.chance(0.5) ? neonColor(r.next()) : new THREE.Color(1, 0.75, 0.5);
                        this.splats.push({ x, z, r: 5, c, k: 0.35 });
                    }
                }
            }
            void minHalf;
            void lot;
        }
        pointInPoly(poly, x, z) {
            let ins = false;
            for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
                const a = poly[i], b = poly[j];
                if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x)
                    ins = !ins;
            }
            return ins;
        }
        crown(b, poly, top, nc) {
            const r = this.rng, fac = this.chunk(this.fac, b.cx, b.cz, 'fac'), neon = this.chunk(this.neon, b.cx, b.cz, 'neon');
            let px0 = 1e9, px1 = -1e9, pz0 = 1e9, pz1 = -1e9;
            for (const p of poly) {
                px0 = Math.min(px0, p.x);
                px1 = Math.max(px1, p.x);
                pz0 = Math.min(pz0, p.z);
                pz1 = Math.max(pz1, p.z);
            }
            const cx = (px0 + px1) / 2, cz = (pz0 + pz1) / 2, rad = Math.min(px1 - px0, pz1 - pz0) / 2;
            const k = r.next();
            fac.set('aI', b.seed, b.style, 4, 2).set('aI2', b.hue, 0.3, 0, 1);
            if (k < 0.35) {
                // stepped spire
                const sh = r.range(25, 60);
                fac.cyl(cx, cz, rad * 0.45, rad * 0.3, top, top + sh * 0.35, 8);
                fac.cyl(cx, cz, rad * 0.28, 0.25, top + sh * 0.35, top + sh, 8);
                neon.set('aCol', nc.r, nc.g, nc.b).set('aP', r.next(), 1);
                neon.cyl(cx, cz, rad * 0.46, rad * 0.46, top + 1.5, top + 2.1, 16, false);
                this.roofLights.push({ x: cx, y: top + sh + 0.6, z: cz, c: new THREE.Color(1, 0.08, 0.05), ph: r.next(), s: 0.9 });
            }
            else if (k < 0.6) {
                // halo crown: glowing ring floating over the roof
                neon.set('aCol', nc.r, nc.g, nc.b).set('aP', r.next(), 3);
                const R = rad * 0.85, y = top + r.range(5, 10);
                for (let i = 0; i < 28; i++) {
                    const a0 = (i / 28) * ND.TAU, a1 = ((i + 1) / 28) * ND.TAU;
                    const A = new THREE.Vector3(cx + Math.cos(a0) * R, y - 0.5, cz + Math.sin(a0) * R), B = new THREE.Vector3(cx + Math.cos(a1) * R, y - 0.5, cz + Math.sin(a1) * R);
                    const C = B.clone(), D = A.clone();
                    C.y += 1;
                    D.y += 1;
                    const n = new THREE.Vector3(Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2));
                    neon.quad(A, B, C, D, n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
                    neon.quad(A, B, C, D, n.clone().negate(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
                }
                for (let i = 0; i < 4; i++) {
                    const a = (i / 4) * ND.TAU + 0.4;
                    fac.cyl(cx + Math.cos(a) * R, cz + Math.sin(a) * R, 0.35, 0.35, top, y - 0.5, 6, false);
                }
            }
            else if (k < 0.8) {
                // helipad
                fac.set('aI2', b.hue, 0.3, 0, 2);
                fac.cyl(cx, cz, rad * 0.75, rad * 0.75, top, top + 0.6, 20);
                neon.set('aCol', 0.2, 1, 0.5).set('aP', r.next(), 3);
                neon.cyl(cx, cz, rad * 0.76, rad * 0.76, top + 0.3, top + 0.62, 24, false);
                this.col.addCircle(cx, cz, rad * 0.75, 0, top + 0.6);
                for (let i = 0; i < 8; i++) {
                    const a = (i / 8) * ND.TAU;
                    this.roofLights.push({ x: cx + Math.cos(a) * rad * 0.8, y: top + 0.8, z: cz + Math.sin(a) * rad * 0.8, c: new THREE.Color(0.2, 1, 0.5), ph: i / 8, s: 0.35 });
                }
            }
            else {
                // comm mast cluster
                for (let i = 0; i < r.int(2, 5); i++) {
                    const x = cx + r.range(-rad, rad) * 0.5, z = cz + r.range(-rad, rad) * 0.5, hh = r.range(10, 34);
                    this.props.mast.push(new THREE.Matrix4().compose(new THREE.Vector3(x, top, z), new THREE.Quaternion(), new THREE.Vector3(1, hh, 1)));
                    this.roofLights.push({ x, y: top + hh + 0.3, z, c: new THREE.Color(1, 0.1, 0.05), ph: r.next(), s: 0.6 });
                }
            }
        }
        roofClutter(b, poly, y, last) {
            const r = this.rng;
            let px0 = 1e9, px1 = -1e9, pz0 = 1e9, pz1 = -1e9;
            for (const p of poly) {
                px0 = Math.min(px0, p.x);
                px1 = Math.max(px1, p.x);
                pz0 = Math.min(pz0, p.z);
                pz1 = Math.max(pz1, p.z);
            }
            const w = px1 - px0, d = pz1 - pz0;
            if (w < 10 || d < 10)
                return;
            const n = Math.floor((w * d) / 260) + (last ? 2 : 0);
            for (let i = 0; i < Math.min(n, 9); i++) {
                const x = px0 + 3 + r.next() * (w - 6), z = pz0 + 3 + r.next() * (d - 6);
                if (!this.pointInPoly(poly, x, z))
                    continue;
                const k = r.next();
                const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r.chance(0.5) ? 0 : Math.PI / 2);
                if (k < 0.45)
                    this.props.hvac.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(r.range(1.5, 4), r.range(1, 2.2), r.range(1.5, 3))));
                else if (k < 0.7 && b.style !== 0 /* Style.Glass */)
                    this.props.tank.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, (() => { const rr = r.range(1.4, 2.4); return new THREE.Vector3(rr * 2, r.range(2.5, 4.5), rr * 2); })()));
                else if (k < 0.85) {
                    const hh = r.range(4, 14);
                    this.props.mast.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(0.6, hh, 0.6)));
                    if (r.chance(0.6))
                        this.roofLights.push({ x, y: y + hh + 0.2, z, c: new THREE.Color(1, 0.1, 0.05), ph: r.next(), s: 0.35 });
                }
                else
                    this.props.dish.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r.range(0, ND.TAU), 0)), new THREE.Vector3(1, 1, 1).multiplyScalar(r.range(0.8, 1.6))));
            }
            if (last && b.h > 55) {
                for (const p of poly.length <= 8 ? poly : poly.filter((_, i) => i % 6 === 0))
                    this.roofLights.push({ x: p.x, y: y + 1.4, z: p.z, c: new THREE.Color(1, 0.08, 0.05), ph: (b.seed * 0.37) % 1, s: 0.45 });
            }
        }
        facadeSlots(b, outer) {
            const L = this.L;
            for (let i = 0; i < b.poly.length; i++) {
                const p = b.poly[i], q = b.poly[(i + 1) % b.poly.length], len = Math.hypot(q.x - p.x, q.z - p.z);
                if (len < 7)
                    continue;
                let nx = q.z - p.z, nz = -(q.x - p.x);
                const nl = Math.hypot(nx, nz);
                nx /= nl;
                nz /= nl;
                const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2;
                if (nx * (mx - b.cx) + nz * (mz - b.cz) < 0) {
                    nx = -nx;
                    nz = -nz;
                }
                // facing a street? sample a point 8 m out: inside a block's buildable area = not a street
                const sx = mx + nx * 9, sz = mz + nz * 9;
                const blk = L.blockAt(sx, sz);
                const street = !blk || sx < blk.x0 + ND.SIDEWALK || sx > blk.x1 - ND.SIDEWALK || sz < blk.z0 + ND.SIDEWALK || sz > blk.z1 - ND.SIDEWALK;
                const inCity = Math.abs(sx) < L.maxX && Math.abs(sz) < L.maxZ;
                if (!street && !outer) {
                    // alley wall: small signs only
                    if (b.h > 12)
                        this.slots.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, nx, nz, y0: 3.2, y1: Math.min(14, b.h - 2), big: false, district: b.district, b });
                    continue;
                }
                if (outer && !inCity)
                    continue;
                this.slots.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, nx, nz, y0: 4.6, y1: Math.min(b.h - 2, 34), big: false, district: b.district, b });
                if (b.h > 60 && len > 16)
                    this.slots.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, nx, nz, y0: b.h * 0.35, y1: b.h * 0.82, big: true, district: b.district, b });
            }
        }
        /** low shops / food stalls on lots the density slider leaves open */
        lowShops(lot) {
            const r = this.rng;
            const w = lot.x1 - lot.x0, d = lot.z1 - lot.z0;
            const n = Math.max(1, Math.floor(Math.max(w, d) / 14));
            for (let i = 0; i < n; i++) {
                const along = w > d;
                const s0 = (i / n) * (along ? w : d), s1 = ((i + 1) / n) * (along ? w : d) - 1.5;
                const x0 = along ? lot.x0 + s0 : lot.x0, x1 = along ? lot.x0 + s1 : lot.x1, z0 = along ? lot.z0 : lot.z0 + s0, z1 = along ? lot.z1 : lot.z0 + s1;
                const h = r.range(5, 11);
                const poly = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
                const b = { id: this.buildings.length, x0, z0, x1, z1, h, style: 5 /* Style.Shop */, district: lot.block.district, seed: Math.floor(r.range(1, 999)), hue: r.next(), poly, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
                this.buildings.push(b);
                this.raise(b, 'box', lot, false);
            }
        }
        /** the Arcology: the plaza's signature megatower */
        plazaTower(b) {
            const r = this.rng, cx = (b.x0 + b.x1) / 2 + 8, cz = (b.z0 + b.z1) / 2 + 6;
            const hx = 17, hz = 17, h = 330 + this.L.p.heightVar * 60;
            const poly = shapePoly('chamfer', cx, cz, hx, hz, r);
            const bl = { id: this.buildings.length, x0: cx - hx, z0: cz - hz, x1: cx + hx, z1: cz + hz, h, style: 4 /* Style.Mega */, district: 0 /* District.Core */, seed: 77.7, hue: 0.0, poly, cx, cz };
            this.buildings.push(bl);
            this.raise(bl, 'chamfer', null, false);
            this.splats.push({ x: cx, z: cz, r: 40, c: new THREE.Color(0.1, 0.7, 1), k: 0.5 });
        }
        /** distant skyline wall far outside the playable city (no collision) */
        skyline() {
            const r = this.rng, L = this.L;
            const R0 = L.half + 140;
            for (let i = 0; i < 90; i++) {
                const a = (i / 90) * ND.TAU + r.range(-0.02, 0.02), rr = R0 + r.range(0, 420);
                const cx = Math.cos(a) * rr, cz = Math.sin(a) * rr, hx = r.range(12, 30), hz = r.range(12, 30);
                const h = r.range(60, 340) * (0.5 + 0.5 * L.p.heightVar + 0.2);
                const fac = this.chunk(this.fac, cx, cz, 'fac');
                const style = r.chance(0.5) ? 4 /* Style.Mega */ : 1 /* Style.Office */;
                const seed = r.range(1, 999), hue = r.next();
                fac.set('aI', seed, style, 4, 2.4).set('aI2', hue, r.range(0.25, 0.5), r.chance(0.4) ? r.int(5, 10) : 0, 0);
                const poly = shapePoly(r.chance(0.3) ? 'chamfer' : 'box', cx, cz, hx, hz, r);
                fac.prism(poly, 0, h, { onTop: () => fac.set('aI2', hue, 0.3, 0, 2) });
                if (r.chance(0.5))
                    this.roofLights.push({ x: cx, y: h + 1, z: cz, c: new THREE.Color(1, 0.1, 0.05), ph: r.next(), s: 1.6 });
                if (r.chance(0.35)) {
                    const nc = neonColor(hue), neon = this.chunk(this.neon, cx, cz, 'neon');
                    neon.set('aCol', nc.r, nc.g, nc.b).set('aP', r.next(), 1);
                    neon.prism(scalePoly(poly, cx, cz, 1, 0.8), h - 2, h - 1, { top: false });
                }
            }
        }
        finish() {
            const add = (map, mat, name) => {
                map.forEach((gb) => {
                    if (!gb.count)
                        return;
                    const g = gb.build();
                    const m = new THREE.Mesh(g, mat);
                    m.name = name;
                    m.matrixAutoUpdate = false;
                    m.updateMatrix();
                    this.group.add(m);
                    this.disposables.push(g);
                });
            };
            add(this.fac, this.mats.facade, 'facades');
            add(this.neon, this.mats.neon, 'neon');
            // instanced rooftop props
            const inst = (geo, list, name) => {
                if (!list.length)
                    return;
                const im = new THREE.InstancedMesh(geo, this.mats.prop, list.length);
                list.forEach((m, i) => im.setMatrixAt(i, m));
                im.name = name;
                im.frustumCulled = false;
                im.instanceMatrix.needsUpdate = true;
                this.group.add(im);
                this.disposables.push(geo);
            };
            const hv = new THREE.BoxGeometry(1, 1, 1);
            hv.translate(0, 0.5, 0);
            const tk = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
            tk.translate(0, 0.5, 0);
            const ms = new THREE.CylinderGeometry(0.05, 0.12, 1, 5);
            ms.translate(0, 0.5, 0);
            const ds = new THREE.SphereGeometry(1, 10, 6, 0, ND.TAU, 0, Math.PI * 0.35);
            ds.rotateX(-1.0);
            ds.translate(0, 1.2, 0);
            inst(hv, this.props.hvac, 'hvac');
            inst(tk, this.props.tank, 'tanks');
            inst(ms, this.props.mast, 'masts');
            inst(ds, this.props.dish, 'dishes');
            // blinking warning lights
            if (this.roofLights.length) {
                const sg = new THREE.SphereGeometry(0.5, 8, 6);
                const ph = new Float32Array(this.roofLights.length), cc = new Float32Array(this.roofLights.length * 3);
                this.roofLights.forEach((l, i) => { ph[i] = l.ph; cc[i * 3] = l.c.r; cc[i * 3 + 1] = l.c.g; cc[i * 3 + 2] = l.c.b; });
                sg.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1));
                sg.setAttribute('aCol', new THREE.InstancedBufferAttribute(cc, 3));
                const im = new THREE.InstancedMesh(sg, this.mats.blink, this.roofLights.length);
                this.roofLights.forEach((l, i) => im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(l.x, l.y, l.z), new THREE.Quaternion(), new THREE.Vector3(l.s, l.s, l.s))));
                im.frustumCulled = false;
                im.name = 'blinkers';
                this.group.add(im);
                this.disposables.push(sg);
            }
            this.fac.clear();
            this.neon.clear();
        }
        dispose() { this.disposables.forEach((d) => d.dispose()); this.disposables.length = 0; this.group.clear(); }
    }
    ND.CityBuildings = CityBuildings;
})(ND || (ND = {}));
/* One generated city: layout, collision, buildings, signage, streets, highway, rail
   and the baked street lightmap. Everything it creates is disposed on regeneration. */
var ND;
(function (ND) {
    class City {
        constructor(p, mats, atlas) {
            this.mats = mats;
            this.atlas = atlas;
            this.group = new THREE.Group();
            this.col = new ND.CollisionWorld();
            this.ground = [];
            this.lmTex = null;
            this.layout = new ND.Layout(p);
        }
        async build(step) {
            const L = this.layout, m = this.mats;
            await step(0.12, 'Laying out streets and blocks');
            this.ground = [ND.groundMaterial(0 /* GroundMode.Road */, L), ND.groundMaterial(1 /* GroundMode.Sidewalk */, L), ND.groundMaterial(2 /* GroundMode.Deck */, L), ND.groundMaterial(3 /* GroundMode.Plaza */, L)];
            await step(0.25, 'Raising towers');
            this.buildings = new ND.CityBuildings(L, this.col, { facade: m.facade, neon: m.neon, blink: m.blink, prop: m.prop });
            this.buildings.generate();
            this.group.add(this.buildings.group);
            await step(0.45, 'Wiring neon and holograms');
            this.signs = new ND.CitySigns(L, this.buildings, this.atlas, { sign: m.sign, screen: m.screen, prop: m.prop });
            this.signs.generate();
            this.group.add(this.signs.group);
            await step(0.58, 'Street lamps, signals and street life');
            this.streets = new ND.Streets(L, this.col, { road: this.ground[0], walk: this.ground[1], plaza: this.ground[3], prop: m.prop, neon: m.neon, blink: m.blink, beam: m.beam });
            this.streets.generate();
            this.group.add(this.streets.group);
            await step(0.7, 'Elevated highway and rail');
            this.highway = new ND.Highway(L, this.col, { deck: this.ground[2], prop: m.prop, neon: m.neon });
            this.highway.generate();
            this.col.providers.push(this.highway);
            this.group.add(this.highway.group);
            this.rail = new ND.Rail(L, this.col, { prop: m.prop, neon: m.neon, car: m.car });
            this.rail.generate();
            this.group.add(this.rail.group);
            await step(0.8, 'Baking street light');
            this.bakeLightmap();
        }
        /** top-down light from every lamp, shopfront, sign and screen */
        bakeLightmap() {
            const L = this.layout, pad = 90;
            const x0 = L.minX - pad, z0 = L.minZ - pad, W = L.maxX - L.minX + pad * 2, D = L.maxZ - L.minZ + pad * 2, S = 1024;
            const c = document.createElement('canvas');
            c.width = c.height = S;
            const g = c.getContext('2d');
            g.fillStyle = '#000';
            g.fillRect(0, 0, S, S);
            g.globalCompositeOperation = 'lighter';
            const splat = (s) => {
                const px = ((s.x - x0) / W) * S, py = ((s.z - z0) / D) * S, pr = (s.r / W) * S;
                const grd = g.createRadialGradient(px, py, 0, px, py, pr);
                const k = ND.clamp(s.k, 0, 1), col = (a) => `rgba(${Math.round(s.c.r * 255)},${Math.round(s.c.g * 255)},${Math.round(s.c.b * 255)},${a})`;
                grd.addColorStop(0, col(k * 0.55));
                grd.addColorStop(0.4, col(k * 0.28));
                grd.addColorStop(1, col(0));
                g.fillStyle = grd;
                g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
            };
            for (const s of this.streets.splats)
                splat(s);
            for (const s of this.buildings.splats)
                splat(s);
            for (const s of this.signs.splats)
                splat(s);
            if (this.lmTex)
                this.lmTex.dispose();
            this.lmTex = new THREE.CanvasTexture(c);
            this.lmTex.flipY = false;
            this.lmTex.minFilter = THREE.LinearFilter;
            this.lmTex.magFilter = THREE.LinearFilter;
            this.lmTex.generateMipmaps = false;
            ND.G.uLightMap.value = this.lmTex;
            ND.G.uLMRect.value.set(x0, z0, W, D);
        }
        update(dt, t) { this.signs.update(t); this.rail.update(dt); }
        dispose() {
            var _a, _b, _c, _d, _e;
            (_a = this.buildings) === null || _a === void 0 ? void 0 : _a.dispose();
            (_b = this.signs) === null || _b === void 0 ? void 0 : _b.dispose();
            (_c = this.streets) === null || _c === void 0 ? void 0 : _c.dispose();
            (_d = this.highway) === null || _d === void 0 ? void 0 : _d.dispose();
            (_e = this.rail) === null || _e === void 0 ? void 0 : _e.dispose();
            this.ground.forEach((g) => g.dispose());
            if (this.lmTex)
                this.lmTex.dispose();
            this.col.clear();
            this.group.clear();
        }
    }
    ND.City = City;
})(ND || (ND = {}));
/* Elevated infrastructure: the drivable highway loop (with a dip to street level you
   can drive onto) and the elevated rail loop with its train. */
var ND;
(function (ND) {
    /** closed path sampled every metre: rounded rectangle */
    class LoopPath {
        constructor(x0, z0, x1, z1, R) {
            this.xs = [];
            this.zs = [];
            this.tx = [];
            this.tz = [];
            this.length = 0;
            const pts = [];
            const arc = (cx, cz, a0) => { for (let i = 0; i <= 24; i++) {
                const a = a0 + (i / 24) * (Math.PI / 2);
                pts.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]);
            } };
            // counter-clockwise from the south-west corner (seen from above, +x right, +z down the screen)
            pts.push([x0 + R, z0]);
            pts.push([x1 - R, z0]);
            arc(x1 - R, z0 + R, -Math.PI / 2);
            pts.push([x1, z1 - R]);
            arc(x1 - R, z1 - R, 0);
            pts.push([x0 + R, z1]);
            arc(x0 + R, z1 - R, Math.PI / 2);
            pts.push([x0, z0 + R]);
            arc(x0 + R, z0 + R, Math.PI);
            // resample to 1 m
            let acc = 0;
            const segs = [];
            for (let i = 0; i < pts.length; i++) {
                const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
                if (l < 1e-6)
                    continue;
                segs.push({ a, b, l, s: acc });
                acc += l;
            }
            this.length = acc;
            let k = 0;
            for (let s = 0; s < acc; s += 1) {
                while (k < segs.length - 1 && segs[k].s + segs[k].l < s)
                    k++;
                const g = segs[k], f = (s - g.s) / g.l;
                this.xs.push(g.a[0] + (g.b[0] - g.a[0]) * f);
                this.zs.push(g.a[1] + (g.b[1] - g.a[1]) * f);
                this.tx.push((g.b[0] - g.a[0]) / g.l);
                this.tz.push((g.b[1] - g.a[1]) / g.l);
            }
        }
        /** point at arc length s with a lateral offset (positive = right of travel) */
        at(s, lat, out) {
            const n = this.xs.length;
            s = ((s % this.length) + this.length) % this.length;
            const i = Math.floor(s) % n, j = (i + 1) % n, f = s - Math.floor(s);
            const tx = this.tx[i] + (this.tx[j] - this.tx[i]) * f, tz = this.tz[i] + (this.tz[j] - this.tz[i]) * f, tl = Math.hypot(tx, tz) || 1;
            out.tx = tx / tl;
            out.tz = tz / tl;
            out.x = this.xs[i] + (this.xs[j] - this.xs[i]) * f - out.tz * lat;
            out.z = this.zs[i] + (this.zs[j] - this.zs[i]) * f + out.tx * lat;
        }
    }
    ND.LoopPath = LoopPath;
    class Highway {
        constructor(L, col, mats) {
            this.L = L;
            this.col = col;
            this.mats = mats;
            this.group = new THREE.Group();
            this.disposables = [];
            const h = L.hw;
            this.path = new LoopPath(h.x0, h.z0, h.x1, h.z1, h.r);
        }
        height(x, z) { return this.L.hwHeightAt(x, z); }
        generate() {
            const P = this.path, L = this.L, top = new ND.GeoBuilder(), body = new ND.GeoBuilder(), glow = new ND.GeoBuilder().attr('aCol', 3).attr('aP', 2);
            const o = { x: 0, z: 0, tx: 0, tz: 0 }, o2 = { x: 0, z: 0, tx: 0, tz: 0 };
            const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3();
            const step = 2, W = ND.HW_HALF;
            let lastPillar = -100;
            for (let s = 0; s < P.length; s += step) {
                const s1 = Math.min(s + step, P.length);
                const pt = (ss, lat, oo) => { P.at(ss, lat, oo); return this.height(oo.x, oo.z); };
                const hl0 = pt(s, -W, o), hl1 = pt(s1, -W, o2);
                A.set(o.x, hl0, o.z);
                D.set(o2.x, hl1, o2.z);
                const hr0 = pt(s, W, o), hr1 = pt(s1, W, o2);
                B.set(o.x, hr0, o.z);
                C.set(o2.x, hr1, o2.z);
                const hc = this.height(o.x, o.z);
                top.quad(A, B, C, D, up, [[-W, s], [W, s], [W, s1], [-W, s1]]);
                // sides + underside (or a solid embankment near the dip)
                for (const side of [-1, 1]) {
                    const lat = side * W;
                    const h0 = pt(s, lat, o), x0 = o.x, z0 = o.z, h1 = pt(s1, lat, o2), x1 = o2.x, z1 = o2.z;
                    N.set(-o.tz * side, 0, o.tx * side);
                    const b0 = h0 < 4.5 ? 0 : h0 - 1.3, b1 = h1 < 4.5 ? 0 : h1 - 1.3;
                    if (h0 > 0.05 || h1 > 0.05)
                        body.quad(new THREE.Vector3(x0, b0, z0), new THREE.Vector3(x1, b1, z1), new THREE.Vector3(x1, h1, z1), new THREE.Vector3(x0, h0, z0), N, [[s, 0], [s1, 0], [s1, 1], [s, 1]]);
                    // jersey barrier + neon rail (with a gap where the road meets the street)
                    const dip = Math.abs(o.x - L.hw.dipX) < L.hw.flat && Math.abs(o.z - L.hw.z0) < 20;
                    if (!dip) {
                        const ix = -o.tz * side * 0.5, iz = o.tx * side * 0.5;
                        body.quad(new THREE.Vector3(x0 - ix, h0, z0 - iz), new THREE.Vector3(x1 - ix, h1, z1 - iz), new THREE.Vector3(x1 - ix, h1 + 1.0, z1 - iz), new THREE.Vector3(x0 - ix, h0 + 1.0, z0 - iz), N.clone().negate(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
                        body.quad(new THREE.Vector3(x0 - ix, h0 + 1.0, z0 - iz), new THREE.Vector3(x1 - ix, h1 + 1.0, z1 - iz), new THREE.Vector3(x1, h1 + 1.0, z1), new THREE.Vector3(x0, h0 + 1.0, z0), up, [[0, 0], [1, 0], [1, 1], [0, 1]]);
                        body.quad(new THREE.Vector3(x0, h0 - 0.2, z0), new THREE.Vector3(x1, h1 - 0.2, z1), new THREE.Vector3(x1, h1 + 1.0, z1), new THREE.Vector3(x0, h0 + 1.0, z0), N, [[0, 0], [1, 0], [1, 1], [0, 1]]);
                        const c = side > 0 ? [0.1, 0.85, 1] : [1, 0.1, 0.7];
                        glow.set('aCol', c[0], c[1], c[2]).set('aP', s / 300, 1);
                        glow.quad(new THREE.Vector3(x0 - ix * 1.02, h0 + 0.82, z0 - iz * 1.02), new THREE.Vector3(x1 - ix * 1.02, h1 + 0.82, z1 - iz * 1.02), new THREE.Vector3(x1 - ix * 1.02, h1 + 0.95, z1 - iz * 1.02), new THREE.Vector3(x0 - ix * 1.02, h0 + 0.95, z0 - iz * 1.02), N.clone().negate(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
                        glow.quad(new THREE.Vector3(x0 + ix * 0.02, h0 - 0.15, z0 + iz * 0.02), new THREE.Vector3(x1 + ix * 0.02, h1 - 0.15, z1 + iz * 0.02), new THREE.Vector3(x1 + ix * 0.02, h1 - 0.02, z1 + iz * 0.02), new THREE.Vector3(x0 + ix * 0.02, h0 - 0.02, z0 + iz * 0.02), N, [[0, 0], [1, 0], [1, 1], [0, 1]]);
                    }
                }
                // underside
                P.at(s, -W, o);
                P.at(s1, W, o2);
                if (hc >= 4.5) {
                    const pa = { x: 0, z: 0, tx: 0, tz: 0 }, pb = { x: 0, z: 0, tx: 0, tz: 0 }, pc = { x: 0, z: 0, tx: 0, tz: 0 }, pd = { x: 0, z: 0, tx: 0, tz: 0 };
                    P.at(s, -W, pa);
                    P.at(s, W, pb);
                    P.at(s1, W, pc);
                    P.at(s1, -W, pd);
                    body.quad(new THREE.Vector3(pa.x, this.height(pa.x, pa.z) - 1.3, pa.z), new THREE.Vector3(pb.x, this.height(pb.x, pb.z) - 1.3, pb.z), new THREE.Vector3(pc.x, this.height(pc.x, pc.z) - 1.3, pc.z), new THREE.Vector3(pd.x, this.height(pd.x, pd.z) - 1.3, pd.z), new THREE.Vector3(0, -1, 0), [[0, 0], [1, 0], [1, 1], [0, 1]]);
                }
                // pillars
                if (hc > 6 && s - lastPillar > 27) {
                    P.at(s, 0, o);
                    const inX = L.roadsX.some((r) => Math.abs(o.x - r.pos) < 0.5 && r.boulevard), inZ = L.roadsZ.some((r) => Math.abs(o.z - r.pos) < 0.5 && r.boulevard);
                    // keep intersections clear
                    const nearCross = L.gx.some((g) => Math.abs(o.x - g) < 12) && L.gz.some((g) => Math.abs(o.z - g) < 12);
                    if ((inX || inZ) && !nearCross) {
                        lastPillar = s;
                        body.cyl(o.x, o.z, 1.1, 0.95, 0, hc - 1.2, 12);
                        body.obox(o.x, hc - 1.6, o.z, 1.3, 0.45, 1.3, Math.atan2(o.tx, o.tz));
                        body.obox(o.x, hc - 1.25, o.z, 6.5 * Math.abs(o.tz) + 1.2 * Math.abs(o.tx), 0.35, 6.5 * Math.abs(o.tx) + 1.2 * Math.abs(o.tz), 0);
                        this.col.addCircle(o.x, o.z, 1.15, 0, hc - 1.2);
                        glow.set('aCol', 1, 0.5, 0.15).set('aP', s / 100, 3);
                        glow.cyl(o.x, o.z, 1.13, 1.13, 2.0, 2.3, 12, false);
                    }
                }
            }
            const add = (gb, m, name, layer = 0) => { const g = gb.build(); const mesh = new THREE.Mesh(g, m); mesh.name = name; if (layer)
                mesh.layers.set(layer); this.group.add(mesh); this.disposables.push(g); };
            add(top, this.mats.deck, 'hw-deck');
            add(body, this.mats.prop, 'hw-body');
            add(glow, this.mats.neon, 'hw-neon');
        }
        // --- SurfaceProvider
        surfaceAt(x, z, yRef, tol) {
            const d = Math.abs(this.L.hwSdf(x, z));
            if (d > ND.HW_HALF + 0.3)
                return -1e9;
            const h = this.height(x, z);
            return h <= yRef + tol ? h : -1e9;
        }
        constrain(p, r, yFeet, c) {
            const L = this.L, sd = L.hwSdf(p.x, p.z), d = Math.abs(sd);
            if (d > ND.HW_HALF + r + 0.5)
                return false;
            const h = this.height(p.x, p.z);
            const e = 0.5, gx = (Math.abs(L.hwSdf(p.x + e, p.z)) - Math.abs(L.hwSdf(p.x - e, p.z))) / (2 * e), gz = (Math.abs(L.hwSdf(p.x, p.z + e)) - Math.abs(L.hwSdf(p.x, p.z - e))) / (2 * e);
            const gl = Math.hypot(gx, gz) || 1, nx = gx / gl, nz = gz / gl; // points away from the centre line
            const onDeck = yFeet >= h - 0.7;
            if (onDeck) {
                if (h < 0.3)
                    return false; // at-grade section: open
                const dip = Math.abs(p.x - L.hw.dipX) < L.hw.flat + 4 && Math.abs(p.z - L.hw.z0) < 20;
                const lim = ND.HW_HALF - 0.5 - r;
                if (dip || d <= lim || d > ND.HW_HALF + 0.3)
                    return false;
                const push = d - lim;
                p.x -= nx * push;
                p.z -= nz * push;
                c.hit = true;
                c.nx = -nx;
                c.nz = -nz;
                c.depth = push;
                return true;
            }
            if (h < 4.5 && h > 0.3 && d < ND.HW_HALF + r) {
                // solid ramp embankment
                const push = ND.HW_HALF + r - d;
                p.x += nx * push;
                p.z += nz * push;
                c.hit = true;
                c.nx = nx;
                c.nz = nz;
                c.depth = push;
                return true;
            }
            return false;
        }
        dispose() { this.disposables.forEach((d) => d.dispose()); this.disposables.length = 0; this.group.clear(); }
    }
    ND.Highway = Highway;
    class Rail {
        constructor(L, col, mats) {
            this.L = L;
            this.col = col;
            this.mats = mats;
            this.group = new THREE.Group();
            this.cars = [];
            this.s = 0;
            this.speed = 24;
            this.disposables = [];
            const r = L.rail;
            this.path = new LoopPath(r.x0, r.z0, r.x1, r.z1, r.r);
        }
        generate() {
            const P = this.path, L = this.L, body = new ND.GeoBuilder(), glow = new ND.GeoBuilder().attr('aCol', 3).attr('aP', 2);
            const o = { x: 0, z: 0, tx: 0, tz: 0 }, o2 = { x: 0, z: 0, tx: 0, tz: 0 };
            const Y = ND.RAIL_Y;
            let lastP = -100;
            for (let s = 0; s < P.length; s += 3) {
                P.at(s, 0, o);
                P.at(s + 3, 0, o2);
                const nx = -o.tz, nz = o.tx;
                // box-girder guideway
                for (const side of [-1, 1]) {
                    const ax = o.x + nx * 1.4 * side, az = o.z + nz * 1.4 * side, bx = o2.x + -o2.tz * 1.4 * side, bz = o2.z + o2.tx * 1.4 * side;
                    body.quad(new THREE.Vector3(ax, Y - 1.6, az), new THREE.Vector3(bx, Y - 1.6, bz), new THREE.Vector3(bx, Y, bz), new THREE.Vector3(ax, Y, az), new THREE.Vector3(nx * side, 0, nz * side), [[0, 0], [1, 0], [1, 1], [0, 1]]);
                    glow.set('aCol', 0.6, 0.3, 1).set('aP', s / 200, 1);
                    glow.quad(new THREE.Vector3(ax + nx * side * 0.03, Y - 0.5, az + nz * side * 0.03), new THREE.Vector3(bx + nx * side * 0.03, Y - 0.5, bz + nz * side * 0.03), new THREE.Vector3(bx + nx * side * 0.03, Y - 0.35, bz + nz * side * 0.03), new THREE.Vector3(ax + nx * side * 0.03, Y - 0.35, az + nz * side * 0.03), new THREE.Vector3(nx * side, 0, nz * side), [[0, 0], [1, 0], [1, 1], [0, 1]]);
                }
                const l = (k) => new THREE.Vector3(o.x + nx * 1.4 * k, Y, o.z + nz * 1.4 * k), m = (k) => new THREE.Vector3(o2.x - o2.tz * 1.4 * k, Y, o2.z + o2.tx * 1.4 * k);
                body.quad(l(-1), l(1), m(1), m(-1), new THREE.Vector3(0, 1, 0), [[0, 0], [1, 0], [1, 1], [0, 1]]);
                const lb = (k) => new THREE.Vector3(o.x + nx * 1.4 * k, Y - 1.6, o.z + nz * 1.4 * k), mb = (k) => new THREE.Vector3(o2.x - o2.tz * 1.4 * k, Y - 1.6, o2.z + o2.tx * 1.4 * k);
                body.quad(lb(-1), lb(1), mb(1), mb(-1), new THREE.Vector3(0, -1, 0), [[0, 0], [1, 0], [1, 1], [0, 1]]);
                // pillars only on road medians, away from intersections
                const onRoad = L.roadsX.some((r) => Math.abs(o.x - r.pos) < 0.5) || L.roadsZ.some((r) => Math.abs(o.z - r.pos) < 0.5);
                const nearCross = L.gx.some((g) => Math.abs(o.x - g) < 13) && L.gz.some((g) => Math.abs(o.z - g) < 13);
                const underHw = Math.abs(L.hwSdf(o.x, o.z)) < ND.HW_HALF + 2;
                if (onRoad && !nearCross && !underHw && s - lastP > 34) {
                    lastP = s;
                    body.cyl(o.x, o.z, 0.9, 0.75, 0, Y - 1.6, 10);
                    body.obox(o.x, Y - 2.1, o.z, 1.8, 0.5, 1.8, Math.atan2(o.tx, o.tz));
                    this.col.addCircle(o.x, o.z, 0.95, 0, Y - 1.6);
                }
            }
            const add = (gb, m, name) => { const g = gb.build(); const mesh = new THREE.Mesh(g, m); mesh.name = name; this.group.add(mesh); this.disposables.push(g); };
            add(body, this.mats.prop, 'rail-body');
            add(glow, this.mats.neon, 'rail-neon');
            // the train: 5 cars, rounded noses, lit window band
            for (let k = 0; k < 5; k++) {
                const gb = new ND.GeoBuilder(), gg = new ND.GeoBuilder().attr('aCol', 3).attr('aP', 2);
                const len = 14, nose = k === 0 ? 1 : k === 4 ? -1 : 0;
                const sec = (z, sc) => { const out = []; for (let i = 0; i < 12; i++) {
                    const a = (i / 12) * ND.TAU;
                    out.push({ x: Math.cos(a) * 1.55 * sc, z: Math.sin(a) * 1.7 * sc });
                } void z; return out; };
                void sec;
                gb.box(-1.55, 0.2, -len / 2 + (nose < 0 ? 2.5 : 0.3), 1.55, 3.4, len / 2 - (nose > 0 ? 2.5 : 0.3));
                if (nose !== 0) {
                    // tapered nose wedge
                    const zf = nose * (len / 2 - 2.5), zt = nose * (len / 2);
                    const pts = [new THREE.Vector3(-1.55, 0.2, zf), new THREE.Vector3(1.55, 0.2, zf), new THREE.Vector3(1.55, 3.4, zf), new THREE.Vector3(-1.55, 3.4, zf), new THREE.Vector3(-1.2, 0.5, zt), new THREE.Vector3(1.2, 0.5, zt), new THREE.Vector3(0.9, 1.6, zt), new THREE.Vector3(-0.9, 1.6, zt)];
                    const q = (a, b, c, d, n) => gb.quad(pts[a], pts[b], pts[c], pts[d], n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
                    q(0, 1, 5, 4, new THREE.Vector3(0, -1, 0));
                    q(3, 2, 6, 7, new THREE.Vector3(0, 0.7, nose * 0.7).normalize());
                    q(1, 2, 6, 5, new THREE.Vector3(1, 0, 0));
                    q(0, 3, 7, 4, new THREE.Vector3(-1, 0, 0));
                    q(4, 5, 6, 7, new THREE.Vector3(0, 0, nose));
                    gg.set('aCol', 1, 0.95, 0.85).set('aP', 0, 0);
                    gg.obox(0, 1.05, zt + nose * 0.02, 0.9, 0.12, 0.02, 0);
                }
                gg.set('aCol', 0.45, 0.85, 1).set('aP', k * 0.2, 3);
                for (const side of [-1, 1])
                    gg.obox(side * 1.57, 2.25, 0, 0.02, 0.45, len / 2 - 1.2, 0);
                gg.set('aCol', 1, 0.2, 0.6).set('aP', k * 0.2, 0);
                for (const side of [-1, 1])
                    gg.obox(side * 1.57, 0.6, 0, 0.02, 0.05, len / 2 - 0.5, 0);
                const g1 = gb.build(), g2 = gg.build();
                const grp = new THREE.Group();
                grp.add(new THREE.Mesh(g1, this.mats.car));
                grp.add(new THREE.Mesh(g2, this.mats.neon));
                this.group.add(grp);
                this.cars.push(grp);
                this.disposables.push(g1, g2);
            }
        }
        update(dt) {
            this.s = (this.s + this.speed * dt) % this.path.length;
            const o = { x: 0, z: 0, tx: 0, tz: 0 };
            this.cars.forEach((c, k) => {
                this.path.at(this.s - k * 14.6, 0, o);
                c.position.set(o.x, ND.RAIL_Y, o.z);
                c.rotation.set(0, Math.atan2(o.tx, o.tz), 0);
            });
        }
        /** lead car position for audio */
        head(out) { const c = this.cars[2]; return c ? out.copy(c.position) : out.set(0, -999, 0); }
        dispose() { this.disposables.forEach((d) => d.dispose()); this.disposables.length = 0; this.group.clear(); this.cars.length = 0; }
    }
    ND.Rail = Rail;
})(ND || (ND = {}));
/* The street plan: a coherent grid of avenues and boulevards, city blocks with
   sidewalks, lots split by alleys, districts, the highway loop and the rail loop. */
var ND;
(function (ND) {
    ND.DISTRICT_NAMES = ['Lumen Core', 'Kagero Market', 'Stacks', 'Foundry Row'];
    ND.SIDEWALK = 5.5;
    ND.ROAD_W = 18, ND.BLVD_W = 32;
    ND.LANES_ROAD = [2.75, 6.25], ND.LANES_BLVD = [9.75, 13.25];
    ND.HW_Y = 11, ND.HW_HALF = 7.5;
    ND.RAIL_Y = 25;
    class Layout {
        constructor(p) {
            this.p = p;
            this.N = 7; // blocks per axis inside the perimeter road
            this.gx = [];
            this.gz = [];
            this.roadsX = [];
            this.roadsZ = []; // roadsX[i]: line x = gx[i], runs along z
            this.blocks = [];
            this.outer = [];
            this.half = 0;
            this.minX = 0;
            this.maxX = 0;
            this.minZ = 0;
            this.maxZ = 0;
            this.hw = { x0: 0, x1: 0, z0: 0, z1: 0, r: 36, dipX: 0, flat: 8, ramp: 70 };
            this.rail = { x0: 0, x1: 0, z0: 0, z1: 0, r: 44 };
            this.playerSpawn = { x: 0, z: 0, yaw: 0 };
            this.carSpawn = { x: 0, z: 0, yaw: 0 };
            this.rng = new ND.Rng(p.seed);
            this.plan();
        }
        roadW(i) { return i === 1 || i === this.N - 1 ? ND.BLVD_W : ND.ROAD_W; }
        plan() {
            const r = this.rng, N = this.N;
            const widths = [];
            for (let i = 0; i < N; i++)
                widths.push(r.range(62, 88));
            widths[3] = Math.max(widths[3], 104); // the span that holds the highway dip / central plaza
            const widthsZ = [];
            for (let i = 0; i < N; i++)
                widthsZ.push(r.range(62, 88));
            widthsZ[3] = Math.max(widthsZ[3], 96);
            const build = (w) => {
                const g = [];
                let x = 0;
                for (let i = 0; i <= N; i++) {
                    g.push(x);
                    if (i < N)
                        x += this.roadW(i) / 2 + w[i] + this.roadW(i + 1) / 2;
                }
                const c = x / 2;
                return g.map((v) => v - c);
            };
            this.gx = build(widths);
            this.gz = build(widthsZ);
            for (let i = 0; i <= N; i++) {
                const w = this.roadW(i), bl = w === ND.BLVD_W;
                this.roadsX.push({ axis: 'x', index: i, pos: this.gx[i], width: w, boulevard: bl, lanes: bl ? ND.LANES_BLVD : ND.LANES_ROAD });
                this.roadsZ.push({ axis: 'z', index: i, pos: this.gz[i], width: w, boulevard: bl, lanes: bl ? ND.LANES_BLVD : ND.LANES_ROAD });
            }
            this.minX = this.gx[0] - ND.ROAD_W / 2;
            this.maxX = this.gx[N] + ND.ROAD_W / 2;
            this.minZ = this.gz[0] - ND.ROAD_W / 2;
            this.maxZ = this.gz[N] + ND.ROAD_W / 2;
            this.half = Math.max(this.maxX, this.maxZ);
            // highway loop over boulevards 1 and N-1; dip to street level mid-span on the south side
            this.hw.x0 = this.gx[1];
            this.hw.x1 = this.gx[N - 1];
            this.hw.z0 = this.gz[1];
            this.hw.z1 = this.gz[N - 1];
            this.hw.dipX = (this.gx[3] + this.gx[4]) / 2;
            // rail loop: up avenue 4, round the east perimeter
            this.rail.x0 = this.gx[4];
            this.rail.x1 = this.gx[N];
            this.rail.z0 = this.gz[0];
            this.rail.z1 = this.gz[N];
            // districts: core in the middle, industrial on one seeded side, market + stacks patchwork
            const indAng = r.range(0, ND.TAU), nOff = r.range(0, 100);
            for (let i = 0; i < N; i++)
                for (let j = 0; j < N; j++) {
                    const b = {
                        i, j, x0: this.gx[i] + this.roadW(i) / 2, x1: this.gx[i + 1] - this.roadW(i + 1) / 2,
                        z0: this.gz[j] + this.roadW(j) / 2, z1: this.gz[j + 1] - this.roadW(j + 1) / 2,
                        district: 1 /* District.Market */, kind: 'dense', lots: [], alleys: []
                    };
                    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, rr = Math.hypot(cx, cz) / this.half;
                    const side = Math.cos(Math.atan2(cz, cx) - indAng);
                    const n = ND.vnoise(cx * 0.006 + nOff, cz * 0.006);
                    if (rr < 0.36)
                        b.district = 0 /* District.Core */;
                    else if (side > 0.55 && rr > 0.55)
                        b.district = 3 /* District.Industrial */;
                    else
                        b.district = n > 0.5 ? 1 /* District.Market */ : 2 /* District.Residential */;
                    if (i === 3 && j === 3)
                        b.kind = 'plaza';
                    this.blocks.push(b);
                }
            // a couple of small parks for breathing room, never next to the plaza
            let parks = 0;
            for (let t = 0; t < 30 && parks < 2; t++) {
                const b = this.blocks[r.int(0, this.blocks.length - 1)];
                if (b.kind === 'dense' && Math.abs(b.i - 3) + Math.abs(b.j - 3) > 2 && b.district !== 3 /* District.Industrial */) {
                    b.kind = 'park';
                    parks++;
                }
            }
            for (const b of this.blocks)
                if (b.kind === 'dense')
                    this.splitLots(b);
            // outskirts: a ring of blocks outside the perimeter road closes the world
            const D = 52, o = ND.ROAD_W / 2;
            const ring = [
                { x0: this.minX - D, z0: this.minZ - D, x1: this.maxX + D, z1: this.minZ },
                { x0: this.minX - D, z0: this.maxZ, x1: this.maxX + D, z1: this.maxZ + D },
                { x0: this.minX - D, z0: this.minZ, x1: this.minX, z1: this.maxZ },
                { x0: this.maxX, z0: this.minZ, x1: this.maxX + D, z1: this.maxZ }
            ];
            void o;
            ring.forEach((rc, k) => {
                const b = { i: -1, j: k, ...rc, district: k === 3 ? 3 /* District.Industrial */ : 2 /* District.Residential */, kind: 'outer', lots: [], alleys: [] };
                this.splitOuter(b);
                this.outer.push(b);
            });
            // spawn: the car waits on a display pad at the south edge of the central plaza, nose to the street
            const P = this.blocks.find((b) => b.kind === 'plaza') || this.blocks[0];
            this.carSpawn = { x: P.x0 + 16, z: P.z0 + 10, yaw: Math.PI };
            this.playerSpawn = { x: P.x0 + 9, z: P.z0 + 19, yaw: Math.atan2(16 - 9, 10 - 19) };
        }
        splitLots(b) {
            const r = this.rng, inner = { x0: b.x0 + ND.SIDEWALK, z0: b.z0 + ND.SIDEWALK, x1: b.x1 - ND.SIDEWALK, z1: b.z1 - ND.SIDEWALK };
            const minLot = b.district === 0 /* District.Core */ ? 30 : 17;
            const alleyP = b.district === 0 /* District.Core */ ? 0.15 : b.district === 3 /* District.Industrial */ ? 0.35 : 0.5;
            const go = (rc, depth) => {
                const w = rc.x1 - rc.x0, d = rc.z1 - rc.z0;
                const canX = w > minLot * 2 + 5, canZ = d > minLot * 2 + 5;
                if ((!canX && !canZ) || (depth > 1 && r.chance(0.18)) || depth > 4) {
                    b.lots.push({ ...rc, block: b, alleyX: false, alleyZ: false });
                    return;
                }
                const alongX = canX && (!canZ || w > d * (0.8 + r.next() * 0.4));
                const alley = r.chance(alleyP) ? 4.5 : 0;
                if (alongX) {
                    const s = rc.x0 + w * r.range(0.38, 0.62);
                    if (alley)
                        b.alleys.push({ x0: s - alley / 2, z0: rc.z0, x1: s + alley / 2, z1: rc.z1 });
                    go({ x0: rc.x0, z0: rc.z0, x1: s - alley / 2, z1: rc.z1 }, depth + 1);
                    go({ x0: s + alley / 2, z0: rc.z0, x1: rc.x1, z1: rc.z1 }, depth + 1);
                }
                else {
                    const s = rc.z0 + d * r.range(0.38, 0.62);
                    if (alley)
                        b.alleys.push({ x0: rc.x0, z0: s - alley / 2, x1: rc.x1, z1: s + alley / 2 });
                    go({ x0: rc.x0, z0: rc.z0, x1: rc.x1, z1: s - alley / 2 }, depth + 1);
                    go({ x0: rc.x0, z0: s + alley / 2, x1: rc.x1, z1: rc.z1 }, depth + 1);
                }
            };
            go(inner, 0);
        }
        splitOuter(b) {
            const r = this.rng, horiz = b.x1 - b.x0 > b.z1 - b.z0;
            const len = horiz ? b.x1 - b.x0 : b.z1 - b.z0;
            let s = 0;
            while (s < len - 10) {
                const w = Math.min(len - s, r.range(26, 48));
                const lot = horiz
                    ? { x0: b.x0 + s, x1: b.x0 + s + w, z0: b.z0 + (b.z0 < 0 ? 0 : ND.SIDEWALK), z1: b.z1 - (b.z0 < 0 ? ND.SIDEWALK : 0), block: b, alleyX: false, alleyZ: false }
                    : { z0: b.z0 + s, z1: b.z0 + s + w, x0: b.x0 + (b.x0 < 0 ? 0 : ND.SIDEWALK), x1: b.x1 - (b.x0 < 0 ? ND.SIDEWALK : 0), block: b, alleyX: false, alleyZ: false };
                b.lots.push(lot);
                s += w;
            }
        }
        /** highway centre-line height for a point already known to be on the loop */
        hwHeightAt(x, z) {
            const h = this.hw;
            if (Math.abs(z - h.z0) < ND.HW_HALF + 1 && x > h.x0 + h.r && x < h.x1 - h.r) {
                const d = Math.abs(x - h.dipX);
                if (d < h.flat)
                    return 0;
                return ND.HW_Y * ND.smooth(0, 1, (d - h.flat) / h.ramp);
            }
            return ND.HW_Y;
        }
        /** signed distance to the highway loop centre line (rounded rectangle) */
        hwSdf(x, z) {
            const h = this.hw, cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2, hx = (h.x1 - h.x0) / 2 - h.r, hz = (h.z1 - h.z0) / 2 - h.r;
            const qx = Math.abs(x - cx) - hx, qz = Math.abs(z - cz) - hz;
            const out = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)), ins = Math.min(Math.max(qx, qz), 0);
            return out + ins - h.r;
        }
        /** which block contains a point (for the minimap / district readout) */
        blockAt(x, z) {
            for (const b of this.blocks)
                if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1)
                    return b;
            return null;
        }
        districtAt(x, z) {
            const b = this.blockAt(x, z);
            if (b)
                return b.district;
            let best = 1e9, d = 1 /* District.Market */;
            for (const bb of this.blocks) {
                const dx = (bb.x0 + bb.x1) / 2 - x, dz = (bb.z0 + bb.z1) / 2 - z, q = dx * dx + dz * dz;
                if (q < best) {
                    best = q;
                    d = bb.district;
                }
            }
            return d;
        }
    }
    ND.Layout = Layout;
})(ND || (ND = {}));
/* Neon signage and holograms. One 2048² canvas atlas holds every sign design (all
   invented names), drawn as glowing tubes. Signs, screens and the hologram koi each
   render as a single merged mesh with animated shaders. */
var ND;
(function (ND) {
    const JP = ['ラーメン', 'ホテル', 'カラオケ', '居酒屋', '薬局', '電気街', '未来', '夢', '龍', '喫茶', '占い', '酒', '寿司', '電脳', '夜市', '銀河'];
    const EN = ['NOODLES', 'OPEN 24H', 'HOTEL', 'KARAOKE', 'CLINIC', 'ARCADE', 'SYNTH BAR', 'IMPLANTS', 'NOVA PHARM', 'MIRAI-DO', 'VOLTRA', 'HELIX', 'LUMEN', 'SOLACE', 'NEKO NOODLE', 'DREAMLINK', 'QUASAR', 'KITSUNE BAR', 'SYNAPSE', 'ROBOTA', 'OBSIDIAN', 'PAWN & PARTS', 'CAPSULE INN', 'BYTE CAFE', 'RIDE NOW', 'NO SIGNAL', 'TEA HOUSE', 'MEMORIES', 'DATA DEN', 'CHROME', 'LIVE MUSIC', 'TATTOO'];
    const CSS = ['#0de0ff', '#ff1fb8', '#9a3cff', '#ff7a12', '#ff3a6e', '#cfe6ff', '#38ffb0', '#ffd21f'];
    class SignAtlas {
        constructor() {
            this.vert = [];
            this.horiz = [];
            this.square = [];
            this.glyphRow = 1792 / 2048; // 32 glyphs of 64x64 at y 1792
            const c = document.createElement('canvas');
            c.width = 2048;
            c.height = 2048;
            this.canvas = c;
            const g = c.getContext('2d');
            g.fillStyle = '#000';
            g.fillRect(0, 0, 2048, 2048);
            const jp = '"Yu Gothic","Meiryo","MS Gothic","IPAGothic","Noto Sans CJK JP",sans-serif';
            const en = '"Bahnschrift","Segoe UI","DIN Alternate","Arial Narrow",sans-serif';
            const r = new ND.Rng(9137);
            const tube = (text, x, y, size, col, font, vertical = false) => {
                g.save();
                g.font = `600 ${size}px ${font}`;
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.shadowColor = col;
                g.strokeStyle = col;
                g.lineJoin = 'round';
                const draw = (t, px, py) => {
                    g.shadowBlur = size * 0.45;
                    g.lineWidth = Math.max(2, size * 0.09);
                    g.strokeText(t, px, py);
                    g.shadowBlur = size * 0.2;
                    g.fillStyle = col;
                    g.fillText(t, px, py);
                    g.shadowBlur = 0;
                    g.fillStyle = 'rgba(255,255,255,0.85)';
                    g.globalAlpha = 0.65;
                    g.fillText(t, px, py);
                    g.globalAlpha = 1;
                };
                if (vertical) {
                    const chars = Array.from(text);
                    const step = size * 1.05;
                    const y0 = y - ((chars.length - 1) * step) / 2;
                    chars.forEach((ch, i) => draw(ch, x, y0 + i * step));
                }
                else
                    draw(text, x, y);
                g.restore();
            };
            const frame = (x, y, w, h, col, rad) => {
                g.save();
                g.strokeStyle = col;
                g.shadowColor = col;
                g.shadowBlur = 14;
                g.lineWidth = 4;
                g.beginPath();
                g.roundRect ? g.roundRect(x, y, w, h, rad) : g.rect(x, y, w, h);
                g.stroke();
                g.restore();
            };
            const col = (i) => CSS[i % CSS.length];
            // 16 vertical banners 128x512
            for (let i = 0; i < 16; i++) {
                const x = i * 128, cc = col(r.int(0, 7)), t = JP[i % JP.length];
                g.fillStyle = '#05030a';
                g.fillRect(x + 4, 4, 120, 504);
                frame(x + 10, 10, 108, 492, cc, 10);
                const n = Array.from(t).length, size = Math.min(92, 440 / n / 1.05);
                tube(t, x + 64, 256, size, cc, jp, true);
                this.vert.push({ u: x / 2048, v: 0, w: 128 / 2048, h: 512 / 2048, color: new THREE.Color(cc), kind: 'v' });
            }
            // 32 horizontal signs 512x128
            for (let i = 0; i < 32; i++) {
                const x = (i % 4) * 512, y = 512 + Math.floor(i / 4) * 128, cc = col(r.int(0, 7)), t = EN[i % EN.length];
                g.fillStyle = '#05030a';
                g.fillRect(x + 4, y + 4, 504, 120);
                if (r.chance(0.6))
                    frame(x + 12, y + 12, 488, 104, cc, 18);
                g.font = `600 70px ${en}`;
                const tw = g.measureText(t).width;
                const size = Math.min(72, 70 * 430 / Math.max(tw, 1));
                tube(t, x + 256, y + 66, size, cc, en);
                if (r.chance(0.4))
                    tube(JP[r.int(0, JP.length - 1)], x + 470, y + 26, 22, col(r.int(0, 7)), jp);
                this.horiz.push({ u: x / 2048, v: y / 2048, w: 512 / 2048, h: 128 / 2048, color: new THREE.Color(cc), kind: 'h' });
            }
            // 8 square logos 256x256
            for (let i = 0; i < 8; i++) {
                const x = i * 256, y = 1536, cc = col(i), c2 = col(i + 3);
                g.fillStyle = '#05030a';
                g.fillRect(x + 4, y + 4, 248, 248);
                g.save();
                g.strokeStyle = cc;
                g.shadowColor = cc;
                g.shadowBlur = 20;
                g.lineWidth = 7;
                const cx = x + 128, cy = y + 128;
                if (i % 4 === 0) {
                    g.beginPath();
                    g.arc(cx, cy, 92, 0, ND.TAU);
                    g.stroke();
                    g.beginPath();
                    g.arc(cx, cy, 58, 0.6, ND.TAU - 0.6);
                    g.stroke();
                }
                else if (i % 4 === 1) {
                    g.beginPath();
                    for (let k = 0; k < 6; k++) {
                        const a = (k / 6) * ND.TAU;
                        g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * 95, cy + Math.sin(a) * 95);
                    }
                    g.closePath();
                    g.stroke();
                }
                else if (i % 4 === 2) {
                    g.beginPath();
                    g.moveTo(cx, cy - 98);
                    g.lineTo(cx + 90, cy + 70);
                    g.lineTo(cx - 90, cy + 70);
                    g.closePath();
                    g.stroke();
                }
                else {
                    g.strokeRect(cx - 88, cy - 88, 176, 176);
                    g.beginPath();
                    g.moveTo(cx - 88, cy);
                    g.lineTo(cx + 88, cy);
                    g.stroke();
                }
                g.restore();
                tube(JP[(i * 3) % JP.length].slice(0, 2), cx, cy + 4, 70, c2, jp);
                this.square.push({ u: x / 2048, v: y / 2048, w: 256 / 2048, h: 256 / 2048, color: new THREE.Color(cc), kind: 's' });
            }
            // glyph strip for katakana-rain screens: 32 glyphs 64x64
            const glyphs = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミ';
            for (let i = 0; i < 32; i++) {
                g.save();
                g.font = `600 52px ${jp}`;
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.fillStyle = '#fff';
                g.fillText(glyphs[i], i * 64 + 32, 1792 + 34);
                g.restore();
            }
            // big brand lines for screens (1024x128 each) at y 1856..2048 (1 row = 2 brands)
            const brands = ['VOLTRA  ·  RIDE THE CURRENT', 'NOVA PHARM  ·  FEEL NEW', 'DREAMLINK  ·  SLEEP DEEPER', 'HELIX  ·  UPGRADE YOU'];
            for (let i = 0; i < 4; i++) {
                const x = (i % 2) * 1024, y = 1856 + Math.floor(i / 2) * 96;
                g.save();
                g.font = `700 60px ${en}`;
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.fillStyle = '#fff';
                g.shadowColor = '#fff';
                g.shadowBlur = 10;
                g.fillText(brands[i], x + 512, y + 50);
                g.restore();
            }
            this.tex = new THREE.CanvasTexture(c);
            this.tex.flipY = false;
            this.tex.anisotropy = 4; // canvas rows map straight to v (v = canvasY / 2048)
            this.tex.minFilter = THREE.LinearMipmapLinearFilter;
            this.tex.generateMipmaps = true;
        }
        dispose() { this.tex.dispose(); }
    }
    ND.SignAtlas = SignAtlas;
    function signMaterial(atlas) {
        return new THREE.ShaderMaterial({
            uniforms: { ...ND.G, uAtlas: { value: atlas.tex } },
            vertexShader: `
attribute vec4 aRect; attribute vec4 aP;
varying vec2 vUv; varying vec4 vRect; varying vec4 vP; varying vec3 vWP;
void main(){ vUv = uv; vRect = aRect; vP = aP; vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
            fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_NOISE + ND.GLSL_LIGHT + `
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
    ND.signMaterial = signMaterial;
    /** animated billboard programmes (all procedural) */
    function screenMaterial(atlas) {
        return new THREE.ShaderMaterial({
            uniforms: { ...ND.G, uAtlas: { value: atlas.tex } },
            vertexShader: `
attribute vec4 aP; attribute vec2 aSize;
varying vec2 vUv; varying vec4 vP; varying vec3 vWP; varying vec2 vSize;
void main(){ vUv = uv; vP = aP; vSize = aSize; vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
            fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_NOISE + ND.GLSL_LIGHT + ND.GLSL_PAL + `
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
    ND.screenMaterial = screenMaterial;
    function holoMaterial() {
        return new THREE.ShaderMaterial({
            uniforms: { ...ND.G, uTint: { value: new THREE.Color(1, 0.45, 0.15) }, uTint2: { value: new THREE.Color(0.1, 0.9, 1) }, uSwim: { value: 0 } },
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
            vertexShader: `
uniform float uTime, uSwim; varying vec3 vN; varying vec3 vWP; varying vec2 vUv;
void main(){
  vec3 p = position; vUv = uv;
  float s = p.z; // body runs along +z, head at +z
  p.x += sin(s*.16 - uTime*2.4 + uSwim) * (1. - smoothstep(-14., 15., s)) * 3.2;
  vec4 wp = modelMatrix*vec4(p,1.); vWP = wp.xyz; vN = normalize(mat3(modelMatrix)*normal);
  gl_Position = projectionMatrix*viewMatrix*wp; }`,
            fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_NOISE + `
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
    function koiGeometry() {
        const gb = new ND.GeoBuilder();
        const N = 28, M = 14, len = 30;
        const prof = (t) => {
            const w = Math.sin(Math.pow(t, 0.75) * Math.PI) * 3.2 + 0.2;
            return w * (t > 0.92 ? 1 - (t - 0.92) * 6 : 1);
        };
        const pts = [];
        for (let i = 0; i <= N; i++) {
            const t = i / N, z = -len / 2 + t * len, r = prof(t);
            const ring = [];
            for (let j = 0; j <= M; j++) {
                const a = (j / M) * ND.TAU;
                ring.push(new THREE.Vector3(Math.cos(a) * r * 0.75, Math.sin(a) * r, z));
            }
            pts.push(ring);
        }
        const n = new THREE.Vector3();
        for (let i = 0; i < N; i++)
            for (let j = 0; j < M; j++) {
                const a = pts[i][j], b = pts[i + 1][j], c = pts[i + 1][j + 1], d = pts[i][j + 1];
                n.set(a.x + c.x, a.y + c.y, 0).normalize();
                gb.quad(a, b, c, d, n, [[j / M, i / N], [j / M, (i + 1) / N], [(j + 1) / M, (i + 1) / N], [(j + 1) / M, i / N]]);
            }
        // tail fin + pectorals + dorsal
        const fin = (pa, pb, pc) => {
            const A = new THREE.Vector3(...pa), B = new THREE.Vector3(...pb), C = new THREE.Vector3(...pc);
            const nn = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A)).normalize();
            gb.tri(A, B, C, nn, [0, 0], [1, 0], [0.5, 1]);
        };
        fin([0, 0, -len / 2 + 0.5], [0, 5, -len / 2 - 6], [0, 0.5, -len / 2 - 3]);
        fin([0, 0, -len / 2 + 0.5], [0, -5, -len / 2 - 6], [0, -0.5, -len / 2 - 3]);
        fin([1.8, -1, 6], [7, -2.5, 2], [2, -1, 2]);
        fin([-1.8, -1, 6], [-7, -2.5, 2], [-2, -1, 2]);
        fin([0, 3, 6], [0, 5.5, -2], [0, 3, -6]);
        return gb.build();
    }
    class CitySigns {
        constructor(L, B, atlas, mats) {
            this.L = L;
            this.B = B;
            this.atlas = atlas;
            this.mats = mats;
            this.group = new THREE.Group();
            this.koi = [];
            this.ring = null;
            this.splats = [];
            this.beacons = [];
            this.disposables = [];
        }
        generate() {
            const r = new ND.Rng(this.L.p.seed ^ 0xa11ce), A = this.atlas;
            const sg = new ND.GeoBuilder().attr('aRect', 4).attr('aP', 4);
            const sc = new ND.GeoBuilder().attr('aP', 4).attr('aSize', 2);
            const frames = new ND.GeoBuilder();
            const c = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), nn = new THREE.Vector3();
            const addSign = (d, cx, cy, cz, rx, rz, hw, hh, nx, nz, mode, twoSided) => {
                sg.set('aRect', d.u, d.v + d.h, d.w, -d.h).set('aP', r.next(), mode, 0, r.range(0.7, 1.15));
                c.set(cx, cy, cz);
                rt.set(nz * hw, 0, -nx * hw); // reader's right = up x normal up.set(0, hh, 0); nn.set(nx, 0, nz);
                sg.panel(c, rt, up, nn);
                if (twoSided) {
                    c.set(cx - nx * 0.12, cy, cz - nz * 0.12);
                    rt.negate();
                    nn.negate();
                    sg.panel(c, rt, up, nn);
                }
                this.splats.push({ x: cx + nx * 3, z: cz + nz * 3, r: 4 + hw * 1.4 + (cy < 9 ? 3 : 0), c: d.color, k: ND.clamp(0.55 * (hw * hh) / 4, 0.25, 0.9) * (cy < 14 ? 1 : 0.45) });
            };
            for (const s of this.B.slots) {
                const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
                const tx = (s.bx - s.ax) / len, tz = (s.bz - s.az) / len;
                const dens = s.district === 1 /* District.Market */ ? 1 : s.district === 2 /* District.Residential */ ? 0.6 : s.district === 0 /* District.Core */ ? 0.35 : 0.3;
                if (s.big) {
                    if (!r.chance(s.district === 0 /* District.Core */ ? 0.75 : 0.45))
                        continue;
                    const w = Math.min(len * 0.8, r.range(14, 34)), h = ND.clamp(w * r.range(0.45, 1.4), 8, s.y1 - s.y0);
                    const t = r.range(w / 2 + 1, len - w / 2 - 1);
                    if (t < w / 2)
                        continue;
                    const cx = s.ax + tx * t + s.nx * 0.5, cz = s.az + tz * t + s.nz * 0.5, cy = r.range(s.y0 + h / 2, s.y1 - h / 2);
                    sc.set('aP', r.int(0, 3), r.range(0, 9), r.next(), r.next()).set('aSize', w, h);
                    sc.panel(new THREE.Vector3(cx, cy, cz), new THREE.Vector3(s.nz * w / 2, 0, -s.nx * w / 2), new THREE.Vector3(0, h / 2, 0), new THREE.Vector3(s.nx, 0, s.nz));
                    frames.obox(cx - s.nx * 0.25, cy, cz - s.nz * 0.25, (w / 2 + 0.4), h / 2 + 0.4, 0.2, Math.atan2(tx, tz) - Math.PI / 2);
                    this.splats.push({ x: cx + s.nx * 10, z: cz + s.nz * 10, r: 14 + w * 0.4, c: ND.neonColor(r.next()), k: 0.35 });
                    continue;
                }
                let t = r.range(2, 6);
                while (t < len - 2) {
                    if (!r.chance(dens)) {
                        t += r.range(5, 10);
                        continue;
                    }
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
                    }
                    else if (k < 0.82) {
                        const d = r.pick(A.horiz), hw = r.range(2.4, 4.6), hh = hw / 4;
                        if (t + hw * 2 > len - 1) {
                            t += 3;
                            continue;
                        }
                        const cy = s.y0 + 0.4 + hh + (r.chance(0.5) ? 0 : r.range(0, Math.max(0, s.y1 - s.y0 - hh * 2 - 1)));
                        const cx = s.ax + tx * (t + hw) + s.nx * 0.18, cz = s.az + tz * (t + hw) + s.nz * 0.18;
                        addSign(d, cx, cy, cz, tx, tz, hw, hh, s.nx, s.nz, r.chance(0.15) ? 4 : r.chance(0.12) ? 1 : 0, false);
                        t += hw * 2 + r.range(2, 6);
                    }
                    else {
                        const d = r.pick(A.square), hw = r.range(1.2, 2.2);
                        if (t + hw * 2 > len - 1) {
                            t += 3;
                            continue;
                        }
                        const cy = s.y0 + hw + r.range(1, Math.max(1.5, s.y1 - s.y0 - hw * 2));
                        addSign(d, s.ax + tx * (t + hw) + s.nx * 0.18, cy, s.az + tz * (t + hw) + s.nz * 0.18, tx, tz, hw, hw, s.nx, s.nz, r.chance(0.3) ? 2 : 0, false);
                        t += hw * 2 + r.range(3, 8);
                    }
                }
            }
            // rooftop billboards on low/mid rises facing a street
            for (const b of this.B.buildings) {
                if (b.h > 70 || b.h < 14 || !r.chance(0.22))
                    continue;
                const s = this.B.slots.find((q) => q.b === b && !q.big && q.y0 > 4);
                if (!s)
                    continue;
                const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
                if (len < 12)
                    continue;
                const tx = (s.bx - s.ax) / len, tz = (s.bz - s.az) / len, w = Math.min(len * 0.75, 18), h = w * 0.42;
                const cx = (s.ax + s.bx) / 2 - s.nx * 1.5, cz = (s.az + s.bz) / 2 - s.nz * 1.5, cy = b.h + 2.5 + h / 2;
                sc.set('aP', r.int(0, 3), r.range(0, 9), r.next(), r.next()).set('aSize', w, h);
                sc.panel(new THREE.Vector3(cx, cy, cz), new THREE.Vector3(s.nz * w / 2, 0, -s.nx * w / 2), new THREE.Vector3(0, h / 2, 0), new THREE.Vector3(s.nx, 0, s.nz));
                frames.obox(cx - s.nx * 0.3, cy, cz - s.nz * 0.3, w / 2 + 0.3, h / 2 + 0.3, 0.2, Math.atan2(tx, tz) - Math.PI / 2);
                for (const f of [-0.35, 0.35])
                    frames.box(cx + tx * w * f - 0.2, b.h + 1.1, cz + tz * w * f - 0.2, cx + tx * w * f + 0.2, cy - h / 2, cz + tz * w * f + 0.2);
                if (this.beacons.length < 6 && r.chance(0.5))
                    this.beacons.push({ x: cx, y: b.h + 1.2, z: cz });
            }
            const add = (gb, mat, name, layer = 0) => { if (!gb.count)
                return; const g = gb.build(); const m = new THREE.Mesh(g, mat); m.name = name; if (layer)
                m.layers.set(layer); this.group.add(m); this.disposables.push(g); };
            add(sg, this.mats.sign, 'signs');
            add(sc, this.mats.screen, 'screens');
            add(frames, this.mats.prop, 'sign-frames');
            this.holograms(r);
        }
        holograms(r) {
            const P = this.L.blocks.find((b) => b.kind === 'plaza');
            if (!P)
                return;
            const arc = this.B.buildings.find((b) => b.seed === 77.7);
            if (!arc)
                return;
            const kg = koiGeometry();
            this.disposables.push(kg);
            const tints = [[new THREE.Color(1, 0.45, 0.12), new THREE.Color(1, 0.95, 0.9)], [new THREE.Color(0.1, 0.85, 1), new THREE.Color(0.6, 0.3, 1)], [new THREE.Color(1, 0.15, 0.6), new THREE.Color(1, 0.6, 0.2)]];
            for (let i = 0; i < 3; i++) {
                const m = holoMaterial();
                m.uniforms.uTint.value.copy(tints[i][0]);
                m.uniforms.uTint2.value.copy(tints[i][1]);
                m.uniforms.uSwim.value = i * 2.1;
                const mesh = new THREE.Mesh(kg, m);
                mesh.frustumCulled = false;
                mesh.layers.set(ND.LAYER_NOREFLECT);
                const sc = 1 - i * 0.18;
                mesh.scale.setScalar(sc);
                this.group.add(mesh);
                this.disposables.push(m);
                this.koi.push({ mesh, r: 34 + i * 13, y: 70 + i * 34, sp: (0.11 - i * 0.02) * (i % 2 ? -1 : 1), ph: i * 2.1, cx: arc.cx, cz: arc.cz });
            }
            // revolving holo ring of brand lines around the Arcology
            const rg = new THREE.CylinderGeometry(30, 30, 9, 64, 1, true);
            const rm = new THREE.ShaderMaterial({
                uniforms: { ...ND.G, uAtlas: { value: this.atlas.tex } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
                vertexShader: `varying vec2 vUv; varying vec3 vWP; void main(){ vUv = uv; vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
                fragmentShader: ND.GLSL_UNIFORMS + `uniform sampler2D uAtlas; varying vec2 vUv; varying vec3 vWP;
void main(){ float u = fract(vUv.x*2. + uTime*.02); float bi = floor(u*2.); float lu = fract(u*2.);
  vec3 t = texture2D(uAtlas, vec2(bi*.5 + lu*.5, (1856. + (1.-vUv.y)*96.)/2048.)).rgb;
  float scan = .7 + .3*sin(vWP.y*8. - uTime*5.);
  vec3 c = mix(vec3(.1,.85,1.), vec3(1.,.2,.7), .5 + .5*sin(vUv.x*6.283*2. + uTime*.5));
  gl_FragColor = vec4(c * (t.r*1.8 + .04) * scan * uNeon * (1. - uDay*.6), 1.); }`
            });
            this.ring = new THREE.Mesh(rg, rm);
            this.ring.position.set(arc.cx, 150, arc.cz);
            this.ring.layers.set(ND.LAYER_NOREFLECT);
            this.group.add(this.ring);
            this.disposables.push(rg, rm);
            void r;
        }
        update(t) {
            for (const k of this.koi) {
                const a = t * k.sp + k.ph;
                k.mesh.position.set(k.cx + Math.cos(a) * k.r, k.y + Math.sin(t * 0.4 + k.ph) * 6, k.cz + Math.sin(a) * k.r);
                // heading along the circle (tangent)
                const dir = k.sp > 0 ? 1 : -1;
                k.mesh.rotation.set(Math.sin(t * 0.4 + k.ph) * 0.12, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), 0);
                k.mesh.material.uniforms.uSwim.value = k.ph;
            }
            if (this.ring)
                this.ring.rotation.y = t * 0.08;
        }
        dispose() { this.disposables.forEach((d) => d.dispose()); this.disposables.length = 0; this.group.clear(); }
    }
    ND.CitySigns = CitySigns;
})(ND || (ND = {}));
/* Street level: wet road surface, kerbed sidewalks, street lamps with light shafts,
   traffic signals, and street furniture (vending machines, info kiosks, food stalls,
   benches, bollards, steam vents, alley cables with lanterns). */
var ND;
(function (ND) {
    class Streets {
        constructor(L, col, mats) {
            this.L = L;
            this.col = col;
            this.mats = mats;
            this.group = new THREE.Group();
            this.interactables = [];
            this.lamps = [];
            this.vents = [];
            this.splats = [];
            this.heads = [];
            this.signalMesh = null;
            this.disposables = [];
            this.body = new ND.GeoBuilder();
            this.glow = new ND.GeoBuilder().attr('aCol', 3).attr('aP', 2);
            this.rng = new ND.Rng(L.p.seed ^ 0x5eed5);
        }
        generate() {
            const L = this.L;
            // the road surface: one big plane under everything
            const pad = 140, W = L.maxX - L.minX + pad * 2, D = L.maxZ - L.minZ + pad * 2;
            const pg = new THREE.PlaneGeometry(W, D, 1, 1);
            pg.rotateX(-Math.PI / 2);
            pg.translate((L.minX + L.maxX) / 2, 0, (L.minZ + L.maxZ) / 2);
            const road = new THREE.Mesh(pg, this.mats.road);
            road.layers.set(ND.LAYER_NOREFLECT);
            road.name = 'road';
            this.group.add(road);
            this.disposables.push(pg);
            // sidewalk slabs (kerb 15 cm)
            const walk = new ND.GeoBuilder(), plaza = new ND.GeoBuilder();
            for (const b of [...L.blocks, ...L.outer]) {
                const gb = b.kind === 'plaza' || b.kind === 'park' ? plaza : walk;
                gb.prism([{ x: b.x0, z: b.z0 }, { x: b.x1, z: b.z0 }, { x: b.x1, z: b.z1 }, { x: b.x0, z: b.z1 }], 0, 0.15);
                this.col.addSlab(b.x0, b.z0, b.x1, b.z1, 0.15);
            }
            for (const [gb, m] of [[walk, this.mats.walk], [plaza, this.mats.plaza]]) {
                const g = gb.build();
                const mesh = new THREE.Mesh(g, m);
                mesh.layers.set(ND.LAYER_NOREFLECT);
                this.group.add(mesh);
                this.disposables.push(g);
            }
            // world boundary (invisible walls beyond the outskirts)
            const o = 60;
            this.col.addBox(L.minX - o - 40, L.minZ - o - 40, L.maxX + o + 40, L.minZ - o, 0, 999);
            this.col.addBox(L.minX - o - 40, L.maxZ + o, L.maxX + o + 40, L.maxZ + o + 40, 0, 999);
            this.col.addBox(L.minX - o - 40, L.minZ - o, L.minX - o, L.maxZ + o, 0, 999);
            this.col.addBox(L.maxX + o, L.minZ - o, L.maxX + o + 40, L.maxZ + o, 0, 999);
            this.lampsAndSignals();
            this.furniture();
            this.finish();
        }
        /** lamp positions along every block edge, kerb side; signals at every intersection */
        lampsAndSignals() {
            const L = this.L, r = this.rng;
            const lampPos = [];
            for (const b of L.blocks) {
                const warm = b.district === 3 /* District.Industrial */ || b.district === 2 /* District.Residential */;
                const c = warm ? new THREE.Color(1, 0.62, 0.3) : new THREE.Color(0.72, 0.86, 1);
                const sides = [
                    [b.x0, b.z0, b.x1, b.z0, 0, -1], [b.x1, b.z0, b.x1, b.z1, 1, 0], [b.x1, b.z1, b.x0, b.z1, 0, 1], [b.x0, b.z1, b.x0, b.z0, -1, 0]
                ];
                for (const [ax, az, bx, bz, ox, oz] of sides) {
                    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round((len - 14) / 24));
                    for (let k = 0; k <= n; k++) {
                        const t = 7 + ((len - 14) * k) / n;
                        const x = ax + ((bx - ax) / len) * t - ox * 0.7, z = az + ((bz - az) / len) * t - oz * 0.7;
                        lampPos.push({ x, z, ox, oz, c });
                    }
                }
            }
            this.lamps = lampPos;
            // lamp model (pole + arm + head housing), arm along +x
            const lg = new ND.GeoBuilder();
            lg.cyl(0, 0, 0.13, 0.09, 0, 7.2, 8);
            lg.box(-0.06, 7.05, -0.06, 2.4, 7.2, 0.06);
            lg.box(1.6, 6.85, -0.25, 2.7, 7.1, 0.25);
            const lgeo = lg.build();
            const lamps = new THREE.InstancedMesh(lgeo, this.mats.prop, lampPos.length);
            const hgeo = new THREE.BoxGeometry(1.0, 0.08, 0.42);
            hgeo.translate(2.15, 6.82, 0);
            const ph = new Float32Array(lampPos.length).fill(-1), cc = new Float32Array(lampPos.length * 3);
            const beamGeo = new THREE.ConeGeometry(4.6, 6.8, 20, 1, true);
            beamGeo.translate(0, -3.4, 0);
            beamGeo.translate(2.15, 6.8, 0);
            const heads = new THREE.InstancedMesh(hgeo, this.mats.blink, lampPos.length);
            const beams = new THREE.InstancedMesh(beamGeo, this.mats.beam, lampPos.length);
            lampPos.forEach((l, i) => {
                const yaw = Math.atan2(l.oz, l.ox) * -1;
                ND.M1.compose(ND.V1.set(l.x, 0.15, l.z), ND.Q1.setFromAxisAngle(ND.V2.set(0, 1, 0), yaw), ND.V3.set(1, 1, 1));
                lamps.setMatrixAt(i, ND.M1);
                heads.setMatrixAt(i, ND.M1);
                beams.setMatrixAt(i, ND.M1);
                cc[i * 3] = l.c.r * 1.4;
                cc[i * 3 + 1] = l.c.g * 1.4;
                cc[i * 3 + 2] = l.c.b * 1.4;
                this.col.addCircle(l.x, l.z, 0.18, 0, 7);
                this.splats.push({ x: l.x + l.ox * 2.1, z: l.z + l.oz * 2.1, r: 9, c: l.c, k: 0.55 });
            });
            hgeo.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1));
            hgeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(cc, 3));
            const bc = new Float32Array(cc);
            beamGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(bc, 3));
            for (const m of [lamps, heads, beams]) {
                m.frustumCulled = false;
                m.instanceMatrix.needsUpdate = true;
                this.group.add(m);
            }
            beams.layers.set(ND.LAYER_NOREFLECT);
            this.disposables.push(lgeo, hgeo, beamGeo);
            // traffic signals
            const sigBody = new ND.GeoBuilder();
            const lightPos = [];
            for (let i = 0; i < L.gx.length; i++)
                for (let j = 0; j < L.gz.length; j++) {
                    const cx = L.gx[i], cz = L.gz[j], wx = L.roadsX[i].width / 2, wz = L.roadsZ[j].width / 2;
                    // four approaches: along +z, -z (NS) and +x, -x (EW)
                    const app = [[0, 1], [0, -1], [1, 0], [-1, 0]];
                    for (const [dx, dz] of app) {
                        // skip approaches that come from outside the grid
                        if (dz === 1 && j === 0)
                            continue;
                        if (dz === -1 && j === L.gz.length - 1)
                            continue;
                        if (dx === 1 && i === 0)
                            continue;
                        if (dx === -1 && i === L.gx.length - 1)
                            continue;
                        const ns = dz !== 0;
                        const half = ns ? wx : wz, cross = ns ? wz : wx;
                        const rx = -dz, rz = dx; // right of travel
                        // pole at the far right corner, arm reaching back over the lanes
                        const px = cx + dx * (cross + 0.9) + rx * (half + 0.9), pz = cz + dz * (cross + 0.9) + rz * (half + 0.9);
                        sigBody.cyl(px, pz, 0.14, 0.12, 0.15, 6.4, 8);
                        const ax = px - rx * (half * 0.75), az = pz - rz * (half * 0.75);
                        sigBody.obox((px + ax) / 2, 6.25, (pz + az) / 2, Math.abs(rx) * half * 0.38 + 0.07, 0.07, Math.abs(rz) * half * 0.38 + 0.07, 0);
                        const hx = px - rx * (half * 0.55), hz = pz - rz * (half * 0.55);
                        sigBody.obox(hx, 5.35, hz, ns ? 0.28 : 0.2, 0.85, ns ? 0.2 : 0.28, 0);
                        this.col.addCircle(px, pz, 0.2, 0, 6.4);
                        const base = lightPos.length / 3;
                        for (let k = 0; k < 3; k++)
                            lightPos.push(new THREE.Vector3(hx - dx * 0.22, 5.9 - k * 0.52, hz - dz * 0.22));
                        this.heads.push({ i, j, ns, base: base * 3 });
                    }
                }
            const sg = sigBody.build();
            const sm = new THREE.Mesh(sg, this.mats.prop);
            this.group.add(sm);
            this.disposables.push(sg);
            const lg2 = new THREE.SphereGeometry(0.2, 8, 6);
            const lm = new THREE.MeshBasicMaterial({ color: 0xffffff });
            this.signalMesh = new THREE.InstancedMesh(lg2, lm, lightPos.length);
            lightPos.forEach((p, i) => { ND.M1.makeTranslation(p.x, p.y, p.z); this.signalMesh.setMatrixAt(i, ND.M1); this.signalMesh.setColorAt(i, ND.C1.setRGB(0.1, 0.1, 0.1)); });
            this.signalMesh.frustumCulled = false;
            this.group.add(this.signalMesh);
            this.disposables.push(lg2, lm);
            void r;
        }
        /** set colours of the R/Y/G lamps; state: 0 green, 1 yellow, 2 red */
        setSignal(h, state) {
            const m = this.signalMesh;
            if (!m)
                return;
            const cols = [[3.2, 0.15, 0.1], [3.2, 1.8, 0.1], [0.1, 3.0, 1.2]];
            for (let k = 0; k < 3; k++) {
                const on = (k === 0 && state === 2) || (k === 1 && state === 1) || (k === 2 && state === 0);
                const c = cols[k], f = on ? 1 : 0.06;
                m.setColorAt(h.base / 3 * 3 + k, ND.C1.setRGB(c[0] * f, c[1] * f, c[2] * f));
            }
            if (m.instanceColor)
                m.instanceColor.needsUpdate = true;
        }
        furniture() {
            const L = this.L, r = this.rng, B = this.body, Gl = this.glow;
            const glowBox = (x0, y0, z0, x1, y1, z1, c, mode = 0) => { Gl.set('aCol', c.r, c.g, c.b).set('aP', r.next(), mode); Gl.box(x0, y0, z0, x1, y1, z1); };
            let id = 0;
            for (const b of L.blocks) {
                const sides = [
                    [b.x0, b.z0, b.x1, b.z0, 0, -1], [b.x1, b.z0, b.x1, b.z1, 1, 0], [b.x1, b.z1, b.x0, b.z1, 0, 1], [b.x0, b.z1, b.x0, b.z0, -1, 0]
                ];
                const market = b.district === 1 /* District.Market */, core = b.district === 0 /* District.Core */;
                for (const [ax, az, bx, bz, ox, oz] of sides) {
                    const len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len;
                    let t = r.range(9, 16);
                    while (t < len - 9) {
                        // building-side zone, 5 m in from the kerb
                        const x = ax + tx * t - ox * 4.9, z = az + tz * t - oz * 4.9;
                        const wallBehind = !this.col.free(x - ox * 1.4, z - oz * 1.4, 0.3, 0.5, 2);
                        const k = r.next();
                        const yaw = Math.atan2(ox, oz); // front faces the street
                        if (wallBehind && k < (market ? 0.32 : 0.2)) {
                            // vending machine
                            const c = r.pick([new THREE.Color(0.1, 0.9, 1), new THREE.Color(1, 0.2, 0.5), new THREE.Color(1, 0.9, 0.75), new THREE.Color(1, 0.5, 0.1)]);
                            B.obox(x, 1.15, z, 0.6, 1.0, 0.42, yaw);
                            const fx = x + ox * 0.43, fz = z + oz * 0.43;
                            Gl.set('aCol', c.r * 0.8, c.g * 0.8, c.b * 0.8).set('aP', r.next(), 3);
                            Gl.obox(fx, 1.35, fz, 0.5, 0.62, 0.02, yaw);
                            Gl.set('aCol', 1, 1, 1).set('aP', r.next(), 0);
                            Gl.obox(fx, 0.55, fz, 0.3, 0.06, 0.03, yaw);
                            this.col.addCircle(x, z, 0.65, 0, 2.2);
                            this.interactables.push({ x: fx + ox * 0.5, y: 1.2, z: fz + oz * 0.5, kind: 'vending', label: 'Buy a drink', id: id++ });
                            this.splats.push({ x: x + ox * 2, z: z + oz * 2, r: 3.5, c, k: 0.5 });
                            t += r.range(6, 14);
                        }
                        else if (wallBehind && k < (market ? 0.42 : 0.27) && r.chance(0.6)) {
                            // info kiosk
                            B.obox(x, 1.25, z, 0.3, 1.1, 0.22, yaw);
                            const c = new THREE.Color(0.2, 0.85, 1);
                            Gl.set('aCol', c.r, c.g, c.b).set('aP', r.next(), 3);
                            Gl.obox(x + ox * 0.23, 1.55, z + oz * 0.23, 0.24, 0.5, 0.01, yaw);
                            this.col.addCircle(x, z, 0.35, 0, 2.3);
                            this.interactables.push({ x: x + ox * 0.8, y: 1.4, z: z + oz * 0.8, kind: 'kiosk', label: 'Read the city guide', id: id++ });
                            this.splats.push({ x: x + ox * 1.5, z: z + oz * 1.5, r: 3, c, k: 0.35 });
                            t += r.range(8, 16);
                        }
                        else if (market && wallBehind && k < 0.55 && len > 30) {
                            // food stall with awning and paper lanterns
                            const c = r.pick([new THREE.Color(1, 0.3, 0.12), new THREE.Color(1, 0.12, 0.45), new THREE.Color(1, 0.62, 0.15)]);
                            const sx = x + ox * 0.3, sz = z + oz * 0.3;
                            B.obox(sx, 0.6, sz, 1.6, 0.45, 0.55, yaw);
                            B.obox(sx + ox * 0.2, 2.65, sz + oz * 0.2, 1.8, 0.06, 1.0, yaw);
                            for (const s of [-1.5, 1.5])
                                B.obox(sx + tx * s, 1.6, sz + tz * s, 0.05, 1.05, 0.05, yaw);
                            Gl.set('aCol', c.r, c.g, c.b).set('aP', r.next(), 0);
                            Gl.obox(sx + ox * 1.1, 2.55, sz + oz * 1.1, 1.8, 0.07, 0.03, yaw);
                            for (let q = -1; q <= 1; q++) {
                                Gl.set('aCol', 1, 0.35, 0.12).set('aP', r.next(), 3);
                                Gl.cyl(sx + tx * q * 1.1 + ox * 1.05, sz + tz * q * 1.1 + oz * 1.05, 0.2, 0.2, 2.05, 2.45, 8);
                            }
                            const hxx = Math.abs(tx) * 1.7 + Math.abs(ox) * 0.7, hzz = Math.abs(tz) * 1.7 + Math.abs(oz) * 0.7;
                            this.col.addBox(sx - hxx, sz - hzz, sx + hxx, sz + hzz, 0, 1.0);
                            this.interactables.push({ x: sx + ox * 1.5, y: 1.2, z: sz + oz * 1.5, kind: 'stall', label: 'Order street food', id: id++ });
                            this.vents.push(new THREE.Vector3(sx - ox * 0.1, 1.3, sz - oz * 0.1));
                            this.splats.push({ x: sx + ox * 1.8, z: sz + oz * 1.8, r: 6, c, k: 0.6 });
                            t += r.range(10, 18);
                        }
                        else if (k < 0.62 && !wallBehind) {
                            t += 4;
                        }
                        else if (k < 0.7) {
                            // bench at the kerb side between lamps
                            const bx2 = ax + tx * t - ox * 1.1, bz2 = az + tz * t - oz * 1.1;
                            B.obox(bx2, 0.6, bz2, 1.0, 0.06, 0.25, Math.atan2(tx, tz) + Math.PI / 2);
                            B.obox(bx2, 0.38, bz2, 0.9, 0.22, 0.18, Math.atan2(tx, tz) + Math.PI / 2);
                            this.col.addCircle(bx2, bz2, 0.45, 0, 0.7);
                            t += r.range(6, 12);
                        }
                        else if (k < 0.78) {
                            const bx2 = ax + tx * t - ox * 1.0, bz2 = az + tz * t - oz * 1.0;
                            B.cyl(bx2, bz2, 0.3, 0.3, 0.15, 1.05, 10);
                            this.col.addCircle(bx2, bz2, 0.32, 0, 1.05);
                            t += r.range(7, 14);
                        }
                        else if (k < 0.86 && (core || market)) {
                            // glowing bollards
                            for (let q = 0; q < 3; q++) {
                                const px = ax + tx * (t + q * 1.6) - ox * 0.5, pz = az + tz * (t + q * 1.6) - oz * 0.5;
                                B.cyl(px, pz, 0.12, 0.12, 0.15, 0.85, 8);
                                glowBox(px - 0.11, 0.8, pz - 0.11, px + 0.11, 0.92, pz + 0.11, core ? new THREE.Color(0.1, 0.8, 1) : new THREE.Color(1, 0.3, 0.6), 3);
                                this.col.addCircle(px, pz, 0.14, 0, 0.9);
                            }
                            t += r.range(8, 14);
                        }
                        else if (k < 0.92) {
                            // steam vent grate in the sidewalk
                            const vx = ax + tx * t - ox * 2.8, vz = az + tz * t - oz * 2.8;
                            B.box(vx - 0.5, 0.15, vz - 0.5, vx + 0.5, 0.17, vz + 0.5);
                            this.vents.push(new THREE.Vector3(vx, 0.2, vz));
                            t += r.range(10, 20);
                        }
                        else
                            t += r.range(4, 9);
                    }
                }
                // alleys: dumpsters, cables with lanterns, a puddle-lit glow
                for (const a of b.alleys) {
                    const along = a.x1 - a.x0 > a.z1 - a.z0;
                    const len = along ? a.x1 - a.x0 : a.z1 - a.z0;
                    for (let s = 6; s < len - 6; s += r.range(9, 15)) {
                        const x = along ? a.x0 + s : (a.x0 + a.x1) / 2, z = along ? (a.z0 + a.z1) / 2 : a.z0 + s;
                        const side = r.chance(0.5) ? 1 : -1;
                        if (r.chance(0.45)) {
                            const dx = along ? 0 : side * 1.4, dz = along ? side * 1.4 : 0;
                            B.obox(x + dx, 0.75, z + dz, along ? 0.9 : 0.5, 0.6, along ? 0.5 : 0.9, 0);
                            this.col.addBox(x + dx - (along ? 0.9 : 0.5), z + dz - (along ? 0.5 : 0.9), x + dx + (along ? 0.9 : 0.5), z + dz + (along ? 0.5 : 0.9), 0, 1.35);
                        }
                        // cable across the alley with lanterns
                        const y = r.range(5, 11), c = r.pick([new THREE.Color(1, 0.3, 0.1), new THREE.Color(1, 0.1, 0.5), new THREE.Color(0.2, 0.9, 1)]);
                        const w = along ? a.z1 - a.z0 : a.x1 - a.x0;
                        const N = 6;
                        for (let q = 0; q < N; q++) {
                            const f0 = q / N, f1 = (q + 1) / N, sag = (f) => -Math.sin(f * Math.PI) * 0.9;
                            const x0 = along ? x : a.x0 + f0 * w, z0 = along ? a.z0 + f0 * w : z, x1 = along ? x : a.x0 + f1 * w, z1 = along ? a.z0 + f1 * w : z;
                            B.box(Math.min(x0, x1) - 0.02, y + sag(f0) - 0.02, Math.min(z0, z1) - 0.02, Math.max(x0, x1) + 0.02, y + sag(f0) + 0.02, Math.max(z0, z1) + 0.02);
                            if (q > 0) {
                                Gl.set('aCol', c.r, c.g, c.b).set('aP', r.next(), 3);
                                Gl.cyl(x0, z0, 0.16, 0.16, y + sag(f0) - 0.5, y + sag(f0) - 0.15, 6);
                            }
                        }
                        this.splats.push({ x, z, r: 4, c, k: 0.4 });
                    }
                }
            }
            // central plaza: display pad for the car, planters, food court, benches
            const P = L.blocks.find((b) => b.kind === 'plaza');
            if (P) {
                const cs = L.carSpawn;
                Gl.set('aCol', 0.1, 0.9, 1).set('aP', 0.3, 3);
                for (let q = 0; q < 40; q++) {
                    const a0 = (q / 40) * ND.TAU, a1 = ((q + 1) / 40) * ND.TAU, R = 4.2;
                    Gl.box(cs.x + Math.cos(a0) * R - 0.12, 0.15, cs.z + Math.sin(a0) * R - 0.12, cs.x + Math.cos(a0) * R + 0.12, 0.2, cs.z + Math.sin(a0) * R + 0.12);
                    void a1;
                }
                this.splats.push({ x: cs.x, z: cs.z, r: 8, c: new THREE.Color(0.1, 0.8, 1), k: 0.8 });
                for (let q = 0; q < 10; q++) {
                    const x = r.range(P.x0 + 10, P.x1 - 10), z = r.range(P.z0 + 10, P.z1 - 10);
                    if (Math.hypot(x - cs.x, z - cs.z) < 9 || Math.hypot(x - L.playerSpawn.x, z - L.playerSpawn.z) < 4)
                        continue;
                    if (!this.col.free(x, z, 2.2, 0.2, 3))
                        continue;
                    // planter with a neon tree
                    B.cyl(x, z, 1.6, 1.5, 0.15, 0.8, 12);
                    B.cyl(x, z, 0.15, 0.12, 0.8, 4.2, 6);
                    const c = r.pick([new THREE.Color(1, 0.2, 0.7), new THREE.Color(0.2, 0.9, 1), new THREE.Color(0.6, 0.3, 1)]);
                    Gl.set('aCol', c.r * 0.5, c.g * 0.5, c.b * 0.5).set('aP', r.next(), 3);
                    for (let s = 0; s < 6; s++) {
                        const a = (s / 6) * ND.TAU + r.next();
                        Gl.cyl(x + Math.cos(a) * 1.0, z + Math.sin(a) * 1.0, 0.45, 0.1, 3.2 + r.next(), 4.8 + r.next() * 1.2, 5);
                    }
                    this.col.addCircle(x, z, 1.6, 0, 0.8);
                    this.splats.push({ x, z, r: 6, c, k: 0.5 });
                }
                // arcade cabinet row near the tower entrance
                const ax0 = P.x0 + 30, az0 = P.z1 - 12;
                for (let q = 0; q < 3; q++) {
                    const x = ax0 + q * 1.6, z = az0;
                    B.obox(x, 1.0, z, 0.55, 0.85, 0.45, Math.PI);
                    const c = [new THREE.Color(1, 0.1, 0.6), new THREE.Color(0.1, 0.9, 1), new THREE.Color(1, 0.6, 0.1)][q];
                    Gl.set('aCol', c.r, c.g, c.b).set('aP', r.next(), 2);
                    Gl.obox(x, 1.35, z - 0.46, 0.42, 0.32, 0.02, Math.PI);
                    this.col.addCircle(x, z, 0.6, 0, 1.9);
                    this.interactables.push({ x, y: 1.3, z: z - 1.0, kind: 'arcade', label: 'Play NEON RUNNER', id: id++ });
                    this.splats.push({ x, z: z - 1.5, r: 3, c, k: 0.5 });
                }
            }
            // park blocks: trees with glowing seed pods, benches, lamps
            for (const b of L.blocks.filter((q) => q.kind === 'park')) {
                for (let q = 0; q < 26; q++) {
                    const x = r.range(b.x0 + 8, b.x1 - 8), z = r.range(b.z0 + 8, b.z1 - 8);
                    if (!this.col.free(x, z, 2.5, 0.2, 3))
                        continue;
                    B.cyl(x, z, 0.22, 0.16, 0.15, 3.2, 7);
                    const hh = r.range(4, 6.5);
                    B.cyl(x, z, 0.5, 2.8, 3.0, 3.0 + hh * 0.4, 9, false);
                    B.cyl(x, z, 2.8, 0.2, 3.0 + hh * 0.4, 3.0 + hh, 9);
                    const c = r.pick([new THREE.Color(0.2, 1, 0.7), new THREE.Color(1, 0.3, 0.8), new THREE.Color(0.4, 0.6, 1)]);
                    Gl.set('aCol', c.r * 0.6, c.g * 0.6, c.b * 0.6).set('aP', r.next(), 3);
                    for (let s = 0; s < 5; s++) {
                        const a = r.range(0, ND.TAU), rr = r.range(1, 2.5);
                        Gl.cyl(x + Math.cos(a) * rr, z + Math.sin(a) * rr, 0.12, 0.12, 2.6 + r.next(), 3.0 + r.next(), 5);
                    }
                    this.col.addCircle(x, z, 0.3, 0, 3);
                    this.splats.push({ x, z, r: 5, c, k: 0.35 });
                }
            }
        }
        finish() {
            for (const [gb, m, name] of [[this.body, this.mats.prop, 'props'], [this.glow, this.mats.neon, 'prop-glow']]) {
                if (!gb.count)
                    continue;
                const g = gb.build();
                const mesh = new THREE.Mesh(g, m);
                mesh.name = name;
                this.group.add(mesh);
                this.disposables.push(g);
            }
        }
        dispose() { this.disposables.forEach((d) => d.dispose()); this.disposables.length = 0; this.group.clear(); }
    }
    ND.Streets = Streets;
    /** soft additive cone under each street lamp (volumetric-style light shaft) */
    function beamMaterial() {
        return new THREE.ShaderMaterial({
            uniforms: { ...ND.G }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
            vertexShader: `attribute vec3 aCol; varying vec3 vC; varying vec3 vWP; varying vec3 vN; varying float vH;
void main(){ vC = aCol; vH = clamp((position.y - 6.8 + 6.8)/6.8, 0., 1.); vec4 wp = modelMatrix*instanceMatrix*vec4(position,1.); vWP = wp.xyz; vN = normalize(mat3(modelMatrix*instanceMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*wp; }`,
            fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_NOISE + `varying vec3 vC; varying vec3 vWP; varying vec3 vN; varying float vH;
void main(){ vec3 V = normalize(cameraPosition - vWP); float f = pow(abs(dot(normalize(vN), V)), 2.);
  float d = length(cameraPosition - vWP);
  float rain = .75 + .25*vnoise(vec2(vWP.x*3. + vWP.z*3., vWP.y*1.2 + uTime*12.));
  float a = f * vH * vH * .055 * (1. - uDay) * smoothstep(1., 6., d) * (1. - smoothstep(120., 220., d)) * rain;
  gl_FragColor = vec4(vC * a, 1.); }`
        });
    }
    ND.beamMaterial = beamMaterial;
})(ND || (ND = {}));
/* Static collision world: buildings, props and pillars in a uniform spatial hash,
   plus walkable surfaces (sidewalk slabs, roofs, the elevated highway). */
var ND;
(function (ND) {
    const CELL = 24;
    class CollisionWorld {
        constructor() {
            this.list = [];
            this.cells = new Map();
            this.slabs = [];
            this.slabCells = new Map();
            this.providers = [];
            this.stamp = 0;
            this.marks = [];
            this.tmpC = { hit: false, nx: 0, nz: 0, depth: 0 };
        }
        clear() { this.list.length = 0; this.cells.clear(); this.slabs.length = 0; this.slabCells.clear(); this.providers.length = 0; this.marks.length = 0; }
        key(ix, iz) { return (ix + 4096) * 8192 + (iz + 4096); }
        addBox(x0, z0, x1, z1, y0, y1, roof = false) {
            this.insert({ circle: false, x0, z0, x1, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: 0, y0, y1, roof });
        }
        addCircle(cx, cz, r, y0, y1) {
            this.insert({ circle: true, x0: cx - r, z0: cz - r, x1: cx + r, z1: cz + r, cx, cz, r, y0, y1, roof: false });
        }
        /** raised walkable slab (sidewalks, plazas) */
        addSlab(x0, z0, x1, z1, y) {
            const id = this.slabs.length;
            this.slabs.push({ x0, z0, x1, z1, y });
            for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++)
                for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
                    const k = this.key(ix, iz);
                    let a = this.slabCells.get(k);
                    if (!a)
                        this.slabCells.set(k, (a = []));
                    a.push(id);
                }
        }
        insert(c) {
            const id = this.list.length;
            this.list.push(c);
            this.marks.push(0);
            for (let ix = Math.floor(c.x0 / CELL); ix <= Math.floor(c.x1 / CELL); ix++)
                for (let iz = Math.floor(c.z0 / CELL); iz <= Math.floor(c.z1 / CELL); iz++) {
                    const k = this.key(ix, iz);
                    let a = this.cells.get(k);
                    if (!a)
                        this.cells.set(k, (a = []));
                    a.push(id);
                }
        }
        /** base ground (road 0, slabs) + roofs + providers; highest surface not above yRef + tol */
        groundAt(x, z, yRef = 1e9, tol = 0.45) {
            let g = 0;
            const k = this.key(Math.floor(x / CELL), Math.floor(z / CELL));
            const sl = this.slabCells.get(k);
            if (sl)
                for (const i of sl) {
                    const s = this.slabs[i];
                    if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && s.y > g && s.y <= yRef + tol)
                        g = s.y;
                }
            const cl = this.cells.get(k);
            if (cl)
                for (const i of cl) {
                    const c = this.list[i];
                    if (!c.roof || c.y1 <= g || c.y1 > yRef + tol)
                        continue;
                    if (c.circle) {
                        const dx = x - c.cx, dz = z - c.cz;
                        if (dx * dx + dz * dz <= c.r * c.r)
                            g = c.y1;
                    }
                    else if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1)
                        g = c.y1;
                }
            for (const p of this.providers) {
                const h = p.surfaceAt(x, z, yRef, tol);
                if (h > g)
                    g = h;
            }
            return g;
        }
        /** push a vertical capsule (circle in plan) out of colliders. */
        resolve(p, r, yFeet, yHead, out) {
            let any = false;
            if (out) {
                out.hit = false;
                out.nx = 0;
                out.nz = 0;
                out.depth = 0;
            }
            this.stamp++;
            const ix0 = Math.floor((p.x - r) / CELL), ix1 = Math.floor((p.x + r) / CELL), iz0 = Math.floor((p.z - r) / CELL), iz1 = Math.floor((p.z + r) / CELL);
            for (let ix = ix0; ix <= ix1; ix++)
                for (let iz = iz0; iz <= iz1; iz++) {
                    const cl = this.cells.get(this.key(ix, iz));
                    if (!cl)
                        continue;
                    for (const i of cl) {
                        if (this.marks[i] === this.stamp)
                            continue;
                        this.marks[i] = this.stamp;
                        const c = this.list[i];
                        if (yFeet >= c.y1 - 0.05 || yHead <= c.y0)
                            continue;
                        let nx = 0, nz = 0, d = 0;
                        if (c.circle) {
                            const dx = p.x - c.cx, dz = p.z - c.cz, dd = Math.hypot(dx, dz), m = r + c.r;
                            if (dd >= m)
                                continue;
                            if (dd < 1e-5) {
                                nx = 1;
                                nz = 0;
                            }
                            else {
                                nx = dx / dd;
                                nz = dz / dd;
                            }
                            d = m - dd;
                        }
                        else {
                            const qx = ND.clamp(p.x, c.x0, c.x1), qz = ND.clamp(p.z, c.z0, c.z1);
                            const dx = p.x - qx, dz = p.z - qz, dd = Math.hypot(dx, dz);
                            if (dd > 1e-6) {
                                if (dd >= r)
                                    continue;
                                nx = dx / dd;
                                nz = dz / dd;
                                d = r - dd;
                            }
                            else { // centre inside the box: leave by the nearest face
                                const l = p.x - c.x0, rr = c.x1 - p.x, b = p.z - c.z0, t = c.z1 - p.z, m = Math.min(l, rr, b, t);
                                if (m === l) {
                                    nx = -1;
                                    d = l + r;
                                }
                                else if (m === rr) {
                                    nx = 1;
                                    d = rr + r;
                                }
                                else if (m === b) {
                                    nz = -1;
                                    d = b + r;
                                }
                                else {
                                    nz = 1;
                                    d = t + r;
                                }
                            }
                        }
                        p.x += nx * d;
                        p.z += nz * d;
                        any = true;
                        if (out && d > out.depth) {
                            out.hit = true;
                            out.nx = nx;
                            out.nz = nz;
                            out.depth = d;
                        }
                    }
                }
            const c2 = this.tmpC;
            for (const pr of this.providers)
                if (pr.constrain(p, r, yFeet, c2)) {
                    any = true;
                    if (out && c2.depth >= out.depth) {
                        out.hit = true;
                        out.nx = c2.nx;
                        out.nz = c2.nz;
                        out.depth = c2.depth;
                    }
                }
            return any;
        }
        /** is a circle free of obstacles (used to place the player when leaving the car) */
        free(x, z, r, yFeet, yHead) {
            const p = { x, z };
            return !this.resolve(p, r, yFeet, yHead);
        }
    }
    ND.CollisionWorld = CollisionWorld;
})(ND || (ND = {}));
/* Keyboard + mouse + pointer lock. Edge-triggered presses are consumed once per frame. */
var ND;
(function (ND) {
    class Input {
        constructor(el) {
            this.el = el;
            this.down = new Set();
            this.pressed = new Set();
            this.mouseDX = 0;
            this.mouseDY = 0;
            this.wheel = 0;
            this.locked = false;
            this.lmb = false;
            this.rmb = false;
            this.dragging = false;
            /** blocks gameplay keys while typing in the UI */
            this.enabled = true;
            this.onLockChange = () => { };
            window.addEventListener('keydown', (e) => {
                const t = e.target;
                if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'))
                    return;
                if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1'].indexOf(e.code) >= 0)
                    e.preventDefault();
                if (!this.down.has(e.code))
                    this.pressed.add(e.code);
                this.down.add(e.code);
            });
            window.addEventListener('keyup', (e) => { this.down.delete(e.code); });
            window.addEventListener('blur', () => { this.down.clear(); });
            document.addEventListener('pointerlockchange', () => {
                this.locked = document.pointerLockElement === this.el;
                this.onLockChange(this.locked);
            });
            el.addEventListener('mousedown', (e) => { if (e.button === 0)
                this.lmb = true; if (e.button === 2)
                this.rmb = true; this.dragging = true; });
            window.addEventListener('mouseup', (e) => { if (e.button === 0)
                this.lmb = false; if (e.button === 2)
                this.rmb = false; this.dragging = false; });
            el.addEventListener('contextmenu', (e) => e.preventDefault());
            window.addEventListener('mousemove', (e) => {
                if (this.locked || this.dragging) {
                    this.mouseDX += e.movementX || 0;
                    this.mouseDY += e.movementY || 0;
                }
            });
            el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
        }
        lock() { try {
            const r = this.el.requestPointerLock();
            if (r && r.catch)
                r.catch(() => { });
        }
        catch (_) { /* not allowed yet */ } }
        unlock() { if (document.pointerLockElement)
            document.exitPointerLock(); }
        key(code) { return this.enabled && this.down.has(code); }
        hit(code) { return this.enabled && this.pressed.has(code); }
        axis(neg, pos) { return (this.key(pos) ? 1 : 0) - (this.key(neg) ? 1 : 0); }
        /** call at the end of each frame */
        endFrame() { this.pressed.clear(); this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0; }
        /** test hooks */
        press(code) { this.pressed.add(code); this.down.add(code); }
        release(code) { this.down.delete(code); }
    }
    ND.Input = Input;
})(ND || (ND = {}));
/* NEON DISTRICT · core math helpers. Everything lives in the ND namespace and
   compiles into one classic script (js/neon-district.js). */
var ND;
(function (ND) {
    ND.TAU = Math.PI * 2;
    ND.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    ND.lerp = (a, b, t) => a + (b - a) * t;
    ND.smooth = (a, b, v) => { const t = ND.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    /** frame-rate independent exponential approach */
    ND.damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    ND.wrapAngle = (a) => { while (a > Math.PI)
        a -= ND.TAU; while (a < -Math.PI)
        a += ND.TAU; return a; };
    ND.dampAngle = (a, b, k, dt) => a + ND.wrapAngle(b - a) * (1 - Math.exp(-k * dt));
    /** small, fast, seedable PRNG (mulberry32) */
    class Rng {
        constructor(seed) { this.s = (seed >>> 0) || 1; }
        next() {
            let t = (this.s += 0x6d2b79f5);
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        }
        range(a, b) { return a + (b - a) * this.next(); }
        int(a, b) { return Math.floor(this.range(a, b + 1)); }
        pick(arr) { return arr[Math.floor(this.next() * arr.length) % arr.length]; }
        chance(p) { return this.next() < p; }
    }
    ND.Rng = Rng;
    function hash2(x, y) {
        let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
    ND.hash2 = hash2;
    /** smooth 2D value noise in [0,1] */
    function vnoise(x, y) {
        const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
        return ND.lerp(ND.lerp(a, b, u), ND.lerp(c, d, u), v);
    }
    ND.vnoise = vnoise;
    function seedFromString(s) {
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }
    ND.seedFromString = seedFromString;
    /** scratch objects reused inside per-frame code (no allocations in the loop) */
    ND.V1 = new THREE.Vector3(), ND.V2 = new THREE.Vector3(), ND.V3 = new THREE.Vector3(), ND.V4 = new THREE.Vector3();
    ND.Q1 = new THREE.Quaternion(), ND.M1 = new THREE.Matrix4(), ND.E1 = new THREE.Euler(), ND.C1 = new THREE.Color();
})(ND || (ND = {}));
/* CPU particle pools rendered as soft point sprites (one draw call per pool),
   and glowing ribbon trails for nitro tyre streaks. */
var ND;
(function (ND) {
    class Particles {
        constructor(n, additive, lit) {
            this.head = 0;
            this.n = n;
            this.pos = new Float32Array(n * 3);
            this.col = new Float32Array(n * 4);
            this.size = new Float32Array(n);
            this.vel = new Float32Array(n * 3);
            this.life = new Float32Array(n);
            this.maxLife = new Float32Array(n).fill(1);
            this.grow = new Float32Array(n);
            this.drag = new Float32Array(n);
            this.grav = new Float32Array(n);
            this.alpha = new Float32Array(n);
            this.s0 = new Float32Array(n);
            for (let i = 0; i < n; i++)
                this.pos[i * 3 + 1] = -9999;
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
            g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
            g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
            this.geo = g;
            const m = new THREE.ShaderMaterial({
                uniforms: { ...ND.G, uScale: { value: 600 } }, transparent: true, depthWrite: false,
                blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
                vertexShader: ND.GLSL_UNIFORMS + ND.GLSL_LIGHT + `
uniform float uScale; attribute vec4 aCol; attribute float aSize; varying vec4 vC;
void main(){ vec4 mv = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / max(-mv.z, .1);
  vec3 c = aCol.rgb;
  ${lit ? 'c *= cityLight(position.xz)*exp(-max(position.y,0.)/18.)*1.2 + mix(vec3(.08,.08,.12), vec3(.7), uDay) + headLight(position, vec3(0.,1.,0.))*.4;' : ''}
  vC = vec4(c, aCol.a); }`,
                fragmentShader: `varying vec4 vC; void main(){ vec2 d = gl_PointCoord - .5; float r = dot(d,d)*4.; float a = exp(-r*3.) * (1. - smoothstep(.8, 1., r)); ${additive ? 'gl_FragColor = vec4(vC.rgb * vC.a * a, 1.);' : 'gl_FragColor = vec4(vC.rgb, vC.a * a);'} }`
            });
            this.points = new THREE.Points(g, m);
            this.points.frustumCulled = false;
            this.points.layers.set(ND.LAYER_NOREFLECT);
        }
        emit(p) {
            const i = this.head;
            this.head = (this.head + 1) % this.n;
            this.pos[i * 3] = p.x;
            this.pos[i * 3 + 1] = p.y;
            this.pos[i * 3 + 2] = p.z;
            this.vel[i * 3] = p.vx;
            this.vel[i * 3 + 1] = p.vy;
            this.vel[i * 3 + 2] = p.vz;
            this.col[i * 4] = p.r;
            this.col[i * 4 + 1] = p.g;
            this.col[i * 4 + 2] = p.b;
            this.col[i * 4 + 3] = p.a;
            this.alpha[i] = p.a;
            this.life[i] = p.life;
            this.maxLife[i] = p.life;
            this.size[i] = p.size;
            this.s0[i] = p.size;
            this.grow[i] = p.grow || 0;
            this.drag[i] = p.drag || 0;
            this.grav[i] = p.grav || 0;
        }
        update(dt) {
            for (let i = 0; i < this.n; i++) {
                if (this.life[i] <= 0)
                    continue;
                this.life[i] -= dt;
                if (this.life[i] <= 0) {
                    this.pos[i * 3 + 1] = -9999;
                    this.size[i] = 0;
                    continue;
                }
                const k = this.life[i] / this.maxLife[i], dr = Math.exp(-this.drag[i] * dt);
                this.vel[i * 3] *= dr;
                this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr - this.grav[i] * dt;
                this.vel[i * 3 + 2] *= dr;
                this.pos[i * 3] += this.vel[i * 3] * dt;
                this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
                this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
                this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - k));
                this.col[i * 4 + 3] = this.alpha[i] * Math.min(1, k * 2.5) * Math.min(1, (1 - k) * 12 + 0.2);
            }
            this.geo.attributes.position.needsUpdate = true;
            this.geo.attributes.aCol.needsUpdate = true;
            this.geo.attributes.aSize.needsUpdate = true;
        }
        clear() { this.life.fill(0); for (let i = 0; i < this.n; i++) {
            this.pos[i * 3 + 1] = -9999;
            this.size[i] = 0;
        } }
    }
    ND.Particles = Particles;
    /** glowing ribbon left behind a point (nitro tyre trails) */
    class Trail {
        constructor(n, color) {
            this.head = 0;
            this.lastX = 1e9;
            this.lastZ = 1e9;
            this.n = n;
            this.pts = new Float32Array(n * 4);
            this.age = new Float32Array(n).fill(99);
            this.pos = new Float32Array(n * 2 * 3);
            this.al = new Float32Array(n * 2);
            const idx = [];
            for (let i = 0; i < n - 1; i++) {
                const a = i * 2;
                idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
            g.setAttribute('aA', new THREE.BufferAttribute(this.al, 1).setUsage(THREE.DynamicDrawUsage));
            g.setIndex(idx);
            this.geo = g;
            const m = new THREE.ShaderMaterial({ uniforms: { uC: { value: color } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
                vertexShader: `attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
                fragmentShader: `uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC * vA * 2.5, 1.); }` });
            this.mesh = new THREE.Mesh(g, m);
            this.mesh.frustumCulled = false;
            this.mesh.layers.set(ND.LAYER_NOREFLECT);
        }
        /** add a point while emitting; call tick every frame */
        push(x, y, z, sx, sz) {
            if (Math.hypot(x - this.lastX, z - this.lastZ) < 0.6)
                return;
            this.lastX = x;
            this.lastZ = z;
            const i = this.head;
            this.head = (this.head + 1) % this.n;
            this.pts[i * 4] = x;
            this.pts[i * 4 + 1] = y;
            this.pts[i * 4 + 2] = z;
            this.pts[i * 4 + 3] = Math.atan2(sz, sx);
            this.age[i] = 0;
        }
        cut() { this.lastX = 1e9; }
        tick(dt) {
            for (let k = 0; k < this.n; k++) {
                const i = (this.head - 1 - k + this.n * 2) % this.n;
                this.age[i] += dt;
                const x = this.pts[i * 4], y = this.pts[i * 4 + 1], z = this.pts[i * 4 + 2], a = this.pts[i * 4 + 3];
                const w = 0.16, ox = Math.cos(a) * w, oz = Math.sin(a) * w;
                this.pos.set([x - ox, y, z - oz, x + ox, y, z + oz], k * 6);
                const f = Math.max(0, 1 - this.age[i] / 1.6) * (k < this.n - 1 ? 1 : 0);
                // break the ribbon where consecutive points are far apart (a cut)
                const j = (i - 1 + this.n) % this.n;
                const far = Math.hypot(this.pts[j * 4] - x, this.pts[j * 4 + 2] - z) > 3;
                this.al[k * 2] = this.al[k * 2 + 1] = far ? 0 : f;
            }
            this.geo.attributes.position.needsUpdate = true;
            this.geo.attributes.aA.needsUpdate = true;
        }
    }
    ND.Trail = Trail;
})(ND || (ND = {}));
/* GPU rain: streaks live in a box that wraps around the camera (no CPU work per drop),
   catch the colour of nearby neon from the city lightmap, and stretch with camera speed.
   Ground splashes pop around the viewer. */
var ND;
(function (ND) {
    class Rain {
        constructor(count = 16000) {
            this.max = count;
            const g = new THREE.BufferGeometry();
            const seed = new Float32Array(count * 4 * 3), corner = new Float32Array(count * 4 * 2), idx = [];
            const r = new ND.Rng(1234);
            for (let i = 0; i < count; i++) {
                const s = [r.next(), r.next(), r.next()];
                for (let k = 0; k < 4; k++) {
                    seed.set(s, (i * 4 + k) * 3);
                    corner.set([k === 0 || k === 3 ? -1 : 1, k < 2 ? 0 : 1], (i * 4 + k) * 2);
                }
                const b = i * 4;
                idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
            }
            g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
            g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
            g.setIndex(idx);
            this.mat = new THREE.ShaderMaterial({
                uniforms: { ...ND.G, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(70, 40, 70) }, uWind: { value: new THREE.Vector2(0.18, 0.08) } },
                transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
                vertexShader: ND.GLSL_UNIFORMS + `
uniform vec3 uCam, uVel, uBox; uniform vec2 uWind;
attribute vec2 aCorner; varying float vA; varying vec3 vWP; varying float vV;
void main(){
  vec3 s = position;
  vec3 p = s * uBox;
  p.y -= uTime * (11. + s.x*4.);
  p.xz += uWind * uTime * 6.;
  vec3 wp = uCam + mod(p - uCam + uBox*.5, uBox) - uBox*.5;
  wp.y = max(wp.y, -1.);
  vec3 dir = normalize(vec3(uWind.x, -1., uWind.y) * 12. - uVel*.35);
  float len = .55 + .25*s.z + length(uVel)*.012;
  vec3 view = normalize(wp - cameraPosition);
  vec3 side = normalize(cross(dir, view)) * (.012 + .01*s.y);
  vec3 q = wp + side * aCorner.x + dir * len * aCorner.y;
  vWP = q; vV = aCorner.y;
  float d = length(wp - uCam);
  vA = smoothstep(uBox.x*.5, uBox.x*.3, d) * smoothstep(.4, 2.5, d) * step(s.z, uRain);
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
}`,
                fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_LIGHT + `
varying float vA; varying vec3 vWP; varying float vV;
void main(){
  vec3 lit = cityLight(vWP.xz) * exp(-max(vWP.y, 0.)/14.) * 1.3 + vec3(.06,.07,.1) + headLight(vWP, -normalize(vWP - uCarPos)) * .5;
  lit = mix(lit, vec3(.5,.52,.55), uDay*.7);
  float a = vA * (1. - vV) * .22;
  gl_FragColor = vec4(lit * a, 1.);
}`
            });
            this.mesh = new THREE.Mesh(g, this.mat);
            this.mesh.frustumCulled = false;
            this.mesh.layers.set(ND.LAYER_NOREFLECT);
            this.mesh.renderOrder = 5;
            // splashes: little crowns that pop on the ground around the camera
            const sn = 900, sg = new THREE.BufferGeometry(), sp = new Float32Array(sn * 4 * 3), sc = new Float32Array(sn * 4 * 2), sidx = [];
            for (let i = 0; i < sn; i++) {
                const s = [r.next(), r.next(), r.next()];
                for (let k = 0; k < 4; k++) {
                    sp.set(s, (i * 4 + k) * 3);
                    sc.set([k === 0 || k === 3 ? -1 : 1, k < 2 ? -1 : 1], (i * 4 + k) * 2);
                }
                const b = i * 4;
                sidx.push(b, b + 1, b + 2, b, b + 2, b + 3);
            }
            sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
            sg.setAttribute('aCorner', new THREE.BufferAttribute(sc, 2));
            sg.setIndex(sidx);
            this.smat = new THREE.ShaderMaterial({
                uniforms: { ...ND.G, uCam: this.mat.uniforms.uCam, uGround: { value: 0 } },
                transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
                vertexShader: ND.GLSL_UNIFORMS + ND.GLSL_NOISE + `
uniform vec3 uCam; uniform float uGround; attribute vec2 aCorner; varying vec2 vC; varying float vL; varying vec3 vWP;
void main(){
  float rate = 1.6 + position.z;
  float cyc = floor(uTime*rate + position.x*10.);
  float life = fract(uTime*rate + position.x*10.);
  vec2 off = (hash22(position.xy*91.7 + cyc) - .5) * 36.;
  vec3 wp = vec3(uCam.x + off.x, uGround + .03, uCam.z + off.y);
  vec3 view = normalize(cameraPosition - wp);
  vec3 right = normalize(cross(vec3(0.,1.,0.), view)); 
  float s = .05 + life*.16;
  vec3 q = wp + right * aCorner.x * s + vec3(0., 1., 0.) * (aCorner.y*.5 + .5) * s * 1.4;
  vC = aCorner; vL = life * step(position.y, uRain); vWP = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
}`,
                fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_LIGHT + `
varying vec2 vC; varying float vL; varying vec3 vWP;
void main(){
  float r = length(vC*vec2(1., .8)); float ring = smoothstep(.25, .0, abs(r - .7)) * step(vC.y, .6);
  float a = ring * (1. - vL) * .5 * step(.001, vL);
  vec3 c = (cityLight(vWP.xz)*1.2 + vec3(.12,.13,.16)) * a;
  gl_FragColor = vec4(c, 1.);
}`
            });
            this.splash = new THREE.Mesh(sg, this.smat);
            this.splash.frustumCulled = false;
            this.splash.layers.set(ND.LAYER_NOREFLECT);
        }
        setCount(f) { this.mesh.geometry.setDrawRange(0, Math.floor(this.max * ND.clamp(f, 0.05, 1)) * 6); }
        update(cam, vel, ground) {
            this.mat.uniforms.uCam.value.copy(cam);
            this.mat.uniforms.uVel.value.lerp(vel, 0.1);
            this.smat.uniforms.uGround.value = ground;
            const on = ND.G.uRain.value > 0.001;
            this.mesh.visible = on;
            this.splash.visible = on;
        }
    }
    ND.Rain = Rain;
})(ND || (ND = {}));
/* The player's body for third-person views: hooded long coat with a lit hem and
   collar, glowing visor, LED-strip backpack, procedural walk / run / idle animation.
   Rounded parts (tapered cylinders and spheres) so it reads as a person, not boxes. */
var ND;
(function (ND) {
    class Avatar {
        constructor() {
            this.root = new THREE.Group();
            this.legs = [];
            this.shins = [];
            this.arms = [];
            this.torso = new THREE.Group();
            this.tails = new THREE.Group();
            this.disposables = [];
            const k = (x) => { this.disposables.push(x); return x; };
            const coat = k(new THREE.MeshStandardMaterial({ color: 0x15171f, roughness: 0.42, metalness: 0.25 }));
            const lining = k(new THREE.MeshStandardMaterial({ color: 0x3a0f2a, roughness: 0.6 }));
            const pants = k(new THREE.MeshStandardMaterial({ color: 0x0d0e12, roughness: 0.75 }));
            const boot = k(new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.35, metalness: 0.4 }));
            const skin = k(new THREE.MeshStandardMaterial({ color: 0x8a5e48, roughness: 0.55 }));
            const glow = k(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.4, 3.0) }));
            const glow2 = k(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.3, 2.0) }));
            const cyl = (rt, rb, h, m, parent, x, y, z, seg = 12) => {
                const me = new THREE.Mesh(k(new THREE.CylinderGeometry(rt, rb, h, seg)), m);
                me.position.set(x, y, z);
                parent.add(me);
                return me;
            };
            const ball = (r, m, parent, x, y, z, sx = 1, sy = 1, sz = 1) => {
                const me = new THREE.Mesh(k(new THREE.SphereGeometry(r, 16, 12)), m);
                me.position.set(x, y, z);
                me.scale.set(sx, sy, sz);
                parent.add(me);
                return me;
            };
            // legs: thigh group at the hip, shin group at the knee
            for (const s of [-1, 1]) {
                const hip = new THREE.Group();
                hip.position.set(s * 0.1, 0.92, 0);
                cyl(0.075, 0.06, 0.46, pants, hip, 0, -0.23, 0);
                const knee = new THREE.Group();
                knee.position.set(0, -0.46, 0);
                hip.add(knee);
                cyl(0.058, 0.048, 0.42, pants, knee, 0, -0.21, 0);
                const b = ball(0.07, boot, knee, 0, -0.44, 0.04, 1, 0.65, 1.7);
                b.castShadow = false;
                this.root.add(hip);
                this.legs.push(hip);
                this.shins.push(knee);
            }
            this.torso.position.y = 0.92;
            this.root.add(this.torso);
            // chest + shoulders
            const chest = cyl(0.19, 0.16, 0.56, coat, this.torso, 0, 0.3, 0, 16);
            chest.scale.set(1, 1, 0.68);
            ball(0.2, coat, this.torso, 0, 0.56, 0, 1.05, 0.45, 0.68);
            // collar glow
            const collar = new THREE.Mesh(k(new THREE.TorusGeometry(0.115, 0.012, 6, 24)), glow);
            collar.rotation.x = Math.PI / 2;
            collar.position.set(0, 0.66, 0.01);
            this.torso.add(collar);
            // long coat tails: open at the front, lined in magenta, lit hem
            this.torso.add(this.tails);
            const tail = cyl(0.18, 0.27, 0.62, coat, this.tails, 0, -0.27, -0.01, 18);
            tail.scale.set(1, 1, 0.75);
            const lin = cyl(0.17, 0.26, 0.6, lining, this.tails, 0, -0.27, 0.02, 18);
            lin.scale.set(0.92, 1, 0.7);
            const hem = new THREE.Mesh(k(new THREE.TorusGeometry(0.26, 0.01, 4, 32)), glow);
            hem.rotation.x = Math.PI / 2;
            hem.scale.set(1, 0.75, 1);
            hem.position.y = -0.58;
            this.tails.add(hem);
            // head, hood and visor
            ball(0.05, skin, this.torso, 0, 0.7, 0.01, 1, 1.2, 1);
            ball(0.1, skin, this.torso, 0, 0.8, 0.02, 0.92, 1.1, 1);
            ball(0.13, coat, this.torso, 0, 0.83, -0.03, 1, 1.05, 1.05);
            const visor = new THREE.Mesh(k(new THREE.BoxGeometry(0.17, 0.028, 0.03)), glow2);
            visor.position.set(0, 0.82, 0.105);
            this.torso.add(visor);
            // backpack with LED strips
            const pack = new THREE.Mesh(k(new THREE.BoxGeometry(0.28, 0.34, 0.12)), pants);
            pack.position.set(0, 0.34, -0.17);
            this.torso.add(pack);
            for (const s of [-1, 1]) {
                const st = new THREE.Mesh(k(new THREE.BoxGeometry(0.016, 0.28, 0.016)), glow);
                st.position.set(s * 0.1, 0.34, -0.235);
                this.torso.add(st);
            }
            // arms: shoulder pivot, sleeve, glove
            for (const s of [-1, 1]) {
                const g = new THREE.Group();
                g.position.set(s * 0.22, 0.56, 0);
                cyl(0.058, 0.05, 0.32, coat, g, 0, -0.16, 0);
                cyl(0.05, 0.045, 0.3, coat, g, 0, -0.46, 0.02);
                cyl(0.052, 0.052, 0.025, glow, g, 0, -0.6, 0.02);
                ball(0.045, skin, g, 0, -0.66, 0.03, 0.9, 1.2, 1);
                this.torso.add(g);
                this.arms.push(g);
            }
        }
        animate(x, y, z, yaw, speed, phase, onGround) {
            this.root.position.set(x, y, z);
            this.root.rotation.y = yaw;
            const run = ND.clamp(speed / 7, 0, 1), sw = Math.min(1, speed / 2) * (0.55 + run * 0.35);
            const a = Math.sin(phase), b = Math.sin(phase + Math.PI / 2);
            this.legs[0].rotation.x = a * sw;
            this.legs[1].rotation.x = -a * sw;
            this.shins[0].rotation.x = Math.max(0, -b) * sw * 1.1;
            this.shins[1].rotation.x = Math.max(0, b) * sw * 1.1;
            this.arms[0].rotation.x = -a * sw * 0.8;
            this.arms[1].rotation.x = a * sw * 0.8;
            this.arms[0].rotation.z = -0.08;
            this.arms[1].rotation.z = 0.08;
            this.torso.rotation.x = run * 0.16;
            this.torso.position.y = 0.92 + Math.abs(Math.cos(phase)) * 0.035 * sw;
            // coat tails swing behind when running
            this.tails.rotation.x = -run * 0.35 - Math.abs(a) * 0.08 * sw;
            if (!onGround) {
                this.legs[0].rotation.x = 0.6;
                this.shins[0].rotation.x = 0.9;
                this.legs[1].rotation.x = -0.2;
                this.shins[1].rotation.x = 0.3;
                this.arms[0].rotation.x = -0.9;
                this.arms[1].rotation.x = -0.9;
                this.tails.rotation.x = -0.5;
            }
        }
        dispose() { this.disposables.forEach((d) => d.dispose()); }
    }
    ND.Avatar = Avatar;
})(ND || (ND = {}));
/* First-person body: velocity-based movement with acceleration / friction, sprint,
   gravity + jump, step-up onto kerbs, capsule collision, head bob, landing dip. */
var ND;
(function (ND) {
    class Walker {
        constructor() {
            this.x = 0;
            this.y = 0;
            this.z = 0;
            this.vx = 0;
            this.vy = 0;
            this.vz = 0;
            this.yaw = 0;
            this.pitch = 0;
            this.onGround = true;
            this.eye = 1.68;
            this.eyeY = 1.68;
            this.bobPhase = 0;
            this.bobAmt = 0;
            this.land = 0;
            this.lean = 0;
            this.sprintBoost = 0; // seconds of "charged" sprint from a vending-machine drink
            this.onStep = () => { };
            this.lastStepPhase = 0;
            this.p = { x: 0, z: 0 };
            this.R = 0.34;
        }
        place(x, z, yaw, col) {
            this.x = x;
            this.z = z;
            this.yaw = yaw;
            this.pitch = 0;
            this.vx = this.vz = this.vy = 0;
            this.y = col.groundAt(x, z, 999, 0);
            this.eyeY = this.y + this.eye;
            this.onGround = true;
        }
        look(dx, dy, sens, invert) {
            this.yaw -= dx * 0.0022 * sens;
            this.pitch = ND.clamp(this.pitch - dy * 0.0022 * sens * (invert ? -1 : 1), -1.45, 1.45);
        }
        get speed() { return Math.hypot(this.vx, this.vz); }
        update(dt, inp, col) {
            const f = inp.axis('KeyS', 'KeyW'), s = inp.axis('KeyD', 'KeyA');
            const sprint = inp.key('ShiftLeft') || inp.key('ShiftRight');
            const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
            // forward = (sin yaw, cos yaw); left = (cos yaw, -sin yaw)
            let wx = sy * f + cy * s, wz = cy * f - sy * s;
            const wl = Math.hypot(wx, wz);
            if (wl > 1) {
                wx /= wl;
                wz /= wl;
            }
            if (this.sprintBoost > 0)
                this.sprintBoost -= dt;
            const max = (sprint ? 7.4 : 4.3) * (this.sprintBoost > 0 ? 1.25 : 1);
            const tx = wx * max, tz = wz * max;
            const acc = this.onGround ? (wl > 0 ? 38 : 16) : 6;
            // velocity-based: accelerate toward the wish velocity
            const dvx = tx - this.vx, dvz = tz - this.vz, dl = Math.hypot(dvx, dvz), step = acc * dt;
            if (dl <= step) {
                this.vx = tx;
                this.vz = tz;
            }
            else {
                this.vx += (dvx / dl) * step;
                this.vz += (dvz / dl) * step;
            }
            if (this.onGround && inp.hit('Space')) {
                this.vy = 6.6;
                this.onGround = false;
            }
            this.vy -= 22 * dt;
            // move horizontally with collision (kerbs and low steps are walkable)
            this.p.x = this.x + this.vx * dt;
            this.p.z = this.z + this.vz * dt;
            col.resolve(this.p, this.R, this.y + 0.42, this.y + 1.8);
            const mvx = this.p.x - this.x, mvz = this.p.z - this.z;
            if (dt > 0) {
                const ax = mvx / dt, az = mvz / dt;
                if (Math.abs(ax) < Math.abs(this.vx))
                    this.vx = ax;
                if (Math.abs(az) < Math.abs(this.vz))
                    this.vz = az;
            }
            this.x = this.p.x;
            this.z = this.p.z;
            // vertical
            const g = col.groundAt(this.x, this.z, this.y + 0.45, 0);
            const wasGround = this.onGround;
            this.y += this.vy * dt;
            if (this.y <= g) {
                if (!wasGround && this.vy < -4)
                    this.land = Math.min(0.25, -this.vy * 0.025);
                this.y = g;
                this.vy = 0;
                this.onGround = true;
            }
            else if (this.y - g > 0.06 && this.vy <= 0 && wasGround && this.y - g < 0.5) {
                this.y = g;
                this.vy = 0;
                this.onGround = true;
            }
            else
                this.onGround = this.y <= g + 0.001;
            // camera: smoothed eye height (step-ups), bob, landing dip, strafe lean
            const sp = this.speed;
            if (this.onGround && sp > 0.3)
                this.bobPhase += dt * sp * 1.75;
            this.bobAmt = ND.damp(this.bobAmt, this.onGround ? ND.clamp(sp / 7, 0, 1) : 0, 8, dt);
            if (Math.floor(this.bobPhase / Math.PI) !== Math.floor(this.lastStepPhase / Math.PI) && this.onGround && sp > 0.5)
                this.onStep(sp);
            this.lastStepPhase = this.bobPhase;
            this.land = ND.damp(this.land, 0, 6, dt);
            this.lean = ND.damp(this.lean, -s * 0.022 * ND.clamp(sp / 4, 0, 1), 6, dt);
            this.eyeY = ND.damp(this.eyeY, this.y + this.eye, 16, dt);
            if (Math.abs(this.eyeY - (this.y + this.eye)) > 1)
                this.eyeY = this.y + this.eye;
        }
        /** head position with bob */
        head(out) {
            const b = this.bobAmt;
            const lat = Math.cos(this.bobPhase) * 0.035 * b, up = Math.abs(Math.sin(this.bobPhase)) * 0.05 * b;
            return out.set(this.x + Math.cos(this.yaw) * lat, this.eyeY + up - this.land, this.z - Math.sin(this.yaw) * lat);
        }
    }
    ND.Walker = Walker;
})(ND || (ND = {}));
/* Procedural geometry accumulator: walls, caps, boxes and strips are appended into
   flat arrays and turned into one BufferGeometry, so a whole city layer is one draw call. */
var ND;
(function (ND) {
    class GeoBuilder {
        constructor() {
            this.pos = [];
            this.nor = [];
            this.uv = [];
            this.extra = new Map();
            this.cur = new Map();
        }
        /** declare a per-vertex attribute, set its current value with set() */
        attr(name, size) { this.extra.set(name, { size, data: [] }); this.cur.set(name, new Array(size).fill(0)); return this; }
        set(name, ...v) { var _a; const c = this.cur.get(name); for (let i = 0; i < c.length; i++)
            c[i] = (_a = v[i]) !== null && _a !== void 0 ? _a : 0; return this; }
        vert(x, y, z, nx, ny, nz, u, v) {
            this.pos.push(x, y, z);
            this.nor.push(nx, ny, nz);
            this.uv.push(u, v);
            this.extra.forEach((e, k) => { const c = this.cur.get(k); for (let i = 0; i < e.size; i++)
                e.data.push(c[i]); });
        }
        /** triangle whose winding is corrected to face along n (flat normal) */
        tri(a, b, c, n, ua, ub, uc) {
            const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z, e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z;
            const cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x;
            if (cx * n.x + cy * n.y + cz * n.z < 0) {
                const t = b;
                b = c;
                c = t;
                const tu = ub;
                ub = uc;
                uc = tu;
            }
            this.vert(a.x, a.y, a.z, n.x, n.y, n.z, ua[0], ua[1]);
            this.vert(b.x, b.y, b.z, n.x, n.y, n.z, ub[0], ub[1]);
            this.vert(c.x, c.y, c.z, n.x, n.y, n.z, uc[0], uc[1]);
        }
        /** quad a-b-c-d (any winding) with optional per-corner normals for smooth walls */
        quad(a, b, c, d, n, uvs, ns) {
            const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z, e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z;
            const cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x;
            let P = [a, b, c, d], UV = uvs, N = ns;
            if (cx * n.x + cy * n.y + cz * n.z < 0) {
                P = [a, d, c, b];
                UV = [uvs[0], uvs[3], uvs[2], uvs[1]];
                if (ns)
                    N = [ns[0], ns[3], ns[2], ns[1]];
            }
            const idx = [0, 1, 2, 0, 2, 3];
            for (const i of idx) {
                const p = P[i], nn = N ? N[i] : n;
                this.vert(p.x, p.y, p.z, nn.x, nn.y, nn.z, UV[i][0], UV[i][1]);
            }
        }
        /** vertical prism: walls (u = running perimeter metres) + optional top/bottom caps */
        prism(poly, y0, y1, opts = {}) {
            const n = poly.length;
            let cx = 0, cz = 0;
            for (const p of poly) {
                cx += p.x;
                cz += p.z;
            }
            cx /= n;
            cz /= n;
            let u = opts.u0 || 0, area = 0;
            for (let i = 0; i < n; i++) {
                const p = poly[i], q = poly[(i + 1) % n];
                area += p.x * q.z - q.x * p.z;
            }
            const orient = area > 0 ? 1 : -1; // outward normal of edge d is orient * (dz, -dx)
            const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3();
            // per-vertex radial normals for smooth (round) towers
            const vn = poly.map((p) => new THREE.Vector3(p.x - cx, 0, p.z - cz).normalize());
            if (opts.onWall)
                opts.onWall();
            for (let i = 0; i < n; i++) {
                const p = poly[i], q = poly[(i + 1) % n], len = Math.hypot(q.x - p.x, q.z - p.z);
                if (len < 1e-4)
                    continue;
                N.set(q.z - p.z, 0, -(q.x - p.x)).normalize().multiplyScalar(orient);
                A.set(p.x, y0, p.z);
                B.set(q.x, y0, q.z);
                C.set(q.x, y1, q.z);
                D.set(p.x, y1, p.z);
                const uvs = [[u, y0], [u + len, y0], [u + len, y1], [u, y1]];
                if (opts.smooth)
                    this.quad(A, B, C, D, N, uvs, [vn[i], vn[(i + 1) % n], vn[(i + 1) % n], vn[i]]);
                else
                    this.quad(A, B, C, D, N, uvs);
                u += len;
            }
            if (opts.top !== false) {
                if (opts.onTop)
                    opts.onTop();
                this.cap(poly, y1, 1);
            }
            if (opts.bottom)
                this.cap(poly, y0, -1);
            return u;
        }
        cap(poly, y, dir) {
            const contour = poly.map((p) => new THREE.Vector2(p.x, p.z));
            const tris = THREE.ShapeUtils.triangulateShape(contour, []);
            const N = new THREE.Vector3(0, dir, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
            for (const t of tris) {
                const p = poly[t[0]], q = poly[t[1]], r = poly[t[2]];
                a.set(p.x, y, p.z);
                b.set(q.x, y, q.z);
                c.set(r.x, y, r.z);
                this.tri(a, b, c, N, [p.x, p.z], [q.x, q.z], [r.x, r.z]);
            }
        }
        /** axis-aligned box from min/max corners */
        box(x0, y0, z0, x1, y1, z1) {
            this.prism([{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }], y0, y1, { bottom: y0 > 0.01 });
        }
        /** oriented box: centre, half sizes, yaw */
        obox(cx, cy, cz, hx, hy, hz, yaw) {
            const c = Math.cos(yaw), s = Math.sin(yaw);
            const pt = (x, z) => ({ x: cx + x * c + z * s, z: cz - x * s + z * c });
            this.prism([pt(-hx, -hz), pt(hx, -hz), pt(hx, hz), pt(-hx, hz)], cy - hy, cy + hy, { bottom: true });
        }
        /** cylinder along Y */
        cyl(cx, cz, r0, r1, y0, y1, seg = 10, caps = true) {
            const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3();
            const n1 = new THREE.Vector3(), n2 = new THREE.Vector3();
            for (let i = 0; i < seg; i++) {
                const a0 = (i / seg) * ND.TAU, a1 = ((i + 1) / seg) * ND.TAU;
                const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
                A.set(cx + c0 * r0, y0, cz + s0 * r0);
                B.set(cx + c1 * r0, y0, cz + s1 * r0);
                C.set(cx + c1 * r1, y1, cz + s1 * r1);
                D.set(cx + c0 * r1, y1, cz + s0 * r1);
                N.set(Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2));
                n1.set(c0, 0, s0);
                n2.set(c1, 0, s1);
                this.quad(A, B, C, D, N, [[i, y0], [i + 1, y0], [i + 1, y1], [i, y1]], [n1, n2, n2, n1]);
            }
            if (caps && r1 > 0.001) {
                const poly = [];
                for (let i = 0; i < seg; i++) {
                    const a = (i / seg) * ND.TAU;
                    poly.push({ x: cx + Math.cos(a) * r1, z: cz + Math.sin(a) * r1 });
                }
                this.cap(poly, y1, 1);
            }
        }
        /** a flat quad facing n (signs, screens) centred at c with right vector r and up vector up (half sizes) */
        panel(c, r, up, n, uv = [0, 0, 1, 1]) {
            const A = c.clone().sub(r).sub(up), B = c.clone().add(r).sub(up), C = c.clone().add(r).add(up), D = c.clone().sub(r).add(up);
            this.quad(A, B, C, D, n, [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
        }
        get count() { return this.pos.length / 3; }
        build() {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
            g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
            g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
            this.extra.forEach((e, k) => g.setAttribute(k, new THREE.Float32BufferAttribute(e.data, e.size)));
            g.computeBoundingSphere();
            g.computeBoundingBox();
            return g;
        }
    }
    ND.GeoBuilder = GeoBuilder;
})(ND || (ND = {}));
/* Wet streets. Lane markings, crossings and stop lines are computed from the road grid
   in the shader; reflections come from a quarter-res planar mirror render, smeared
   vertically like real wet asphalt, with rain ripples and puddles. */
var ND;
(function (ND) {
    function groundMaterial(mode, L) {
        const gx = new Array(8).fill(1e5), gz = new Array(8).fill(1e5), wx = new Array(8).fill(0), wz = new Array(8).fill(0);
        L.roadsX.forEach((r, i) => { gx[i] = r.pos; wx[i] = r.width; });
        L.roadsZ.forEach((r, i) => { gz[i] = r.pos; wz[i] = r.width; });
        const m = new THREE.ShaderMaterial({
            uniforms: { ...ND.G, uMode: { value: mode }, uGX: { value: gx }, uGZ: { value: gz }, uWX: { value: wx }, uWZ: { value: wz }, uRes: { value: new THREE.Vector2(1, 1) } },
            vertexShader: `
varying vec3 vWP; varying vec3 vN; varying vec2 vUv;
void main(){ vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; vN = normalize(mat3(modelMatrix)*normal); vUv = uv; gl_Position = projectionMatrix*viewMatrix*wp; }`,
            fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_NOISE + ND.GLSL_LIGHT + `
uniform float uMode; uniform float uGX[8]; uniform float uGZ[8]; uniform float uWX[8]; uniform float uWZ[8];
uniform sampler2D uRefl; uniform mat4 uReflMat;
varying vec3 vWP; varying vec3 vN; varying vec2 vUv;
// rain ripples: returns a small normal perturbation
vec2 ripples(vec2 p, float t){
  vec2 acc = vec2(0.);
  for(int l=0; l<2; l++){
    vec2 q = p*(l==0 ? 3.1 : 4.7) + float(l)*7.3;
    vec2 c = floor(q), f = fract(q) - .5;
    vec2 o = hash22(c) - .5;
    float ph = hash21(c + 3.1);
    float tt = fract(t*(.9 + ph*.6) + ph);
    vec2 d = f - o*.6; float r = length(d);
    float ring = sin((r - tt*.45)*70.) * smoothstep(.06, .0, abs(r - tt*.45)) * (1. - tt) * (1. - tt);
    acc += d/(r+1e-3) * ring * .3;
  }
  return acc;
}
void main(){
  vec3 n = normalize(vN);
  vec2 p = vWP.xz;
  vec3 V = normalize(cameraPosition - vWP);
  float dist = length(cameraPosition - vWP);
  // nearest road lines
  float dx = 1e5, wxx = 0., dz = 1e5, wzz = 0.;
  for (int i=0;i<8;i++){ float d = p.x - uGX[i]; if (abs(d) < abs(dx)) { dx = d; wxx = uWX[i]; } }
  for (int i=0;i<8;i++){ float d = p.y - uGZ[i]; if (abs(d) < abs(dz)) { dz = d; wzz = uWZ[i]; } }
  bool onX = abs(dx) < wxx*.5, onZ = abs(dz) < wzz*.5;
  vec3 deckLamp = vec3(0.);
  float rough = .55, mark = 0.; vec3 alb = vec3(.035,.036,.042); vec3 markC = vec3(.85);
  float noiseA = fbm(p*.35);
  float puddle = smoothstep(.56, .64, fbm(p*.045 + 3.)) * uWet;
  if (uMode < .5) {
    alb *= .7 + .6*noiseA;
    alb = mix(alb, vec3(.05,.05,.055), smoothstep(.6,.7, vnoise(p*.08))*.6); // patched asphalt
    float lat = 0., along = 0., edge = 1e5, w = 0.;
    if (onX && !onZ) { lat = dx; w = wxx; edge = abs(dz) - wzz*.5; along = p.y; }
    else if (onZ && !onX) { lat = dz; w = wzz; edge = abs(dx) - wxx*.5; along = p.x; }
    if ((onX && !onZ) || (onZ && !onX)) {
      float a = abs(lat); bool blvd = w > 25.;
      float aa = fwidth(a)*1.2 + .01;
      if (edge > .6 && edge < 4.8) {
        // zebra crossing
        mark = step(.5, fract(lat/1.3)) * step(a, w*.5 - .6) * step(.9, edge);
      } else if (edge > 5.2 && edge < 5.75) {
        mark = step(blvd ? 8.2 : 1., a) * step(a, w*.5 - .6);
      } else if (edge >= 5.75) {
        float dash = step(.45, fract(along/9.));
        if (!blvd) {
          mark += smoothstep(aa, 0., abs(a - .75) - .07) + smoothstep(aa, 0., abs(a - 1.05) - .07); markC = vec3(1.,.72,.2);
          float lane = smoothstep(aa, 0., abs(a - 4.5) - .08) * dash;
          float edgeL = smoothstep(aa, 0., abs(a - 8.1) - .09);
          if (lane + edgeL > mark) { markC = vec3(.85); }
          mark = max(mark, max(lane, edgeL));
        } else {
          float yl = smoothstep(aa, 0., abs(a - 8.1) - .1);
          float lane = smoothstep(aa, 0., abs(a - 11.5) - .08) * dash;
          float edgeL = smoothstep(aa, 0., abs(a - 15.1) - .09);
          if (a < 8.) { alb *= 1.25; mark = .25*step(.5, fract((lat + along)*.18)); markC = vec3(1.,.72,.2); } // hatched median
          else { mark = max(yl, max(lane, edgeL)); markC = yl > .5 ? vec3(1.,.72,.2) : vec3(.85); }
        }
      }
    }
    mark *= .82 + .18*vnoise(p*3.);
    alb = mix(alb, markC*.55, mark);
    rough = mix(.5, .3, mark);
  } else if (uMode < 1.5 || uMode > 2.5) {
    // paving
    float ts = uMode > 2.5 ? 2.4 : 1.2;
    vec2 tq = p / ts; vec2 tf = fract(tq + vec2(step(1., mod(floor(tq.y), 2.))*.5, 0.)); vec2 tc = floor(tq);
    float joint = smoothstep(.0, .05, tf.x)*smoothstep(.0,.05,1.-tf.x)*smoothstep(.0,.05,tf.y)*smoothstep(.0,.05,1.-tf.y);
    alb = vec3(.07,.068,.075) * (.75 + .5*hash21(tc)) * mix(.45, 1., joint);
    if (n.y < .5) alb = vec3(.09,.09,.1); // kerb faces
    rough = .65; puddle *= .55;
    if (uMode > 2.5) {
      // plaza: inlaid light lines
      vec2 g = abs(fract(p/12.) - .5);
      float ln = smoothstep(.012, .0, min(g.x, g.y) - .004);
      alb += vec3(.05,.7,1.) * ln * 2.2 * uNeon * (.6 + .4*sin(uTime*1.5 + (p.x+p.y)*.05));
    }
  } else {
    // elevated deck: concrete with lane dashes
    alb = vec3(.05,.05,.055)*(.8+.4*noiseA);
    float a = abs(vUv.x);
    float dash = step(.5, fract(vUv.y/10.));
    mark = smoothstep(.12, .05, abs(a - 3.5)) * dash + smoothstep(.12,.05, abs(a - .12)) + smoothstep(.12,.05, abs(a - 6.6));
    alb = mix(alb, vec3(.8,.75,.6)*.5, clamp(mark,0.,1.));
    rough = .5;
    float lp = mod(vUv.y, 42.) - 21.;
    deckLamp = vec3(1.,.6,.28) * exp(-lp*lp/40.) * exp(-pow(abs(vUv.x) - 5.5, 2.)/30.) * 1.2;
  }
  // rain ripples near the camera
  vec2 rp = vec2(0.);
  if (uRain > .01 && dist < 30.) rp = ripples(p, uTime) * uRain * (1. - dist/30.);
  vec3 nn = normalize(n + vec3(rp.x, 0., rp.y)*.35*(.3 + puddle));
  float ndv = max(dot(nn, V), 0.);
  // lighting
  vec3 amb = mix(vec3(.04,.04,.07), vec3(.6,.62,.68), uDay);
  vec3 sun = mix(vec3(.12,.14,.24)*max(uMoonDir.y,0.), vec3(1.5,1.4,1.2)*max(uSunDir.y,0.), uDay);
  vec3 cl = (uMode > 1.5 && uMode < 2.5 && vWP.y > .5 ? cityLight(p)*.25 + deckLamp : cityLight(p)) * (1. - uDay*.7);
  vec3 col = alb * (amb + sun + cl*1.6 + headLight(vWP, n) + underGlow(vWP));
  // reflections
  float wet = uWet;
  float r2 = mix(rough, .04, puddle);
  vec4 pr = uReflMat * vec4(vWP, 1.);
  vec2 ruv = pr.xy / pr.w + rp*.012 + (vec2(vnoise(p*2.), vnoise(p*2.+7.)) - .5) * .012 * r2;
  vec3 refl = vec3(0.); float wsum = 0.;
  for (int k=-3; k<=3; k++){
    float o = float(k);
    float wk = exp(-o*o*.18);
    refl += texture2D(uRefl, ruv + vec2(o*.0012*r2, o*.016*r2*r2 + abs(o)*.004*r2)).rgb * wk; wsum += wk;
  }
  refl /= wsum;
  if (uReflOn < .5 || (uMode > 1.5 && uMode < 2.5)) refl = mix(uHorizon, uSkyTop, .5)*.6 + cl*.15;
  float F = .02 + .98*pow(1. - ndv, 5.);
  float rk = wet * mix(.12 + .5*F, .8, puddle) * mix(1., .6, uDay);
  if (uMode > .5 && uMode < 1.5) rk *= .55;
  col = mix(col, col*.35, puddle*wet*.6) + refl * rk;
  // specular sparkle of street light on ripples
  col += cl * pow(max(dot(reflect(-V, nn), vec3(0.,1.,0.)), 0.), 40.) * .15 * wet;
  col = applyFog(col, vWP, cameraPosition);
  gl_FragColor = vec4(col, 1.);
}`
        });
        m.extensions.derivatives = true;
        return m;
    }
    ND.groundMaterial = groundMaterial;
})(ND || (ND = {}));
/* City materials. Facades draw their windows procedurally (no per-window geometry):
   window grid, random occupancy, slow blinking, TV flicker, storefronts, neon bands,
   glass reflections and distance anti-aliasing all happen in the fragment shader. */
var ND;
(function (ND) {
    const HSV = `
vec3 hsv(float h, float s, float v){ vec3 k = clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); return v*mix(vec3(1.),k,s); }
vec3 neonPal(float h){ // cyan, magenta, purple, orange, pink, cool white
  float i = floor(mod(h*6., 6.));
  if(i<.5) return vec3(.05,.85,1.); if(i<1.5) return vec3(1.,.08,.72); if(i<2.5) return vec3(.55,.18,1.);
  if(i<3.5) return vec3(1.,.42,.06); if(i<4.5) return vec3(1.,.22,.42); return vec3(.75,.9,1.); }
`;
    ND.GLSL_PAL = HSV;
    function facadeMaterial() {
        const m = new THREE.ShaderMaterial({
            uniforms: { ...ND.G },
            vertexShader: `
attribute vec4 aI; attribute vec4 aI2;
varying vec3 vWP; varying vec3 vN; varying vec2 vUv; varying vec4 vI; varying vec4 vI2;
void main(){ vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; vN = normalize(mat3(modelMatrix)*normal); vUv = uv; vI = aI; vI2 = aI2;
  gl_Position = projectionMatrix*viewMatrix*wp; }`,
            fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_NOISE + ND.GLSL_LIGHT + HSV + `
varying vec3 vWP; varying vec3 vN; varying vec2 vUv; varying vec4 vI; varying vec4 vI2;
// fake 3D rooms behind each window (interior mapping): ray-box against a room box
vec3 room(vec2 f, vec3 d, vec3 tint, float h, float aspect){
  vec3 p = vec3(f, 0.);
  float D = .7 + h*.7;
  d.x /= aspect;
  vec3 s = step(0., d);
  float tx = (s.x - p.x) / d.x, ty = (s.y - p.y) / d.y, tz = D / max(d.z, 1e-3);
  float t = min(min(tx, ty), tz);
  vec3 q = p + d*t;
  vec3 c;
  float dep = q.z / D;
  if (t == tz) {                       // back wall, with a desk / sofa silhouette and a picture
    c = tint * (.7 + .25*q.y);
    float furn = step(q.y, .26 + .12*step(.5, h)) * step(.15 + .3*h, q.x) * step(q.x, .65 + .3*h);
    c *= 1. - .75*furn;
    float art = step(.55, q.y) * step(q.y, .78) * step(.6 - .4*h, q.x) * step(q.x, .82 - .4*h) * step(.4, fract(h*13.));
    c = mix(c, tint.zxy*.8, art*.6);
  } else if (t == ty) {
    c = s.y > .5 ? tint * (1.05 - .45*dep) : tint * .18 * (1. - .5*dep);   // lit ceiling / dark floor
  } else c = tint * (.42 - .18*dep);  // side walls
  return c;
}
// what a glass facade mirrors: sky above a jagged skyline with its own lit windows, wet street below
vec3 reflEnv(vec3 R, float seed, vec3 cl){
  vec3 sky = mix(uHorizon*1.2, uSkyTop*2., smoothstep(-.05, .55, R.y));
  float az = atan(R.x, R.z);
  float sk = .03 + .2*vnoise(vec2(az*4. + seed, 1.)) + .14*step(.62, vnoise(vec2(az*15. + seed*.3, 3.)));
  vec3 c = sky;
  if (R.y < sk) {
    vec2 wc = floor(vec2(az*110., R.y*80.));
    float lit = step(.8, hash21(wc + seed)) * step(.25, fract(R.y*80.)) * step(.3, fract(az*110.));
    c = vec3(.01,.012,.018) + uHorizon*.12*(1. - R.y/max(sk, .01)) + mix(vec3(1.,.72,.45), vec3(.55,.8,1.), hash21(wc + 3.)) * lit * .45 * (1. - uDay*.8);
    c = mix(c, sky*.8, uDay*.5);
  }
  if (R.y < 0.) c = mix(c, cl*.5 + vec3(.008,.009,.014), smoothstep(0., -.2, R.y));
  return c;
}
vec3 winTint(float h){
  if(h<.42) return vec3(1.,.66,.34);      // warm tungsten
  if(h<.70) return vec3(.82,.9,1.);       // cool office
  if(h<.80) return vec3(1.,.82,.55);
  if(h<.88) return vec3(.3,.85,1.);       // cyan screens
  if(h<.94) return vec3(1.,.3,.75);       // magenta mood light
  return vec3(.6,.4,1.);
}
void main(){
  vec3 n = normalize(vN);
  float seed = floor(vI.x + .5), style = floor(vI.y + .5), fh = vI.z, ww = vI.w;
  float hue = vI2.x, litR = vI2.y, band = vI2.z, flag = vI2.w;
  vec3 V = normalize(cameraPosition - vWP);
  float night = 1. - uDay;
  // ---- wall albedo by style
  vec3 wall = style < .5 ? vec3(.045,.055,.075) : style < 1.5 ? vec3(.11,.11,.125) : style < 2.5 ? vec3(.13,.105,.1) : style < 3.5 ? vec3(.1,.092,.085) : style < 4.5 ? vec3(.05,.052,.068) : vec3(.12,.1,.105);
  wall *= .75 + .5*hash11(seed*7.31);
  // per-building cladding colour so blocks do not all read the same
  float pk = hash11(seed*3.71);
  vec3 clad = pk < .2 ? vec3(1.25,1.05,.85) : pk < .35 ? vec3(1.3,.82,.65) : pk < .5 ? vec3(.8,.95,1.05) : pk < .62 ? vec3(1.45,1.42,1.38) : pk < .7 ? vec3(.75,1.,.95) : vec3(1.);
  wall *= style < .5 ? mix(vec3(1.), clad, .4) : clad;
  float grime = vnoise(vec2(vUv.x*.6 + seed*13., vWP.y*.05)); wall *= .7 + .45*grime;
  // ---- lighting: moon/sun + sky ambient + neon city glow from the street + car headlights
  vec3 amb = mix(vec3(.05,.05,.09), vec3(.55,.58,.66), uDay);
  vec3 sunC = mix(vec3(.18,.2,.34)*max(dot(n,uMoonDir),0.), vec3(1.6,1.45,1.2)*max(dot(n,uSunDir),0.), uDay);
  vec3 cl = cityLight(vWP.xz + n.xz*3.) * exp(-max(vWP.y-1.,0.)/15.) * (1. - uDay*.75);
  vec3 lightIn = amb + sunC + cl*1.4 + headLight(vWP, n) + underGlow(vWP);
  vec3 col = wall * lightIn;
  float fr = pow(1. - max(dot(n, V), 0.), 5.);
  vec3 R = reflect(-V, n);
  vec3 skyR = reflEnv(R, seed, cl) + cl*.2;
  if (flag > 1.5) {
    // roof: tar + gravel, faint city glow from above
    float g = vnoise(vWP.xz*.8)*.5 + .5;
    col = vec3(.05,.05,.06) * g * (amb*1.4 + sunC) + uHorizon*.04*night;
  } else if (flag > .5) {
    // trim: dark anodised metal with a sheen
    col = vec3(.035,.04,.05) * lightIn * 1.2 + skyR * (.08 + .6*fr) + cl*.05;
  } else {
    vec2 g = vec2(vUv.x / ww, vWP.y / fh);
    vec2 cell = floor(g), f = fract(g);
    vec2 aa = fwidth(g) * 1.3 + 1e-4;
    vec2 mar = style < .5 ? vec2(.04,.06) : style < 1.5 ? vec2(.16,.22) : style < 2.5 ? vec2(.2,.28) : style < 3.5 ? vec2(.08,.5) : style < 4.5 ? vec2(.1,.18) : vec2(.18,.26);
    float wm = smoothstep(mar.x-aa.x, mar.x+aa.x, f.x) * smoothstep(mar.x-aa.x, mar.x+aa.x, 1.-f.x)
             * smoothstep(mar.y-aa.y, mar.y+aa.y, f.y) * smoothstep(mar.y*.45-aa.y, mar.y*.45+aa.y, 1.-f.y);
    float h = hash31(vec3(cell, seed));
    float hf = hash21(vec2(cell.y, seed*3.1));
    // offices light whole floors; homes light single windows
    float occ = style < 1.5 || style > 3.5 && style < 4.5 ? mix(h, hf, .65) : h;
    float on = step(1. - litR, occ);
    float bs = hash31(vec3(cell + 3.7, seed));
    if (bs > .96) on = step(.45, fract(uTime*(.03 + bs*.05) + h*7.));
    on *= mix(1., .12, uDay);
    vec3 tint = winTint(hash31(vec3(cell*1.7, seed+2.)));
    float inten = .4 + .7*hash31(vec3(cell, seed+9.));
    if (bs < .03) inten *= .6 + .4*sin(uTime*(9. + bs*200.) + h*40.)*sin(uTime*3.1 + h*10.); // TV flicker
    float curtain = step(.72, hash31(vec3(cell, seed+5.)));
    vec3 Tg = normalize(vec3(n.z, 0., -n.x));
    vec3 vd = -V; vec3 dT = vec3(dot(vd, Tg), dot(vd, vec3(0.,1.,0.)), dot(vd, -n));
    vec2 wf = clamp(vec2((f.x - mar.x)/(1. - 2.*mar.x), (f.y - mar.y)/(1. - 1.45*mar.y)), 0., 1.);
    vec3 interior = room(wf, dT, tint, hash31(vec3(cell, seed+11.)), ww*(1.-2.*mar.x) / (fh*(1.-1.45*mar.y))) * inten;
    interior *= mix(1., .35 + .3*smoothstep(.35, .8, wf.y), curtain);
    vec3 glass = mix(vec3(.008,.01,.016), skyR, .18 + .8*fr);
    vec3 win = mix(glass, interior * 1.2, on);
    // far away: fade the grid to its average to avoid shimmering
    float lod = smoothstep(.28, .8, max(aa.x, aa.y));
    float cover = (1. - 2.*mar.x) * (1. - 1.45*mar.y);
    vec3 avg = mix(glass, vec3(1.,.8,.55)*.75, litR * mix(1., .12, uDay));
    win = mix(win, avg, lod); wm = mix(wm, cover, lod);
    col = mix(col, win, wm);
    // floor slabs / panel joints
    col *= 1. - .3*(1.-lod)*smoothstep(.985, 1., f.y);
    // glass curtain walls carry the sky across the mullions too
    if (style < .5) col += skyR * fr * .35;
    // neon floor bands
    if (band > .5) {
      float fb = mod(cell.y, band);
      float bm = step(fb, .5) * smoothstep(.0, .02+aa.y, f.y) * (1. - smoothstep(.07, .09+aa.y, f.y));
      float chase = .65 + .35*sin(vUv.x*.25 - uTime*2. + seed);
      col += neonPal(hue) * bm * chase * 3.2 * uNeon * mix(1., .35, uDay);
    }
    // street-level storefronts
    if ((style > 4.5 || (style > 1.5 && style < 2.5 && hash11(seed) > .4) || (style > .5 && style < 1.5 && hash11(seed+1.) > .6)) && vWP.y < 4.6 && vWP.y > .05) {
      float sw = 6.5, sc = floor(vUv.x / sw), sx = fract(vUv.x / sw);
      float sh = hash21(vec2(sc, seed));
      vec3 shopC = sh < .5 ? neonPal(hash11(sc+seed)) : vec3(1.,.82,.6);
      float frame = smoothstep(.04, .06, sx) * smoothstep(.04, .06, 1.-sx) * step(.25, vWP.y) * step(vWP.y, 3.7);
      float shutter = step(.78, sh);
      vec3 inside = shopC * (1.4 + .6*vnoise(vec2(vUv.x*2., vWP.y*3.))) * (.6 + .4*smoothstep(.2, 3.6, vWP.y));
      vec3 sf = shutter > .5 ? vec3(.06,.06,.07)*(.7+.3*step(.5,fract(vWP.y*6.)))*lightIn : mix(glass, inside*mix(1.,.25,uDay), .9);
      col = mix(col*.6, sf, frame);
      // the sign band above each shop
      float sb = step(3.75, vWP.y) * step(vWP.y, 4.45) * smoothstep(.06,.1,sx) * smoothstep(.06,.1,1.-sx);
      col += shopC * sb * (.6 + .4*step(.3, fract(sx*3. + uTime*.2*sh))) * 2.2 * uNeon * mix(1., .3, uDay);
    }
  }
  col = applyFog(col, vWP, cameraPosition);
  gl_FragColor = vec4(col, 1.);
}`
        });
        m.extensions.derivatives = true;
        return m;
    }
    ND.facadeMaterial = facadeMaterial;
    /** emissive neon tubes / strips with chase + flicker per strip */
    function neonMaterial() {
        return new THREE.ShaderMaterial({
            uniforms: { ...ND.G },
            vertexShader: `
attribute vec3 aCol; attribute vec2 aP;
varying vec3 vC; varying vec2 vP; varying vec3 vWP; varying vec2 vUv;
void main(){ vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; vC = aCol; vP = aP; vUv = uv; gl_Position = projectionMatrix*viewMatrix*wp; }`,
            fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_NOISE + ND.GLSL_LIGHT + `
varying vec3 vC; varying vec2 vP; varying vec3 vWP; varying vec2 vUv;
void main(){
  float ph = vP.x, mode = vP.y, k = 1.;
  if (mode > .5 && mode < 1.5) k = .55 + .45*sin(vWP.y*.35 - uTime*3. + ph*10.);           // chase up the tower
  else if (mode > 1.5 && mode < 2.5) k = step(.08, fract(uTime*.37 + ph)) * (step(.03, hash11(floor(uTime*14.) + ph*100.)) * .7 + .3); // faulty tube
  else if (mode > 2.5) k = .5 + .5*sin(uTime*1.3 + ph*6.28);                                 // breathing
  vec3 c = vC * k * 3.4 * uNeon * mix(1., .4, uDay);
  gl_FragColor = vec4(applyFog(c, vWP, cameraPosition), 1.);
}`
        });
    }
    ND.neonMaterial = neonMaterial;
    /** blinking aircraft-warning lights and other point lamps (instanced) */
    function blinkMaterial() {
        return new THREE.ShaderMaterial({
            uniforms: { ...ND.G },
            vertexShader: `
attribute vec3 aCol; attribute float aPh;
varying vec3 vC; varying float vPh; varying vec3 vWP;
void main(){ vec4 wp = modelMatrix * instanceMatrix * vec4(position,1.); vWP = wp.xyz; vC = aCol; vPh = aPh; gl_Position = projectionMatrix*viewMatrix*wp; }`,
            fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_LIGHT + `
varying vec3 vC; varying float vPh; varying vec3 vWP;
void main(){
  float b = vPh < 0. ? 1. : smoothstep(.0, .05, fract(uTime*.6 + vPh)) * (1. - smoothstep(.12, .3, fract(uTime*.6 + vPh)));
  gl_FragColor = vec4(applyFog(vC * (.15 + b*5.), vWP, cameraPosition), 1.);
}`
        });
    }
    ND.blinkMaterial = blinkMaterial;
})(ND || (ND = {}));
/* Renderer, HDR post chain (bloom + cinematic grade + windshield rain + speed blur)
   and the planar street reflection. Layer 0 = reflected world, layer 1 = not reflected
   (streets themselves, rain, particles, HUD-ish effects). */
var ND;
(function (ND) {
    ND.LAYER_NOREFLECT = 1;
    class Renderer {
        constructor(canvas) {
            this.canvas = canvas;
            this.mirror = new THREE.PerspectiveCamera();
            this.reflScale = 0.35;
            this.quality = 'high';
            this.reflections = true;
            this.w = 1;
            this.h = 1;
            this.pr = 1;
            this.tmp = { n: new THREE.Vector3(0, 1, 0), view: new THREE.Vector3(), target: new THREE.Vector3(), look: new THREE.Vector3(), rot: new THREE.Matrix4(), plane: new THREE.Plane(), clip: new THREE.Vector4(), q: new THREE.Vector4(), bias: new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1) };
            this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
            this.gl.outputEncoding = THREE.LinearEncoding;
            this.gl.toneMapping = THREE.NoToneMapping;
            this.gl.setClearColor(0x000000, 1);
            const caps = this.gl.capabilities;
            const type = caps.isWebGL2 || this.gl.extensions.has('OES_texture_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
            const rtp = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type };
            const rt = caps.isWebGL2 ? new THREE.WebGLMultisampleRenderTarget(4, 4, rtp) : new THREE.WebGLRenderTarget(4, 4, rtp);
            if (rt.samples !== undefined)
                rt.samples = 4;
            this.composer = new THREE.EffectComposer(this.gl, rt);
            this.reflRT = new THREE.WebGLRenderTarget(4, 4, { ...rtp });
            this.reflRT.texture.generateMipmaps = false;
            this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 0.88);
            this.final = new THREE.ShaderPass(finalShader());
            ND.G.uRefl.value = this.reflRT.texture;
        }
        attach(scene, cam) {
            this.composer.passes.length = 0;
            this.composer.addPass(new THREE.RenderPass(scene, cam));
            this.composer.addPass(this.bloom);
            this.composer.addPass(this.final);
        }
        setQuality(q) {
            this.quality = q;
            this.reflScale = q === 'low' ? 0.22 : q === 'medium' ? 0.3 : 0.4;
            this.pr = q === 'low' ? 0.7 : q === 'medium' ? Math.min(window.devicePixelRatio, 1) : Math.min(window.devicePixelRatio, 1.5);
            const rt = this.composer.renderTarget1;
            if (rt.samples !== undefined) {
                rt.samples = q === 'high' ? 4 : 0;
                this.composer.renderTarget2.samples = rt.samples;
            }
            this.resize(this.w, this.h);
        }
        resize(w, h) {
            this.w = w;
            this.h = h;
            this.gl.setPixelRatio(this.pr);
            this.gl.setSize(w, h, false);
            this.composer.setPixelRatio(this.pr);
            this.composer.setSize(w, h);
            this.bloom.setSize(Math.round(w * this.pr * 0.5), Math.round(h * this.pr * 0.5));
            this.reflRT.setSize(Math.max(64, Math.round(w * this.pr * this.reflScale)), Math.max(64, Math.round(h * this.pr * this.reflScale)));
            this.final.uniforms.uRes.value.set(w * this.pr, h * this.pr);
        }
        /** mirror the camera in the y = 0 plane with an oblique near plane (no under-street geometry) */
        renderReflection(scene, cam) {
            const t = this.tmp, m = this.mirror;
            const camPos = ND.V1.setFromMatrixPosition(cam.matrixWorld);
            if (camPos.y <= 0.02)
                return;
            t.rot.extractRotation(cam.matrixWorld);
            t.look.set(0, 0, -1).applyMatrix4(t.rot).add(camPos);
            t.view.set(camPos.x, -camPos.y, camPos.z);
            t.target.set(t.look.x, -t.look.y, t.look.z);
            m.position.copy(t.view);
            m.up.set(0, 1, 0).applyMatrix4(t.rot).reflect(t.n);
            m.lookAt(t.target);
            m.far = cam.far;
            m.near = cam.near;
            m.fov = cam.fov;
            m.aspect = cam.aspect;
            m.updateMatrixWorld();
            m.projectionMatrix.copy(cam.projectionMatrix);
            // oblique clip plane
            t.plane.setFromNormalAndCoplanarPoint(t.n, ND.V2.set(0, 0, 0));
            t.plane.applyMatrix4(m.matrixWorldInverse);
            t.clip.set(t.plane.normal.x, t.plane.normal.y, t.plane.normal.z, t.plane.constant);
            const p = m.projectionMatrix.elements;
            t.q.x = (Math.sign(t.clip.x) + p[8]) / p[0];
            t.q.y = (Math.sign(t.clip.y) + p[9]) / p[5];
            t.q.z = -1;
            t.q.w = (1 + p[10]) / p[14];
            t.clip.multiplyScalar(2 / t.clip.dot(t.q));
            p[2] = t.clip.x;
            p[6] = t.clip.y;
            p[10] = t.clip.z + 1 - 0.003;
            p[14] = t.clip.w;
            m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
            ND.G.uReflMat.value.copy(t.bias).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
            m.layers.set(0);
            const fog = scene.fog;
            // nothing may sample the reflection while it is being drawn (feedback loop)
            ND.G.uRefl.value = null;
            this.gl.setRenderTarget(this.reflRT);
            this.gl.clear();
            this.gl.render(scene, m);
            this.gl.setRenderTarget(null);
            ND.G.uRefl.value = this.reflRT.texture;
            scene.fog = fog;
        }
        render(scene, cam) {
            cam.layers.enable(ND.LAYER_NOREFLECT);
            ND.G.uReflOn.value = this.reflections ? 1 : 0;
            if (this.reflections)
                this.renderReflection(scene, cam);
            this.composer.render();
        }
    }
    ND.Renderer = Renderer;
    function finalShader() {
        return {
            uniforms: {
                tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
                uExposure: { value: 1.0 }, uSpeed: { value: 0 }, uDrops: { value: 0 }, uWiper: { value: -9 }, uCA: { value: 0.0015 }, uFlash: { value: 0 }, uDay: ND.G.uDay
            },
            vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
            fragmentShader: ND.GLSL_NOISE + ND.GLSL_TONEMAP + `
uniform sampler2D tDiffuse; uniform float uTime, uExposure, uSpeed, uDrops, uWiper, uCA, uFlash, uDay; uniform vec2 uRes;
varying vec2 vUv;
// windshield rain: static beads + running drops with trails, cleared by the wiper
vec2 drops(vec2 uv, float t, out float hl){
  vec2 off = vec2(0.); hl = 0.;
  vec2 asp = vec2(uRes.x/uRes.y, 1.);
  // static beads
  for (int l=0; l<2; l++){
    float sc = l==0 ? 22. : 38.;
    vec2 q = uv*asp*sc; vec2 id = floor(q); vec2 f = fract(q) - .5;
    float h = hash21(id + float(l)*13.);
    float life = fract(t*.08 + h);
    vec2 c = (hash22(id) - .5)*.6; float r = (.12 + .2*h) * smoothstep(0., .1, life);
    vec2 d = f - c; float m = smoothstep(r, r*.6, length(d)) * step(.45, h);
    off += d * m * 1.4 / sc; hl += m * smoothstep(.0, -.3, d.y)*.4;
  }
  // running drops
  vec2 q = uv*asp*vec2(9., 2.); float col = floor(q.x); float h = hash11(col*3.17);
  float y = fract(-t*(.15 + h*.35) + h*7.);
  vec2 f = vec2(fract(q.x) - .5 + sin(q.y*6. + h*20.)*.08, fract(q.y) - y);
  float m = smoothstep(.1, .04, length(f*vec2(1., 2.2))) * step(.35, h);
  float trail = smoothstep(.06, .02, abs(f.x)) * smoothstep(0., .5, f.y) * smoothstep(.8, .2, f.y) * step(.35, h) * step(.5, fract(f.y*16.));
  off += f * m * .05 + vec2(f.x, 0.) * trail * .01; hl += m * .5;
  return off;
}
void main(){
  vec2 uv = vUv;
  // windshield drops (cockpit view)
  float hl = 0.;
  if (uDrops > .01) {
    vec2 o = drops(uv, uTime, hl);
    // wiper: angle sweep from bottom centre clears what it passes
    float wipe = 1.;
    if (uWiper > -4.) { vec2 pv = uv - vec2(.5, -.15); float a = atan(pv.x, pv.y); wipe = smoothstep(.0, .5, abs(a - uWiper)*1.4) ; }
    o *= uDrops * wipe; hl *= uDrops * wipe;
    uv += o;
  }
  // speed blur toward the centre
  vec3 col;
  if (uSpeed > .01) {
    vec2 dir = uv - .5; vec3 acc = vec3(0.);
    for (int i=0;i<8;i++){ float k = float(i)/7.; acc += texture2D(tDiffuse, uv - dir*k*.06*uSpeed).rgb; }
    col = acc/8.;
  } else col = texture2D(tDiffuse, uv).rgb;
  // chromatic aberration at the edges
  vec2 dc = (uv - .5); float e = dot(dc, dc);
  float ca = uCA * (1. + uSpeed*4.) * e * 4.;
  col.r = mix(col.r, texture2D(tDiffuse, uv + dc*ca).r, .8);
  col.b = mix(col.b, texture2D(tDiffuse, uv - dc*ca).b, .8);
  col += hl * vec3(.25,.27,.35);
  col += uFlash * vec3(.7,.75,1.);
  // grade: exposure, filmic curve, a cool-magenta night split tone
  col *= uExposure;
  col = aces(col);
  float lum = dot(col, vec3(.299,.587,.114));
  col = mix(col, col * mix(vec3(.92,.96,1.12), vec3(1.02,1.,.98), uDay), 1.);
  col += vec3(.012,.004,.02) * (1. - lum) * (1. - uDay);
  col = pow(col, vec3(1./2.2));
  // vignette + grain
  col *= 1. - .38*smoothstep(.25, .95, length(dc*vec2(1.1, 1.3)));
  col += (hash21(vUv*uRes + fract(uTime)*100.) - .5) * .025;
  gl_FragColor = vec4(col, 1.);
}`
        };
    }
})(ND || (ND = {}));
/* Shared GLSL: one uniform block (by reference) for every custom material, so a
   dashboard slider or the day/night blend updates the whole city at once. */
var ND;
(function (ND) {
    ND.G = {
        uTime: { value: 0 }, uDay: { value: 0 }, uNeon: { value: 1 }, uFog: { value: 0.0042 }, uWet: { value: 1 }, uRain: { value: 1 },
        uFogCol: { value: new THREE.Color(0.035, 0.04, 0.07) }, uHorizon: { value: new THREE.Color(0.2, 0.1, 0.15) }, uSkyTop: { value: new THREE.Color(0.012, 0.014, 0.04) },
        uLightMap: { value: null }, uLMRect: { value: new THREE.Vector4(-500, -500, 1000, 1000) },
        uMoonDir: { value: new THREE.Vector3(-0.4, 0.55, -0.73).normalize() }, uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.3).normalize() },
        uCarPos: { value: new THREE.Vector3(0, -100, 0) }, uCarFwd: { value: new THREE.Vector3(0, 0, 1) }, uHeadOn: { value: 1 },
        uGlowCol: { value: new THREE.Color(0, 1, 1) }, uGlow: { value: 1 },
        uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflOn: { value: 1 }
    };
    ND.GLSL_UNIFORMS = `
uniform float uTime, uDay, uNeon, uFog, uWet, uRain, uHeadOn, uGlow, uReflOn;
uniform vec3 uFogCol, uHorizon, uSkyTop, uMoonDir, uSunDir, uCarPos, uCarFwd, uGlowCol;
uniform sampler2D uLightMap; uniform vec4 uLMRect;
`;
    ND.GLSL_NOISE = `
float hash11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float hash31(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3 += dot(p3, p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),u.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p*=2.03; a*=.5; } return s; }
`;
    /** city lightmap: neon / lamps / storefronts splatted top-down at generation time */
    ND.GLSL_LIGHT = `
vec3 cityLight(vec2 xz){ vec2 uv = (xz - uLMRect.xy)/uLMRect.zw; return texture2D(uLightMap, uv).rgb * 2.2; }
vec3 headLight(vec3 p, vec3 n){
  vec3 d = p - (uCarPos + uCarFwd*1.9 + vec3(0.,.55,0.)); float L = length(d); d /= L;
  float cone = smoothstep(.80, .95, dot(d, uCarFwd));
  float fall = 1. / (1. + L*L*.012);
  return vec3(1.,.95,.86) * cone * fall * uHeadOn * 3.2 * max(dot(n, -d), 0.0);
}
vec3 underGlow(vec3 p){ vec2 d = p.xz - uCarPos.xz; float k = exp(-dot(d,d)*.45) * smoothstep(3.,0.,abs(p.y-uCarPos.y+.3)); return uGlowCol * k * uGlow * 1.6; }
vec3 applyFog(vec3 col, vec3 wp, vec3 cam){
  // analytic exponential height fog: dense in the street canyons, thin above the towers
  vec3 ray = wp - cam; float d = length(ray);
  const float H = 55.;
  float ya = max(cam.y, 0.), yb = max(wp.y, 0.);
  float od = abs(yb - ya) < .5 ? exp(-ya/H) : H*(exp(-ya/H) - exp(-yb/H))/(yb - ya);
  float x = uFog*d*od*1.15;
  float f = 1. - exp(-(x*x*.9 + x*.22));
  vec3 dir = ray/max(d, 1e-3);
  vec3 fc = mix(mix(uHorizon*.55, uHorizon, uDay), uFogCol, smoothstep(-.05, .35, dir.y));
  // the haze glows with the neon and lamps below it (cheap in-scattering from the light map)
  vec2 mid = (cam.xz + wp.xz)*.5;
  vec2 luv = (mid - uLMRect.xy)/uLMRect.zw;
  fc += texture2D(uLightMap, luv).rgb * .38 * (1. - uDay) * exp(-max(min(ya, yb) - 2., 0.)/40.);
  return mix(col, fc, clamp(f, 0., 1.));
}
`;
    ND.GLSL_TONEMAP = `
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
`;
})(ND || (ND = {}));
/* Procedural sky: light-polluted night with city-lit cloud deck, moon and halo,
   searchlight beams; blends to an overcast hazy day. */
var ND;
(function (ND) {
    class Sky {
        constructor() {
            this.beamData = [];
            const g = new THREE.SphereGeometry(4000, 48, 24);
            const m = new THREE.ShaderMaterial({
                uniforms: { ...ND.G }, side: THREE.BackSide, depthWrite: false, fog: false,
                vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position = p.xyww; }`,
                fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_NOISE + `
varying vec3 vD;
void main(){
  vec3 d = normalize(vD);
  float h = d.y;
  // night: deep navy overhead, magenta/orange light pollution on the horizon
  vec3 night = mix(uHorizon*1.25, uSkyTop, smoothstep(-.02, .45, h));
  night += vec3(.55,.2,.07) * exp(-max(h,0.)*14.) * .5 + vec3(.05,.12,.2) * exp(-max(h,0.)*5.) * .35;
  // cloud deck lit from below by the city
  vec2 cp = d.xz / max(h, .04) * .9 + vec2(uTime*.006, uTime*.002);
  float c = fbm(cp*.6) ; c = smoothstep(.38, .85, c + fbm(cp*2.1 + 4.)*.25);
  vec3 cloudN = mix(vec3(.05,.045,.08), mix(vec3(.36,.16,.22), vec3(.42,.22,.12), vnoise(cp*.3)), smoothstep(.5, .0, h)) * 1.15;
  night = mix(night, cloudN, c * smoothstep(.0, .12, h) * .85);
  // stars peeking through gaps
  vec3 sd = d*300.; float st = step(.9985, hash31(floor(sd))) * (1. - c) * smoothstep(.15, .5, h);
  night += st * .9;
  // moon + halo
  float md = max(dot(d, uMoonDir), 0.);
  night += vec3(.9,.92,1.) * smoothstep(.9994, .9997, md) * 4.;
  night += vec3(.35,.38,.6) * pow(md, 90.) * (.35 + .65*(1.-c));
  // day: hazy overcast smog
  vec3 day = mix(uHorizon*1.1, uSkyTop, smoothstep(0., .6, h));
  day = mix(day, vec3(.86,.87,.9), c*.75*smoothstep(0., .15, h));
  day += vec3(1.,.9,.7) * pow(max(dot(d, uSunDir), 0.), 40.) * .8;
  vec3 col = mix(night, day, uDay);
  col = mix(col, mix(uHorizon, vec3(.6,.6,.64), uDay), smoothstep(.06, -.04, h));
  gl_FragColor = vec4(col, 1.);
}`
            });
            this.mesh = new THREE.Mesh(g, m);
            this.mesh.frustumCulled = false;
            this.mesh.renderOrder = -10;
            // searchlights: long additive cones that sweep the clouds
            const bg = new THREE.CylinderGeometry(0.4, 14, 420, 16, 1, true);
            bg.translate(0, 210, 0);
            const bm = new THREE.ShaderMaterial({
                uniforms: { ...ND.G }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
                vertexShader: `varying float vY; varying vec3 vN; varying vec3 vWP; void main(){ vY = position.y/420.; vec4 wp = modelMatrix*instanceMatrix*vec4(position,1.); vWP = wp.xyz; vN = normalize(mat3(modelMatrix*instanceMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*wp; }`,
                fragmentShader: ND.GLSL_UNIFORMS + `varying float vY; varying vec3 vN; varying vec3 vWP;
void main(){ vec3 V = normalize(cameraPosition - vWP); float f = pow(abs(dot(normalize(vN), V)), 1.6);
  float a = f * (1. - vY) * (1. - vY) * .09 * (1. - uDay);
  gl_FragColor = vec4(vec3(.75,.85,1.)*a, 1.); }`
            });
            this.beams = new THREE.InstancedMesh(bg, bm, 6);
            this.beams.frustumCulled = false;
            this.beams.layers.set(ND.LAYER_NOREFLECT);
        }
        placeBeams(list) {
            this.beamData = list.slice(0, 6).map((p, i) => ({ ...p, ph: i * 1.7, sp: 0.12 + (i % 3) * 0.05 }));
            this.beams.count = this.beamData.length;
        }
        update(t, cam) {
            this.mesh.position.copy(cam.position);
            const im = this.beams;
            this.beamData.forEach((b, i) => {
                const yaw = t * b.sp + b.ph, tilt = 0.35 + 0.18 * Math.sin(t * 0.21 + b.ph);
                ND.E1.set(Math.cos(yaw) * tilt, 0, Math.sin(yaw) * tilt);
                ND.Q1.setFromEuler(ND.E1);
                ND.M1.compose(ND.V1.set(b.x, b.y, b.z), ND.Q1, ND.V2.set(1, 1, 1));
                im.setMatrixAt(i, ND.M1);
            });
            im.instanceMatrix.needsUpdate = true;
        }
        dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
    }
    ND.Sky = Sky;
})(ND || (ND = {}));
/* Flying traffic: spinner-style cars circling street canyons on rounded loops at
   different altitudes and speeds, plus a high skyway of long straight lanes. */
var ND;
(function (ND) {
    class Flyers {
        constructor(L, mat, geo, count = 46) {
            this.L = L;
            this.group = new THREE.Group();
            this.list = [];
            this.enabled = true;
            this.o = { x: 0, z: 0, tx: 0, tz: 0 };
            this.q = new THREE.Quaternion();
            this.e = new THREE.Euler();
            this.one = new THREE.Vector3(1, 1, 1);
            this.p = new THREE.Vector3();
            const r = new ND.Rng(L.p.seed ^ 0xf1f1);
            const g = geo.clone();
            const tint = new Float32Array(count * 3), br = new Float32Array(count);
            const pal = [[0.85, 0.86, 0.9], [0.08, 0.09, 0.12], [0.6, 0.08, 0.3], [0.1, 0.3, 0.5]];
            for (let i = 0; i < count; i++)
                tint.set(r.pick(pal), i * 3);
            g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
            g.setAttribute('aBrake', new THREE.InstancedBufferAttribute(br, 1));
            this.mesh = new THREE.InstancedMesh(g, mat, count);
            this.mesh.frustumCulled = false;
            this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.group.add(this.mesh);
            const N = L.N, loops = [];
            for (let k = 0; k < 14; k++) {
                const i0 = r.int(0, N - 2), i1 = r.int(i0 + 2, N), j0 = r.int(0, N - 2), j1 = r.int(j0 + 2, N);
                loops.push(new ND.LoopPath(L.gx[i0], L.gz[j0], L.gx[i1], L.gz[j1], 16));
            }
            for (let i = 0; i < count; i++) {
                const sky = i % 4 === 3;
                const f = { path: null, s: 0, v: r.range(14, 34), dir: r.chance(0.5) ? 1 : -1, y: r.range(34, 118), ax: 0, az: 0, bx: 0, bz: 0, x: 0, z: 0, yaw: 0, bank: 0, idx: i };
                if (sky) {
                    const a = r.range(0, ND.TAU), R = L.half + 300, off = r.range(-L.half * 0.6, L.half * 0.6);
                    const cx = Math.cos(a), cz = Math.sin(a), px = -cz, pz = cx;
                    f.ax = -cx * R + px * off;
                    f.az = -cz * R + pz * off;
                    f.bx = cx * R + px * off;
                    f.bz = cz * R + pz * off;
                    f.y = r.range(150, 215);
                    f.v = r.range(45, 70);
                    f.s = r.range(0, 1);
                }
                else {
                    f.path = r.pick(loops);
                    f.s = r.range(0, f.path.length);
                    f.y += (loops.indexOf(f.path) % 3) * 6;
                }
                this.list.push(f);
            }
        }
        update(dt) {
            for (const f of this.list) {
                if (!this.enabled) {
                    ND.M1.makeTranslation(0, -3000, 0);
                    this.mesh.setMatrixAt(f.idx, ND.M1);
                    continue;
                }
                const oy = f.yaw;
                if (f.path) {
                    f.s += f.v * f.dir * dt;
                    this.f(f.path, f.s, f.dir);
                    f.x = this.o.x;
                    f.z = this.o.z;
                    f.yaw = Math.atan2(this.o.tx * f.dir, this.o.tz * f.dir);
                }
                else {
                    const len = Math.hypot(f.bx - f.ax, f.bz - f.az);
                    f.s += (f.v * dt) / len;
                    if (f.s > 1)
                        f.s -= 1;
                    f.x = f.ax + (f.bx - f.ax) * f.s;
                    f.z = f.az + (f.bz - f.az) * f.s;
                    f.yaw = Math.atan2(f.bx - f.ax, f.bz - f.az);
                }
                const yr = dt > 0 ? ND.wrapAngle(f.yaw - oy) / dt : 0;
                f.bank = ND.damp(f.bank, ND.clamp(-yr * 0.6, -0.6, 0.6), 4, dt);
                const bob = Math.sin(performance.now() * 0.0011 + f.idx) * 0.6;
                this.e.set(0.04, f.yaw, f.bank, 'YXZ');
                this.q.setFromEuler(this.e);
                ND.M1.compose(this.p.set(f.x, f.y + bob, f.z), this.q, this.one);
                this.mesh.setMatrixAt(f.idx, ND.M1);
            }
            this.mesh.instanceMatrix.needsUpdate = true;
        }
        f(p, s, dir) { p.at(s, dir > 0 ? 3 : -3, this.o); }
        forEach(fn) { for (const f of this.list)
            if (f.path)
                fn(f.x, f.z); }
        dispose() { this.mesh.geometry.dispose(); this.group.clear(); }
    }
    ND.Flyers = Flyers;
})(ND || (ND = {}));
/* Instanced NPC vehicles share one material: paint tinted per instance, glass,
   baked head/tail lamps whose brake glow is a per-instance attribute, city-lit. */
var ND;
(function (ND) {
    function npcMaterial() {
        return new THREE.ShaderMaterial({
            uniforms: { ...ND.G },
            vertexShader: `
attribute vec3 aAlb; attribute float aPaint; attribute vec3 aEm; attribute float aTail;
attribute vec3 aTint; attribute float aBrake; attribute float aBlink;
varying vec3 vN; varying vec3 vWP; varying vec3 vAlb; varying vec3 vEm;
uniform float uTime;
void main(){
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.);
  vWP = wp.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
  vAlb = mix(aAlb, aTint, aPaint);
  float tail = aTail * (1. + aBrake*2.6);
  float bl = aBlink > .5 ? step(.5, fract(uTime*1.1 + aBlink)) : 1.;
  vEm = aEm * mix(1., tail, step(.5, aTail)) * bl;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
            fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_NOISE + ND.GLSL_LIGHT + `
varying vec3 vN; varying vec3 vWP; varying vec3 vAlb; varying vec3 vEm;
void main(){
  vec3 n = normalize(vN); vec3 V = normalize(cameraPosition - vWP);
  vec3 cl = cityLight(vWP.xz) * exp(-max(vWP.y - 1., 0.)/20.);
  vec3 amb = mix(vec3(.05,.05,.09), vec3(.55,.58,.64), uDay) + vec3(.03,.02,.05)*max(n.y,0.);
  vec3 diff = vAlb * (amb + cl*1.3 + headLight(vWP, n) + mix(vec3(.12,.14,.24)*max(dot(n,uMoonDir),0.), vec3(1.4,1.3,1.1)*max(dot(n,uSunDir),0.), uDay));
  vec3 R = reflect(-V, n);
  float fr = .04 + .96*pow(1. - max(dot(n, V), 0.), 5.);
  vec3 env = mix(uHorizon*1.6 + cl*.8, uSkyTop*3., smoothstep(-.2, .7, R.y));
  vec3 col = diff + env * fr * .9 + vEm;
  gl_FragColor = vec4(applyFog(col, vWP, cameraPosition), 1.);
}`
        });
    }
    ND.npcMaterial = npcMaterial;
    /** lofted NPC car body + glass + baked lamps; kind 0 sedan, 1 van, 2 cab, 3 flying spinner */
    function npcGeometry(kind) {
        const parts = [];
        const L = kind === 1 ? 4.8 : kind === 3 ? 5.2 : 4.5;
        const body = kind === 1
            ? { z0: -L / 2, z1: L / 2, n: 4.5, tumble: 0.08, sections: 18, ring: 16, hw: [[0, 0.9], [0.1, 0.95], [0.9, 0.95], [1, 0.85]], top: [[0, 1.9], [0.15, 2.0], [0.75, 2.0], [0.9, 1.5], [1, 1.0]], bot: [[0, 0.35], [0.5, 0.3], [1, 0.35]], arches: [{ z: 1.5, y: 0.34, r: 0.42 }, { z: -1.5, y: 0.34, r: 0.42 }] }
            : kind === 3
                ? { z0: -L / 2, z1: L / 2, n: 2.6, tumble: 0.25, sections: 20, ring: 16, hw: [[0, 0.6], [0.2, 1.05], [0.6, 1.1], [0.9, 0.8], [1, 0.4]], top: [[0, 0.9], [0.3, 1.2], [0.6, 1.4], [0.85, 1.0], [1, 0.6]], bot: [[0, 0.5], [0.5, 0.2], [1, 0.45]] }
                : { z0: -L / 2, z1: L / 2, n: 3.0, tumble: 0.15, sections: 20, ring: 16, hw: [[0, 0.82], [0.1, 0.9], [0.5, 0.92], [0.9, 0.88], [1, 0.7]], top: [[0, 0.85], [0.1, 0.95], [0.7, 0.9], [0.92, 0.72], [1, 0.55]], bot: [[0, 0.32], [0.5, 0.25], [1, 0.32]], arches: [{ z: 1.35, y: 0.33, r: 0.42 }, { z: -1.35, y: 0.33, r: 0.42 }] };
        parts.push({ g: ND.loft(body), alb: [1, 1, 1], paint: 1, em: [0, 0, 0], tail: 0 });
        if (kind !== 1) {
            const cab = { z0: kind === 3 ? -1.2 : -1.3, z1: kind === 3 ? 1.6 : 0.9, n: 2.6, tumble: 0.3, sections: 12, ring: 14, hw: [[0, 0.6], [0.5, 0.75], [1, 0.6]], top: [[0, 0.95], [0.3, 1.38], [0.7, 1.38], [1, 0.9]], bot: [[0, 0.8], [1, 0.8]] };
            if (kind === 3) {
                cab.top = [[0, 1.2], [0.4, 1.75], [0.8, 1.6], [1, 1.2]];
                cab.bot = [[0, 1.0], [1, 1.0]];
            }
            parts.push({ g: ND.loft(cab), alb: [0.02, 0.025, 0.04], paint: 0, em: [0, 0, 0], tail: 0 });
        }
        else {
            const win = new THREE.BoxGeometry(1.86, 0.5, 0.05);
            win.translate(0, 1.55, L / 2 - 0.62);
            win.rotateX(0);
            parts.push({ g: win, alb: [0.02, 0.025, 0.04], paint: 0, em: [0.05, 0.08, 0.12], tail: 0 });
        }
        // lamps
        const lamp = (w, h, x, y, z, em, tail, blink = 0) => { const b = new THREE.BoxGeometry(w, h, 0.06); b.translate(x, y, z); parts.push({ g: b, alb: [0, 0, 0], paint: 0, em, tail, blink }); };
        if (kind === 3) {
            lamp(1.4, 0.06, 0, 0.6, L / 2 - 0.05, [3, 3, 3.3], 0);
            lamp(1.6, 0.1, 0, 0.75, -L / 2 + 0.05, [2.2, 0.1, 0.2], 1);
            const under = new THREE.BoxGeometry(1.4, 0.04, 3.2);
            under.translate(0, 0.18, 0);
            parts.push({ g: under, alb: [0, 0, 0], paint: 0, em: [0.3, 1.6, 2.6], tail: 0 });
            lamp(0.1, 0.1, 1.05, 0.9, 0, [3, 0.2, 0.2], 0, 0.3);
            lamp(0.1, 0.1, -1.05, 0.9, 0, [0.2, 3, 0.6], 0, 0.8);
        }
        else {
            const fy = kind === 1 ? 0.75 : 0.62, ry = kind === 1 ? 0.9 : 0.78;
            for (const s of [-1, 1]) {
                lamp(0.34, 0.09, s * 0.62, fy, L / 2 + 0.01, [3, 3, 3.2], 0);
                lamp(0.36, 0.1, s * 0.6, ry, -L / 2 - 0.01, [1.6, 0.06, 0.1], 1);
            }
            if (kind === 2) {
                const sign = new THREE.BoxGeometry(0.8, 0.22, 0.3);
                sign.translate(0, 1.52, -0.2);
                parts.push({ g: sign, alb: [0, 0, 0], paint: 0, em: [2.6, 1.6, 0.1], tail: 0 });
            }
        }
        // wheels (dark discs)
        if (kind !== 3)
            for (const z of kind === 1 ? [1.5, -1.5] : [1.35, -1.35])
                for (const s of [-1, 1]) {
                    const w = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12);
                    w.rotateZ(Math.PI / 2);
                    w.translate(s * 0.8, 0.33, z);
                    parts.push({ g: w, alb: [0.02, 0.02, 0.02], paint: 0, em: [0, 0, 0], tail: 0 });
                }
        // merge (non-indexed)
        const gb = new ND.GeoBuilder().attr('aAlb', 3).attr('aPaint', 1).attr('aEm', 3).attr('aTail', 1).attr('aBlink', 1);
        for (const p of parts) {
            const g = p.g.index ? p.g.toNonIndexed() : p.g;
            const pos = g.attributes.position, nor = g.attributes.normal;
            gb.set('aAlb', ...p.alb).set('aPaint', p.paint).set('aEm', ...p.em).set('aTail', p.tail).set('aBlink', p.blink || 0);
            for (let i = 0; i < pos.count; i++)
                gb.vert(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i), 0, 0);
            p.g.dispose();
            if (g !== p.g)
                g.dispose();
        }
        return gb.build();
    }
    ND.npcGeometry = npcGeometry;
})(ND || (ND = {}));
/* Pedestrians: instanced bodies animated in the vertex shader (one draw call), many
   carrying lit umbrellas. They stroll sidewalk loops in two directional lanes, follow
   each other, step aside for the player, and cross at zebra crossings on the walk phase. */
var ND;
(function (ND) {
    const LANE = [1.9, 3.35];
    function pedMaterial() {
        return new THREE.ShaderMaterial({
            uniforms: { ...ND.G },
            vertexShader: `
attribute float aPart; attribute float aMat; attribute vec3 aTint; attribute vec3 aGlowC; attribute vec2 aAnim;
varying vec3 vN; varying vec3 vWP; varying vec3 vAlb; varying vec3 vEm;
void main(){
  vec3 p = position; vec3 n = normal;
  float ph = aAnim.x, amp = aAnim.y;
  float a = 0.; vec3 piv = vec3(0.);
  if (aPart > .5 && aPart < 1.5) { a = sin(ph)*.55*amp; piv = vec3(0., .95, 0.); }
  else if (aPart > 1.5 && aPart < 2.5) { a = -sin(ph)*.55*amp; piv = vec3(0., .95, 0.); }
  else if (aPart > 2.5 && aPart < 3.5) { a = -sin(ph)*.45*amp; piv = vec3(0., 1.42, 0.); }
  else if (aPart > 3.5) { a = sin(ph)*.45*amp + (aMat > 4.5 ? -.9 : 0.); piv = vec3(0., 1.42, 0.); }
  if (abs(a) > 0.) { float c = cos(a), s = sin(a); vec3 q = p - piv; p = piv + vec3(q.x, q.y*c - q.z*s, q.y*s + q.z*c); n = vec3(n.x, n.y*c - n.z*s, n.y*s + n.z*c); }
  p.y += abs(cos(ph))*.035*amp;
  vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.);
  vWP = wp.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * n);
  vAlb = aMat < .5 ? aTint : aMat < 1.5 ? vec3(.05,.05,.06) : aMat < 2.5 ? vec3(.35,.24,.2)*(.5 + aTint.g) : vec3(.03);
  vEm = aMat > 2.5 && aMat < 3.5 ? aGlowC * 3. : vec3(0.);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
            fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_NOISE + ND.GLSL_LIGHT + `
varying vec3 vN; varying vec3 vWP; varying vec3 vAlb; varying vec3 vEm;
void main(){
  vec3 n = normalize(vN), V = normalize(cameraPosition - vWP);
  vec3 cl = cityLight(vWP.xz) * 1.4;
  vec3 amb = mix(vec3(.06,.06,.1), vec3(.55,.58,.64), uDay);
  vec3 col = vAlb * (amb + cl + headLight(vWP, n) + mix(vec3(.1,.12,.2)*max(dot(n,uMoonDir),0.), vec3(1.3)*max(dot(n,uSunDir),0.), uDay));
  col += (cl*.3 + uHorizon*.2) * pow(1. - max(dot(n, V), 0.), 3.) * .6; // wet rim
  col += vEm;
  gl_FragColor = vec4(applyFog(col, vWP, cameraPosition), 1.);
}`
        });
    }
    ND.pedMaterial = pedMaterial;
    function pedGeometry() {
        const g = new ND.GeoBuilder().attr('aPart', 1).attr('aMat', 1);
        const part = (p, m) => g.set('aPart', p).set('aMat', m);
        // torso (coat), head, legs, arms
        part(0, 0);
        g.obox(0, 1.18, 0, 0.21, 0.32, 0.13, 0);
        part(0, 0);
        g.obox(0, 0.86, 0, 0.23, 0.12, 0.14, 0);
        part(0, 2);
        g.obox(0, 1.64, 0.01, 0.1, 0.12, 0.11, 0);
        part(0, 4);
        g.obox(0, 1.75, -0.01, 0.11, 0.05, 0.12, 0);
        part(0, 3);
        g.obox(0, 0.76, 0, 0.235, 0.015, 0.145, 0);
        for (const s of [-1, 1]) {
            part(s < 0 ? 1 : 2, 1);
            g.obox(s * 0.1, 0.48, 0, 0.075, 0.46, 0.08, 0);
            part(s < 0 ? 1 : 2, 1);
            g.obox(s * 0.1, 0.04, 0.04, 0.075, 0.04, 0.12, 0);
            part(s < 0 ? 3 : 4, 0);
            g.obox(s * 0.27, 1.12, 0, 0.06, 0.3, 0.065, 0);
        }
        return g.build();
    }
    function umbrellaGeometry() {
        const g = new ND.GeoBuilder().attr('aMat', 1);
        g.set('aMat', 0);
        g.cyl(0, 0, 0.62, 0.05, 2.05, 2.32, 12, false);
        g.set('aMat', 1);
        g.cyl(0, 0, 0.625, 0.625, 2.02, 2.06, 12, false);
        g.set('aMat', 1);
        g.cyl(0, 0, 0.012, 0.012, 1.3, 2.3, 4, false);
        return g.build();
    }
    class Peds {
        constructor(L, signals) {
            this.L = L;
            this.signals = signals;
            this.group = new THREE.Group();
            this.peds = [];
            this.enabled = true;
            this.density = 0.6;
            this.byBlock = new Map();
            this.q = new THREE.Quaternion();
            this.up = new THREE.Vector3(0, 1, 0);
            this.one = new THREE.Vector3(1, 1, 1);
            this.pv = new THREE.Vector3();
            this.hidden = new THREE.Matrix4().makeTranslation(0, -2000, 0);
            this.rp = { x: 0, z: 0, side: 0, along: 0 };
            this.rng = new ND.Rng(L.p.seed ^ 0xbeef);
            const r = this.rng, n = Peds.MAX;
            const geo = pedGeometry();
            const tint = new Float32Array(n * 3), glow = new Float32Array(n * 3), anim = new Float32Array(n * 2);
            const coats = [[0.12, 0.12, 0.15], [0.3, 0.06, 0.08], [0.05, 0.08, 0.14], [0.22, 0.2, 0.18], [0.5, 0.5, 0.52], [0.08, 0.2, 0.16], [0.35, 0.18, 0.05]];
            const glows = [[0.05, 0.85, 1], [1, 0.1, 0.7], [0.6, 0.2, 1], [1, 0.45, 0.06], [0.05, 0.05, 0.05], [0.05, 0.05, 0.05]];
            for (let i = 0; i < n; i++) {
                tint.set(r.pick(coats), i * 3);
                glow.set(r.pick(glows), i * 3);
            }
            geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
            geo.setAttribute('aGlowC', new THREE.InstancedBufferAttribute(glow, 3));
            this.anim = new THREE.InstancedBufferAttribute(anim, 2);
            this.anim.setUsage(THREE.DynamicDrawUsage);
            geo.setAttribute('aAnim', this.anim);
            this.mesh = new THREE.InstancedMesh(geo, pedMaterial(), n);
            this.mesh.frustumCulled = false;
            this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            const ug = umbrellaGeometry();
            const uc = new Float32Array(n * 3);
            for (let i = 0; i < n; i++)
                uc.set(r.pick(glows.slice(0, 4)), i * 3);
            ug.setAttribute('aGlowC', new THREE.InstancedBufferAttribute(uc, 3));
            const um = new THREE.ShaderMaterial({ uniforms: { ...ND.G }, side: THREE.DoubleSide,
                vertexShader: `attribute float aMat; attribute vec3 aGlowC; varying float vM; varying vec3 vC; varying vec3 vWP; void main(){ vM = aMat; vC = aGlowC; vec4 wp = modelMatrix*instanceMatrix*vec4(position,1.); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
                fragmentShader: ND.GLSL_UNIFORMS + ND.GLSL_LIGHT + `varying float vM; varying vec3 vC; varying vec3 vWP; void main(){ vec3 c = vM > .5 ? vC*3.2*uNeon : vC*.12 + cityLight(vWP.xz)*.06 + vec3(.02,.02,.03); gl_FragColor = vec4(applyFog(c, vWP, cameraPosition), 1.); }` });
            this.umb = new THREE.InstancedMesh(ug, um, n);
            this.umb.frustumCulled = false;
            this.umb.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.group.add(this.mesh, this.umb);
            for (let i = 0; i < n; i++)
                this.peds.push({ block: L.blocks[0], lane: 0, dir: 1, s: 0, v: 1.3, v0: 1.3, phase: r.range(0, ND.TAU), side: 0, state: 0, cx0: 0, cz0: 0, cx1: 0, cz1: 0, ct: 0, next: null, nextS: 0, I: 0, J: 0, ns: true, x: 0, z: 0, yaw: 0, umb: r.chance(0.45) ? 1 : 0, idx: i, active: false, wait: 0 });
        }
        perim(b, lane) { const o = LANE[lane]; return 2 * ((b.x1 - b.x0 - 2 * o) + (b.z1 - b.z0 - 2 * o)); }
        /** ring position: CCW from (x0+o, z0+o) along +x, +z, -x, -z */
        ring(b, lane, s, out) {
            const o = LANE[lane], w = b.x1 - b.x0 - 2 * o, d = b.z1 - b.z0 - 2 * o, P = 2 * (w + d);
            s = ((s % P) + P) % P;
            if (s < w) {
                out.x = b.x0 + o + s;
                out.z = b.z0 + o;
                out.side = 0;
                out.along = s;
            }
            else if (s < w + d) {
                out.x = b.x1 - o;
                out.z = b.z0 + o + (s - w);
                out.side = 1;
                out.along = s - w;
            }
            else if (s < 2 * w + d) {
                out.x = b.x1 - o - (s - w - d);
                out.z = b.z1 - o;
                out.side = 2;
                out.along = s - w - d;
            }
            else {
                out.x = b.x0 + o;
                out.z = b.z1 - o - (s - 2 * w - d);
                out.side = 3;
                out.along = s - 2 * w - d;
            }
        }
        reset() {
            const n = Math.round(Peds.MAX * this.density), r = this.rng, blocks = this.L.blocks;
            this.peds.forEach((p, i) => {
                p.active = i < n;
                if (!p.active)
                    return;
                p.block = r.pick(blocks);
                p.dir = r.chance(0.5) ? 1 : -1;
                p.lane = p.dir > 0 ? 1 : 0;
                p.s = r.range(0, this.perim(p.block, p.lane));
                p.v0 = r.range(1.05, 1.65);
                p.v = p.v0;
                p.state = 0;
                p.side = 0;
            });
        }
        setDensity(d) { this.density = d; this.reset(); }
        /** used by traffic to yield at crossings */
        crossingNear(x, z, r) {
            for (const p of this.peds)
                if (p.active && p.state === 2 && Math.abs(p.x - x) < r && Math.abs(p.z - z) < r)
                    return true;
            return false;
        }
        neighbour(b, di, dj) { return this.L.blocks.find((q) => q.i === b.i + di && q.j === b.j + dj) || null; }
        update(dt, player) {
            const L = this.L, r = this.rng;
            this.byBlock.forEach((a) => (a.length = 0));
            for (const p of this.peds) {
                if (!p.active || p.state !== 0)
                    continue;
                let a = this.byBlock.get(p.block);
                if (!a)
                    this.byBlock.set(p.block, (a = []));
                a.push(p);
            }
            for (const p of this.peds) {
                if (!p.active || !this.enabled) {
                    this.mesh.setMatrixAt(p.idx, this.hidden);
                    this.umb.setMatrixAt(p.idx, this.hidden);
                    continue;
                }
                let target = p.v0;
                if (p.state === 0) {
                    // follow whoever walks ahead in my lane
                    const a = this.byBlock.get(p.block);
                    if (a)
                        for (const o of a) {
                            if (o === p || o.lane !== p.lane)
                                continue;
                            const d = (o.s - p.s) * p.dir;
                            const P = this.perim(p.block, p.lane);
                            const dd = ((d % P) + P) % P;
                            if (dd < 1.4)
                                target = Math.min(target, o.v * 0.9);
                        }
                    // make room for the player
                    const dx = player.x - p.x, dz = player.z - p.z, dpl = Math.hypot(dx, dz);
                    const hx = Math.sin(p.yaw), hz = Math.cos(p.yaw);
                    if (player.active && dpl < 2.6 && dx * hx + dz * hz > -0.3) {
                        p.side = ND.damp(p.side, 1.1, 4, dt);
                        if (dpl < 1.2)
                            target = 0.25;
                    }
                    else
                        p.side = ND.damp(p.side, 0, 1.5, dt);
                    p.v = ND.damp(p.v, target, 3, dt);
                    const prevS = p.s;
                    p.s += p.v * p.dir * dt;
                    this.ring(p.block, p.lane, p.s, this.rp);
                    // corners: maybe cross the street
                    const o = LANE[p.lane], w = p.block.x1 - p.block.x0 - 2 * o, d = p.block.z1 - p.block.z0 - 2 * o;
                    const corners = [0, w, w + d, 2 * w + d], P = 2 * (w + d);
                    const s0 = ((prevS % P) + P) % P, s1 = ((p.s % P) + P) % P;
                    for (let c = 0; c < 4; c++) {
                        const cs = corners[c], crossed = p.dir > 0 ? (s0 < cs && s1 >= cs) || (s0 > s1 && cs === 0) : (s0 > cs && s1 <= cs) || (s1 > s0 && cs === 0);
                        if (!crossed || !r.chance(0.4))
                            continue;
                        // corner c: 0 = (x0,z0), 1 = (x1,z0), 2 = (x1,z1), 3 = (x0,z1)
                        const cx = c === 1 || c === 2 ? 1 : 0, cz = c >= 2 ? 1 : 0;
                        const alongX = r.chance(0.5);
                        const nb = alongX ? this.neighbour(p.block, cx ? 1 : -1, 0) : this.neighbour(p.block, 0, cz ? 1 : -1);
                        if (!nb)
                            continue;
                        const x = cx ? p.block.x1 - o : p.block.x0 + o, z = cz ? p.block.z1 - o : p.block.z0 + o;
                        p.cx0 = x;
                        p.cz0 = z;
                        if (alongX) {
                            p.cx1 = cx ? nb.x0 + o : nb.x1 - o;
                            p.cz1 = cz ? nb.z1 - o : nb.z0 + o;
                        }
                        else {
                            p.cx1 = cx ? nb.x1 - o : nb.x0 + o;
                            p.cz1 = cz ? nb.z0 + o : nb.z1 - o;
                        }
                        p.I = p.block.i + cx;
                        p.J = p.block.j + cz;
                        p.ns = alongX; // crossing along x crosses a road that runs along z
                        p.next = nb;
                        p.state = 1;
                        p.wait = 0;
                        // the matching corner on the new block's ring
                        const nc = alongX ? (cx ? (cz ? 3 : 0) : (cz ? 2 : 1)) : (cz ? (cx ? 1 : 0) : (cx ? 2 : 3));
                        const nw = nb.x1 - nb.x0 - 2 * o, nd = nb.z1 - nb.z0 - 2 * o;
                        p.nextS = [0, nw, nw + nd, 2 * nw + nd][nc];
                        p.x = x;
                        p.z = z;
                        break;
                    }
                    if (p.state === 0) {
                        p.x = this.rp.x;
                        p.z = this.rp.z;
                    }
                    const tx = [1, 0, -1, 0][this.rp.side] * p.dir, tz = [0, 1, 0, -1][this.rp.side] * p.dir;
                    if (p.state === 0) {
                        p.yaw = Math.atan2(tx, tz);
                        const ox = -tz * p.dir, oz = tx * p.dir;
                        void ox;
                        void oz;
                    }
                    // sidestep toward the building side
                    const inx = [0, -1, 0, 1][this.rp.side], inz = [1, 0, -1, 0][this.rp.side];
                    if (p.state === 0) {
                        p.x += inx * p.side;
                        p.z += inz * p.side;
                    }
                }
                else if (p.state === 1) {
                    p.v = ND.damp(p.v, 0, 6, dt);
                    p.wait += dt;
                    p.yaw = Math.atan2(p.cx1 - p.cx0, p.cz1 - p.cz0);
                    if (this.signals.walk(p.I, p.J, p.ns) && p.wait > 0.4) {
                        p.state = 2;
                        p.ct = 0;
                    }
                    if (p.wait > 40)
                        p.state = 0;
                }
                else {
                    const len = Math.hypot(p.cx1 - p.cx0, p.cz1 - p.cz0);
                    p.v = ND.damp(p.v, 1.6, 3, dt);
                    p.ct += (p.v * dt) / Math.max(len, 0.1);
                    p.x = p.cx0 + (p.cx1 - p.cx0) * p.ct;
                    p.z = p.cz0 + (p.cz1 - p.cz0) * p.ct;
                    if (p.ct >= 1 && p.next) {
                        p.block = p.next;
                        p.s = p.nextS + p.dir * 0.2;
                        p.state = 0;
                        p.next = null;
                    }
                }
                p.phase += p.v * dt * 4.2;
                this.q.setFromAxisAngle(this.up, p.yaw);
                ND.M1.compose(this.pv.set(p.x, 0.15, p.z), this.q, this.one);
                this.mesh.setMatrixAt(p.idx, ND.M1);
                this.umb.setMatrixAt(p.idx, p.umb && ND.G.uRain.value > 0.05 ? ND.M1 : this.hidden);
                this.anim.setXY(p.idx, p.phase, ND.clamp(p.v / 1.3, 0, 1.2));
            }
            this.mesh.instanceMatrix.needsUpdate = true;
            this.umb.instanceMatrix.needsUpdate = true;
            this.anim.needsUpdate = true;
            void L;
        }
        forEach(fn) { for (const p of this.peds)
            if (p.active)
                fn(p.x, p.z); }
        dispose() { this.mesh.geometry.dispose(); this.umb.geometry.dispose(); this.mesh.material.dispose(); this.umb.material.dispose(); this.group.clear(); }
    }
    Peds.MAX = 320;
    ND.Peds = Peds;
})(ND || (ND = {}));
/* Traffic-light timing for every intersection: green / yellow / all-red per axis,
   staggered so the grid ripples rather than flashing in unison. */
var ND;
(function (ND) {
    const GREEN = 13, YELLOW = 3, ALLRED = 1.5, CYCLE = (GREEN + YELLOW + ALLRED) * 2;
    class Signals {
        constructor(L, streets) {
            this.L = L;
            this.streets = streets;
            this.t = 0;
            this.offs = [];
            this.last = [];
            const r = new ND.Rng(L.p.seed ^ 777);
            for (let i = 0; i < 64; i++)
                this.offs.push(r.range(0, CYCLE));
        }
        /** state for traffic moving along z (ns = true, on an x-line) or along x */
        state(i, j, ns) {
            const t = (this.t + this.offs[(i * 8 + j) % 64]) % CYCLE;
            const half = GREEN + YELLOW + ALLRED;
            const local = ns ? t : (t + half) % CYCLE;
            return local < GREEN ? 0 /* Light.Green */ : local < GREEN + YELLOW ? 1 /* Light.Yellow */ : 2 /* Light.Red */;
        }
        /** pedestrians may cross a road running along `nsRoad` when its traffic is red */
        walk(i, j, nsRoad) { return this.state(i, j, nsRoad) === 2 /* Light.Red */; }
        update(dt) {
            this.t += dt;
            const hs = this.streets.heads;
            for (let k = 0; k < hs.length; k++) {
                const h = hs[k], s = this.state(h.i, h.j, h.ns);
                if (this.last[k] !== s) {
                    this.last[k] = s;
                    this.streets.setSignal(h, s);
                }
            }
        }
    }
    ND.Signals = Signals;
})(ND || (ND = {}));
/* Ground traffic on the street grid (lanes, intersections, signals, turning on
   Bézier arcs, IDM car-following, lane changes around obstacles, yielding to the
   player) plus free-flowing traffic on the elevated highway loop. */
var ND;
(function (ND) {
    class Traffic {
        constructor(L, signals, hw, mat, geos) {
            this.L = L;
            this.signals = signals;
            this.hw = hw;
            this.mat = mat;
            this.group = new THREE.Group();
            this.meshes = [];
            this.brakeAttr = [];
            this.cars = [];
            this.hcars = [];
            this.density = 0.6;
            this.enabled = true;
            this.buckets = new Map();
            this.tmp = { x: 0, z: 0, tx: 0, tz: 0 };
            this.q = new THREE.Quaternion();
            this.up = new THREE.Vector3(0, 1, 0);
            this.sc = new THREE.Vector3(1, 1, 1);
            this.pv = new THREE.Vector3();
            this.hidden = new THREE.Matrix4().makeTranslation(0, -2000, 0);
            this.rng = new ND.Rng(L.p.seed ^ 0x7aff1c);
            const per = Traffic.MAX + Traffic.HMAX;
            const palette = [[0.75, 0.76, 0.8], [0.08, 0.09, 0.11], [0.5, 0.06, 0.08], [0.06, 0.18, 0.35], [0.9, 0.9, 0.92], [0.25, 0.27, 0.3], [0.85, 0.55, 0.05], [0.2, 0.05, 0.3]];
            for (let k = 0; k < 3; k++) {
                const g = geos[k].clone();
                const tint = new Float32Array(per * 3), br = new Float32Array(per);
                for (let i = 0; i < per; i++) {
                    const c = k === 2 ? [0.95, 0.75, 0.08] : this.rng.pick(palette);
                    tint.set(c, i * 3);
                }
                g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
                const ba = new THREE.InstancedBufferAttribute(br, 1);
                ba.setUsage(THREE.DynamicDrawUsage);
                g.setAttribute('aBrake', ba);
                const m = new THREE.InstancedMesh(g, mat, per);
                m.frustumCulled = false;
                m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
                for (let i = 0; i < per; i++)
                    m.setMatrixAt(i, this.hidden);
                this.meshes.push(m);
                this.brakeAttr.push(ba);
                this.group.add(m);
            }
            const used = [0, 0, 0];
            const take = () => { const k = this.rng.next() < 0.62 ? 0 : this.rng.next() < 0.5 ? 1 : 2; return [k, used[k]++]; };
            for (let i = 0; i < Traffic.MAX; i++) {
                const [k, idx] = take();
                this.cars.push({ kind: k, idx, active: false, onX: true, line: 0, seg: 0, dir: 1, lane: 0, lat: 0, s: 0, len: 1, v: 0, v0: 12, brake: 0, turning: false, p0x: 0, p0z: 0, p1x: 0, p1z: 0, p2x: 0, p2z: 0, tt: 0, tlen: 1, nOnX: true, nLine: 0, nSeg: 0, nDir: 1, nLane: 0, stuck: 0, x: 0, z: 0, yaw: 0, gap: 99 });
            }
            for (let i = 0; i < Traffic.HMAX; i++) {
                const [k, idx] = take();
                this.hcars.push({ kind: k, idx, active: false, lane: i % 4, s: (i / Traffic.HMAX) * hw.path.length * 4 % hw.path.length, v: 26, v0: this.rng.range(22, 34), x: 0, y: 0, z: 0, yaw: 0, brake: 0 });
            }
        }
        segLen(onX, line, seg) {
            const L = this.L;
            return onX ? (L.gz[seg + 1] - L.roadsZ[seg + 1].width / 2) - (L.gz[seg] + L.roadsZ[seg].width / 2)
                : (L.gx[seg + 1] - L.roadsX[seg + 1].width / 2) - (L.gx[seg] + L.roadsX[seg].width / 2);
        }
        laneOff(onX, line, lane) { return (onX ? this.L.roadsX[line] : this.L.roadsZ[line]).lanes[lane]; }
        /** world position at distance s on a segment, lateral offset `lat` (right of travel) */
        pos(onX, line, seg, dir, s, lat, out) {
            const L = this.L;
            if (onX) {
                const z0 = dir > 0 ? L.gz[seg] + L.roadsZ[seg].width / 2 : L.gz[seg + 1] - L.roadsZ[seg + 1].width / 2;
                out.z = z0 + dir * s;
                out.x = L.gx[line] - dir * lat;
            }
            else {
                const x0 = dir > 0 ? L.gx[seg] + L.roadsX[seg].width / 2 : L.gx[seg + 1] - L.roadsX[seg + 1].width / 2;
                out.x = x0 + dir * s;
                out.z = L.gz[line] + dir * lat;
            }
        }
        spawn(c, avoidX, avoidZ) {
            const r = this.rng, L = this.L;
            for (let tries = 0; tries < 30; tries++) {
                c.onX = r.chance(0.5);
                c.line = r.int(0, L.N);
                c.seg = r.int(0, L.N - 1);
                c.dir = r.chance(0.5) ? 1 : -1;
                c.lane = r.int(0, 1);
                c.len = this.segLen(c.onX, c.line, c.seg);
                c.s = r.range(4, Math.max(5, c.len - 14));
                c.lat = this.laneOff(c.onX, c.line, c.lane);
                this.pos(c.onX, c.line, c.seg, c.dir, c.s, c.lat, this.tmp);
                if (Math.hypot(this.tmp.x - avoidX, this.tmp.z - avoidZ) < 40)
                    continue;
                let clash = false;
                for (const o of this.cars)
                    if (o !== c && o.active && Math.hypot(o.x - this.tmp.x, o.z - this.tmp.z) < 9) {
                        clash = true;
                        break;
                    }
                if (clash)
                    continue;
                break;
            }
            const blvd = (c.onX ? L.roadsX[c.line] : L.roadsZ[c.line]).boulevard;
            c.v0 = r.range(11, 15.5) * (blvd ? 1.25 : 1);
            c.v = c.v0 * 0.6;
            c.turning = false;
            c.stuck = 0;
            c.active = true;
            c.x = this.tmp.x;
            c.z = this.tmp.z;
        }
        reset(px, pz) {
            const n = Math.round(Traffic.MAX * this.density);
            this.cars.forEach((c, i) => { c.active = false; if (i < n)
                this.spawn(c, px, pz); });
            const hn = Math.round(Traffic.HMAX * this.density);
            this.hcars.forEach((h, i) => { h.active = i < hn; h.s = (i * 997.3) % this.hw.path.length; h.v = h.v0; });
        }
        setDensity(d, px, pz) {
            this.density = d;
            const n = Math.round(Traffic.MAX * d);
            this.cars.forEach((c, i) => { if (i < n && !c.active)
                this.spawn(c, px, pz); if (i >= n)
                c.active = false; });
            const hn = Math.round(Traffic.HMAX * d);
            this.hcars.forEach((h, i) => (h.active = i < hn));
        }
        chooseNext(c) {
            const L = this.L, r = this.rng, N = L.N;
            // intersection indices at the end of this segment
            const I = c.onX ? c.line : c.dir > 0 ? c.seg + 1 : c.seg;
            const J = c.onX ? (c.dir > 0 ? c.seg + 1 : c.seg) : c.line;
            const opts = [];
            // straight
            const ns = c.seg + c.dir;
            if (ns >= 0 && ns < N)
                opts.push([c.onX, c.line, ns, c.dir, c.lane], [c.onX, c.line, ns, c.dir, c.lane]);
            if (c.onX) {
                const rd = -c.dir, ld = c.dir; // right turn heads -dir along x
                const rs = rd > 0 ? I : I - 1, ls = ld > 0 ? I : I - 1;
                if (rs >= 0 && rs < N)
                    opts.push([false, J, rs, rd, 1]);
                if (ls >= 0 && ls < N)
                    opts.push([false, J, ls, ld, 0]);
            }
            else {
                const rd = c.dir, ld = -c.dir;
                const rs = rd > 0 ? J : J - 1, ls = ld > 0 ? J : J - 1;
                if (rs >= 0 && rs < N)
                    opts.push([true, I, rs, rd, 1]);
                if (ls >= 0 && ls < N)
                    opts.push([true, I, ls, ld, 0]);
            }
            const o = opts.length ? r.pick(opts) : [c.onX, c.line, c.seg, -c.dir, c.lane];
            [c.nOnX, c.nLine, c.nSeg, c.nDir, c.nLane] = o;
        }
        beginTurn(c) {
            this.pos(c.onX, c.line, c.seg, c.dir, c.len, c.lat, this.tmp);
            c.p0x = this.tmp.x;
            c.p0z = this.tmp.z;
            const nl = this.laneOff(c.nOnX, c.nLine, c.nLane);
            this.pos(c.nOnX, c.nLine, c.nSeg, c.nDir, 0, nl, this.tmp);
            c.p2x = this.tmp.x;
            c.p2z = this.tmp.z;
            if (c.nOnX === c.onX) {
                c.p1x = (c.p0x + c.p2x) / 2;
                c.p1z = (c.p0z + c.p2z) / 2;
            }
            else if (c.onX) {
                c.p1x = c.p0x;
                c.p1z = c.p2z;
            }
            else {
                c.p1x = c.p2x;
                c.p1z = c.p0z;
            }
            let l = 0, px = c.p0x, pz = c.p0z;
            for (let k = 1; k <= 8; k++) {
                const t = k / 8, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, d = t * t;
                const x = a * c.p0x + b * c.p1x + d * c.p2x, z = a * c.p0z + b * c.p1z + d * c.p2z;
                l += Math.hypot(x - px, z - pz);
                px = x;
                pz = z;
            }
            c.tlen = Math.max(1, l);
            c.tt = 0;
            c.turning = true;
        }
        key(onX, line, seg, dir, lane) { return ((((onX ? 1 : 0) * 8 + line) * 8 + seg) * 2 + (dir > 0 ? 1 : 0)) * 2 + lane; }
        update(dt, obstacles, pedNear) {
            var _a, _b, _c, _d;
            const L = this.L;
            // bucket by lane for leader lookup
            this.buckets.forEach((a) => (a.length = 0));
            for (const c of this.cars) {
                if (!c.active)
                    continue;
                const k = c.turning ? this.key(c.nOnX, c.nLine, c.nSeg, c.nDir, c.nLane) : this.key(c.onX, c.line, c.seg, c.dir, c.lane);
                let a = this.buckets.get(k);
                if (!a)
                    this.buckets.set(k, (a = []));
                a.push(c);
            }
            for (const c of this.cars) {
                if (!c.active || !this.enabled)
                    continue;
                let gap = 999, lv = 0;
                const myS = c.turning ? (c.tt - 1) * c.tlen : c.s;
                const a = this.buckets.get(c.turning ? this.key(c.nOnX, c.nLine, c.nSeg, c.nDir, c.nLane) : this.key(c.onX, c.line, c.seg, c.dir, c.lane));
                if (a)
                    for (const o of a) {
                        if (o === c)
                            continue;
                        const os = o.turning ? (o.tt - 1) * o.tlen : o.s;
                        const d = os - myS;
                        if (d > 0 && d - 4.8 < gap) {
                            gap = d - 4.8;
                            lv = o.v;
                        }
                    }
                // signal at the end of the segment
                if (!c.turning) {
                    const I = c.onX ? c.line : c.dir > 0 ? c.seg + 1 : c.seg, J = c.onX ? (c.dir > 0 ? c.seg + 1 : c.seg) : c.line;
                    const st = this.signals.state(I, J, c.onX);
                    const toLine = c.len - 5.5 - c.s;
                    if (st !== 0 /* Light.Green */ && toLine > -0.5) {
                        const canStop = toLine > (c.v * c.v) / (2 * 5) || st === 2 /* Light.Red */;
                        if (canStop && toLine < gap) {
                            gap = Math.max(0, toLine);
                            lv = 0;
                        }
                    }
                }
                else if (c.tt < 0.6 && pedNear((c.p1x + c.p2x) / 2, (c.p1z + c.p2z) / 2, 4)) {
                    gap = Math.min(gap, (0.6 - c.tt) * c.tlen);
                    lv = 0;
                }
                // player car / walker ahead in our path
                const hx = Math.sin(c.yaw), hz = Math.cos(c.yaw);
                for (const ob of obstacles) {
                    const dx = ob.x - c.x, dz = ob.z - c.z, along = dx * hx + dz * hz, lat = Math.abs(dx * hz - dz * hx);
                    if (along > 0 && along < 45 && lat < ob.r + 1.1 && ob.y < 2.5) {
                        const g = along - 2.4 - ob.r;
                        if (g < gap) {
                            gap = Math.max(0, g);
                            lv = Math.max(0, ob.vx * hx + ob.vz * hz);
                        }
                    }
                }
                c.gap = gap;
                // IDM acceleration
                const v0 = c.turning ? 7.5 : c.v0, amax = 2.4, b = 3.8, T = 1.1, s0 = 2.2;
                const sStar = s0 + Math.max(0, c.v * T + (c.v * (c.v - lv)) / (2 * Math.sqrt(amax * b)));
                let acc = amax * (1 - Math.pow(c.v / v0, 4) - Math.pow(sStar / Math.max(gap, 0.1), 2));
                acc = ND.clamp(acc, -9, amax);
                c.v = Math.max(0, c.v + acc * dt);
                c.brake = ND.damp(c.brake, acc < -0.8 || c.v < 0.3 ? 1 : 0, 10, dt);
                // stuck behind a stopped obstacle: change lane (or respawn if hopeless)
                if (c.v < 0.4 && gap < 6)
                    c.stuck += dt;
                else
                    c.stuck = Math.max(0, c.stuck - dt * 2);
                if (!c.turning && c.stuck > 2.5 && c.s < c.len - 14) {
                    c.lane = 1 - c.lane;
                    c.stuck = -3;
                }
                if (c.stuck > 40) {
                    this.spawn(c, (_b = (_a = obstacles[0]) === null || _a === void 0 ? void 0 : _a.x) !== null && _b !== void 0 ? _b : 0, (_d = (_c = obstacles[0]) === null || _c === void 0 ? void 0 : _c.z) !== null && _d !== void 0 ? _d : 0);
                    continue;
                }
                // advance
                if (c.turning) {
                    c.tt += (c.v * dt) / c.tlen;
                    if (c.tt >= 1) {
                        c.turning = false;
                        c.onX = c.nOnX;
                        c.line = c.nLine;
                        c.seg = c.nSeg;
                        c.dir = c.nDir;
                        c.lane = c.nLane;
                        c.len = this.segLen(c.onX, c.line, c.seg);
                        c.s = (c.tt - 1) * c.tlen;
                        c.lat = this.laneOff(c.onX, c.line, c.lane);
                    }
                }
                else {
                    c.s += c.v * dt;
                    if (c.s >= c.len) {
                        this.chooseNext(c);
                        this.beginTurn(c);
                        c.tt = (c.s - c.len) / c.tlen;
                    }
                }
                // world pose
                const ox = c.x, oz = c.z;
                if (c.turning) {
                    const t = ND.clamp(c.tt, 0, 1), A = (1 - t) * (1 - t), B = 2 * (1 - t) * t, D = t * t;
                    c.x = A * c.p0x + B * c.p1x + D * c.p2x;
                    c.z = A * c.p0z + B * c.p1z + D * c.p2z;
                    const dx = 2 * (1 - t) * (c.p1x - c.p0x) + 2 * t * (c.p2x - c.p1x), dz = 2 * (1 - t) * (c.p1z - c.p0z) + 2 * t * (c.p2z - c.p1z);
                    if (dx * dx + dz * dz > 1e-6)
                        c.yaw = Math.atan2(dx, dz);
                }
                else {
                    c.lat = ND.damp(c.lat, this.laneOff(c.onX, c.line, c.lane), 1.6, dt);
                    this.pos(c.onX, c.line, c.seg, c.dir, c.s, c.lat, this.tmp);
                    c.x = this.tmp.x;
                    c.z = this.tmp.z;
                    const yaw = c.onX ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
                    const lateralV = dt > 0 ? ((c.x - ox) * Math.cos(yaw) - (c.z - oz) * Math.sin(yaw)) / dt : 0;
                    c.yaw = yaw + ND.clamp(lateralV * 0.05, -0.2, 0.2);
                }
            }
            void L;
            // highway loop
            const P = this.hw.path, hl = P.length;
            const lanes = [1.75, 5.25, -1.75, -5.25];
            for (const h of this.hcars) {
                if (!h.active || !this.enabled)
                    continue;
                const fwd = h.lane < 2 ? 1 : -1;
                let gap = 999, lv = 0;
                for (const o of this.hcars) {
                    if (o === h || !o.active || o.lane !== h.lane)
                        continue;
                    let d = (o.s - h.s) * fwd;
                    d = ((d % hl) + hl) % hl;
                    if (d - 5 < gap) {
                        gap = d - 5;
                        lv = o.v;
                    }
                }
                for (const ob of obstacles) {
                    const dx = ob.x - h.x, dz = ob.z - h.z, hx = Math.sin(h.yaw), hz = Math.cos(h.yaw), along = dx * hx + dz * hz, lat = Math.abs(dx * hz - dz * hx);
                    if (along > 0 && along < 50 && lat < ob.r + 1.2 && Math.abs(ob.y - h.y) < 2.5) {
                        const g = along - 2.4 - ob.r;
                        if (g < gap) {
                            gap = Math.max(0, g);
                            lv = 0;
                        }
                    }
                }
                const sStar = 2.5 + Math.max(0, h.v * 1.0 + (h.v * (h.v - lv)) / (2 * Math.sqrt(2.5 * 4)));
                const acc = ND.clamp(2.5 * (1 - Math.pow(h.v / h.v0, 4) - Math.pow(sStar / Math.max(gap, 0.1), 2)), -9, 2.5);
                h.v = Math.max(0, h.v + acc * dt);
                h.brake = ND.damp(h.brake, acc < -0.8 ? 1 : 0, 10, dt);
                h.s = (h.s + h.v * dt * fwd + hl) % hl;
                P.at(h.s, lanes[h.lane], this.tmp);
                h.x = this.tmp.x;
                h.z = this.tmp.z;
                h.y = this.hw.height(h.x, h.z);
                h.yaw = Math.atan2(this.tmp.tx * fwd, this.tmp.tz * fwd);
            }
            // instance matrices
            const ba = this.brakeAttr;
            for (const c of this.cars) {
                const m = this.meshes[c.kind];
                if (!c.active || !this.enabled) {
                    m.setMatrixAt(c.idx, this.hidden);
                    continue;
                }
                this.q.setFromAxisAngle(this.up, c.yaw);
                ND.M1.compose(this.pv.set(c.x, 0, c.z), this.q, this.sc);
                m.setMatrixAt(c.idx, ND.M1);
                ba[c.kind].setX(c.idx, c.brake);
            }
            for (const h of this.hcars) {
                const m = this.meshes[h.kind];
                if (!h.active || !this.enabled) {
                    m.setMatrixAt(h.idx, this.hidden);
                    continue;
                }
                const pitch = -Math.atan2(this.hw.height(h.x + Math.sin(h.yaw) * 2, h.z + Math.cos(h.yaw) * 2) - h.y, 2);
                ND.E1.set(pitch, h.yaw, 0, 'YXZ');
                this.q.setFromEuler(ND.E1);
                ND.M1.compose(this.pv.set(h.x, h.y, h.z), this.q, this.sc);
                m.setMatrixAt(h.idx, ND.M1);
                ba[h.kind].setX(h.idx, h.brake);
            }
            for (let k = 0; k < 3; k++) {
                this.meshes[k].instanceMatrix.needsUpdate = true;
                ba[k].needsUpdate = true;
            }
        }
        /** nearby NPC cars for player collision */
        near(x, z, r, out) {
            out.length = 0;
            for (const c of this.cars)
                if (c.active && Math.abs(c.x - x) < r && Math.abs(c.z - z) < r)
                    out.push(c);
        }
        nearHw(x, z, y, r, out) {
            for (const h of this.hcars)
                if (h.active && Math.abs(h.x - x) < r && Math.abs(h.z - z) < r && Math.abs(h.y - y) < 2.5)
                    out.push(h);
        }
        /** positions for the minimap */
        forEach(fn) { for (const c of this.cars)
            if (c.active)
                fn(c.x, c.z); for (const h of this.hcars)
            if (h.active)
                fn(h.x, h.z); }
        dispose() { this.meshes.forEach((m) => m.geometry.dispose()); this.group.clear(); }
    }
    Traffic.MAX = 130;
    Traffic.HMAX = 48;
    ND.Traffic = Traffic;
})(ND || (ND = {}));
/* HUD: heading-up minimap, speedometer, FPS counter, prompts, toasts, hints. */
var ND;
(function (ND) {
    const $ = (id) => document.getElementById(id);
    class Hud {
        constructor() {
            this.mini = $('mini');
            this.mctx = this.mini.getContext('2d');
            this.speedo = $('speedo');
            this.sctx = this.speedo.getContext('2d');
            this.base = null;
            this.baseScale = 1;
            this.baseX0 = 0;
            this.baseZ0 = 0;
            this.toastT = 0;
            this.fpsN = 0;
            this.fpsT = 0;
            this.fps = 0;
            this.miniT = 0;
            this.showFps = true;
            this.bigMap = false;
        }
        show(on) { $('hud').classList.toggle('hidden', !on); }
        toast(msg, secs = 2.6) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); this.toastT = secs; }
        prompt(text) { const p = $('prompt'); if (text) {
            $('prompt-t').textContent = text;
            p.classList.add('on');
        }
        else
            p.classList.remove('on'); }
        hint(html) { const h = $('hint'); if (h.innerHTML !== html)
            h.innerHTML = html; }
        mode(label, district) { const m = $('mode-chip'); if (m.textContent !== label)
            m.textContent = label; const d = $('district'); if (d.textContent !== district)
            d.textContent = district; }
        cross(on) { $('cross').style.display = on ? 'block' : 'none'; }
        toggleMap() { this.bigMap = !this.bigMap; $('mini-wrap').classList.toggle('big', this.bigMap); }
        /** pre-render the static city layer for the minimap */
        bakeMap(c) {
            const L = c.layout, S = 1400, pad = 70;
            const x0 = L.minX - pad, z0 = L.minZ - pad, W = Math.max(L.maxX - L.minX, L.maxZ - L.minZ) + pad * 2;
            const cv = document.createElement('canvas');
            cv.width = cv.height = S;
            const g = cv.getContext('2d');
            const sx = (x) => ((x - x0) / W) * S, sz = (z) => ((z - z0) / W) * S, sl = (l) => (l / W) * S;
            g.fillStyle = '#0a0d18';
            g.fillRect(0, 0, S, S);
            // roads
            g.fillStyle = '#1c2336';
            for (const r of L.roadsX)
                g.fillRect(sx(r.pos - r.width / 2), sz(L.minZ - 60), sl(r.width), sl(L.maxZ - L.minZ + 120));
            for (const r of L.roadsZ)
                g.fillRect(sx(L.minX - 60), sz(r.pos - r.width / 2), sl(L.maxX - L.minX + 120), sl(r.width));
            // blocks + buildings
            for (const b of [...L.blocks, ...L.outer]) {
                g.fillStyle = b.kind === 'plaza' ? '#16304a' : b.kind === 'park' ? '#122c26' : '#121624';
                g.fillRect(sx(b.x0), sz(b.z0), sl(b.x1 - b.x0), sl(b.z1 - b.z0));
            }
            for (const b of c.buildings.buildings) {
                if (Math.abs(b.cx) > L.maxX + 80 || Math.abs(b.cz) > L.maxZ + 80)
                    continue;
                g.fillStyle = b.h > 120 ? '#2c3554' : '#232a42';
                g.beginPath();
                b.poly.forEach((p, i) => (i ? g.lineTo(sx(p.x), sz(p.z)) : g.moveTo(sx(p.x), sz(p.z))));
                g.closePath();
                g.fill();
            }
            // highway + rail
            const loop = (p, col, w) => { g.strokeStyle = col; g.lineWidth = sl(w); g.beginPath(); for (let i = 0; i < p.xs.length; i += 3)
                (i ? g.lineTo(sx(p.xs[i]), sz(p.zs[i])) : g.moveTo(sx(p.xs[i]), sz(p.zs[i]))); g.closePath(); g.stroke(); };
            loop(c.highway.path, 'rgba(255,138,31,0.75)', 9);
            loop(c.rail.path, 'rgba(154,91,255,0.7)', 4);
            this.base = cv;
            this.baseScale = S / W;
            this.baseX0 = x0;
            this.baseZ0 = z0;
        }
        /** draw the city map into any canvas (used by the info-kiosk guide too) */
        drawMap(ctx, size, cx, cz, heading, radius, round, marks, player, car) {
            if (!this.base)
                return;
            const g = ctx;
            g.save();
            g.clearRect(0, 0, size, size);
            if (round) {
                g.beginPath();
                g.arc(size / 2, size / 2, size / 2 - 1, 0, ND.TAU);
                g.clip();
            }
            g.fillStyle = '#070912';
            g.fillRect(0, 0, size, size);
            const k = size / 2 / radius;
            g.translate(size / 2, size / 2);
            g.rotate(heading);
            g.scale(k, k);
            g.translate(-cx, -cz);
            g.drawImage(this.base, this.baseX0, this.baseZ0, this.base.width / this.baseScale, this.base.height / this.baseScale);
            for (const m of marks) {
                g.fillStyle = m.c;
                g.fillRect(m.x - m.r, m.z - m.r, m.r * 2, m.r * 2);
            }
            if (car) {
                g.fillStyle = '#1fe0ff';
                g.shadowColor = '#1fe0ff';
                g.shadowBlur = 8;
                g.beginPath();
                g.arc(car.x, car.z, 5 / k * 1.2, 0, ND.TAU);
                g.fill();
                g.shadowBlur = 0;
            }
            // player arrow
            g.translate(player.x, player.z);
            g.rotate(-player.yaw + Math.PI);
            const a = 9 / k;
            g.fillStyle = '#ffffff';
            g.shadowColor = '#ff2fb8';
            g.shadowBlur = 10;
            g.beginPath();
            g.moveTo(0, -a);
            g.lineTo(a * 0.65, a * 0.7);
            g.lineTo(0, a * 0.35);
            g.lineTo(-a * 0.65, a * 0.7);
            g.closePath();
            g.fill();
            g.restore();
            if (round) {
                // north marker on the rim
                const ang = heading - Math.PI / 2;
                g.save();
                g.fillStyle = '#ff2fb8';
                g.font = '700 22px Bahnschrift, Segoe UI, sans-serif';
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.fillText('N', size / 2 + Math.cos(ang) * (size / 2 - 18), size / 2 + Math.sin(ang) * (size / 2 - 18));
                g.restore();
                g.strokeStyle = 'rgba(31,224,255,0.25)';
                g.lineWidth = 2;
                g.beginPath();
                g.arc(size / 2, size / 2, size / 2 - 2, 0, ND.TAU);
                g.stroke();
            }
        }
        update(dt, game) {
            // fps
            this.fpsN++;
            this.fpsT += dt;
            if (this.fpsT >= 0.5) {
                this.fps = this.fpsN / this.fpsT;
                this.fpsN = 0;
                this.fpsT = 0;
                const f = $('fps');
                f.textContent = Math.round(this.fps) + ' fps';
                f.style.display = this.showFps ? 'block' : 'none';
            }
            if (this.toastT > 0) {
                this.toastT -= dt;
                if (this.toastT <= 0)
                    $('toast').classList.remove('on');
            }
            // minimap at ~20 Hz
            this.miniT -= dt;
            if (this.miniT <= 0) {
                this.miniT = 0.05;
                const driving = game.mode === 'drive', P = game.vehicle.phys, W = game.walker;
                const px = driving ? P.x : W.x, pz = driving ? P.z : W.z, yaw = driving ? P.yaw : W.yaw;
                const marks = [];
                game.traffic.forEach((x, z) => marks.push({ x, z, c: 'rgba(255,255,255,0.55)', r: 1.6 }));
                game.flyers.forEach((x, z) => marks.push({ x, z, c: 'rgba(31,224,255,0.6)', r: 1.6 }));
                const radius = (this.bigMap ? 1.6 : 1) * (driving ? ND.clamp(170 + P.speed * 4, 170, 420) : 140);
                this.drawMap(this.mctx, 360, px, pz, yaw - Math.PI, radius, true, marks, { x: px, z: pz, yaw }, driving ? null : { x: P.x, z: P.z });
            }
            // speedometer
            const sp = $('speedo'), driving = game.mode === 'drive';
            sp.classList.toggle('on', driving);
            if (driving)
                this.drawSpeedo(game.vehicle);
        }
        drawSpeedo(v) {
            const g = this.sctx, P = v.phys, W = 440, H = 300;
            g.clearRect(0, 0, W, H);
            const cx = 230, cy = 190, R = 150, a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
            const kmh = P.speed * 3.6, k = ND.clamp(kmh / 360, 0, 1), rpm = ND.clamp((P.rpm - 900) / 7400, 0, 1);
            g.lineCap = 'round';
            g.lineWidth = 10;
            g.strokeStyle = 'rgba(255,255,255,0.08)';
            g.beginPath();
            g.arc(cx, cy, R, a0, a1);
            g.stroke();
            const grd = g.createLinearGradient(cx - R, 0, cx + R, 0);
            grd.addColorStop(0, '#1fe0ff');
            grd.addColorStop(1, '#ff2fb8');
            g.strokeStyle = grd;
            g.shadowColor = '#1fe0ff';
            g.shadowBlur = 14;
            g.beginPath();
            g.arc(cx, cy, R, a0, a0 + (a1 - a0) * k);
            g.stroke();
            g.shadowBlur = 0;
            // rpm inner arc
            g.lineWidth = 5;
            g.strokeStyle = 'rgba(255,255,255,0.07)';
            g.beginPath();
            g.arc(cx, cy, R - 22, a0, a1);
            g.stroke();
            g.strokeStyle = rpm > 0.88 ? '#ff3a6e' : 'rgba(232,242,255,0.75)';
            g.beginPath();
            g.arc(cx, cy, R - 22, a0, a0 + (a1 - a0) * rpm);
            g.stroke();
            // ticks
            g.strokeStyle = 'rgba(255,255,255,0.35)';
            g.lineWidth = 2;
            for (let i = 0; i <= 12; i++) {
                const a = a0 + ((a1 - a0) * i) / 12;
                g.beginPath();
                g.moveTo(cx + Math.cos(a) * (R + 10), cy + Math.sin(a) * (R + 10));
                g.lineTo(cx + Math.cos(a) * (R + 18), cy + Math.sin(a) * (R + 18));
                g.stroke();
            }
            g.textAlign = 'center';
            g.fillStyle = '#ffffff';
            g.font = '700 70px Bahnschrift, Segoe UI, sans-serif';
            g.fillText(String(Math.round(kmh)), cx, cy + 6);
            g.font = '600 18px Bahnschrift, Segoe UI, sans-serif';
            g.fillStyle = '#8ea3c0';
            g.fillText('KM/H', cx, cy + 34);
            g.font = '700 36px Bahnschrift, Segoe UI, sans-serif';
            g.fillStyle = P.hoverK > 0.5 ? '#38ffb0' : '#ff2fb8';
            g.fillText(P.gearLabel, cx, cy - 58);
            // nitro bar
            g.fillStyle = 'rgba(255,255,255,0.08)';
            g.fillRect(cx - 70, cy + 52, 140, 7);
            g.fillStyle = P.nitroOn ? '#ffffff' : '#1fe0ff';
            g.fillRect(cx - 70, cy + 52, 140 * P.nitro, 7);
            g.font = '600 14px Bahnschrift, Segoe UI, sans-serif';
            g.fillStyle = '#8ea3c0';
            g.fillText(P.hoverK > 0.5 ? 'HOVER · ALT ' + Math.round(P.y - P.ground) + ' m' : P.drifting ? 'DRIFT' : 'NITRO', cx, cy + 80);
        }
    }
    ND.Hud = Hud;
})(ND || (ND = {}));
/* Everything outside the 3D view: loading screen, main menu, the city-control dashboard,
   settings, controls guide, the info-kiosk city guide, the arcade mini-game and the
   paused overlay. Every button here is wired to a real action. */
var ND;
(function (ND) {
    const $ = (id) => document.getElementById(id);
    const TIPS = [
        'Hold Space while turning to kick the tail out.',
        'Vending machines charge your sprint for 30 seconds.',
        'Press H in the car to lift off. Space climbs, Ctrl or Q descends.',
        'Info kiosks show the whole city map.',
        'C cycles cockpit, chase, cinematic and top-down cameras.',
        'Every seed builds a different city.',
        'The highway ramps rise from the middle of the boulevards.'
    ];
    const DISTRICT_TEXT = [
        'Glass towers, the Arcology and the biggest screens in the city. The elevated highway rings it.',
        'Packed shopfronts, food stalls and hanging signs. The best part of the city on foot.',
        'Residential towers with thousands of lit windows and quiet alleys between them.',
        'Warehouses, steam vents and the rail line along the edge of the city.'
    ];
    class Panels {
        constructor(g) {
            this.g = g;
            this.tipI = 0;
            this.tipT = 0;
            this.dashOpen = false;
            this.arc = { on: false, x: 0, dir: 1, speed: 0.55, g0: 0.4, gw: 0.18, score: 0, best: 0, raf: 0, last: 0 };
            try {
                this.arc.best = Number(localStorage.getItem('neon-district.arcade') || 0) || 0;
            }
            catch (_) { /* ignore */ }
            this.bindMenu();
            this.bindDash();
            this.bindSettings();
            this.bindModals();
            this.bindArcade();
            this.syncDash();
            this.syncSettings();
        }
        /* ---------- loading + menu ---------- */
        loading(on, k, label) {
            const el = $('loading');
            if (on) {
                el.classList.add('show');
                el.classList.remove('fade');
            }
            else {
                el.classList.add('fade');
                setTimeout(() => { if (!this.g.busy)
                    el.classList.remove('show'); }, 450);
            }
            $('load-bar').style.width = Math.round(ND.clamp(k, 0, 1) * 100) + '%';
            $('load-step').textContent = label;
            const now = performance.now();
            if (now - this.tipT > 2600) {
                this.tipT = now;
                $('load-tip').textContent = TIPS[this.tipI++ % TIPS.length];
            }
        }
        menu(on) {
            $('menu').classList.toggle('show', on);
            if (on) {
                $('seed-in').value = this.g.params.seed;
                this.closeModals();
                this.toggleDash(false);
                $('paused').classList.add('hidden');
            }
        }
        bindMenu() {
            const g = this.g, seed = $('seed-in');
            seed.value = g.params.seed;
            $('btn-play').addEventListener('click', () => { g.sound.start(); g.sound.ui(); g.play(); });
            $('btn-dice').addEventListener('click', () => { seed.value = ND.randomSeed(); g.sound.start(); g.sound.ui(); });
            $('btn-gen').addEventListener('click', () => { g.sound.start(); g.sound.ui(); this.regen(seed.value); });
            seed.addEventListener('keydown', (e) => { if (e.key === 'Enter')
                this.regen(seed.value); });
            $('btn-controls').addEventListener('click', () => this.openModal('controls'));
            $('btn-settings').addEventListener('click', () => this.openModal('settings'));
            // paused overlay
            $('pz-dash').addEventListener('click', () => { $('paused').classList.add('hidden'); this.toggleDash(true); });
            $('pz-settings').addEventListener('click', () => this.openModal('settings'));
            $('pz-controls').addEventListener('click', () => this.openModal('controls'));
            $('pz-menu').addEventListener('click', () => { $('paused').classList.add('hidden'); g.toMenu(); });
            $('paused').addEventListener('click', (e) => { if (e.target.closest('button'))
                return; $('paused').classList.add('hidden'); g.input.lock(); });
            g.canvas.addEventListener('click', () => { if (g.playing && !g.input.locked && !this.modalOpen()) {
                g.sound.start();
                if (this.dashOpen)
                    this.toggleDash(false);
                g.input.lock();
            } });
        }
        regen(seed) {
            const s = (seed || '').trim().toUpperCase().slice(0, 24) || ND.randomSeed();
            this.g.generate(s).then(() => { this.g.hud.toast('City ' + s + ' generated: ' + this.g.city.buildings.buildings.length + ' buildings', 3); $('seed-in').value = s; $('d-seed').value = s; });
        }
        /** pointer lock lost: offer the paused overlay unless a panel took the mouse */
        lockChanged(locked) {
            if (locked) {
                $('paused').classList.add('hidden');
                return;
            }
            if (this.g.playing && !this.modalOpen() && !this.dashOpen)
                $('paused').classList.remove('hidden');
        }
        /* ---------- dashboard ---------- */
        toggleDash(open = !this.dashOpen) {
            this.dashOpen = open;
            $('dash').classList.toggle('open', open);
            if (open) {
                this.g.input.unlock();
                $('paused').classList.add('hidden');
                this.syncDash();
            }
            else if (this.g.playing && !this.modalOpen())
                this.g.input.lock();
        }
        syncDash() {
            const p = this.g.params;
            $('d-seed').value = p.seed;
            const sl = [['d-dens', p.density], ['d-hv', p.heightVar], ['d-neon', p.neon], ['d-rain', p.rain], ['d-fog', p.fog], ['d-traf', p.traffic], ['d-peds', p.peds]];
            for (const [id, v] of sl) {
                const el = $(id);
                el.value = String(v);
                this.out(el);
            }
            const tg = [['t-fly', p.fly], ['t-traf', p.traf], ['t-peds', p.pedsOn], ['t-rain', p.rainOn], ['t-amb', p.amb]];
            for (const [id, v] of tg)
                $(id).checked = v;
            this.seg('d-day', p.day ? 'day' : 'night');
            document.querySelectorAll('#v-paint button').forEach((b, i) => b.classList.toggle('on', i === p.paint));
            document.querySelectorAll('#v-accent button').forEach((b, i) => b.classList.toggle('on', i === p.accent));
        }
        out(el) {
            const b = el.parentElement.querySelector('b');
            if (!b)
                return;
            const v = Number(el.value);
            b.textContent = el.id === 's-fov' ? v + '°' : el.id === 's-sens' ? v.toFixed(2) + '×' : Math.round(v * 100) + '%';
        }
        seg(id, v) { $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); }
        bindDash() {
            const g = this.g, p = g.params;
            $('dash-btn').addEventListener('click', () => this.toggleDash());
            $('dash-x').addEventListener('click', () => this.toggleDash(false));
            const seed = $('d-seed');
            $('d-dice').addEventListener('click', () => { seed.value = ND.randomSeed(); g.sound.ui(); });
            $('d-regen').addEventListener('click', () => { g.sound.ui(); this.regen(seed.value); });
            seed.addEventListener('keydown', (e) => { if (e.key === 'Enter')
                this.regen(seed.value); });
            const slider = (id, live, commit) => {
                const el = $(id);
                el.addEventListener('input', () => { this.out(el); live(Number(el.value)); });
                el.addEventListener('change', () => { if (commit)
                    commit(Number(el.value)); g.save(); });
            };
            // structure sliders rebuild the city when released
            slider('d-dens', (v) => (p.density = v), () => this.regen(p.seed));
            slider('d-hv', (v) => (p.heightVar = v), () => this.regen(p.seed));
            slider('d-neon', (v) => { p.neon = v; g.applyLook(); });
            slider('d-rain', (v) => { p.rain = v; if (v > 0)
                p.rainOn = true; $('t-rain').checked = p.rainOn; g.applyLook(); });
            slider('d-fog', (v) => { p.fog = v; g.applyLook(); });
            slider('d-traf', (v) => (p.traffic = v), (v) => { const P = g.vehicle.phys; g.traffic.setDensity(v, P.x, P.z); });
            slider('d-peds', (v) => (p.peds = v), (v) => g.peds.setDensity(v));
            $('d-day').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { p.day = b.dataset.v === 'day'; this.seg('d-day', p.day ? 'day' : 'night'); g.sound.ui(); g.save(); }));
            const toggle = (id, set) => { const el = $(id); el.addEventListener('change', () => { set(el.checked); g.applyLook(); g.save(); }); };
            toggle('t-fly', (v) => (p.fly = v));
            toggle('t-traf', (v) => (p.traf = v));
            toggle('t-peds', (v) => (p.pedsOn = v));
            toggle('t-rain', (v) => (p.rainOn = v));
            toggle('t-amb', (v) => (p.amb = v));
            document.querySelectorAll('[data-cam]').forEach((b) => b.addEventListener('click', () => { g.sound.ui(); g.camButton(b.dataset.cam); }));
            $('v-spawn').addEventListener('click', () => g.spawnCarHere());
            $('v-reset').addEventListener('click', () => g.resetCar());
            $('v-hover').addEventListener('click', () => g.toggleHover());
            $('v-cam').addEventListener('click', () => { g.sound.ui(); g.cycleCarCam(); });
            const sw = (host, list, pick) => {
                const el = $(host);
                el.innerHTML = '';
                list.forEach((c, i) => { const b = document.createElement('button'); b.style.background = c; b.title = c; b.setAttribute('aria-label', (host === 'v-paint' ? 'Paint ' : 'Neon accent ') + c); b.addEventListener('click', () => { pick(i); g.sound.ui(); this.syncDash(); }); el.appendChild(b); });
            };
            sw('v-paint', ND.PAINTS, (i) => g.setPaint(i));
            sw('v-accent', ND.ACCENTS, (i) => g.setAccent(i));
        }
        /* ---------- settings ---------- */
        syncSettings() {
            const s = this.g.settings;
            this.seg('s-q', s.quality);
            const sl = [['s-sens', s.sens], ['s-fov', s.fov], ['s-vol', s.vol]];
            for (const [id, v] of sl) {
                const el = $(id);
                el.value = String(v);
                this.out(el);
            }
            $('s-inv').checked = s.invert;
            $('s-refl').checked = s.refl;
            $('s-music').checked = s.music;
            $('s-fps').checked = s.fps;
        }
        bindSettings() {
            const g = this.g, s = g.settings;
            $('s-q').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { s.quality = b.dataset.v; g.renderer.setQuality(s.quality); this.seg('s-q', s.quality); g.save(); g.sound.ui(); }));
            const slider = (id, set) => { const el = $(id); el.addEventListener('input', () => { this.out(el); set(Number(el.value)); g.applyLook(); }); el.addEventListener('change', () => g.save()); };
            slider('s-sens', (v) => (s.sens = v));
            slider('s-fov', (v) => (s.fov = v));
            slider('s-vol', (v) => (s.vol = v));
            const toggle = (id, set) => { const el = $(id); el.addEventListener('change', () => { set(el.checked); g.applyLook(); g.save(); }); };
            toggle('s-inv', (v) => (s.invert = v));
            toggle('s-refl', (v) => (s.refl = v));
            toggle('s-music', (v) => (s.music = v));
            toggle('s-fps', (v) => (s.fps = v));
        }
        /* ---------- modals ---------- */
        modalOpen() { return !!document.querySelector('.modal:not(.hidden)'); }
        openModal(id) {
            this.closeModals(true);
            $(id).classList.remove('hidden');
            $('paused').classList.add('hidden');
            this.g.input.enabled = false;
            this.g.input.unlock();
            if (id === 'settings')
                this.syncSettings();
        }
        closeModals(silent = false) {
            const was = this.modalOpen();
            document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
            this.arcStop();
            this.g.input.enabled = true;
            if (was && !silent && this.g.playing && !this.dashOpen)
                this.g.input.lock();
        }
        bindModals() {
            document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { this.g.sound.ui(); this.closeModals(); }));
            document.querySelectorAll('.modal').forEach((m) => m.addEventListener('mousedown', (e) => { if (e.target === m)
                this.closeModals(); }));
            window.addEventListener('keydown', (e) => {
                if (e.code === 'Escape' && this.modalOpen()) {
                    e.preventDefault();
                    this.closeModals();
                }
                else if (e.code === 'F1' && !this.g.playing) {
                    e.preventDefault();
                    this.openModal('controls');
                }
            });
        }
        /* ---------- info kiosk: city guide ---------- */
        openGuide() {
            const g = this.g, L = g.city.layout, W = g.walker, d = L.districtAt(W.x, W.z);
            this.openModal('guide');
            $('guide-t').textContent = 'City guide · ' + ND.DISTRICT_NAMES[d];
            const c = $('guide-map'), ctx = c.getContext('2d');
            const marks = [];
            for (const it of g.city.streets.interactables)
                marks.push({ x: it.x, z: it.z, c: it.kind === 'vending' ? '#ff2fb8' : it.kind === 'kiosk' ? '#1fe0ff' : it.kind === 'stall' ? '#ffb020' : '#9a5bff', r: 4 });
            g.hud.drawMap(ctx, 420, 0, 0, 0, L.half + 70, false, marks, { x: W.x, z: W.z, yaw: W.yaw }, { x: g.vehicle.phys.x, z: g.vehicle.phys.z });
            const n = g.city.streets.interactables, count = (k) => n.filter((i) => i.kind === k).length;
            $('guide-text').innerHTML =
                '<p><b>You are in ' + ND.DISTRICT_NAMES[d] + '.</b> ' + DISTRICT_TEXT[d] + '</p>' +
                    '<p><b>Districts:</b> ' + ND.DISTRICT_NAMES.map((x, i) => (i === d ? '<b>' + x + '</b>' : x)).join(' · ') + '</p>' +
                    '<p><span style="color:#1fe0ff">●</span> ' + count('kiosk') + ' info kiosks &nbsp; <span style="color:#ff2fb8">●</span> ' + count('vending') + ' vending machines &nbsp; <span style="color:#ffb020">●</span> ' + count('stall') + ' food stalls &nbsp; <span style="color:#9a5bff">●</span> ' + count('arcade') + ' arcade cabinets</p>' +
                    '<p><b>Getting around:</b> your ' + ND.CAR_NAME + ' is the cyan dot. The orange ring is the elevated highway; its ramps rise from the boulevards. The purple loop is the sky rail.</p>' +
                    '<p><b>City:</b> seed ' + g.params.seed + ', ' + g.city.buildings.buildings.length + ' buildings.</p>';
        }
        /* ---------- arcade: NEON RUNNER ---------- */
        openArcade() {
            this.openModal('arcade');
            this.arc.score = 0;
            this.arcDraw();
            $('arc-go').textContent = 'Start';
        }
        bindArcade() {
            $('arc-go').addEventListener('click', () => this.arcPress());
            $('arcade').querySelector('.arc-track').addEventListener('mousedown', () => this.arcPress());
            window.addEventListener('keydown', (e) => { if (e.code === 'Space' && !$('arcade').classList.contains('hidden')) {
                e.preventDefault();
                this.arcPress();
            } });
        }
        arcPress() {
            const a = this.arc, g = this.g;
            if (!a.on) { // start a run
                a.on = true;
                a.score = 0;
                a.speed = 0.55;
                a.x = 0;
                a.dir = 1;
                this.arcGate();
                a.last = performance.now();
                $('arc-go').textContent = 'Stop';
                const step = (now) => {
                    if (!a.on)
                        return;
                    const dt = Math.min(0.05, (now - a.last) / 1000);
                    a.last = now;
                    a.x += a.dir * a.speed * dt;
                    if (a.x > 1) {
                        a.x = 1;
                        a.dir = -1;
                    }
                    if (a.x < 0) {
                        a.x = 0;
                        a.dir = 1;
                    }
                    this.arcDraw();
                    a.raf = requestAnimationFrame(step);
                };
                a.raf = requestAnimationFrame(step);
                g.sound.beep(660);
                return;
            }
            const hit = a.x >= a.g0 && a.x <= a.g0 + a.gw;
            if (hit) {
                a.score++;
                g.sound.beep(880 + a.score * 110);
                if (a.score >= 5) {
                    this.arcEnd(true);
                    return;
                }
                a.speed *= 1.38;
                a.gw *= 0.85;
                this.arcGate();
            }
            else
                this.arcEnd(false);
            this.arcDraw();
        }
        arcGate() { const a = this.arc; if (a.score === 0)
            a.gw = 0.18; a.g0 = 0.08 + Math.random() * (0.84 - a.gw); }
        arcEnd(win) {
            const a = this.arc, g = this.g;
            a.on = false;
            cancelAnimationFrame(a.raf);
            if (a.score > a.best) {
                a.best = a.score;
                try {
                    localStorage.setItem('neon-district.arcade', String(a.best));
                }
                catch (_) { /* ignore */ }
            }
            $('arc-go').textContent = 'Play again';
            g.sound.beep(win ? 1320 : 220);
            g.hud.toast(win ? 'NEON RUNNER: perfect run, 5 of 5' : 'NEON RUNNER: ' + a.score + ' of 5', 2.5);
            this.arcDraw();
        }
        arcStop() { if (this.arc.on) {
            this.arc.on = false;
            cancelAnimationFrame(this.arc.raf);
        } }
        arcDraw() {
            const a = this.arc;
            $('arc-gate').style.left = (a.g0 * 100) + '%';
            $('arc-gate').style.width = (a.gw * 100) + '%';
            $('arc-run').style.left = 'calc(' + (a.x * 100) + '% - ' + (a.x * 12) + 'px)';
            $('arc-score').textContent = a.score + ' / 5';
            $('arc-best').textContent = 'Best ' + a.best + ' / 5';
        }
    }
    ND.Panels = Panels;
})(ND || (ND = {}));
/* One camera, many rigs: first/third-person on foot, cockpit / chase / cinematic /
   top-down in the car, aerial drone, menu flyover. Switching blends position, rotation
   and FOV over ~0.8 s so every change of view is seamless. */
var ND;
(function (ND) {
    ND.CAR_CAMS = ['cockpit', 'chase', 'cinematic', 'top'];
    ND.CAM_NAMES = { fp: 'First person', tp: 'Third person', cockpit: 'Cockpit', chase: 'Chase', cinematic: 'Cinematic', top: 'Top-down', aerial: 'Aerial', menu: 'Flyover' };
    class CameraRig {
        constructor(aspect) {
            this.mode = 'menu';
            this.fromPos = new THREE.Vector3();
            this.fromQuat = new THREE.Quaternion();
            this.fromFov = 70;
            this.blend = 1;
            this.blendDur = 0.8;
            this.pos = new THREE.Vector3();
            this.quat = new THREE.Quaternion();
            this.fov = 70;
            this.chasePos = new THREE.Vector3();
            this.chaseInit = false;
            this.lookYaw = 0;
            this.lookPitch = 0; // free-look offsets (cockpit / chase)
            this.tpYaw = 0;
            this.tpPitch = 0.25;
            this.tpDist = 4.2;
            this.aerial = { yaw: 0.6, pitch: 1.15, dist: 640, tx: 0, tz: 0 };
            this.cine = 0;
            this.cineShot = 0;
            this.cineT = 0;
            this.shake = 0;
            this.baseFov = 72;
            this.m = new THREE.Matrix4();
            this.tmpQ = new THREE.Quaternion();
            this.up = new THREE.Vector3(0, 1, 0);
            this.v = new THREE.Vector3();
            this.w = new THREE.Vector3();
            this.e = new THREE.Euler();
            this.cam = new THREE.PerspectiveCamera(72, aspect, 0.08, 6000);
        }
        set(mode, instant = false) {
            if (mode === this.mode && !instant)
                return;
            this.fromPos.copy(this.cam.position);
            this.fromQuat.copy(this.cam.quaternion);
            this.fromFov = this.cam.fov;
            this.mode = mode;
            this.blend = instant ? 1 : 0;
            this.chaseInit = false;
            this.lookYaw = this.lookPitch = 0;
            if (mode === 'cinematic') {
                this.cineShot = 0;
                this.cineT = 0;
            }
        }
        lookAt(p, target, up = this.up) {
            this.pos.copy(p);
            this.m.lookAt(p, target, up);
            this.quat.setFromRotationMatrix(this.m);
        }
        update(dt, t, ctx) {
            const W = ctx.walker, P = ctx.car.phys, root = ctx.car.model.root;
            const sp = P.speed;
            let fov = this.baseFov;
            switch (this.mode) {
                case 'fp': {
                    W.head(this.v);
                    this.pos.copy(this.v);
                    this.e.set(W.pitch, W.yaw + Math.PI, W.lean, 'YXZ');
                    this.quat.setFromEuler(this.e);
                    fov = this.baseFov + ND.clamp(W.speed - 4.5, 0, 3) * 1.6;
                    break;
                }
                case 'tp': {
                    this.tpYaw = W.yaw;
                    this.tpPitch = ND.clamp(-W.pitch * 0.8 + 0.22, -0.3, 1.1);
                    this.tpDist = ND.clamp(this.tpDist + ctx.wheel * 0.5, 2.2, 9);
                    const target = this.w.set(W.x, W.y + 1.55, W.z);
                    const cx = -Math.sin(this.tpYaw) * Math.cos(this.tpPitch), cz = -Math.cos(this.tpYaw) * Math.cos(this.tpPitch), cyy = Math.sin(this.tpPitch);
                    // pull in against walls
                    let d = this.tpDist;
                    for (let s = 0.4; s < this.tpDist; s += 0.35) {
                        const px = target.x + cx * s + Math.cos(this.tpYaw) * 0.45, pz = target.z + cz * s - Math.sin(this.tpYaw) * 0.45, py = target.y + cyy * s;
                        if (!ctx.col.free(px, pz, 0.2, py - 0.2, py + 0.2) || py < ctx.col.groundAt(px, pz, py + 0.2, 0) + 0.2) {
                            d = Math.max(0.6, s - 0.35);
                            break;
                        }
                    }
                    this.v.set(target.x + cx * d + Math.cos(this.tpYaw) * 0.45, target.y + cyy * d, target.z + cz * d - Math.sin(this.tpYaw) * 0.45);
                    this.lookAt(this.v, target.set(target.x + Math.cos(this.tpYaw) * 0.45 + Math.sin(this.tpYaw) * 2, target.y, target.z - Math.sin(this.tpYaw) * 0.45 + Math.cos(this.tpYaw) * 2));
                    break;
                }
                case 'cockpit': {
                    this.lookYaw = ND.clamp(this.lookYaw - ctx.mouseDX * 0.003, -1.6, 1.6);
                    this.lookPitch = ND.clamp(this.lookPitch - ctx.mouseDY * 0.003, -0.6, 0.5);
                    if (!ctx.mouseDX)
                        this.lookYaw = ND.damp(this.lookYaw, 0, 1.5, dt);
                    if (!ctx.mouseDY)
                        this.lookPitch = ND.damp(this.lookPitch, 0, 1.5, dt);
                    ctx.car.model.body.updateMatrixWorld(true);
                    this.v.set(0.38, 1.09, -0.22).applyMatrix4(ctx.car.model.body.matrixWorld);
                    this.pos.copy(this.v);
                    ctx.car.model.body.getWorldQuaternion(this.tmpQ);
                    this.e.set(this.lookPitch - 0.06, Math.PI + this.lookYaw, 0, 'YXZ');
                    this.quat.setFromEuler(this.e).premultiply(this.tmpQ);
                    fov = 74 + ND.clamp(sp / 80, 0, 1) * 10 + (P.nitroOn ? 8 : 0);
                    break;
                }
                case 'chase': {
                    this.lookYaw = ND.damp(this.lookYaw - ctx.mouseDX * 0.004, 0, ctx.mouseDX ? 0 : 1.2, dt);
                    const yaw = P.yaw + this.lookYaw;
                    const dist = 6.4 + ND.clamp(sp, 0, 70) * 0.035 + (P.hoverK > 0.5 ? 2 : 0), hgt = 2.0 + sp * 0.006 + (P.hoverK > 0.5 ? 0.8 : 0);
                    // camera trails the velocity a little so drifts read clearly
                    const vyaw = sp > 6 ? Math.atan2(P.vx, P.vz) : yaw;
                    const blendYaw = yaw + ND.wrapAngle(vyaw - yaw) * 0.35;
                    this.v.set(P.x - Math.sin(blendYaw) * dist, P.y + hgt, P.z - Math.cos(blendYaw) * dist);
                    const g = ctx.col.groundAt(this.v.x, this.v.z, this.v.y, 0) + 0.6;
                    if (this.v.y < g)
                        this.v.y = g;
                    if (!this.chaseInit) {
                        this.chasePos.copy(this.v);
                        this.chaseInit = true;
                    }
                    const k = 1 - Math.exp(-dt * 7);
                    this.chasePos.lerp(this.v, k);
                    this.w.set(P.x + Math.sin(P.yaw) * 2.5, P.y + 1.0, P.z + Math.cos(P.yaw) * 2.5);
                    this.lookAt(this.chasePos, this.w);
                    fov = 66 + ND.clamp(sp / 80, 0, 1) * 16 + (P.nitroOn ? 10 : 0);
                    break;
                }
                case 'cinematic': {
                    this.cineT += dt;
                    if (this.cineT > 7) {
                        this.cineT = 0;
                        this.cineShot = (this.cineShot + 1) % 4;
                        this.fromPos.copy(this.cam.position);
                        this.fromQuat.copy(this.cam.quaternion);
                        this.fromFov = this.cam.fov;
                        this.blend = 0;
                    }
                    this.cine += dt * 0.28;
                    const a = this.cine, shot = this.cineShot;
                    const fwd = this.w.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
                    if (shot === 0)
                        this.v.set(P.x + Math.cos(a) * 9, P.y + 1.4 + Math.sin(a * 0.7) * 1.2, P.z + Math.sin(a) * 9);
                    else if (shot === 1)
                        this.v.set(P.x + fwd.x * 7 + fwd.z * 2.5, P.y + 0.45, P.z + fwd.z * 7 - fwd.x * 2.5);
                    else if (shot === 2)
                        this.v.set(P.x - fwd.z * 6.5 - fwd.x * 1.5, P.y + 1.0, P.z + fwd.x * 6.5 - fwd.z * 1.5);
                    else
                        this.v.set(P.x + Math.cos(a * 0.6) * 22, P.y + 12, P.z + Math.sin(a * 0.6) * 22);
                    const g = ctx.col.groundAt(this.v.x, this.v.z, this.v.y + 1, 0) + 0.3;
                    if (this.v.y < g)
                        this.v.y = g;
                    this.lookAt(this.v, this.w.set(P.x, P.y + 0.7, P.z));
                    fov = shot === 1 ? 42 : shot === 3 ? 48 : 52;
                    break;
                }
                case 'top': {
                    const h = 34 + ND.clamp(sp, 0, 80) * 0.35 + (P.y > 5 ? P.y * 0.3 : 0);
                    this.v.set(P.x - Math.sin(P.yaw) * h * 0.25, P.y + h, P.z - Math.cos(P.yaw) * h * 0.25);
                    this.lookAt(this.v, this.w.set(P.x + Math.sin(P.yaw) * 4, P.y, P.z + Math.cos(P.yaw) * 4));
                    fov = 55;
                    break;
                }
                case 'aerial': {
                    const A = this.aerial;
                    if (ctx.mouseDX || ctx.mouseDY) {
                        A.yaw -= ctx.mouseDX * 0.004;
                        A.pitch = ND.clamp(A.pitch + ctx.mouseDY * 0.003, 0.15, 1.45);
                    }
                    else
                        A.yaw += dt * 0.03;
                    A.dist = ND.clamp(A.dist * (1 + ctx.wheel * 0.08), 120, 1100);
                    this.v.set(A.tx + Math.sin(A.yaw) * Math.cos(A.pitch) * A.dist, Math.sin(A.pitch) * A.dist + 20, A.tz + Math.cos(A.yaw) * Math.cos(A.pitch) * A.dist);
                    this.lookAt(this.v, this.w.set(A.tx, 30, A.tz));
                    fov = 50;
                    break;
                }
                case 'menu': {
                    const L = ctx.city, a = t * 0.035;
                    const r = L.half * 0.42;
                    this.v.set(Math.cos(a) * r, 46 + Math.sin(t * 0.11) * 14, Math.sin(a) * r);
                    this.lookAt(this.v, this.w.set(Math.cos(a + 0.5) * r * 0.2, 70, Math.sin(a + 0.5) * r * 0.2));
                    fov = 58;
                    break;
                }
            }
            // shake (impacts, nitro)
            if (this.shake > 0.001) {
                this.shake = ND.damp(this.shake, 0, 6, dt);
                this.pos.x += (Math.random() - 0.5) * this.shake * 0.3;
                this.pos.y += (Math.random() - 0.5) * this.shake * 0.3;
            }
            if (P.nitroOn && (this.mode === 'chase' || this.mode === 'cockpit') && ctx.car.occupied) {
                this.pos.x += (Math.random() - 0.5) * 0.02;
                this.pos.y += (Math.random() - 0.5) * 0.02;
            }
            // blend from the previous view
            if (this.blend < 1) {
                this.blend = Math.min(1, this.blend + dt / this.blendDur);
                const k = ND.smooth(0, 1, this.blend);
                this.cam.position.lerpVectors(this.fromPos, this.pos, k);
                this.cam.quaternion.copy(this.fromQuat).slerp(this.quat, k);
                this.fov = ND.lerp(this.fromFov, fov, k);
            }
            else {
                this.cam.position.copy(this.pos);
                this.cam.quaternion.copy(this.quat);
                this.fov = ND.damp(this.fov, fov, 5, dt);
            }
            if (Math.abs(this.cam.fov - this.fov) > 0.01) {
                this.cam.fov = this.fov;
                this.cam.updateProjectionMatrix();
            }
            this.cam.updateMatrixWorld();
        }
    }
    ND.CameraRig = CameraRig;
})(ND || (ND = {}));
/* The "Kestrel VX-9": an original procedural hypercar. Lofted clear-coat body with
   cut wheel arches, smoked-glass canopy, full-width light bars, turbine wheels with
   neon rims, rear wing, diffuser, quad exhausts, glowing engine core, a working
   cockpit (seats, yoke, live dash screen) and hover thrusters that fold out of the wheels. */
var ND;
(function (ND) {
    ND.CAR = { wheelbase: 2.8, fz: 1.42, rz: -1.38, fr: 0.35, rr: 0.37, fx: 0.86, rx: 0.87, len: 4.7, width: 2.06 };
    class CarModel {
        constructor(env) {
            this.root = new THREE.Group(); // positioned by physics
            this.body = new THREE.Group(); // pitch/roll from suspension
            this.wheels = [];
            this.steering = new THREE.Group();
            this.driver = new THREE.Group();
            this.accent = new THREE.Color(0.05, 0.9, 1);
            this.disposables = [];
            const keep = (x) => { this.disposables.push(x); return x; };
            this.bodyMat = keep(new THREE.MeshPhysicalMaterial({ color: 0x1b1d2a, metalness: 0.6, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.05, envMap: env, envMapIntensity: 1.5 }));
            const trim = keep(new THREE.MeshStandardMaterial({ color: 0x07080b, metalness: 0.5, roughness: 0.42, envMap: env }));
            const carbon = keep(new THREE.MeshStandardMaterial({ color: 0x0e1014, metalness: 0.3, roughness: 0.35, envMap: env }));
            const glass = keep(new THREE.MeshPhysicalMaterial({ color: 0x0b1220, metalness: 0.1, roughness: 0.03, transparent: true, opacity: 0.5, envMap: env, envMapIntensity: 2.2, clearcoat: 1, depthWrite: false }));
            const chrome = keep(new THREE.MeshStandardMaterial({ color: 0xb8bcc8, metalness: 1, roughness: 0.16, envMap: env }));
            const tire = keep(new THREE.MeshStandardMaterial({ color: 0x0c0c0d, metalness: 0, roughness: 0.88 }));
            const leather = keep(new THREE.MeshStandardMaterial({ color: 0x1a1418, metalness: 0.1, roughness: 0.6, envMap: env }));
            const caliper = keep(new THREE.MeshStandardMaterial({ color: 0xff5a1a, metalness: 0.3, roughness: 0.4, emissive: 0x2a0800 }));
            this.head = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.3, 3.6) }));
            this.tail = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.05, 0.08) }));
            this.indL = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.08, 0) }));
            this.indR = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.08, 0) }));
            this.exhaustMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.1, 0.02) }));
            this.accentMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 2.6, 3.2) }));
            this.accent2 = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.2, 2.0) }));
            this.coreMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.2, 3.2) }));
            this.thrMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) }));
            // ---- body
            const spec = this.spec = {
                z0: -2.35, z1: 2.35, n: 3.3, tumble: 0.2, sections: 64, ring: 44,
                hw: [[0, 0.84], [0.05, 0.97], [0.2, 1.03], [0.34, 1.01], [0.5, 0.96], [0.66, 0.99], [0.8, 1.01], [0.93, 0.93], [1, 0.66]],
                top: [[0, 0.86], [0.04, 0.93], [0.16, 0.96], [0.3, 0.93], [0.45, 0.86], [0.6, 0.81], [0.7, 0.74], [0.85, 0.66], [0.96, 0.54], [1, 0.44]],
                bot: [[0, 0.32], [0.06, 0.19], [0.5, 0.14], [0.93, 0.17], [1, 0.27]],
                arches: [{ z: ND.CAR.fz, y: ND.CAR.fr, r: 0.47 }, { z: ND.CAR.rz, y: ND.CAR.rr, r: 0.5 }],
                fender: [{ z: ND.CAR.fz, amp: 0.16, w: 0.62 }, { z: ND.CAR.rz, amp: 0.08, w: 0.7 }]
            };
            const bodyGeo = keep(ND.loft(spec));
            const bodyMesh = new THREE.Mesh(bodyGeo, this.bodyMat);
            this.body.add(bodyMesh);
            // smoked canopy (cab-forward teardrop)
            const canSpec = {
                z0: -1.05, z1: 1.05, n: 2.6, tumble: 0.3, sections: 36, ring: 36,
                hw: [[0, 0.52], [0.2, 0.74], [0.5, 0.78], [0.8, 0.72], [1, 0.5]],
                top: [[0, 0.88], [0.18, 1.04], [0.42, 1.16], [0.6, 1.15], [0.82, 0.96], [1, 0.74]],
                bot: [[0, 0.7], [0.5, 0.62], [1, 0.6]]
            };
            const canGeo = keep(ND.loft(canSpec));
            const canopy = new THREE.Mesh(canGeo, glass);
            canopy.renderOrder = 2;
            this.body.add(canopy);
            // roof spine (body colour) and A-pillars
            const spine = new THREE.Mesh(keep(new THREE.BoxGeometry(0.42, 0.03, 1.1)), this.bodyMat);
            spine.position.set(0, 1.155, 0.0);
            this.body.add(spine);
            // light bars
            const bar = (mat, t, th0, th1, n, out, h) => {
                const g = new ND.GeoBuilder();
                const N = new THREE.Vector3();
                for (let i = 0; i < n; i++) {
                    const a0 = th0 + ((th1 - th0) * i) / n, a1 = th0 + ((th1 - th0) * (i + 1)) / n;
                    const p0 = ND.loftPoint(spec, t, a0), p1 = ND.loftPoint(spec, t, a1);
                    p0.z += out;
                    p1.z += out;
                    N.set(0, 0, Math.sign(out) || 1);
                    g.quad(p0.clone().setY(p0.y - h), p1.clone().setY(p1.y - h), p1.clone().setY(p1.y + h), p0.clone().setY(p0.y + h), N, [[0, 0], [1, 0], [1, 1], [0, 1]]);
                }
                const m = new THREE.Mesh(keep(g.build()), mat);
                this.body.add(m);
                return m;
            };
            // front: full-width light blade + corner clusters; rear: full-width red bar
            bar(this.head, 0.985, -0.55, Math.PI + 0.55, 20, 0.02, 0.018);
            for (const s of [-1, 1]) {
                const hc = new THREE.Mesh(keep(new THREE.BoxGeometry(0.34, 0.05, 0.06)), this.head);
                hc.position.set(s * 0.62, 0.5, 2.25);
                hc.rotation.y = s * 0.35;
                this.body.add(hc);
                const ind = new THREE.Mesh(keep(new THREE.BoxGeometry(0.16, 0.03, 0.05)), s > 0 ? this.indL : this.indR);
                ind.position.set(s * 0.8, 0.46, 2.18);
                ind.rotation.y = s * 0.5;
                this.body.add(ind);
                const indR = new THREE.Mesh(keep(new THREE.BoxGeometry(0.22, 0.04, 0.04)), s > 0 ? this.indL : this.indR);
                indR.position.set(s * 0.74, 0.82, -2.33);
                this.body.add(indR);
            }
            bar(this.tail, 0.008, -0.2, Math.PI + 0.2, 24, -0.03, 0.03);
            // neon accents: sills, hood creases, diffuser
            const line = (mat, pts, w = 0.02) => {
                const g = new ND.GeoBuilder();
                for (let i = 0; i < pts.length - 1; i++) {
                    const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1]);
                    const mid = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a), l = d.length();
                    const box = new THREE.BoxGeometry(w, w, l);
                    box.lookAt(d);
                    box.translate(mid.x, mid.y, mid.z);
                    const p = box.attributes.position, nn = box.attributes.normal;
                    const ix = box.index;
                    for (let k = 0; k < ix.count; k++) {
                        const v = ix.getX(k);
                        g.vert(p.getX(v), p.getY(v), p.getZ(v), nn.getX(v), nn.getY(v), nn.getZ(v), 0, 0);
                    }
                    box.dispose();
                }
                const m = new THREE.Mesh(keep(g.build()), mat);
                this.body.add(m);
                return m;
            };
            for (const s of [-1, 1]) {
                const sill = [];
                for (let z = -0.9; z <= 0.95; z += 0.15) {
                    const t = (z + 2.35) / 4.7;
                    const p = ND.loftPoint(spec, t, s > 0 ? -0.2 : Math.PI + 0.2);
                    sill.push([p.x + s * 0.012, 0.36, z]);
                }
                line(this.accentMat, sill, 0.025);
                const crease = [];
                for (let z = 0.95; z <= 2.15; z += 0.12) {
                    const t = (z + 2.35) / 4.7;
                    const p = ND.loftPoint(spec, t, Math.PI / 2 - s * 0.55);
                    crease.push([p.x, p.y + 0.006, z]);
                }
                line(this.accentMat, crease, 0.016);
            }
            line(this.accent2, [[-0.7, 0.3, -2.34], [0.7, 0.3, -2.34]], 0.03);
            // side intakes + mirrors
            for (const s of [-1, 1]) {
                const intake = new THREE.Mesh(keep(new THREE.BoxGeometry(0.06, 0.26, 0.62)), trim);
                intake.position.set(s * 0.99, 0.56, -0.62);
                intake.rotation.y = s * -0.12;
                this.body.add(intake);
                const mir = new THREE.Mesh(keep(new THREE.BoxGeometry(0.22, 0.08, 0.13)), this.bodyMat);
                mir.position.set(s * 0.98, 0.9, 0.78);
                mir.rotation.y = s * 0.2;
                this.body.add(mir);
            }
            // engine louvres + glowing core seen through them
            for (let i = 0; i < 6; i++) {
                const l = new THREE.Mesh(keep(new THREE.BoxGeometry(1.0, 0.02, 0.07)), trim);
                l.position.set(0, 0.965, -1.25 - i * 0.14);
                l.rotation.x = -0.35;
                this.body.add(l);
            }
            const core = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 16)), this.coreMat);
            core.rotation.z = Math.PI / 2;
            core.position.set(0, 0.82, -1.6);
            this.body.add(core);
            // rear wing on swan-neck struts
            const wing = new THREE.Mesh(keep(new THREE.BoxGeometry(1.92, 0.04, 0.34)), carbon);
            wing.position.set(0, 1.12, -2.08);
            wing.rotation.x = 0.1;
            this.body.add(wing);
            const wingEdge = new THREE.Mesh(keep(new THREE.BoxGeometry(1.92, 0.012, 0.012)), this.accent2);
            wingEdge.position.set(0, 1.105, -2.25);
            this.body.add(wingEdge);
            for (const s of [-1, 1]) {
                const st = new THREE.Mesh(keep(new THREE.BoxGeometry(0.03, 0.28, 0.12)), carbon);
                st.position.set(s * 0.5, 1.0, -2.0);
                st.rotation.x = -0.4;
                this.body.add(st);
                const ep = new THREE.Mesh(keep(new THREE.BoxGeometry(0.02, 0.16, 0.4)), carbon);
                ep.position.set(s * 0.97, 1.1, -2.08);
                this.body.add(ep);
            }
            // diffuser fins + quad exhausts
            for (let i = -3; i <= 3; i++) {
                const f = new THREE.Mesh(keep(new THREE.BoxGeometry(0.02, 0.1, 0.42)), carbon);
                f.position.set(i * 0.2, 0.27, -2.14);
                this.body.add(f);
            }
            for (const x of [-0.42, -0.26, 0.26, 0.42]) {
                const tip = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.055, 0.06, 0.22, 12, 1, true)), chrome);
                tip.rotation.x = Math.PI / 2;
                tip.position.set(x, 0.36, -2.3);
                this.body.add(tip);
                const glow = new THREE.Mesh(keep(new THREE.CircleGeometry(0.05, 12)), this.exhaustMat);
                glow.position.set(x, 0.36, -2.36);
                glow.rotation.y = Math.PI;
                this.body.add(glow);
            }
            // front splitter
            const split = new THREE.Mesh(keep(new THREE.BoxGeometry(1.7, 0.03, 0.3)), carbon);
            split.position.set(0, 0.17, 2.2);
            this.body.add(split);
            // ---- cockpit
            const dashC = document.createElement('canvas');
            dashC.width = 512;
            dashC.height = 192;
            this.dashCanvas = dashC;
            this.dashTex = keep(new THREE.CanvasTexture(dashC));
            const dashMat = keep(new THREE.MeshStandardMaterial({ color: 0x0a0b0f, roughness: 0.85, metalness: 0.1, envMapIntensity: 0.15 }));
            const dash = new THREE.Mesh(keep(new THREE.BoxGeometry(1.36, 0.1, 0.34)), dashMat);
            dash.position.set(0, 0.8, 0.62);
            dash.rotation.x = -0.12;
            this.body.add(dash);
            const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.36, 0.135)), keep(new THREE.MeshBasicMaterial({ map: this.dashTex, color: new THREE.Color(1.4, 1.4, 1.4) })));
            screen.position.set(0.38, 0.875, 0.66);
            screen.rotation.set(-0.5, Math.PI, 0);
            this.body.add(screen);
            const hud = new THREE.Mesh(keep(new THREE.BoxGeometry(1.2, 0.012, 0.02)), this.accentMat);
            hud.position.set(0, 0.86, 0.79);
            this.body.add(hud);
            const console = new THREE.Mesh(keep(new THREE.BoxGeometry(0.22, 0.28, 0.8)), trim);
            console.position.set(0, 0.5, 0.15);
            this.body.add(console);
            for (let i = 0; i < 4; i++) {
                const b = new THREE.Mesh(keep(new THREE.BoxGeometry(0.04, 0.01, 0.04)), i % 2 ? this.accentMat : this.accent2);
                b.position.set(-0.05 + (i % 2) * 0.1, 0.645, 0.1 + Math.floor(i / 2) * 0.08);
                this.body.add(b);
            }
            for (const s of [-1, 1]) {
                const seat = new THREE.Group();
                const base = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 0.12, 0.52)), leather);
                base.position.set(0, 0.42, 0);
                seat.add(base);
                const back = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 0.62, 0.12)), leather);
                back.position.set(0, 0.72, -0.28);
                back.rotation.x = -0.28;
                seat.add(back);
                const bol = new THREE.Mesh(keep(new THREE.BoxGeometry(0.06, 0.5, 0.12)), this.accent2);
                bol.position.set(0.24, 0.72, -0.27);
                bol.rotation.x = -0.28;
                seat.add(bol);
                seat.position.set(s * 0.38, 0, -0.25);
                this.body.add(seat);
            }
            // yoke steering wheel
            this.steering.position.set(0.38, 0.84, 0.34);
            this.steering.rotation.x = -0.45;
            const rimG = keep(new THREE.TorusGeometry(0.17, 0.018, 8, 24, Math.PI * 1.25));
            const rim = new THREE.Mesh(rimG, leather);
            rim.rotation.z = -Math.PI * 0.125 + Math.PI;
            this.steering.add(rim);
            const hubm = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12)), trim);
            hubm.rotation.x = Math.PI / 2;
            this.steering.add(hubm);
            const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.05, 0.004, 6, 20)), this.accentMat);
            ring.position.z = -0.022;
            this.steering.add(ring);
            for (const s of [-1, 1]) {
                const sp = new THREE.Mesh(keep(new THREE.BoxGeometry(0.13, 0.02, 0.012)), trim);
                sp.position.set(s * 0.09, 0, 0);
                this.steering.add(sp);
            }
            this.body.add(this.steering);
            // a seated driver silhouette for exterior views
            const suit = keep(new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.7 }));
            const torso = new THREE.Mesh(keep(new THREE.BoxGeometry(0.4, 0.5, 0.24)), suit);
            torso.position.set(0, 0.74, -0.2);
            torso.rotation.x = -0.25;
            this.driver.add(torso);
            const headM = new THREE.Mesh(keep(new THREE.SphereGeometry(0.12, 12, 10)), suit);
            headM.position.set(0, 1.07, -0.12);
            this.driver.add(headM);
            const visor = new THREE.Mesh(keep(new THREE.BoxGeometry(0.2, 0.04, 0.02)), this.accentMat);
            visor.position.set(0, 1.08, -0.01);
            this.driver.add(visor);
            this.driver.position.set(0.38, 0, 0);
            this.body.add(this.driver);
            // ---- wheels: tyre, turbine rim with neon ring, disc + caliper, hover thruster
            const tyreProfile = (r, w) => { const pts = []; const k = 10; for (let i = 0; i <= k; i++) {
                const a = (i / k) * Math.PI;
                pts.push(new THREE.Vector2(r - 0.1 + Math.sin(a) * 0.1, (-Math.cos(a) * w) / 2));
            } return pts; };
            for (const [front, side] of [[true, 1], [true, -1], [false, 1], [false, -1]]) {
                const r = front ? ND.CAR.fr : ND.CAR.rr, w = front ? 0.27 : 0.33;
                const hub = new THREE.Group(), spin = new THREE.Group();
                hub.position.set(side * (front ? ND.CAR.fx : ND.CAR.rx), r, front ? ND.CAR.fz : ND.CAR.rz);
                const ty = new THREE.Mesh(keep(new THREE.LatheGeometry(tyreProfile(r, w), 28)), tire);
                ty.rotation.z = Math.PI / 2;
                spin.add(ty);
                const disc = new THREE.Mesh(keep(new THREE.CylinderGeometry(r - 0.075, r - 0.075, 0.03, 28)), chrome);
                disc.rotation.z = Math.PI / 2;
                disc.position.x = side * 0.08;
                spin.add(disc);
                for (let i = 0; i < 10; i++) {
                    const sp = new THREE.Mesh(keep(new THREE.BoxGeometry(0.02, r - 0.12, 0.045)), carbon);
                    sp.position.set(side * 0.1, (r - 0.12) / 2, 0);
                    sp.rotation.y = side * 0.5;
                    const piv = new THREE.Group();
                    piv.rotation.x = (i / 10) * ND.TAU;
                    piv.add(sp);
                    spin.add(piv);
                }
                const capm = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12)), chrome);
                capm.rotation.z = Math.PI / 2;
                capm.position.x = side * 0.115;
                spin.add(capm);
                const nr = new THREE.Mesh(keep(new THREE.TorusGeometry(r - 0.085, 0.008, 6, 40)), this.accentMat);
                nr.rotation.y = Math.PI / 2;
                nr.position.x = side * 0.11;
                spin.add(nr);
                hub.add(spin);
                const cal = new THREE.Mesh(keep(new THREE.BoxGeometry(0.06, 0.16, 0.1)), caliper);
                cal.position.set(side * 0.02, 0.12, front ? -0.12 : 0.12);
                hub.add(cal);
                const thr = new THREE.Mesh(keep(new THREE.CircleGeometry(r - 0.11, 24)), this.thrMat);
                thr.rotation.y = side * Math.PI / 2;
                thr.position.x = -side * 0.05;
                hub.add(thr);
                this.body.add(hub);
                this.wheels.push({ hub, spin, front, side, thr });
            }
            // underglow quad (also drives the street glow uniform)
            const ug = new THREE.ShaderMaterial({ uniforms: { uC: ND.G.uGlowCol, uK: ND.G.uGlow }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
                vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
                fragmentShader: `uniform vec3 uC; uniform float uK; varying vec2 vUv; void main(){ vec2 d = (vUv - .5)*vec2(1.6, 1.); float a = exp(-dot(d,d)*7.) * uK; gl_FragColor = vec4(uC*a*1.2, 1.); }` });
            keep(ug);
            this.glowPlane = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.2, 5.6)), ug);
            this.glowPlane.rotation.x = -Math.PI / 2;
            this.glowPlane.position.y = 0.03;
            this.glowPlane.layers.set(ND.LAYER_NOREFLECT);
            this.root.add(this.glowPlane);
            this.root.add(this.body);
            this.root.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
            // headlight spot (lights the built-in-material world: traffic, people, props)
            this.spot = new THREE.SpotLight(0xfff2e0, 60, 70, 0.42, 0.55, 1.6);
            this.spot.position.set(0, 0.6, 2.0);
            this.spot.target.position.set(0, 0, 14);
            this.root.add(this.spot);
            this.root.add(this.spot.target);
            this.tailLight = new THREE.PointLight(0xff1020, 0, 6, 2);
            this.tailLight.position.set(0, 0.7, -2.6);
            this.root.add(this.tailLight);
        }
        setColor(c) { this.bodyMat.color.copy(c); }
        setAccent(c) {
            this.accent.copy(c);
            this.accentMat.color.setRGB(c.r * 3, c.g * 3, c.b * 3);
            ND.G.uGlowCol.value.copy(c);
        }
        /** lights and effects, called every frame */
        lights(state) {
            const blink = Math.floor(state.t * 2.6) % 2 === 0;
            const ind = (on) => on && blink ? 3.0 : 0.12;
            this.indL.color.setRGB(ind(state.left), ind(state.left) * 0.42, 0);
            this.indR.color.setRGB(ind(state.right), ind(state.right) * 0.42, 0);
            const b = 1.4 + state.brake * 4.5;
            this.tail.color.setRGB(b, 0.05 + (state.reverse ? 2.5 : 0), 0.08 + (state.reverse ? 2.5 : 0));
            this.tailLight.intensity = state.brake * 3 + (state.reverse ? 2 : 0);
            const h = state.headOn ? 1 : 0.05;
            this.head.color.setRGB(3.2 * h + 0.1, 3.3 * h + 0.1, 3.6 * h + 0.12);
            this.spot.intensity = state.headOn ? 60 : 0;
            const ex = 0.15 + state.rpm * 0.4 + state.nitro * 3.5;
            this.exhaustMat.color.setRGB(ex * 1.4, ex * 0.45 + state.nitro * 1.2, ex * 0.1 + state.nitro * 3);
            const pulse = 0.75 + 0.25 * Math.sin(state.t * (4 + state.rpm * 10));
            this.coreMat.color.setRGB(0.3 * pulse, (2 + state.nitro * 2) * pulse, 3.2 * pulse);
            this.accent2.color.setRGB(3.0, 0.2 + state.nitro, 2.0);
            this.thrMat.color.setRGB(state.hover * 0.4, state.hover * 2.4 * pulse, state.hover * 3.4 * pulse);
            ND.G.uGlow.value = 0.8 + state.hover * 1.4 + state.nitro * 0.6;
        }
        /** wheel spin, steer, suspension travel, hover fold */
        pose(spin, steer, travel, hover) {
            for (let i = 0; i < 4; i++) {
                const w = this.wheels[i];
                w.spin.rotation.x = spin * (w.front ? ND.CAR.rr / ND.CAR.fr : 1);
                const fold = hover * (Math.PI / 2) * -w.side;
                w.hub.rotation.set(0, w.front ? steer * (1 - hover) : 0, fold, 'YZX');
                w.hub.position.y = (w.front ? ND.CAR.fr : ND.CAR.rr) + travel[i] + hover * 0.1;
            }
            this.steering.rotation.z = -steer * 2.4;
        }
        showInterior(cockpit) { this.driver.visible = !cockpit; }
        dispose() { this.disposables.forEach((d) => d.dispose()); }
    }
    ND.CarModel = CarModel;
})(ND || (ND = {}));
/* Vehicle dynamics: a single-track (bicycle) tyre model with saturating lateral forces,
   weight transfer, a friction circle on the rear axle, handbrake drifts, an automatic
   six-speed box, aero drag, nitro, ramp jumps, curb-aware suspension and impulse-based
   collisions. Hover mode swaps in thrust + attitude stabilisation. Fixed 240 Hz substeps. */
var ND;
(function (ND) {
    const GEAR_TOP = [0, 17, 28, 40, 53, 67, 84];
    const WHEEL_PTS = [[ND.CAR.fx, ND.CAR.fz], [-ND.CAR.fx, ND.CAR.fz], [ND.CAR.rx, ND.CAR.rz], [-ND.CAR.rx, ND.CAR.rz]];
    const M = 1450, I = 2350, A = ND.CAR.fz, B = -ND.CAR.rz, CGH = 0.45, GRAV = 9.81;
    class CarPhysics {
        constructor() {
            this.x = 0;
            this.y = 0;
            this.z = 0;
            this.yaw = 0;
            this.vx = 0;
            this.vy = 0;
            this.vz = 0;
            this.r = 0;
            this.steer = 0;
            this.gear = 1;
            this.rpm = 900;
            this.shiftT = 0;
            this.reverse = false;
            this.nitro = 1;
            this.nitroOn = false;
            this.hover = false;
            this.hoverK = 0;
            this.airborne = false;
            this.ground = 0;
            this.pitch = 0;
            this.roll = 0;
            this.pv = 0;
            this.rv = 0;
            this.bank = 0;
            this.heave = 0;
            this.hv = 0;
            this.travel = [0, 0, 0, 0];
            this.spin = 0;
            this.ax = 0;
            this.ay = 0;
            this.slip = 0;
            this.skid = [0, 0, 0, 0];
            this.impact = 0;
            this.impactN = { x: 0, z: 0 };
            this.brakeLight = 0;
            this.gRate = 0;
            this.contact = { hit: false, nx: 0, nz: 0, depth: 0 };
            this.circ = { x: 0, z: 0 };
            this.gw = [0, 0, 0, 0];
            this.offs = [1.55, 0, -1.55];
        }
        place(x, z, yaw, col) {
            this.x = x;
            this.z = z;
            this.yaw = yaw;
            this.vx = this.vz = this.vy = this.r = 0;
            this.steer = 0;
            this.y = col.groundAt(x, z, 999, 0);
            this.ground = this.y;
            this.gear = 1;
            this.airborne = false;
            this.pitch = this.roll = 0;
        }
        get speed() { return Math.hypot(this.vx, this.vz); }
        get forwardSpeed() { return this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw); }
        get gearLabel() { return this.hoverK > 0.5 ? 'H' : this.reverse ? 'R' : this.speed < 0.3 && this.rpm < 1000 ? 'N' : String(this.gear); }
        get drifting() { return this.slip > 0.22 && this.speed > 9 && !this.airborne && this.hoverK < 0.3; }
        step(dt, inp, col) {
            this.impact = 0;
            const n = Math.max(1, Math.ceil(dt / (1 / 240)));
            const h = dt / n;
            this.hoverK = ND.clamp(this.hoverK + (this.hover ? 1 : -1) * dt / 1.1, 0, 1);
            for (let i = 0; i < n; i++) {
                if (this.hoverK > 0.5)
                    this.hoverStep(h, inp);
                else
                    this.groundStep(h, inp);
                this.vertical(h, inp, col);
                this.collide(col);
            }
            // nitro tank
            const want = inp.nitro && inp.throttle > 0.1 && this.nitro > 0.02;
            this.nitroOn = want;
            this.nitro = ND.clamp(this.nitro + (want ? -dt / 3.8 : dt / 14), 0, 1);
            // visual suspension: pitch from longitudinal accel, roll from lateral accel
            const tp = ND.clamp(-this.ax * 0.0065, -0.07, 0.07), tr = ND.clamp(this.ay * 0.0075, -0.08, 0.08);
            this.pv += ((tp - this.pitch) * 90 - this.pv * 11) * dt;
            this.pitch += this.pv * dt;
            this.rv += ((tr - this.roll) * 90 - this.rv * 11) * dt;
            this.roll += this.rv * dt;
            this.hv += ((0 - this.heave) * 120 - this.hv * 12) * dt;
            this.heave += this.hv * dt;
            this.bank = ND.damp(this.bank, this.hoverK > 0.5 ? -inp.steer * ND.clamp(this.speed / 30, 0.2, 1) * 0.32 : 0, 4, dt);
            this.spin += (this.forwardSpeed / ND.CAR.rr) * dt * (1 - this.hoverK);
            this.brakeLight = ND.damp(this.brakeLight, inp.brake > 0.1 && this.forwardSpeed > 0.5 || inp.handbrake ? 1 : 0, 18, dt);
        }
        groundStep(h, inp) {
            const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
            const fx = sy, fz = cy, lx = cy, lz = -sy;
            let vLong = this.vx * fx + this.vz * fz, vLat = this.vx * lx + this.vz * lz;
            const sp = Math.abs(vLong);
            const onGround = !this.airborne;
            // steering: speed sensitive, smoothed
            const maxSteer = 0.6 / (1 + sp * 0.045);
            const target = inp.steer * maxSteer;
            const rate = Math.sign(target - this.steer) !== Math.sign(this.steer) ? 5.5 : 3.2;
            this.steer += ND.clamp(target - this.steer, -rate * h, rate * h);
            const d = this.steer, cd = Math.cos(d), sd = Math.sin(d);
            // gearbox
            if (this.shiftT > 0)
                this.shiftT -= h;
            const gTop = GEAR_TOP[this.gear];
            this.rpm = ND.clamp(900 + (sp / gTop) * 7300, 900, 8300);
            if (!this.reverse && this.rpm > 7700 && this.gear < 6 && inp.throttle > 0.1) {
                this.gear++;
                this.shiftT = 0.16;
            }
            else if (this.gear > 1 && sp < GEAR_TOP[this.gear - 1] * 0.62)
                this.gear--;
            // longitudinal force
            let Fx = 0;
            if (inp.throttle > 0) {
                this.reverse = false;
            }
            if (inp.brake > 0 && vLong < 0.8 && inp.throttle <= 0)
                this.reverse = true;
            if (inp.throttle > 0 && this.shiftT <= 0) {
                const P = 430000 + (this.nitroOn ? 320000 : 0), cap = 15500 + (this.nitroOn ? 6500 : 0);
                Fx = inp.throttle * Math.min(P / Math.max(sp, 4), cap);
                if (this.gear === 6 && this.rpm > 8200)
                    Fx = 0;
            }
            if (inp.brake > 0) {
                if (vLong > 0.8 && !this.reverse)
                    Fx -= 17000 * inp.brake;
                else if (this.reverse)
                    Fx -= vLong > -15 ? 7000 * inp.brake : 0;
            }
            if (this.reverse && inp.brake <= 0 && vLong < 0)
                Fx += Math.min(-vLong, 1) * 3000;
            if (inp.throttle <= 0 && inp.brake <= 0)
                Fx -= Math.sign(vLong) * Math.min(Math.abs(vLong) * 300, 900);
            if (inp.handbrake)
                Fx -= Math.sign(vLong) * Math.min(Math.abs(vLong) * 900, 5200);
            // weight transfer
            const Fz = M * GRAV, ax = this.ax;
            const Fzf = Math.max(800, Fz * (B / (A + B)) - (M * ax * CGH) / (A + B)), Fzr = Math.max(800, Fz - Fzf);
            // tyre lateral forces (front in tyre frame)
            const vLatF = vLat + A * this.r, vLatR = vLat - B * this.r;
            const vT_lat = vLatF * cd - vLong * sd, vT_long = vLong * cd + vLatF * sd;
            const alphaF = Math.atan2(vT_lat, Math.max(Math.abs(vT_long), 2.5));
            const alphaR = Math.atan2(vLatR, Math.max(Math.abs(vLong), 2.5));
            const muF = 1.55, muR = inp.handbrake ? 0.62 : 1.5;
            const rearLongUse = ND.clamp(Math.abs(Fx) * 0.6 / (muR * Fzr), 0, 0.95);
            const capF = muF * Fzf, capR = muR * Fzr * Math.sqrt(1 - rearLongUse * rearLongUse);
            let Ff = -capF * Math.tanh((95000 * alphaF) / capF);
            let Fr = -capR * Math.tanh((115000 * alphaR) / Math.max(capR, 1));
            if (!onGround) {
                Ff = 0;
                Fr = 0;
                Fx = 0;
            }
            this.slip = Math.abs(Math.atan2(vLat, Math.max(Math.abs(vLong), 1)));
            const sk = this.slip > 0.2 && sp > 6 ? ND.clamp((this.slip - 0.2) * 3, 0, 1) : 0;
            const lock = inp.brake > 0.5 && sp > 14 && !this.reverse ? 0.4 : 0;
            this.skid[0] = this.skid[1] = Math.max(sk * 0.5, lock);
            this.skid[2] = this.skid[3] = Math.max(sk, lock, inp.handbrake && sp > 5 ? 0.8 : 0);
            // drift assist: keep momentum and give gentle counter-yaw so slides stay catchable
            let assist = 0;
            if (this.slip > 0.18 && inp.throttle > 0 && !inp.handbrake)
                assist = -this.r * 900 * ND.clamp(this.slip, 0, 0.8);
            // forces in world space
            const FLong = Fx * (onGround ? 1 : 0) - Ff * sd, FLat = Ff * cd + Fr;
            const v = Math.hypot(this.vx, this.vz);
            const dragK = 0.36 * v + 14 + (this.slip > 0.25 ? -6 : 0);
            let Fwx = fx * FLong + lx * FLat - this.vx * dragK;
            let Fwz = fz * FLong + lz * FLat - this.vz * dragK;
            const torque = A * Ff * cd - B * Fr + assist;
            this.vx += (Fwx / M) * h;
            this.vz += (Fwz / M) * h;
            this.r += (torque / I) * h;
            if (v < 0.6 && Math.abs(inp.throttle) < 0.05 && inp.brake < 0.05) {
                this.vx *= Math.exp(-6 * h);
                this.vz *= Math.exp(-6 * h);
                this.r *= Math.exp(-10 * h);
            }
            if (sp < 2)
                this.r *= Math.exp(-4 * h);
            if (!onGround)
                this.r *= Math.exp(-0.6 * h);
            this.yaw += this.r * h;
            this.x += this.vx * h;
            this.z += this.vz * h;
            // accelerations for the suspension
            vLong = this.vx * fx + this.vz * fz;
            vLat = this.vx * lx + this.vz * lz;
            this.ax = ND.damp(this.ax, FLong / M, 20, h);
            this.ay = ND.damp(this.ay, FLat / M, 20, h);
            void Fwx;
            void Fwz;
        }
        hoverStep(h, inp) {
            const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
            const fx = sy, fz = cy, lx = cy, lz = -sy;
            let vLong = this.vx * fx + this.vz * fz, vLat = this.vx * lx + this.vz * lz;
            const thrust = inp.throttle * (24 + (this.nitroOn ? 26 : 0)) - inp.brake * 16;
            vLong += thrust * h;
            vLong *= Math.exp(-(0.18 + Math.abs(vLong) * 0.004) * h);
            vLat *= Math.exp(-(inp.handbrake ? 0.6 : 2.8) * h);
            const targetR = inp.steer * (1.7 - ND.clamp(Math.abs(vLong) / 80, 0, 0.8));
            this.r = ND.damp(this.r, targetR, 6, h);
            this.yaw += this.r * h;
            const s2 = Math.sin(this.yaw), c2 = Math.cos(this.yaw);
            this.vx = s2 * vLong + c2 * vLat;
            this.vz = c2 * vLong - s2 * vLat;
            this.x += this.vx * h;
            this.z += this.vz * h;
            this.ax = ND.damp(this.ax, thrust, 10, h);
            this.ay = ND.damp(this.ay, vLong * this.r, 10, h);
            this.steer = ND.damp(this.steer, 0, 6, h);
            this.slip = 0;
            this.skid.fill(0);
            this.gear = 1;
            this.rpm = 2500 + Math.abs(vLong) * 60 + (inp.up ? 1500 : 0);
        }
        vertical(h, inp, col) {
            const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
            // ground under each wheel
            const pts = WHEEL_PTS, gw = this.gw;
            let gsum = 0, gmax = -1e9;
            for (let i = 0; i < 4; i++) {
                const lx = pts[i][0], lz = pts[i][1];
                const wx = this.x + lx * cy + lz * sy, wz = this.z - lx * sy + lz * cy;
                gw[i] = col.groundAt(wx, wz, this.y + 0.55, 0.0);
                gsum += gw[i];
                gmax = Math.max(gmax, gw[i]);
            }
            const g = Math.max(gsum / 4, gmax - 0.12);
            const prevG = this.ground;
            this.ground = g;
            for (let i = 0; i < 4; i++)
                this.travel[i] = ND.clamp(gw[i] - g, -0.14, 0.14);
            if (this.hoverK > 0.5) {
                const minAlt = g + 1.1 + Math.sin(performance.now() * 0.002) * 0.08;
                const climb = (inp.up ? 16 : 0) - (inp.down ? 16 : 0);
                this.vy += climb * h;
                this.vy *= Math.exp(-(climb ? 0.8 : 3.2) * h);
                if (this.y < minAlt)
                    this.vy += (minAlt - this.y) * 40 * h;
                this.y += this.vy * h;
                if (this.y > 240) {
                    this.y = 240;
                    this.vy = Math.min(this.vy, 0);
                }
                if (this.y < g) {
                    this.y = g;
                    this.vy = Math.max(0, this.vy);
                }
                this.airborne = this.y > g + 0.3;
                return;
            }
            if (this.y > g + 0.04 || this.vy > 0.5) {
                this.vy -= GRAV * 1.25 * h;
                this.y += this.vy * h;
                if (this.y <= g) {
                    if (this.vy < -3) {
                        this.hv -= this.vy * 0.06;
                        this.impact = Math.max(this.impact, -this.vy * 0.3);
                    }
                    this.y = g;
                    this.vy = 0;
                }
                this.airborne = this.y > g + 0.08;
            }
            else {
                // following the ground: remember the climb rate so crests launch the car
                // low-passed climb rate: a sustained ramp builds it up, a one-off kerb step does not
                const step = g - prevG;
                this.gRate += (ND.clamp(step / h, -20, 20) - this.gRate) * Math.min(1, h * 10);
                const climbRate = this.gRate;
                if (g - this.y > 0.02 && g - this.y < 0.3)
                    this.hv += (g - this.y) * 3; // curb bump
                this.y = g;
                this.vy = ND.clamp(climbRate, -2, 12);
                this.airborne = false;
                if (climbRate < -1.5)
                    this.vy = 0;
            }
        }
        collide(col) {
            const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), c = this.contact, p = this.circ;
            for (const oz of this.offs) {
                const wx = this.x + oz * sy, wz = this.z + oz * cy;
                p.x = wx;
                p.z = wz;
                if (!col.resolve(p, 1.0, this.y + 0.22, this.y + 1.2, c) || !c.hit)
                    continue;
                const dx = p.x - wx, dz = p.z - wz;
                this.x += dx;
                this.z += dz;
                const vn = this.vx * c.nx + this.vz * c.nz;
                if (vn < 0) {
                    const e = 0.22;
                    this.vx -= (1 + e) * vn * c.nx;
                    this.vz -= (1 + e) * vn * c.nz;
                    const tx = -c.nz, tz = c.nx, vt = this.vx * tx + this.vz * tz;
                    this.vx -= tx * vt * 0.12;
                    this.vz -= tz * vt * 0.12;
                    // spin from an off-centre hit
                    const arm = oz, cross = arm * (sy * c.nz - cy * c.nx);
                    this.r += cross * -vn * 0.12;
                    if (-vn > this.impact) {
                        this.impact = -vn;
                        this.impactN.x = c.nx;
                        this.impactN.z = c.nz;
                    }
                }
            }
        }
    }
    ND.CarPhysics = CarPhysics;
})(ND || (ND = {}));
/* Lofted car bodies: superellipse cross-sections driven by Catmull-Rom profile curves,
   with wheel arches cut by vertex deformation and fenders swelling over the wheels. */
var ND;
(function (ND) {
    function curveAt(c, t) {
        if (t <= c[0][0])
            return c[0][1];
        if (t >= c[c.length - 1][0])
            return c[c.length - 1][1];
        let i = 0;
        while (i < c.length - 2 && t > c[i + 1][0])
            i++;
        const p0 = c[Math.max(0, i - 1)], p1 = c[i], p2 = c[i + 1], p3 = c[Math.min(c.length - 1, i + 2)];
        const u = (t - p1[0]) / (p2[0] - p1[0]);
        // Catmull-Rom on values with non-uniform tangents
        const m1 = (p2[1] - p0[1]) / Math.max(1e-4, p2[0] - p0[0]) * (p2[0] - p1[0]);
        const m2 = (p3[1] - p1[1]) / Math.max(1e-4, p3[0] - p1[0]) * (p2[0] - p1[0]);
        const u2 = u * u, u3 = u2 * u;
        return (2 * u3 - 3 * u2 + 1) * p1[1] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[1] + (u3 - u2) * m2;
    }
    ND.curveAt = curveAt;
    function loft(spec) {
        var _a;
        const S = spec.sections || 48, M = spec.ring || 36, n = spec.n || 3.2, tum = (_a = spec.tumble) !== null && _a !== void 0 ? _a : 0.16;
        const pos = [], uv = [], idx = [];
        const len = spec.z1 - spec.z0;
        for (let i = 0; i <= S; i++) {
            // denser sampling near the nose and tail
            const tt = i / S, t = tt - Math.sin(tt * ND.TAU) * 0.06;
            const z = spec.z0 + len * t;
            const a = curveAt(spec.hw, t), yt = curveAt(spec.top, t), yb = curveAt(spec.bot, t);
            const yc = (yt + yb) / 2, b = Math.max(0.005, (yt - yb) / 2);
            for (let j = 0; j < M; j++) {
                const th = (j / M) * ND.TAU, c = Math.cos(th), s = Math.sin(th);
                let x = a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
                let y = yc + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
                if (s > 0)
                    x *= 1 - tum * s * s;
                else
                    x *= 1 - 0.05 * s * s;
                // fenders swell the outer top over the wheels
                if (spec.fender && s > 0.15)
                    for (const f of spec.fender) {
                        const k = Math.exp(-((z - f.z) * (z - f.z)) / (f.w * f.w));
                        y += f.amp * k * ND.smooth(0.45, 0.85, Math.abs(x) / a) * Math.min(1, s * 2);
                    }
                // wheel arches
                if (spec.arches && Math.abs(x) > a * 0.6)
                    for (const ar of spec.arches) {
                        const dz = z - ar.z;
                        if (Math.abs(dz) < ar.r) {
                            const top = ar.y + Math.sqrt(ar.r * ar.r - dz * dz);
                            if (y < top && s < 0.9)
                                y = top;
                        }
                    }
                pos.push(x, y, z);
                uv.push(j / M, t);
            }
        }
        for (let i = 0; i < S; i++)
            for (let j = 0; j < M; j++) {
                const a = i * M + j, b = i * M + ((j + 1) % M), c = (i + 1) * M + ((j + 1) % M), d = (i + 1) * M + j;
                idx.push(a, b, d, b, c, d); // outward: tangent(theta) x +z
            }
        // end caps
        for (const end of [0, S]) {
            let cx = 0, cy = 0;
            const base = end * M;
            for (let j = 0; j < M; j++) {
                cx += pos[(base + j) * 3];
                cy += pos[(base + j) * 3 + 1];
            }
            const ci = pos.length / 3;
            pos.push(cx / M, cy / M, pos[base * 3 + 2] + (end ? 0.02 : -0.02));
            uv.push(0.5, end ? 1 : 0);
            for (let j = 0; j < M; j++) {
                const a = base + j, b = base + ((j + 1) % M);
                if (end)
                    idx.push(ci, a, b);
                else
                    idx.push(ci, b, a);
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
    }
    ND.loft = loft;
    /** a sample point on the loft surface (used to stick lights and trims onto the body) */
    function loftPoint(spec, t, th) {
        var _a;
        const n = spec.n || 3.2, tum = (_a = spec.tumble) !== null && _a !== void 0 ? _a : 0.16, z = spec.z0 + (spec.z1 - spec.z0) * t;
        const a = curveAt(spec.hw, t), yt = curveAt(spec.top, t), yb = curveAt(spec.bot, t), yc = (yt + yb) / 2, b = (yt - yb) / 2;
        const c = Math.cos(th), s = Math.sin(th);
        let x = a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), y = yc + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
        if (s > 0)
            x *= 1 - tum * s * s;
        else
            x *= 1 - 0.05 * s * s;
        if (spec.fender && s > 0.15)
            for (const f of spec.fender) {
                const k = Math.exp(-((z - f.z) * (z - f.z)) / (f.w * f.w));
                y += f.amp * k * ND.smooth(0.45, 0.85, Math.abs(x) / a) * Math.min(1, s * 2);
            }
        return new THREE.Vector3(x, y, z);
    }
    ND.loftPoint = loftPoint;
})(ND || (ND = {}));
/* The player's car: model + physics + effects (tyre smoke, wet spray, exhaust, nitro
   flames and neon tyre trails, impact sparks, hover thrust) + the live dash screen. */
var ND;
(function (ND) {
    class Vehicle {
        constructor(env, smoke, glow) {
            this.smoke = smoke;
            this.glow = glow;
            this.phys = new ND.CarPhysics();
            this.occupied = false;
            this.headlights = true;
            this.indicator = 'off';
            this.dashT = 0;
            this.slopeP = 0;
            this.slopeR = 0;
            this.tmp = new THREE.Vector3();
            this.model = new ND.CarModel(env);
            this.trails = [new ND.Trail(140, new THREE.Color(0.1, 0.9, 1)), new ND.Trail(140, new THREE.Color(1, 0.15, 0.75))];
        }
        place(x, z, yaw, col) { this.phys.place(x, z, yaw, col); this.phys.hover = false; this.phys.hoverK = 0; this.apply(0, 0); this.trails.forEach((t) => t.cut()); }
        /** world position of a local point on the car */
        local(lx, ly, lz, out) { return out.set(lx, ly, lz).applyMatrix4(this.model.root.matrixWorld); }
        update(dt, inp, col, t) {
            const p = this.phys;
            p.step(dt, this.occupied ? inp : { throttle: 0, brake: 0, steer: 0, handbrake: true, nitro: false, up: false, down: false }, col);
            if (!this.occupied && p.hover && p.y - p.ground < 1.6)
                p.hover = false;
            // indicators follow steering input like a driver flicking the stalk
            if (this.indicator !== 'hazard')
                this.indicator = inp.steer > 0.4 && p.speed < 18 ? 'left' : inp.steer < -0.4 && p.speed < 18 ? 'right' : this.occupied ? 'off' : this.indicator;
            this.apply(dt, t);
            this.effects(dt, inp, t);
            this.dashT -= dt;
            if (this.dashT <= 0 && this.occupied) {
                this.dashT = 0.1;
                this.drawDash();
            }
        }
        apply(dt, t) {
            const p = this.phys, m = this.model;
            // ground slope from wheel contacts (or trajectory in the air)
            const tf = (p.travel[0] + p.travel[1]) / 2 - (p.travel[2] + p.travel[3]) / 2, tl = (p.travel[0] + p.travel[2]) / 2 - (p.travel[1] + p.travel[3]) / 2;
            const hwSlope = p.airborne ? -Math.atan2(p.vy, Math.max(p.speed, 1)) * 0.6 : -Math.atan2(tf, ND.CAR.wheelbase) * 1.0;
            this.slopeP = dt ? ND.damp(this.slopeP, hwSlope, p.airborne ? 2 : 12, dt) : hwSlope;
            this.slopeR = dt ? ND.damp(this.slopeR, Math.atan2(tl, 1.75), 12, dt) : 0;
            m.root.position.set(p.x, p.y, p.z);
            m.root.rotation.set(this.slopeP, p.yaw, this.slopeR, 'YXZ');
            const bob = p.hoverK * (Math.sin(t * 2.1) * 0.05);
            m.body.position.y = p.heave + p.hoverK * 0.25 + bob;
            m.body.rotation.set(p.pitch, 0, p.roll + p.bank, 'YXZ');
            m.pose(p.spin, p.steer, p.travel.map((v) => ND.clamp(-v, -0.1, 0.1)), p.hoverK);
            m.root.updateMatrixWorld(true);
            ND.G.uCarPos.value.copy(m.root.position);
            ND.G.uCarFwd.value.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
            ND.G.uHeadOn.value = this.headlights ? 1 : 0;
        }
        effects(dt, inp, t) {
            const p = this.phys, m = this.model, v = this.tmp;
            m.lights({ brake: p.brakeLight, reverse: p.reverse && p.forwardSpeed < -0.2, left: this.indicator === 'left' || this.indicator === 'hazard', right: this.indicator === 'right' || this.indicator === 'hazard', t, nitro: p.nitroOn ? 1 : 0, hover: p.hoverK, rpm: (p.rpm - 900) / 7400, headOn: this.headlights });
            const sp = p.speed, wet = ND.G.uWet.value, fwdX = Math.sin(p.yaw), fwdZ = Math.cos(p.yaw);
            const rear = [[ND.CAR.rx, ND.CAR.rz], [-ND.CAR.rx, ND.CAR.rz]];
            for (let k = 0; k < 2; k++) {
                this.local(rear[k][0], 0.05, rear[k][1], v);
                const sk = p.skid[2 + k];
                if (sk > 0.15 && !p.airborne && Math.random() < sk * 60 * dt)
                    this.smoke.emit({ x: v.x, y: v.y + 0.2, z: v.z, vx: p.vx * 0.15 + (Math.random() - 0.5), vy: 0.6 + Math.random(), vz: p.vz * 0.15 + (Math.random() - 0.5), life: 1.8, size: 1.1, grow: 3.5, r: 0.55, g: 0.55, b: 0.6, a: 0.45, drag: 1.2 });
                if (wet > 0.2 && sp > 5 && !p.airborne && p.hoverK < 0.2 && Math.random() < sp * 1.4 * dt) {
                    const burst = Math.random() < 0.08 ? 2.5 : 1;
                    this.smoke.emit({ x: v.x, y: v.y + 0.15, z: v.z, vx: -fwdX * sp * 0.15 + (Math.random() - 0.5) * 2 * burst, vy: (1.2 + Math.random() * 1.6) * burst, vz: -fwdZ * sp * 0.15 + (Math.random() - 0.5) * 2 * burst, life: 0.7, size: 0.35 * burst, grow: 2.5, r: 0.6, g: 0.65, b: 0.75, a: 0.35, grav: 9, drag: 0.8 });
                }
                if (p.nitroOn && !p.airborne && p.hoverK < 0.3) {
                    this.trails[k].push(v.x, v.y + 0.04, v.z, fwdZ, -fwdX);
                }
                else
                    this.trails[k].cut();
                this.trails[k].tick(dt);
            }
            // exhaust + nitro flame
            for (const x of [-0.34, 0.34]) {
                this.local(x, 0.36, -2.4, v);
                if (p.nitroOn)
                    for (let q = 0; q < 2; q++)
                        this.glow.emit({ x: v.x, y: v.y, z: v.z, vx: -fwdX * (6 + Math.random() * 5) + p.vx, vy: Math.random() * 0.4, vz: -fwdZ * (6 + Math.random() * 5) + p.vz, life: 0.16 + Math.random() * 0.1, size: 0.5, grow: -0.5, r: 0.3, g: 0.6, b: 1.6, a: 1 });
                else if (Math.random() < (0.5 + inp.throttle * 3) * dt * 8 && sp < 20)
                    this.smoke.emit({ x: v.x, y: v.y, z: v.z, vx: -fwdX * 1.5 + p.vx * 0.6, vy: 0.3, vz: -fwdZ * 1.5 + p.vz * 0.6, life: 1.0, size: 0.25, grow: 3, r: 0.4, g: 0.4, b: 0.45, a: 0.25, drag: 1.5 });
            }
            // hover thrust
            if (p.hoverK > 0.4)
                for (const w of [[ND.CAR.fx, ND.CAR.fz], [-ND.CAR.fx, ND.CAR.fz], [ND.CAR.rx, ND.CAR.rz], [-ND.CAR.rx, ND.CAR.rz]]) {
                    if (Math.random() > 0.5)
                        continue;
                    this.local(w[0], 0.25, w[1], v);
                    this.glow.emit({ x: v.x, y: v.y, z: v.z, vx: (Math.random() - 0.5) * 0.6 + p.vx * 0.5, vy: -4 - Math.random() * 3, vz: (Math.random() - 0.5) * 0.6 + p.vz * 0.5, life: 0.35, size: 0.35, grow: 1.5, r: 0.1, g: 0.6, b: 1.2, a: 0.8 });
                }
            // impacts
            if (p.impact > 3) {
                this.local(0, 0.6, 0, v);
                const nx = p.impactN.x, nz = p.impactN.z;
                for (let q = 0; q < Math.min(40, p.impact * 3); q++)
                    this.glow.emit({ x: v.x - nx * 1.1, y: v.y, z: v.z - nz * 1.1, vx: nx * 3 + (Math.random() - 0.5) * 8, vy: Math.random() * 5, vz: nz * 3 + (Math.random() - 0.5) * 8, life: 0.5 + Math.random() * 0.4, size: 0.12, r: 2.2, g: 1.1, b: 0.3, a: 1, grav: 14 });
            }
        }
        drawDash() {
            const c = this.model.dashCanvas, g = c.getContext('2d'), p = this.phys;
            g.fillStyle = '#04060c';
            g.fillRect(0, 0, 512, 192);
            const kmh = Math.round(p.speed * 3.6);
            const rpmK = ND.clamp((p.rpm - 900) / 7400, 0, 1);
            // rpm arc
            g.lineWidth = 12;
            g.strokeStyle = '#132033';
            g.beginPath();
            g.arc(110, 120, 80, Math.PI * 0.8, Math.PI * 2.2);
            g.stroke();
            g.strokeStyle = rpmK > 0.85 ? '#ff3a6e' : '#1fe0ff';
            g.beginPath();
            g.arc(110, 120, 80, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * rpmK));
            g.stroke();
            g.fillStyle = '#e8f6ff';
            g.font = '700 54px Bahnschrift, Segoe UI, sans-serif';
            g.textAlign = 'center';
            g.fillText(String(kmh), 110, 132);
            g.font = '500 16px Bahnschrift, Segoe UI, sans-serif';
            g.fillStyle = '#7fa0c0';
            g.fillText('KM/H', 110, 156);
            g.font = '700 64px Bahnschrift, Segoe UI, sans-serif';
            g.fillStyle = '#ff2fb8';
            g.fillText(p.gearLabel, 270, 120);
            g.font = '500 15px Bahnschrift, Segoe UI, sans-serif';
            g.fillStyle = '#7fa0c0';
            g.fillText('GEAR', 270, 150);
            // nitro + mode
            g.fillStyle = '#132033';
            g.fillRect(350, 60, 140, 14);
            g.fillStyle = p.nitroOn ? '#ffffff' : '#1fe0ff';
            g.fillRect(350, 60, 140 * p.nitro, 14);
            g.textAlign = 'left';
            g.fillStyle = '#7fa0c0';
            g.fillText('NITRO', 350, 52);
            g.fillStyle = p.hoverK > 0.5 ? '#38ffb0' : '#3a4a60';
            g.fillText(p.hoverK > 0.5 ? 'HOVER ACTIVE' : 'HOVER READY', 350, 110);
            g.fillStyle = this.headlights ? '#ffe9a0' : '#3a4a60';
            g.fillText('LIGHTS', 350, 140);
            this.model.dashTex.needsUpdate = true;
        }
    }
    ND.Vehicle = Vehicle;
})(ND || (ND = {}));
