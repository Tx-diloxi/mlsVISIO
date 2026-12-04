// Jeu d'icônes unique : 24x24, trait 1.5, couleur héritée du texte.
const paths = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  micOff: '<path d="M4 4l16 16"/><path d="M9 9v2a3 3 0 0 0 4.6 2.5M15 10V6a3 3 0 0 0-5.7-1.3"/><path d="M5.5 11a6.5 6.5 0 0 0 10.2 5.3M18.5 11a6.5 6.5 0 0 1-.5 2.5M12 17.5V21"/>',
  video: '<rect x="3" y="6" width="12.5" height="12" rx="2.5"/><path d="M15.5 10.5l5-2.5v8l-5-2.5"/>',
  videoOff: '<path d="M4 4l16 16"/><path d="M15.5 11V8.5A2.5 2.5 0 0 0 13 6H7M3 8.5v7A2.5 2.5 0 0 0 5.5 18H13a2.5 2.5 0 0 0 2.5-2.5V14"/><path d="M15.5 10.5l5-2.5v8"/>',
  hangup: '<path d="M3.5 14.5c5-4.5 12-4.5 17 0l-2 2.5-3.2-1.3v-2.4a9 9 0 0 0-5.6 0v2.4L5.5 17z"/>',
  flip: '<path d="M9 5l1-1.5h4L15 5h2.5A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-9A2.5 2.5 0 0 1 6.5 5z"/><path d="M9.6 12.6a2.6 2.6 0 0 1 4.5-1.4M14.4 11.4a2.6 2.6 0 0 1-4.5 1.4M14.3 9.4v1.8h-1.8M9.7 14.6v-1.8h1.8"/>',
  torch: '<path d="M8 3h8l-1.5 5h-5zM9.5 8h5v12.5a1.5 1.5 0 0 1-1.5 1.5h-2a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M12 12v2.5"/>',
  chat: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5z"/>',
  camera: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H8l1.2-2h5.6L16 6h1.5A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.5"/>',
  screen: '<rect x="3" y="4.5" width="18" height="12" rx="2.5"/><path d="M8.5 20h7M12 16.5V20"/>',
  pen: '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M14.5 6l3 3"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  ruler: '<path d="M3 15.5l12.5-12.5 5.5 5.5L8.5 21z"/><path d="M7.5 12l2.5 2.5M10.5 9l2 2M13.5 6l2.5 2.5"/>',
  arrowUp: '<path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/>',
  eraser: '<path d="M8.5 20H20M5 14.5l8-8a2.1 2.1 0 0 1 3 0l3.5 3.5a2.1 2.1 0 0 1 0 3L13 19.5H8.5L5 16z"/>',
  send: '<path d="M4 12l16-8-6 16-3-6.5z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  download: '<path d="M12 4v11M7.5 11L12 15.5 16.5 11M5 20h14"/>',
} as const;

export type IconName = keyof typeof paths;

export const icon = (name: IconName, size = 20): string =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
