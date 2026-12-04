import type { Point, Stroke } from '@mlsvisio/core';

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
  enabled = false;
  color = '#f0b94a';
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
    this.canvas.setPointerCapture(e.pointerId);
    this.drawing = true;
    this.current = {
      id: Math.random().toString(36).slice(2, 10),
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

  clear() {
    this.strokes.clear();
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
}
