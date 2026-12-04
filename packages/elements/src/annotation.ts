import { uid } from '@mlsvisio/core';
import type { Measure, Pin, Point, Stroke } from '@mlsvisio/core';

/**
 * Couche de dessin au-dessus d'une vidéo. Les points sont normalisés (0..1) par rapport
 * à l'image réelle de la vidéo, pas à l'écran, pour rester alignés quel que soit le cadrage.
 */
export class AnnotationLayer {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private strokes = new Map<string, Stroke>();
  private current: Stroke | null = null;
  private drawing = false;
  private pins: Pin[] = [];
  private measure: Measure | null = null;
  /** Mode repère : un appui pose un repère au lieu de tracer */
  pinMode = false;
  onPin?: (p: Point) => void;
  enabled = false;
  color = '#ffd60a';
  onStroke?: (stroke: Stroke) => void;
  /** Rectangle de l'image affichée, en px dans le conteneur */
  onLayout?: (rect: { left: number; top: number; width: number; height: number }) => void;

  constructor(private video: HTMLVideoElement) {
    this.canvas.className = 'ann';
    this.canvas.addEventListener('pointerdown', this.down);
    this.canvas.addEventListener('pointermove', this.move);
    this.canvas.addEventListener('pointerup', this.up);
    this.canvas.addEventListener('pointercancel', this.up);
    video.addEventListener('loadedmetadata', () => this.layout());
    video.addEventListener('resize', () => this.layout());
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    this.canvas.style.pointerEvents = on ? 'auto' : 'none';
    this.canvas.style.cursor = on ? 'crosshair' : 'default';
  }

  /** Ajuste le canevas au rectangle réellement occupé par l'image (object-fit: contain). */
  layout() {
    const box = this.video;
    const vw = box.videoWidth;
    const vh = box.videoHeight;
    const cw = box.clientWidth;
    const ch = box.clientHeight;
    if (!vw || !vh || !cw || !ch) return;
    const scale = Math.min(cw / vw, ch / vh);
    const w = vw * scale;
    const h = vh * scale;
    const dpr = devicePixelRatio || 1;
    Object.assign(this.canvas.style, {
      left: `${(cw - w) / 2}px`,
      top: `${(ch - h) / 2}px`,
      width: `${w}px`,
      height: `${h}px`,
    });
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.onLayout?.({ left: (cw - w) / 2, top: (ch - h) / 2, width: w, height: h });
    this.redraw();
  }

  private pointOf(e: PointerEvent): Point {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  }

  private down = (e: PointerEvent) => {
    if (!this.enabled) return;
    if (this.pinMode) {
      this.onPin?.(this.pointOf(e));
      return;
    }
    this.canvas.setPointerCapture(e.pointerId);
    this.drawing = true;
    this.current = {
      id: uid(),
      color: this.color,
      width: 3,
      points: [this.pointOf(e)],
    };
    this.strokes.set(this.current.id, this.current);
    this.redraw();
  };

  private move = (e: PointerEvent) => {
    if (!this.drawing || !this.current) return;
    this.current.points.push(this.pointOf(e));
    this.redraw();
  };

  private up = () => {
    if (!this.drawing || !this.current) return;
    this.drawing = false;
    this.onStroke?.(this.current);
    this.current = null;
  };

  /** Trait reçu de l'autre côté (envoyé en une fois à la fin du tracé). */
  addRemote(stroke: Stroke) {
    this.strokes.set(stroke.id, stroke);
    this.redraw();
  }

  setMeasure(m: Measure | null) {
    this.measure = m;
    this.redraw();
  }

  setPins(pins: Pin[]) {
    this.pins = pins;
    this.redraw();
  }

  clear() {
    this.strokes.clear();
    this.pins = [];
    this.measure = null;
    this.redraw();
  }

  get isEmpty() {
    return this.strokes.size === 0;
  }

  private redraw() {
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const dpr = devicePixelRatio || 1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    this.drawMeasure(dpr);
    this.drawPins(dpr);
    ctx.lineCap = 'round';
    for (const s of this.strokes.values()) {
      if (!s.points.length) continue;
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.width * dpr;
      const [p0, ...rest] = s.points;
      if (!p0) continue;
      if (!rest.length) {
        ctx.beginPath();
        ctx.arc(p0.x * canvas.width, p0.y * canvas.height, s.width * dpr, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(p0.x * canvas.width, p0.y * canvas.height);
      for (const p of rest) ctx.lineTo(p.x * canvas.width, p.y * canvas.height);
      ctx.stroke();
    }
  }

  /** Mesure : contour de la feuille en pointillés, segments avec leur longueur au milieu. */
  private drawMeasure(dpr: number) {
    const m = this.measure;
    if (!m) return;
    const { ctx, canvas } = this;
    const at = (p: Point) => ({ x: p.x * canvas.width, y: p.y * canvas.height });
    ctx.save();
    ctx.strokeStyle = this.color;
    ctx.fillStyle = this.color;
    ctx.lineWidth = 2 * dpr;
    if (m.quad.length === 4) {
      ctx.globalAlpha = 0.55;
      ctx.setLineDash([6 * dpr, 5 * dpr]);
      ctx.beginPath();
      m.quad.forEach((p, i) => (i ? ctx.lineTo(at(p).x, at(p).y) : ctx.moveTo(at(p).x, at(p).y)));
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    for (const p of m.dots) {
      ctx.beginPath();
      ctx.arc(at(p).x, at(p).y, 4 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = `500 ${13 * dpr}px -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of m.lines) {
      const a = at(l.a);
      const b = at(l.b);
      ctx.globalAlpha = l.lost ? 0.45 : 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      for (const e of [a, b]) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, 3.5 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
      const label = l.lost ? `~ ${l.label}` : l.label;
      const w = ctx.measureText(label).width + 16 * dpr;
      const h = 24 * dpr;
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      ctx.fillStyle = 'rgba(13, 14, 15, 0.82)';
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - h / 2, w, h, 8 * dpr);
      ctx.fill();
      ctx.fillStyle = '#ececed';
      ctx.fillText(label, x, y);
      ctx.fillStyle = this.color;
    }
    ctx.restore();
  }

  /** Repère : anneau et point central, anneau en pointillés quand l'objet est perdu de vue. */
  private drawPins(dpr: number) {
    const { ctx, canvas } = this;
    this.pins.forEach((p, i) => {
      const x = p.x * canvas.width;
      const y = p.y * canvas.height;
      ctx.save();
      ctx.globalAlpha = p.lost ? 0.45 : 1;
      ctx.strokeStyle = this.color;
      ctx.fillStyle = this.color;
      ctx.lineWidth = 2.5 * dpr;
      ctx.setLineDash(p.lost ? [4 * dpr, 4 * dpr] : []);
      ctx.beginPath();
      ctx.arc(x, y, 16 * dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x, y, 3 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `500 ${12 * dpr}px -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x, y - 22 * dpr);
      ctx.restore();
    });
  }
}
