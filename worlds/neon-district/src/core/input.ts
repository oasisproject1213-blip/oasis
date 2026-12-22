/* Keyboard + mouse + pointer lock. Edge-triggered presses are consumed once per frame. */
namespace ND {
  export class Input {
    private down = new Set<string>();
    private pressed = new Set<string>();
    mouseDX = 0; mouseDY = 0; wheel = 0;
    locked = false;
    lmb = false; rmb = false; dragging = false;
    /** blocks gameplay keys while typing in the UI */
    enabled = true;
    onLockChange: (locked: boolean) => void = () => {};

    constructor(private el: HTMLElement) {
      window.addEventListener('keydown', (e) => {
        const t = e.target as HTMLElement;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
        if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1'].indexOf(e.code) >= 0) e.preventDefault();
        if (!this.down.has(e.code)) this.pressed.add(e.code);
        this.down.add(e.code);
      });
      window.addEventListener('keyup', (e) => { this.down.delete(e.code); });
      window.addEventListener('blur', () => { this.down.clear(); });
      document.addEventListener('pointerlockchange', () => {
        this.locked = document.pointerLockElement === this.el;
        this.onLockChange(this.locked);
      });
      el.addEventListener('mousedown', (e) => { if (e.button === 0) this.lmb = true; if (e.button === 2) this.rmb = true; this.dragging = true; });
      window.addEventListener('mouseup', (e) => { if (e.button === 0) this.lmb = false; if (e.button === 2) this.rmb = false; this.dragging = false; });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('mousemove', (e) => {
        if (this.locked || this.dragging) { this.mouseDX += e.movementX || 0; this.mouseDY += e.movementY || 0; }
      });
      el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    }
    lock(): void { try { const r = (this.el as any).requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (_) { /* not allowed yet */ } }
    unlock(): void { if (document.pointerLockElement) document.exitPointerLock(); }
    key(code: string): boolean { return this.enabled && this.down.has(code); }
    hit(code: string): boolean { return this.enabled && this.pressed.has(code); }
    axis(neg: string, pos: string): number { return (this.key(pos) ? 1 : 0) - (this.key(neg) ? 1 : 0); }
    /** call at the end of each frame */
    endFrame(): void { this.pressed.clear(); this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0; }
    /** test hooks */
    press(code: string): void { this.pressed.add(code); this.down.add(code); }
    release(code: string): void { this.down.delete(code); }
  }
}
