import type { Measure, Pin, Point } from '@mlsvisio/core';

/** Feuille A4 : 210 x 297 mm, la référence de taille connue posée dans le plan à mesurer. */
const A4_SHORT = 210;
const A4_LONG = 297;

type Mat = number[][];

/** Résout A·x = b par élimination de Gauss (pivot partiel). Renvoie null si le système est dégénéré. */
function solve(a: Mat, b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    if (Math.abs(m[p]![c]!) < 1e-9) return null;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let r = c + 1; r < n; r++) {
      const f = m[r]![c]! / m[c]![c]!;
      for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = m[r]![n]!;
    for (let k = r + 1; k < n; k++) s -= m[r]![k]! * x[k]!;
    x[r] = s / m[r]![r]!;
  }
  return x;
}

/** Homographie qui envoie 4 points de l'image sur 4 points du plan réel (en mm). */
export function homography(src: Point[], dst: Point[]): number[] | null {
  const a: Mat = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i]!;
    const { x: u, y: v } = dst[i]!;
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return solve(a, b);
}

export function project(h: number[], p: Point): Point {
  const w = h[6]! * p.x + h[7]! * p.y + 1;
  return { x: (h[0]! * p.x + h[1]! * p.y + h[2]!) / w, y: (h[3]! * p.x + h[4]! * p.y + h[5]!) / w };
}

export function formatLength(mm: number): string {
  const text = mm >= 1000 ? `${(mm / 1000).toFixed(2)} m` : `${(mm / 10).toFixed(1)} cm`;
  return text.replace('.', ',');
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export interface MeasureState {
  /** Coins de la feuille, dans l'ordre où on en fait le tour */
  quad: string[];
  segments: Array<{ a: string; b: string }>;
  /** Premier point d'un segment en cours de pose */
  pending: string | null;
}

/**
 * Calcule ce qu'il faut afficher. Les points sont des positions normalisées (0..1) ; `vw` et `vh`
 * donnent la taille de l'image pour décider quel côté de la feuille est le petit.
 * Valable pour des points dans le même plan que la feuille.
 */
export function buildMeasure(points: Map<string, Pin>, st: MeasureState, vw: number, vh: number): Measure {
  const px = (id: string): Point | null => {
    const p = points.get(id);
    return p ? { x: p.x * vw, y: p.y * vh } : null;
  };
  const norm = (id: string): Point => {
    const p = points.get(id)!;
    return { x: p.x, y: p.y };
  };
  const dots = [...st.quad, ...(st.pending ? [st.pending] : [])].filter((id) => points.has(id)).map(norm);
  const out: Measure = { quad: [], lines: [], dots };
  if (st.quad.length < 4) return out;

  const corners = st.quad.map(px);
  if (corners.some((c) => c === null)) return out;
  const [c0, c1, c2, c3] = corners as Point[];
  // Le côté qui paraît le plus court (c0-c1 ou c1-c2) est le petit côté de la feuille.
  const abShort = dist(c0!, c1!) <= dist(c1!, c2!);
  const w = abShort ? A4_SHORT : A4_LONG;
  const h = abShort ? A4_LONG : A4_SHORT;
  const H = homography(
    [c0!, c1!, c2!, c3!],
    [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ],
  );
  if (!H) return out;
  out.quad = st.quad.map(norm);
  out.dots = dots.filter((_, i) => i >= 4);
  for (const s of st.segments) {
    const a = px(s.a);
    const b = px(s.b);
    if (!a || !b) continue;
    out.lines.push({
      a: norm(s.a),
      b: norm(s.b),
      label: formatLength(dist(project(H, a), project(H, b))),
      lost: Boolean(points.get(s.a)?.lost || points.get(s.b)?.lost),
    });
  }
  return out;
}
