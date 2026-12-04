import type { Pin } from '@mlsvisio/core';

const W = 192; // largeur d'analyse : assez fin pour suivre, assez léger pour tourner à ~12 images/s
const P = 7; // demi-côté du gabarit (15 x 15 px)
const SEARCH = 16; // amplitude de recherche par image, en px d'analyse
const MAX_DIFF = 26; // écart moyen de niveau de gris au-delà duquel le repère est considéré perdu
const BLEND = 0.12; // part du nouveau gabarit mélangée à chaque suivi réussi (absorbe les changements d'éclairage)

interface Tracked extends Pin {
  patch: Float32Array;
}

/**
 * Suit des repères sur une vidéo par comparaison de gabarit (somme des écarts absolus) : le repère
 * reste collé à l'objet quand l'invité bouge sa caméra. Pas de dépendance, tout se fait en local.
 */
export class PinTracker {
  private pins = new Map<string, Tracked>();
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
  private frame = new Uint8Array(0);
  private w = W;
  private h = 0;
  private timer = 0;
  onUpdate?: (pins: Pin[]) => void;

  constructor(private video: HTMLVideoElement) {}

  has(id: string) {
    return this.pins.has(id);
  }

  get size() {
    return this.pins.size;
  }

  list(): Pin[] {
    return [...this.pins.values()].map(({ id, x, y, lost }) => ({ id, x, y, lost }));
  }

  add(pin: Pin) {
    if (!this.grab()) return;
    this.pins.set(pin.id, { ...pin, lost: false, patch: this.cut(pin.x * this.w, pin.y * this.h) });
    this.start();
    this.onUpdate?.(this.list());
  }

  clear() {
    this.pins.clear();
    clearInterval(this.timer);
    this.timer = 0;
  }

  private start() {
    if (!this.timer) this.timer = window.setInterval(() => this.step(), 80);
  }

  /** Copie l'image courante, réduite et en niveaux de gris. Faux si la vidéo n'est pas prête. */
  private grab(): boolean {
    const v = this.video;
    if (!v.videoWidth || !v.videoHeight || v.readyState < 2) return false;
    this.w = W;
    this.h = Math.round((W * v.videoHeight) / v.videoWidth);
    if (this.canvas.width !== this.w || this.canvas.height !== this.h) {
      this.canvas.width = this.w;
      this.canvas.height = this.h;
      this.frame = new Uint8Array(this.w * this.h);
    }
    this.ctx.drawImage(v, 0, 0, this.w, this.h);
    const d = this.ctx.getImageData(0, 0, this.w, this.h).data;
    for (let i = 0, j = 0; j < this.frame.length; i += 4, j++) {
      this.frame[j] = (d[i]! * 77 + d[i + 1]! * 151 + d[i + 2]! * 28) >> 8;
    }
    return true;
  }

  private cut(cx: number, cy: number): Float32Array {
    const out = new Float32Array((2 * P + 1) ** 2);
    const x0 = Math.round(cx) - P;
    const y0 = Math.round(cy) - P;
    let k = 0;
    for (let y = 0; y <= 2 * P; y++) {
      for (let x = 0; x <= 2 * P; x++) out[k++] = this.at(x0 + x, y0 + y);
    }
    return out;
  }

  private at(x: number, y: number): number {
    const cx = x < 0 ? 0 : x >= this.w ? this.w - 1 : x;
    const cy = y < 0 ? 0 : y >= this.h ? this.h - 1 : y;
    return this.frame[cy * this.w + cx]!;
  }

  private diff(patch: Float32Array, cx: number, cy: number, best: number): number {
    const x0 = cx - P;
    const y0 = cy - P;
    let sum = 0;
    let k = 0;
    for (let y = 0; y <= 2 * P; y++) {
      for (let x = 0; x <= 2 * P; x++) {
        sum += Math.abs(this.at(x0 + x, y0 + y) - patch[k++]!);
      }
      if (sum >= best) return sum; // abandon : déjà moins bon que le meilleur candidat
    }
    return sum;
  }

  private step() {
    if (!this.pins.size) return this.clear();
    if (!this.grab()) return;
    let changed = false;
    for (const pin of this.pins.values()) {
      const px = Math.round(pin.x * this.w);
      const py = Math.round(pin.y * this.h);
      let best = Infinity;
      let bx = px;
      let by = py;
      for (let dy = -SEARCH; dy <= SEARCH; dy++) {
        for (let dx = -SEARCH; dx <= SEARCH; dx++) {
          const s = this.diff(pin.patch, px + dx, py + dy, best);
          if (s < best) {
            best = s;
            bx = px + dx;
            by = py + dy;
          }
        }
      }
      const mean = best / pin.patch.length;
      const lost = mean > MAX_DIFF || bx < 0 || by < 0 || bx >= this.w || by >= this.h;
      if (!lost) {
        const fresh = this.cut(bx, by);
        for (let i = 0; i < fresh.length; i++) pin.patch[i] = pin.patch[i]! * (1 - BLEND) + fresh[i]! * BLEND;
        const nx = bx / this.w;
        const ny = by / this.h;
        if (Math.abs(nx - pin.x) > 0.002 || Math.abs(ny - pin.y) > 0.002 || pin.lost) changed = true;
        pin.x = nx;
        pin.y = ny;
      } else if (!pin.lost) {
        changed = true;
      }
      pin.lost = lost;
    }
    if (changed) this.onUpdate?.(this.list());
  }
}
