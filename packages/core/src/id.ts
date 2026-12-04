/** Identifiant court aléatoire (messages, tracés, repères). */
export const uid = (): string => Math.random().toString(36).slice(2, 10);
