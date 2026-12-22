/* OASIS NET: generated from packages/{protocol,hub,net} by tools/build-net.mjs. Edit the TypeScript sources, not this file. */
"use strict";
var __OASISNetLib = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // packages/net/src/browser-entry.ts
  var browser_entry_exports = {};
  __export(browser_entry_exports, {
    Hub: () => Hub,
    INTERP: () => INTERP,
    LocalTransport: () => LocalTransport,
    Session: () => Session,
    Track: () => Track,
    WsTransport: () => WsTransport,
    protocol: () => src_exports
  });

  // packages/protocol/src/index.ts
  var src_exports = {};
  __export(src_exports, {
    FLAG: () => FLAG,
    KIND: () => KIND,
    LIMITS: () => LIMITS,
    PROTOCOL_VERSION: () => PROTOCOL_VERSION,
    ROOM_CODE_ALPHABET: () => ROOM_CODE_ALPHABET,
    isWorldId: () => isWorldId,
    normalizeRoomCode: () => normalizeRoomCode,
    parseC2S: () => parseC2S,
    parseState: () => parseState,
    sanitizeChat: () => sanitizeChat,
    sanitizeName: () => sanitizeName
  });
  var PROTOCOL_VERSION = 1;
  var KIND = { CAR: 0, FOOT: 1, HELI: 2, BOAT: 3, PLANE: 4, CHUTE: 5, TRANSIT: 6, INTERIOR: 7 };
  var FLAG = { BRAKE: 1, LIGHTS: 2, SIREN: 4, NITRO: 8, HORN: 16, DEAD: 32, WARP: 64 };
  var LIMITS = {
    maxPlayers: 16,
    worldBound: 2e4,
    nameMax: 14,
    chatMax: 140,
    roomCodeLen: 6,
    /** max plausible speed in m/s per kind index (CAR, FOOT, HELI, BOAT, PLANE, CHUTE, TRANSIT, INTERIOR) */
    speedCap: [150, 14, 110, 60, 220, 70, 120, 14],
    maxAltitude: 4e3,
    vehicleIdMax: 1e5
  };
  var ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  var isNum = (v) => typeof v === "number" && Number.isFinite(v);
  function sanitizeName(raw, fallbackSeed = 0) {
    let s = typeof raw === "string" ? raw.normalize("NFKC").replace(/[^A-Za-z0-9 _.\-]/g, "").replace(/\s+/g, " ").trim() : "";
    s = s.slice(0, LIMITS.nameMax).trim();
    return s.length >= 2 ? s : "PILOT-" + String(1e3 + Math.abs(Math.floor(fallbackSeed)) % 9e3);
  }
  function sanitizeChat(raw) {
    if (typeof raw !== "string") return null;
    const s = raw.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, LIMITS.chatMax);
    return s.length ? s : null;
  }
  function normalizeRoomCode(raw) {
    if (typeof raw !== "string") return null;
    const c = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
    return c.length === LIMITS.roomCodeLen && [...c].every((ch) => ROOM_CODE_ALPHABET.includes(ch)) ? c : null;
  }
  function isWorldId(raw) {
    return typeof raw === "string" && /^[a-z][a-z0-9-]{1,30}$/.test(raw);
  }
  function parseState(raw) {
    if (!Array.isArray(raw) || raw.length !== 10 || !raw.every(isNum)) return null;
    const [x, z, h, v, y, kind, vid, steer, flags, dmg] = raw;
    const b = LIMITS.worldBound;
    if (Math.abs(x) > b || Math.abs(z) > b || Math.abs(y) > LIMITS.maxAltitude || Math.abs(h) > 1e3 || Math.abs(v) > 1e3) return null;
    if (!Number.isInteger(kind) || kind < 0 || kind > 7) return null;
    if (!Number.isInteger(vid) || vid < 0 || vid > LIMITS.vehicleIdMax) return null;
    if (!Number.isInteger(flags) || flags < 0 || flags > 255) return null;
    const r = (n, d) => Math.round(n * d) / d;
    return [r(x, 100), r(z, 100), r(h, 1e3), r(v, 100), r(y, 100), kind, vid, Math.max(-1, Math.min(1, r(steer, 100))), flags, Math.max(0, Math.min(100, Math.round(dmg)))];
  }
  function parseC2S(raw) {
    if (typeof raw !== "object" || raw === null) return null;
    const m = raw;
    switch (m.t) {
      case "hello":
        if (!isNum(m.v) || !isWorldId(m.world)) return null;
        return {
          t: "hello",
          v: m.v,
          name: typeof m.name === "string" ? m.name.slice(0, 64) : "",
          world: m.world,
          ...typeof m.room === "string" ? { room: m.room.slice(0, 16) } : {},
          ...m.create === true ? { create: true } : {}
        };
      case "s": {
        const s = parseState(m.s);
        return s ? { t: "s", s } : null;
      }
      case "chat":
        return typeof m.x === "string" ? { t: "chat", x: m.x.slice(0, 400) } : null;
      case "ping":
        return isNum(m.c) ? { t: "ping", c: m.c % 1e9 } : null;
      default:
        return null;
    }
  }

  // packages/hub/src/index.ts
  var Bucket = class {
    constructor(cap, perSec, now) {
      __publicField(this, "cap", cap);
      __publicField(this, "perSec", perSec);
      __publicField(this, "tokens");
      __publicField(this, "last");
      this.tokens = cap;
      this.last = now;
    }
    take(now) {
      this.tokens = Math.min(this.cap, this.tokens + (now - this.last) / 1e3 * this.perSec);
      this.last = now;
      if (this.tokens < 1) return false;
      this.tokens -= 1;
      return true;
    }
  };
  var Hub = class {
    constructor(o) {
      __publicField(this, "o", o);
      __publicField(this, "conns", /* @__PURE__ */ new Map());
      __publicField(this, "rooms", /* @__PURE__ */ new Map());
      __publicField(this, "byCode", /* @__PURE__ */ new Map());
      __publicField(this, "badJoinByIp", /* @__PURE__ */ new Map());
      __publicField(this, "max");
      __publicField(this, "rng");
      __publicField(this, "nameSeed", 0);
      var _a, _b;
      this.max = (_a = o.maxPlayers) != null ? _a : LIMITS.maxPlayers;
      this.rng = (_b = o.rng) != null ? _b : Math.random;
    }
    // ---------- connection lifecycle ----------
    connect(connId, send, ip = "unknown") {
      this.conns.set(connId, { id: connId, send, ip, player: null, helloAt: 0, badJoins: 0, bucketMisc: new Bucket(10, 5, this.o.now()) });
    }
    disconnect(connId) {
      const c = this.conns.get(connId);
      if (!c) return;
      if (c.player) this.removePlayer(c.player);
      this.conns.delete(connId);
    }
    /** Feed one decoded-JSON message from a client. Never throws. */
    receive(connId, raw) {
      const c = this.conns.get(connId);
      if (!c) return;
      try {
        const m = parseC2S(raw);
        if (!m) {
          if (!c.bucketMisc.take(this.o.now())) this.kick(c, "rate");
          return;
        }
        this.handle(c, m);
      } catch (e) {
        c.send({ t: "err", c: "server", m: "internal error" });
      }
    }
    // ---------- message handling ----------
    handle(c, m) {
      const now = this.o.now();
      switch (m.t) {
        case "ping":
          if (c.bucketMisc.take(now)) c.send({ t: "pong", c: m.c });
          return;
        case "hello":
          this.hello(c, m);
          return;
        case "s": {
          const p = c.player;
          if (p) this.state(p, m.s, now);
          return;
        }
        case "chat": {
          const p = c.player;
          if (!p) return;
          if (!p.chatBucket.take(now)) {
            c.send({ t: "err", c: "rate", m: "You are sending messages too fast." });
            return;
          }
          const x = sanitizeChat(m.x);
          if (x) this.broadcast(p.room, { t: "chat", id: p.id, name: p.name, x, ts: now });
          return;
        }
      }
    }
    hello(c, m) {
      var _a;
      const now = this.o.now();
      if (c.player) return;
      if (m.v !== PROTOCOL_VERSION) {
        this.fail(c, "bad_version", "Client and server protocol versions differ.");
        return;
      }
      let room = null;
      if (m.create) {
        room = this.newRoom(m.world, true);
      } else if (m.room !== void 0 && m.room !== "") {
        const code = normalizeRoomCode(m.room);
        room = code ? (_a = this.byCode.get(code)) != null ? _a : null : null;
        if (!room || room.world !== m.world) {
          this.badJoin(c, now);
          this.fail(c, "no_room", "No such room.");
          return;
        }
      } else {
        room = this.lobbyFor(m.world);
      }
      if (room.players.size >= this.max) {
        this.fail(c, "room_full", "That room is full.");
        return;
      }
      const used = new Set([...room.players.values()].map((p2) => p2.name));
      let name = sanitizeName(m.name, ++this.nameSeed * 7919 + Math.floor(this.rng() * 9e3));
      for (let i = 2; used.has(name); i++) name = name.slice(0, LIMITS.nameMax - 3) + "-" + i;
      const id = this.newId();
      const p = {
        id,
        name,
        connId: c.id,
        room,
        s: null,
        sAt: 0,
        dirty: false,
        stateBucket: new Bucket(40, 30, now),
        chatBucket: new Bucket(4, 1.4, now),
        strikes: 0,
        strikeAt: 0,
        warpAt: -1e9,
        lastSeen: now
      };
      room.players.set(id, p);
      c.player = p;
      c.helloAt = now;
      const others = [...room.players.values()].filter((q) => q !== p).map((q) => q.s ? { id: q.id, name: q.name, s: q.s } : { id: q.id, name: q.name });
      c.send({ t: "welcome", v: PROTOCOL_VERSION, id, name, room: room.key, ...room.code ? { code: room.code } : {}, private: room.isPrivate, world: room.world, players: others });
      this.broadcast(room, { t: "join", p: { id, name } }, p);
    }
    state(p, s, now) {
      var _a;
      if (!p.stateBucket.take(now)) return;
      p.lastSeen = now;
      const prev = p.s;
      let next = s;
      if (prev) {
        const dt = Math.max(0.02, Math.min(2, (now - p.sAt) / 1e3));
        const cap = (_a = LIMITS.speedCap[s[5]]) != null ? _a : 150;
        const allowed = cap * dt * 1.6 + 3;
        const dx = s[0] - prev[0], dz = s[1] - prev[1];
        const d = Math.hypot(dx, dz);
        const warp = (s[8] & FLAG.WARP) !== 0 && now - p.warpAt > 4e3;
        if (warp) {
          p.warpAt = now;
          next = [s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8] & ~FLAG.WARP, s[9]];
          if (d > allowed) this.broadcast(p.room, { t: "ev", id: p.id, k: "warp", d: { x: s[0], z: s[1] } });
        } else if (d > allowed) {
          const k = allowed / d;
          next = [Math.round((prev[0] + dx * k) * 100) / 100, Math.round((prev[1] + dz * k) * 100) / 100, s[2], s[3], s[4], s[5], s[6], s[7], s[8] & ~FLAG.WARP, s[9]];
          if (now - p.strikeAt > 1e4) p.strikes = 0;
          p.strikes++;
          p.strikeAt = now;
          if (p.strikes === 6) this.broadcast(p.room, { t: "ev", id: p.id, k: "warp", d: { x: next[0], z: next[1] } });
          if (p.strikes > 40) {
            const c = this.conns.get(p.connId);
            if (c) this.kick(c, "banned");
            return;
          }
        }
        const was = prev[5], is = next[5];
        if (was !== is) {
          if (was === 1 && is !== 1) this.broadcast(p.room, { t: "ev", id: p.id, k: "enter", d: { kind: is, vid: next[6] } });
          else if (was !== 1 && is === 1) this.broadcast(p.room, { t: "ev", id: p.id, k: "exit", d: { kind: was, vid: prev[6], x: prev[0], z: prev[1], h: prev[2], y: prev[4] } });
        }
      }
      if (next[8] & FLAG.WARP) next = [next[0], next[1], next[2], next[3], next[4], next[5], next[6], next[7], next[8] & ~FLAG.WARP, next[9]];
      p.s = next;
      p.sAt = now;
      p.dirty = true;
    }
    // ---------- periodic work (call every ~100 ms) ----------
    tick() {
      var _a;
      const now = this.o.now();
      for (const room of this.rooms.values()) {
        room.tickN++;
        const full = room.tickN % 20 === 0;
        const players = [...room.players.values()];
        for (const p of players) {
          if (now - p.lastSeen > 45e3) {
            const c = this.conns.get(p.connId);
            if (c) this.kick(c, "idle");
          }
        }
        if (players.length < 2) {
          for (const p of players) p.dirty = false;
          this.collect(room);
          continue;
        }
        const snapAll = {};
        let any = false;
        for (const p of players) if (p.s && (p.dirty || full)) {
          snapAll[p.id] = p.s;
          any = true;
        }
        if (any) {
          for (const p of players) {
            const out = {};
            let n = 0;
            for (const id in snapAll) if (id !== p.id) {
              out[id] = snapAll[id];
              n++;
            }
            if (n) (_a = this.conns.get(p.connId)) == null ? void 0 : _a.send({ t: "snap", n: room.tickN, p: out });
          }
        }
        for (const p of players) p.dirty = false;
      }
      for (const [ip, v] of this.badJoinByIp) if (now - v.at > 6e4) this.badJoinByIp.delete(ip);
    }
    // ---------- introspection (tests, health endpoints) ----------
    stats() {
      let players = 0;
      for (const r of this.rooms.values()) players += r.players.size;
      return { connections: this.conns.size, rooms: this.rooms.size, players };
    }
    // ---------- internals ----------
    newId() {
      let s = "";
      for (let i = 0; i < 8; i++) s += Math.floor(this.rng() * 16).toString(16);
      return s;
    }
    newRoom(world, isPrivate, key) {
      let code;
      if (isPrivate) {
        do {
          code = "";
          for (let i = 0; i < LIMITS.roomCodeLen; i++) code += ROOM_CODE_ALPHABET[Math.floor(this.rng() * ROOM_CODE_ALPHABET.length)];
        } while (this.byCode.has(code));
      }
      const room = { key: key != null ? key : `priv:${code}`, world, code, isPrivate, players: /* @__PURE__ */ new Map(), tickN: 0, createdAt: this.o.now() };
      this.rooms.set(room.key, room);
      if (code) this.byCode.set(code, room);
      return room;
    }
    lobbyFor(world) {
      for (let n = 1; n < 1e3; n++) {
        const key = `lobby:${world}:${n}`;
        const r = this.rooms.get(key);
        if (!r) return this.newRoom(world, false, key);
        if (r.players.size < this.max) return r;
      }
      return this.newRoom(world, false, `lobby:${world}:overflow`);
    }
    removePlayer(p) {
      const room = p.room;
      room.players.delete(p.id);
      const c = this.conns.get(p.connId);
      if (c) c.player = null;
      this.broadcast(room, { t: "leave", id: p.id });
      this.collect(room);
    }
    collect(room) {
      if (room.players.size === 0 && (room.isPrivate || room.key.endsWith(":overflow") || this.lobbyIsLast(room))) {
        this.rooms.delete(room.key);
        if (room.code) this.byCode.delete(room.code);
      }
    }
    lobbyIsLast(room) {
      return !room.key.endsWith(":1");
    }
    broadcast(room, msg, except) {
      var _a;
      for (const q of room.players.values()) if (q !== except) (_a = this.conns.get(q.connId)) == null ? void 0 : _a.send(msg);
    }
    fail(c, code, m) {
      c.send({ t: "err", c: code, m });
    }
    kick(c, code) {
      var _a, _b;
      c.send({ t: "err", c: code, m: code === "idle" ? "Disconnected: idle." : "Disconnected by server." });
      (_b = (_a = this.o).kick) == null ? void 0 : _b.call(_a, c.id, code);
      this.disconnect(c.id);
    }
    badJoin(c, now) {
      var _a;
      c.badJoins++;
      const e = (_a = this.badJoinByIp.get(c.ip)) != null ? _a : { n: 0, at: now };
      if (now - e.at > 6e4) {
        e.n = 0;
        e.at = now;
      }
      e.n++;
      this.badJoinByIp.set(c.ip, e);
      if (c.badJoins > 5 || e.n > 15) this.kick(c, "rate");
    }
  };

  // packages/net/src/ws-transport.ts
  var WsTransport = class {
    constructor(url) {
      __publicField(this, "url", url);
      __publicField(this, "kind", "ws");
      __publicField(this, "onMessage", () => {
      });
      __publicField(this, "onClose", () => {
      });
      __publicField(this, "ws", null);
    }
    open() {
      return new Promise((resolve, reject) => {
        let settled = false;
        let ws;
        try {
          ws = new WebSocket(this.url);
        } catch (e) {
          reject(e instanceof Error ? e : new Error(String(e)));
          return;
        }
        this.ws = ws;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            try {
              ws.close();
            } catch (e) {
            }
            reject(new Error("connect timeout"));
          }
        }, 6e3);
        ws.onopen = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve();
          }
        };
        ws.onmessage = (ev) => {
          if (typeof ev.data !== "string") return;
          try {
            this.onMessage(JSON.parse(ev.data));
          } catch (e) {
          }
        };
        ws.onerror = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(new Error("connection failed"));
          }
        };
        ws.onclose = (ev) => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            reject(new Error("closed during connect"));
            return;
          }
          this.onClose(ev.reason || `closed (${ev.code})`);
        };
      });
    }
    send(m) {
      if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m));
    }
    close() {
      const w = this.ws;
      this.ws = null;
      if (w) {
        w.onclose = null;
        w.onmessage = null;
        try {
          w.close();
        } catch (e) {
        }
      }
    }
  };

  // packages/net/src/local-transport.ts
  var BEAT_MS = 1e3;
  var HOST_TIMEOUT_MS = 3500;
  var PROBE_MS = 450;
  var LocalTransport = class {
    constructor(o = {}) {
      __publicField(this, "kind", "local");
      __publicField(this, "onMessage", () => {
      });
      __publicField(this, "onClose", () => {
      });
      __publicField(this, "tabId");
      __publicField(this, "bc", null);
      __publicField(this, "hub", null);
      __publicField(this, "hostId", null);
      __publicField(this, "peers", /* @__PURE__ */ new Set());
      __publicField(this, "lastBeat", 0);
      __publicField(this, "timers", []);
      __publicField(this, "closed", false);
      __publicField(this, "now");
      __publicField(this, "chan");
      var _a, _b, _c;
      this.tabId = (_a = o.tabId) != null ? _a : Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      this.now = (_b = o.now) != null ? _b : (() => Date.now());
      this.chan = (_c = o.channel) != null ? _c : "oasis-local-v1";
    }
    get isHost() {
      return this.hub !== null;
    }
    open() {
      if (typeof BroadcastChannel === "undefined") return Promise.reject(new Error("BroadcastChannel not supported in this browser"));
      this.bc = new BroadcastChannel(this.chan);
      this.bc.onmessage = (ev) => this.onWire(ev.data);
      this.bc.postMessage({ k: "probe", tab: this.tabId });
      return new Promise((resolve) => {
        setTimeout(() => {
          if (this.closed) return;
          if (this.hostId === null) this.becomeHost();
          this.timers.push(setInterval(() => this.watch(), 700));
          resolve();
        }, PROBE_MS);
      });
    }
    becomeHost() {
      var _a;
      this.hostId = this.tabId;
      this.hub = new Hub({ now: this.now });
      this.hub.connect(this.tabId, (m) => this.onMessage(m), "local");
      this.timers.push(setInterval(() => {
        var _a2;
        return (_a2 = this.hub) == null ? void 0 : _a2.tick();
      }, 100));
      this.timers.push(setInterval(() => {
        var _a2;
        return (_a2 = this.bc) == null ? void 0 : _a2.postMessage({ k: "beat", tab: this.tabId });
      }, BEAT_MS));
      (_a = this.bc) == null ? void 0 : _a.postMessage({ k: "beat", tab: this.tabId });
    }
    demote(newHost) {
      this.hub = null;
      this.peers.clear();
      this.hostId = newHost;
      this.lastBeat = this.now();
      for (const t of this.timers) clearInterval(t);
      this.timers = [];
      this.timers.push(setInterval(() => this.watch(), 700));
      this.onClose("host changed");
    }
    watch() {
      if (this.hub || this.closed) return;
      if (this.hostId !== null && this.now() - this.lastBeat > HOST_TIMEOUT_MS) this.onClose("host lost");
    }
    onWire(w) {
      var _a;
      if (this.closed || !w || w.tab === this.tabId) return;
      switch (w.k) {
        case "probe":
          if (this.hub) (_a = this.bc) == null ? void 0 : _a.postMessage({ k: "beat", tab: this.tabId });
          return;
        case "beat":
          if (this.hub) {
            if (w.tab < this.tabId) this.demote(w.tab);
            return;
          }
          this.hostId = w.tab;
          this.lastBeat = this.now();
          return;
        case "up":
          if (this.hub && w.host === this.tabId) {
            if (!this.peers.has(w.tab)) {
              this.peers.add(w.tab);
              this.hub.connect(w.tab, (m) => {
                var _a2;
                return (_a2 = this.bc) == null ? void 0 : _a2.postMessage({ k: "down", tab: this.tabId, to: w.tab, m });
              }, "local");
            }
            this.hub.receive(w.tab, w.m);
          }
          return;
        case "down":
          if (w.to === this.tabId && !this.hub) this.onMessage(w.m);
          return;
        case "bye":
          if (this.hub) {
            this.peers.delete(w.tab);
            this.hub.disconnect(w.tab);
          } else if (w.tab === this.hostId) this.onClose("host left");
          return;
      }
    }
    send(m) {
      var _a;
      if (this.closed) return;
      if (this.hub) {
        this.hub.receive(this.tabId, m);
        return;
      }
      if (this.hostId) (_a = this.bc) == null ? void 0 : _a.postMessage({ k: "up", tab: this.tabId, host: this.hostId, m });
    }
    close() {
      var _a, _b, _c;
      if (this.closed) return;
      this.closed = true;
      for (const t of this.timers) clearInterval(t);
      this.timers = [];
      try {
        (_a = this.bc) == null ? void 0 : _a.postMessage({ k: "bye", tab: this.tabId });
      } catch (e) {
      }
      (_b = this.hub) == null ? void 0 : _b.disconnect(this.tabId);
      this.hub = null;
      (_c = this.bc) == null ? void 0 : _c.close();
      this.bc = null;
    }
  };

  // packages/net/src/interp.ts
  var INTERP = { delayMs: 120, extrapMs: 250, snapDist: 80, maxSamples: 24 };
  var wrap = (a) => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };
  var toPose = (s) => ({ x: s[0], z: s[1], h: s[2], v: s[3], y: s[4], kind: s[5], vid: s[6], steer: s[7], flags: s[8], dmg: s[9] });
  var Track = class {
    constructor() {
      __publicField(this, "buf", []);
    }
    push(t, s) {
      const last = this.buf[this.buf.length - 1];
      if (last && t <= last.t) t = last.t + 1;
      this.buf.push({ t, s });
      if (this.buf.length > INTERP.maxSamples) this.buf.shift();
    }
    get latest() {
      return this.buf.length ? this.buf[this.buf.length - 1].s : null;
    }
    get lastT() {
      return this.buf.length ? this.buf[this.buf.length - 1].t : 0;
    }
    get size() {
      return this.buf.length;
    }
    /** Pose to render at local time `now` (renders INTERP.delayMs in the past). */
    sample(now) {
      const b = this.buf;
      if (!b.length) return null;
      const rt = now - INTERP.delayMs;
      const first = b[0], last = b[b.length - 1];
      if (rt <= first.t) return toPose(first.s);
      if (rt >= last.t) {
        const p = toPose(last.s);
        const dt = Math.min(rt - last.t, INTERP.extrapMs) / 1e3;
        if (dt > 0 && p.kind !== 1 && p.kind !== 7) {
          p.x += Math.sin(p.h) * p.v * dt;
          p.z -= Math.cos(p.h) * p.v * dt;
        }
        return p;
      }
      let i = b.length - 1;
      while (i > 0 && b[i - 1].t > rt) i--;
      const a = b[i - 1], c = b[i];
      const A = a.s, B = c.s;
      if (Math.hypot(B[0] - A[0], B[1] - A[1]) > INTERP.snapDist) return toPose(B);
      const k = (rt - a.t) / (c.t - a.t);
      const near = k < 0.5 ? A : B;
      return {
        x: A[0] + (B[0] - A[0]) * k,
        z: A[1] + (B[1] - A[1]) * k,
        y: A[4] + (B[4] - A[4]) * k,
        h: A[2] + wrap(B[2] - A[2]) * k,
        v: A[3] + (B[3] - A[3]) * k,
        kind: near[5],
        vid: near[6],
        steer: A[7] + (B[7] - A[7]) * k,
        flags: near[8],
        dmg: near[9]
      };
    }
  };

  // packages/net/src/session.ts
  var TERMINAL = /* @__PURE__ */ new Set(["bad_version", "no_room", "room_full", "banned", "bad_hello"]);
  var SEND_MS = 100;
  var PING_MS = 4e3;
  var BACKOFF = [500, 1e3, 2e3, 3e3, 5e3, 5e3, 8e3, 8e3];
  var Session = class {
    constructor(so) {
      __publicField(this, "so", so);
      __publicField(this, "status", "idle");
      __publicField(this, "selfId", "");
      __publicField(this, "selfName", "");
      __publicField(this, "room", null);
      __publicField(this, "rtt", 0);
      __publicField(this, "remotes", /* @__PURE__ */ new Map());
      __publicField(this, "chatLog", []);
      __publicField(this, "tr", null);
      __publicField(this, "opts", null);
      __publicField(this, "handlers", { status: [], players: [], chat: [], ev: [], room: [] });
      __publicField(this, "pending", null);
      __publicField(this, "lastSent", 0);
      __publicField(this, "timers", []);
      __publicField(this, "retry", 0);
      __publicField(this, "retryTimer", null);
      __publicField(this, "wantOnline", false);
      __publicField(this, "pingN", 0);
      __publicField(this, "pingAt", /* @__PURE__ */ new Map());
      __publicField(this, "now");
      var _a;
      this.now = (_a = so.now) != null ? _a : (() => Date.now());
    }
    on(k, fn) {
      this.handlers[k].push(fn);
      return () => {
        const a = this.handlers[k];
        const i = a.indexOf(fn);
        if (i >= 0) a.splice(i, 1);
      };
    }
    emit(k, ...a) {
      for (const fn of [...this.handlers[k]]) {
        try {
          fn(...a);
        } catch (e) {
          console.error("[oasis/net] handler error", e);
        }
      }
    }
    /** Join a lobby, create a private room, or join by code. Safe to call again (leaves the old session first). */
    async join(o) {
      this.teardown();
      this.opts = o;
      this.wantOnline = true;
      this.retry = 0;
      await this.connect();
    }
    leave() {
      this.wantOnline = false;
      this.teardown();
      this.setStatus("idle");
    }
    chat(text) {
      var _a;
      if (this.status === "online") (_a = this.tr) == null ? void 0 : _a.send({ t: "chat", x: text });
    }
    /** Call every frame (or whenever) with the local player's state; uploads are throttled to 10 Hz, latest wins. */
    sendState(s) {
      if (this.status !== "online") return;
      this.pending = s;
      const t = this.now();
      if (t - this.lastSent >= SEND_MS) this.flush(t);
    }
    /** Interpolated poses for all remotes at local time `now`. */
    poses(now = this.now()) {
      const out = [];
      for (const r of this.remotes.values()) {
        const p = r.track.sample(now);
        if (p) out.push({ id: r.id, name: r.name, pose: p });
      }
      return out;
    }
    // ---------------- internals ----------------
    flush(t) {
      if (!this.pending || !this.tr) return;
      this.tr.send({ t: "s", s: this.pending });
      this.pending = null;
      this.lastSent = t;
    }
    setStatus(s, detail) {
      this.status = s;
      this.emit("status", s, detail);
    }
    async connect() {
      const o = this.opts;
      if (!o) return;
      this.setStatus(this.retry ? "reconnecting" : "connecting");
      const tr = this.so.makeTransport();
      this.tr = tr;
      tr.onMessage = (m) => {
        if (this.tr === tr) this.onServer(m);
      };
      tr.onClose = (reason) => {
        if (this.tr === tr) this.onClosed(reason);
      };
      try {
        await tr.open();
      } catch (e) {
        if (this.tr !== tr) return;
        this.onClosed(e instanceof Error ? e.message : "connection failed");
        return;
      }
      if (this.tr !== tr) {
        tr.close();
        return;
      }
      tr.send({ t: "hello", v: PROTOCOL_VERSION, name: o.name, world: o.world, ...o.room ? { room: o.room } : {}, ...o.create ? { create: true } : {} });
    }
    onServer(m) {
      var _a;
      const t = this.now();
      switch (m.t) {
        case "welcome": {
          this.retry = 0;
          this.selfId = m.id;
          this.selfName = m.name;
          this.room = { room: m.room, private: m.private, world: m.world, ...m.code ? { code: m.code } : {} };
          if (m.private && m.code && this.opts) this.opts = { ...this.opts, room: m.code, create: false };
          this.remotes.clear();
          for (const p of m.players) this.addRemote(p, t);
          this.startTimers();
          this.setStatus("online");
          this.emit("room", this.room);
          this.emit("players");
          this.sys(`Joined ${m.private ? "private room " + ((_a = m.code) != null ? _a : "") : "the lobby"} as ${m.name}.`);
          return;
        }
        case "join":
          this.addRemote(m.p, t);
          this.emit("players");
          this.sys(`${m.p.name} joined.`);
          return;
        case "leave": {
          const r = this.remotes.get(m.id);
          if (r) {
            this.remotes.delete(m.id);
            this.emit("players");
            this.sys(`${r.name} left.`);
          }
          return;
        }
        case "snap":
          for (const id in m.p) {
            const r = this.remotes.get(id);
            const s = m.p[id];
            if (r && s) r.track.push(t, s);
          }
          return;
        case "chat": {
          const l = { id: m.id, name: m.name, x: m.x, ts: m.ts, mine: m.id === this.selfId };
          this.pushChat(l);
          return;
        }
        case "ev":
          this.emit("ev", { id: m.id, k: m.k, d: m.d });
          return;
        case "pong": {
          const at = this.pingAt.get(m.c);
          if (at !== void 0) {
            this.rtt = t - at;
            this.pingAt.delete(m.c);
          }
          return;
        }
        case "err":
          this.sys(m.m);
          if (TERMINAL.has(m.c)) {
            this.wantOnline = false;
            this.teardown();
            this.setStatus("error", m.m);
          }
          return;
      }
    }
    addRemote(p, t) {
      const tr = new Track();
      if (p.s) tr.push(t - 400, p.s);
      this.remotes.set(p.id, { id: p.id, name: p.name, track: tr });
    }
    startTimers() {
      for (const x of this.timers) clearInterval(x);
      this.timers = [
        setInterval(() => {
          if (this.pending) this.flush(this.now());
        }, SEND_MS),
        setInterval(() => {
          var _a;
          const c = ++this.pingN;
          this.pingAt.set(c, this.now());
          if (this.pingAt.size > 8) this.pingAt.delete(this.pingAt.keys().next().value);
          (_a = this.tr) == null ? void 0 : _a.send({ t: "ping", c });
        }, PING_MS)
      ];
    }
    onClosed(reason) {
      var _a;
      for (const x of this.timers) clearInterval(x);
      this.timers = [];
      this.tr = null;
      if (!this.wantOnline) return;
      if (this.retry >= BACKOFF.length) {
        this.wantOnline = false;
        this.remotes.clear();
        this.emit("players");
        this.setStatus("error", `Connection lost (${reason}).`);
        return;
      }
      const wait = (_a = BACKOFF[this.retry++]) != null ? _a : 8e3;
      this.remotes.clear();
      this.emit("players");
      this.setStatus("reconnecting", reason);
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        if (this.wantOnline) void this.connect();
      }, wait + Math.floor(Math.random() * 250));
    }
    teardown() {
      for (const x of this.timers) clearInterval(x);
      this.timers = [];
      if (this.retryTimer) {
        clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }
      const tr = this.tr;
      this.tr = null;
      if (tr) {
        tr.onMessage = () => {
        };
        tr.onClose = () => {
        };
        tr.close();
      }
      this.pending = null;
      this.room = null;
      this.selfId = "";
      if (this.remotes.size) {
        this.remotes.clear();
        this.emit("players");
      }
    }
    pushChat(l) {
      this.chatLog.push(l);
      if (this.chatLog.length > 80) this.chatLog.shift();
      this.emit("chat", l);
    }
    sys(x) {
      this.pushChat({ id: "", name: "", x, ts: this.now(), mine: false, system: true });
    }
  };
  return __toCommonJS(browser_entry_exports);
})();
window.OASIS=window.OASIS||{};window.OASIS.Net=__OASISNetLib;
