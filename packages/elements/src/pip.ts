/**
 * Vignette déplaçable (PiP) : suivi 1:1 du doigt, résistance élastique aux bords,
 * projection de l'élan au lâcher, ressort amorti qui reprend la vitesse du geste.
 * Interruptible à tout instant : on peut ressaisir la vignette en plein vol.
 */

const DECELERATION = 0.998;
/** Réponse du ressort en secondes (amortissement 1 : pas de rebond). */
const RESPONSE = 0.4;

/** Où ira l'élan si on laisse le geste décélérer (px). */
export const project = (velocity: number, rate = DECELERATION): number =>
  ((velocity / 1000) * rate) / (1 - rate);

export const rubberband = (overshoot: number, dimension: number, c = 0.55): number => {
  const sign = Math.sign(overshoot);
  const d = Math.abs(overshoot);
  return (sign * (d * dimension * c)) / (dimension + c * d);
};

interface Axis {
  x: number;
  v: number;
  target: number;
}

export interface PipOptions {
  margin?: number;
  /** Zones réservées (barre de commandes, etc.) */
  insets: () => { top: number; bottom: number };
}

export function makeDraggable(el: HTMLElement, container: HTMLElement, options: PipOptions) {
  const margin = options.margin ?? 16;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ax: Axis = { x: 0, v: 0, target: 0 };
  const ay: Axis = { x: 0, v: 0, target: 0 };
  let raf = 0;
  let corner: 'tl' | 'tr' | 'bl' | 'br' = 'br';
  let dragging = false;

  const bounds = () => {
    const { top, bottom } = options.insets();
    const w = container.clientWidth;
    const h = container.clientHeight;
    return {
      minX: margin,
      maxX: Math.max(margin, w - el.offsetWidth - margin),
      minY: margin + top,
      maxY: Math.max(margin + top, h - el.offsetHeight - margin - bottom),
    };
  };

  const cornerPoint = (c: typeof corner) => {
    const b = bounds();
    return { x: c.endsWith('l') ? b.minX : b.maxX, y: c.startsWith('t') ? b.minY : b.maxY };
  };

  const apply = () => {
    el.style.transform = `translate3d(${ax.x}px, ${ay.x}px, 0)`;
  };

  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const spring = (a: Axis, dt: number) => {
    const w = (2 * Math.PI) / RESPONSE;
    // Intégration semi-implicite, pas fixe pour rester stable.
    a.v += (-w * w * (a.x - a.target) - 2 * w * a.v) * dt;
    a.x += a.v * dt;
  };

  const settle = () => {
    stop();
    if (reduced()) {
      ax.x = ax.target;
      ay.x = ay.target;
      ax.v = ay.v = 0;
      apply();
      return;
    }
    let last = performance.now();
    const tick = (now: number) => {
      let remaining = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      while (remaining > 0) {
        const dt = Math.min(remaining, 1 / 240);
        spring(ax, dt);
        spring(ay, dt);
        remaining -= dt;
      }
      apply();
      const done =
        Math.abs(ax.x - ax.target) < 0.25 &&
        Math.abs(ay.x - ay.target) < 0.25 &&
        Math.abs(ax.v) < 4 &&
        Math.abs(ay.v) < 4;
      if (done) {
        ax.x = ax.target;
        ay.x = ay.target;
        apply();
        raf = 0;
      } else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  const snapTo = (c: typeof corner, animate: boolean) => {
    corner = c;
    const p = cornerPoint(c);
    ax.target = p.x;
    ay.target = p.y;
    if (animate) settle();
    else {
      stop();
      ax.x = p.x;
      ay.x = p.y;
      ax.v = ay.v = 0;
      apply();
    }
  };

  let grab = { dx: 0, dy: 0 };
  let history: { t: number; x: number; y: number }[] = [];

  el.style.touchAction = 'none';
  el.style.position = 'absolute';
  el.style.left = '0';
  el.style.top = '0';

  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    // On repart de la position affichée, jamais de la cible : pas de saut à l'interruption.
    stop();
    dragging = true;
    el.setPointerCapture(e.pointerId);
    const r = container.getBoundingClientRect();
    // Le point saisi reste sous le doigt.
    grab = { dx: e.clientX - r.left - ax.x, dy: e.clientY - r.top - ay.x };
    history = [{ t: e.timeStamp, x: ax.x, y: ay.x }];
    el.dataset.dragging = 'true';
  });

  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const r = container.getBoundingClientRect();
    const b = bounds();
    const raw = { x: e.clientX - r.left - grab.dx, y: e.clientY - r.top - grab.dy };
    const clamp = (v: number, min: number, max: number, dim: number) =>
      v < min ? min + rubberband(v - min, dim) : v > max ? max + rubberband(v - max, dim) : v;
    ax.x = clamp(raw.x, b.minX, b.maxX, container.clientWidth);
    ay.x = clamp(raw.y, b.minY, b.maxY, container.clientHeight);
    apply();
    history.push({ t: e.timeStamp, x: raw.x, y: raw.y });
    if (history.length > 6) history.shift();
  });

  const release = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    delete el.dataset.dragging;
    const first = history[0];
    const last = history[history.length - 1];
    let vx = 0;
    let vy = 0;
    if (first && last && last.t - first.t > 8 && e.timeStamp - last.t < 80) {
      const dt = (last.t - first.t) / 1000;
      vx = (last.x - first.x) / dt;
      vy = (last.y - first.y) / dt;
    }
    ax.v = vx;
    ay.v = vy;
    // Coin choisi d'après le point où l'élan s'arrêterait, pas d'après le point de lâcher.
    const px = ax.x + project(vx);
    const py = ay.x + project(vy);
    const b = bounds();
    const midX = (b.minX + b.maxX) / 2;
    const midY = (b.minY + b.maxY) / 2;
    snapTo(`${py < midY ? 't' : 'b'}${px < midX ? 'l' : 'r'}` as typeof corner, true);
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);

  const ro = new ResizeObserver(() => !dragging && snapTo(corner, false));
  ro.observe(container);
  snapTo(corner, false);

  return {
    refresh: () => snapTo(corner, false),
    destroy: () => {
      stop();
      ro.disconnect();
    },
  };
}
