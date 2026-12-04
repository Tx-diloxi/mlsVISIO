export type Quality = 'good' | 'fair' | 'poor';

interface VideoStats {
  packetLossRatio?: number;
}

/** Niveau de qualité déduit d'un événement `callStatsUpdate` d'apiRTC (perte de paquets et note MOS vidéo). */
export function qualityLevel(stats: unknown): Quality | null {
  const s = stats as {
    videoReceived?: VideoStats;
    videoSent?: VideoStats;
    quality?: { mosV?: unknown };
  } | null;
  if (!s) return null;
  const loss = s.videoReceived?.packetLossRatio ?? s.videoSent?.packetLossRatio;
  const mos = typeof s.quality?.mosV === 'number' ? s.quality.mosV : undefined;
  if (loss === undefined && mos === undefined) return null;
  if ((loss ?? 0) > 0.08 || (mos !== undefined && mos < 2.5)) return 'poor';
  if ((loss ?? 0) > 0.03 || (mos !== undefined && mos < 3.5)) return 'fair';
  return 'good';
}
