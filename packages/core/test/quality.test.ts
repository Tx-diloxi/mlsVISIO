import { describe, expect, it } from 'vitest';
import { qualityLevel } from '../src/quality';

describe('qualityLevel', () => {
  it('classe selon la perte de paquets et la note MOS', () => {
    expect(qualityLevel({ videoReceived: { packetLossRatio: 0 }, quality: { mosV: 4.2 } })).toBe('good');
    expect(qualityLevel({ videoReceived: { packetLossRatio: 0.05 } })).toBe('fair');
    expect(qualityLevel({ videoSent: { packetLossRatio: 0.2 } })).toBe('poor');
    expect(qualityLevel({ quality: { mosV: 2 } })).toBe('poor');
  });
  it('ignore les mesures sans données', () => {
    expect(qualityLevel({ quality: { mosV: 'NoStream' } })).toBeNull();
    expect(qualityLevel(null)).toBeNull();
  });
});
