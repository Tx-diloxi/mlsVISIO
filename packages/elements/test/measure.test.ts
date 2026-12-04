import { describe, expect, it } from 'vitest';
import { buildMeasure, formatLength, homography, project } from '../src/measure';

describe('mesure avec une feuille A4', () => {
  it('formate les longueurs', () => {
    expect(formatLength(124)).toBe('12,4 cm');
    expect(formatLength(1500)).toBe('1,50 m');
  });

  it('retrouve une longueur réelle malgré la perspective', () => {
    // Plan réel en mm -> image : une homographie connue (vue inclinée).
    const real = [
      { x: 0, y: 0 },
      { x: 210, y: 0 },
      { x: 210, y: 297 },
      { x: 0, y: 297 },
    ];
    const img = [
      { x: 120, y: 80 },
      { x: 420, y: 100 },
      { x: 380, y: 520 },
      { x: 90, y: 470 },
    ];
    const toImg = homography(real, img)!;
    const vw = 640;
    const vh = 480;
    const at = (x: number, y: number) => {
      const p = project(toImg, { x, y });
      return { id: '', x: p.x / vw, y: p.y / vh };
    };
    const points = new Map(
      img.map((p, i) => [`q${i}`, { id: `q${i}`, x: p.x / vw, y: p.y / vh }]),
    );
    // Un segment de 150 mm posé dans le plan de la feuille.
    points.set('a', { ...at(30, 40), id: 'a' });
    points.set('b', { ...at(180, 40), id: 'b' });
    const m = buildMeasure(points, { quad: ['q0', 'q1', 'q2', 'q3'], segments: [{ a: 'a', b: 'b' }], pending: null }, vw, vh);
    expect(m.lines[0]!.label).toBe('15,0 cm');
  });

  it('attend les 4 coins avant de mesurer', () => {
    const points = new Map([['q0', { id: 'q0', x: 0.1, y: 0.1 }]]);
    const m = buildMeasure(points, { quad: ['q0'], segments: [], pending: null }, 640, 480);
    expect(m.lines).toEqual([]);
    expect(m.dots).toHaveLength(1);
  });
});
