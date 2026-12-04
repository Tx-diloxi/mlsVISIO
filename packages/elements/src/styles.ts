export const styles = /* css */ `
:host {
  /* Couleurs système Apple (thème sombre) */
  --mlsvisio-bg: #000;
  --mlsvisio-text: rgba(255, 255, 255, 0.96);
  --mlsvisio-text-2: rgba(235, 235, 245, 0.68);
  --mlsvisio-text-3: rgba(235, 235, 245, 0.42);
  --mlsvisio-accent: #0a84ff;
  --mlsvisio-on-accent: #fff;
  --mlsvisio-danger: #ff453a;
  --mlsvisio-ok: #30d158;
  --mlsvisio-wait: #ff9f0a;
  --mlsvisio-ink: #fff;
  --mlsvisio-font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", sans-serif;
  --ease: cubic-bezier(0.32, 0.72, 0, 1);

  /* Liquid glass : matière translucide, flou saturé, reflet spéculaire sur le bord, ombre portée large */
  --glass: rgba(44, 44, 48, 0.36);
  --glass-strong: rgba(44, 44, 48, 0.58);
  --glass-blur: blur(24px) saturate(190%) brightness(1.06);
  --glass-edge:
    inset 0 1px 0 rgba(255, 255, 255, 0.46),
    inset 0 -1px 0 rgba(255, 255, 255, 0.1),
    inset 1px 0 0 rgba(255, 255, 255, 0.14),
    inset -1px 0 0 rgba(255, 255, 255, 0.14),
    0 0 0 0.5px rgba(255, 255, 255, 0.14);
  --glass-shadow: 0 16px 40px -8px rgba(0, 0, 0, 0.5);
  --fill: rgba(255, 255, 255, 0.14);
  --fill-hover: rgba(255, 255, 255, 0.2);
  --sheen: radial-gradient(120% 140% at 18% 0%, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0) 55%);

  display: block;
  position: relative;
  height: 100%;
  min-height: 420px;
  color: var(--mlsvisio-text);
  font: 400 15px/1.4 var(--mlsvisio-font);
  letter-spacing: -0.01em;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }

/* Toutes les surfaces flottantes sont du verre. */
.status, .bar, .tools, .toast, .sheet, .card, .pip, .thumb .big {
  background: var(--glass);
  -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur);
  box-shadow: var(--glass-edge), var(--glass-shadow);
}
.status::before, .bar::before, .tools::before, .toast::before, .sheet::before, .card::before {
  content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; background: var(--sheen);
}
.status::before { z-index: -1; }

.stage { position: absolute; inset: 0; overflow: hidden; background: var(--mlsvisio-bg); }
.frame { position: absolute; inset: 0; }
.frame.mirror { transform: scaleX(-1); }
video { display: block; background: transparent; }
.main { width: 100%; height: 100%; object-fit: contain; }
.ann { position: absolute; touch-action: none; }

/* Coins de viseur, calés sur l'image réelle (positionnés par le script) */
.vfbox { position: absolute; pointer-events: none; z-index: 1; }
.vf { position: absolute; width: 22px; height: 22px; border: 0 solid rgba(255, 255, 255, 0.5); }
.vf.tl { top: 0; left: 0; border-top-width: 2px; border-left-width: 2px; border-top-left-radius: 10px; }
.vf.tr { top: 0; right: 0; border-top-width: 2px; border-right-width: 2px; border-top-right-radius: 10px; }
.vf.bl { bottom: 0; left: 0; border-bottom-width: 2px; border-left-width: 2px; border-bottom-left-radius: 10px; }
.vf.br { bottom: 0; right: 0; border-bottom-width: 2px; border-right-width: 2px; border-bottom-right-radius: 10px; }

.status {
  position: absolute; z-index: 3; top: 24px; left: 40px; display: flex; align-items: center; gap: 8px;
  height: 34px; padding: 0 14px; border-radius: 999px; font-size: 13px; font-weight: 600; color: var(--mlsvisio-text);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
}
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--mlsvisio-text-3); transition: background-color 0.2s var(--ease); }
.status[data-state="live"] .dot { background: var(--mlsvisio-ok); }
.status[data-state="waiting"] .dot, .status[data-state="connecting"] .dot { background: var(--mlsvisio-wait); }
.status[data-state="error"] .dot { background: var(--mlsvisio-danger); }

.pip {
  width: clamp(96px, 22%, 176px); aspect-ratio: 3 / 4; border-radius: 22px; overflow: hidden;
  cursor: grab; will-change: transform; z-index: 3;
}
.pip[data-dragging] { cursor: grabbing; }
.pip video { width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
.pip.mirror video { transform: scaleX(-1); }

.bar, .tools { position: absolute; z-index: 4; display: flex; align-items: center; gap: 8px; padding: 8px; }
.bar { left: 50%; bottom: 20px; transform: translateX(-50%); max-width: calc(100% - 24px); border-radius: 999px; }
.tools { left: 24px; top: 50%; transform: translateY(-50%); flex-direction: column; border-radius: 32px; }
.sep { width: 1px; height: 24px; margin: 0 4px; background: rgba(255, 255, 255, 0.22); }
button { font: inherit; color: inherit; }
.ctl {
  position: relative; display: grid; place-items: center; width: 48px; height: 48px; padding: 0; border: 0;
  border-radius: 50%; background: transparent; color: var(--mlsvisio-ink); cursor: pointer;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.3));
  transition: background-color 0.2s var(--ease), transform 0.35s var(--ease), color 0.2s var(--ease);
}
.ctl:hover { background: var(--fill); }
.ctl:active { transform: scale(0.9); background: var(--fill-hover); transition-duration: 0.08s; }
/* Sélectionné : verre clair, icône sombre, comme les commandes de l'appareil photo iOS */
.ctl[aria-pressed="true"] { background: rgba(255, 255, 255, 0.92); color: #000; filter: none; }
.ctl.accent[aria-pressed="true"] { background: var(--mlsvisio-accent); color: var(--mlsvisio-on-accent); }
.ctl.danger { background: var(--mlsvisio-danger); color: #fff; }
.ctl.danger:hover { filter: brightness(1.08); }
.ctl .badge { position: absolute; top: 10px; right: 10px; width: 9px; height: 9px; border-radius: 50%; background: var(--mlsvisio-accent); box-shadow: 0 0 0 2px rgba(44, 44, 48, 0.9); }
.ctl:focus-visible, .btn:focus-visible, .thumb:focus-visible, input:focus-visible { outline: 3px solid color-mix(in srgb, var(--mlsvisio-accent) 70%, transparent); outline-offset: 2px; }

.shots { position: absolute; left: 24px; bottom: 96px; display: flex; gap: 8px; z-index: 4; max-width: calc(100% - 48px); }
.thumb { position: relative; width: 72px; height: 56px; border-radius: 14px; background: rgba(60, 60, 67, 0.6); box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.2), 0 8px 20px rgba(0, 0, 0, 0.4); }
.thumb .small { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 14px; }
.thumb.pending .small, .thumb.pending .acts, .thumb.pending .big { display: none; }
.thumb .acts { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 4px; border-radius: 14px; background: rgba(0, 0, 0, 0.45); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); opacity: 0; transition: opacity 0.2s var(--ease); }
.thumb:hover .acts, .thumb:focus-within .acts { opacity: 1; }
.thumb .acts a, .thumb .acts button { display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 50%; background: var(--fill); color: var(--mlsvisio-text); cursor: pointer; }
/* Aperçu agrandi au survol, au-dessus de la vignette */
.thumb .big {
  position: absolute; left: 0; bottom: calc(100% + 10px); width: min(360px, 70vw); pointer-events: none; z-index: 2;
  border-radius: 24px; overflow: hidden;
  opacity: 0; transform: translateY(6px) scale(0.98); transition: opacity 0.2s var(--ease), transform 0.35s var(--ease);
}
.thumb .big img { display: block; width: 100%; max-height: 50vh; object-fit: contain; }
.thumb:hover .big, .thumb:focus-within .big { opacity: 1; transform: none; }

/* Notifications : en haut à droite, 320 px au plus, 3 au maximum */
.toasts { position: absolute; top: 24px; right: 24px; z-index: 7; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; width: min(320px, calc(100% - 48px)); pointer-events: none; }
.toast {
  position: relative; pointer-events: auto; display: flex; align-items: flex-start; gap: 12px; max-width: 100%; padding: 14px 18px; border-radius: 26px;
  color: var(--mlsvisio-text);
  animation: toast-in 0.45s var(--ease);
  transition: opacity 0.25s var(--ease), transform 0.35s var(--ease), background-color 0.2s var(--ease);
}
@keyframes toast-in { from { opacity: 0; transform: translateY(-10px) scale(0.96); } }
.toast svg { flex: none; margin-top: 2px; color: var(--mlsvisio-text-2); }
.toast .body { min-width: 0; display: flex; flex-direction: column; }
.toast .who { font-weight: 600; font-size: 13px; line-height: 1.4; color: var(--mlsvisio-text-2); }
.toast .txt { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.toast.action { cursor: pointer; }
.toast.action:hover { background: var(--glass-strong); }
.toast.action:focus-visible { outline: 3px solid color-mix(in srgb, var(--mlsvisio-accent) 70%, transparent); outline-offset: 2px; }
.toast[data-leaving] { opacity: 0; transform: translateY(-6px) scale(0.97); }
.flash { position: absolute; inset: 0; z-index: 6; background: #fff; opacity: 0; pointer-events: none; }

.sheet {
  position: absolute; top: 12px; right: 12px; bottom: 96px; z-index: 5; width: min(360px, calc(100% - 24px));
  display: flex; flex-direction: column; border-radius: 34px; overflow: hidden;
  background: var(--glass-strong);
  transform: translateX(calc(100% + 24px)); transition: transform 0.5s var(--ease), visibility 0s linear 0.5s; visibility: hidden;
}
.sheet[data-open] { transform: none; visibility: visible; transition: transform 0.5s var(--ease), visibility 0s; }
.sheet > * { position: relative; }
.sheet header { display: flex; align-items: center; justify-content: space-between; padding: 14px 14px 12px 18px; border-bottom: 0.5px solid rgba(255, 255, 255, 0.14); }
.sheet .who { display: flex; align-items: center; gap: 12px; min-width: 0; }
.avatar { display: grid; place-items: center; flex: none; width: 36px; height: 36px; border-radius: 50%; background: var(--fill); font-weight: 600; font-size: 15px; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3); }
.sheet h2 { margin: 0; font-size: 16px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.2; }
.sheet small { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--mlsvisio-text-2); }
.sheet small::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--mlsvisio-text-3); }
.sheet small[data-on="1"]::before { background: var(--mlsvisio-ok); }
.msgs { flex: 1; overflow-y: auto; padding: 8px 16px 12px; display: flex; flex-direction: column; gap: 2px; scrollbar-width: none; }
.msgs::-webkit-scrollbar { display: none; }
.stamp { align-self: center; margin: 10px 0 6px; font-size: 11px; font-weight: 500; color: var(--mlsvisio-text-3); font-variant-numeric: tabular-nums; }
.msg { max-width: 78%; padding: 8px 14px; border-radius: 20px; font-size: 15px; line-height: 1.35; overflow-wrap: anywhere; margin-top: 8px; }
.msg.cont { margin-top: 0; }
.msg.peer { align-self: flex-start; background: rgba(255, 255, 255, 0.16); box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.3); }
.msg.me { align-self: flex-end; background: var(--mlsvisio-accent); color: #fff; }
.msg.peer.last { border-bottom-left-radius: 6px; }
.msg.me.last { border-bottom-right-radius: 6px; }
.msg.peer:not(.last) { border-bottom-left-radius: 6px; }
.msg.me:not(.last) { border-bottom-right-radius: 6px; }
.msg.peer.cont { border-top-left-radius: 6px; }
.msg.me.cont { border-top-right-radius: 6px; }
.empty { margin: auto; display: flex; flex-direction: column; align-items: center; gap: 10px; color: var(--mlsvisio-text-3); text-align: center; }
.empty p { margin: 0; font-size: 14px; }
form.compose { display: flex; align-items: center; gap: 8px; padding: 10px 12px 12px; }
input[type="text"] {
  flex: 1; min-width: 0; height: 40px; padding: 0 16px; border-radius: 999px; border: 0;
  background: rgba(255, 255, 255, 0.12); box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.22); color: inherit; font: inherit; outline: none;
}
input[type="text"]:focus { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--mlsvisio-accent) 80%, transparent); }
input::placeholder { color: var(--mlsvisio-text-3); }
.send {
  display: grid; place-items: center; flex: none; width: 36px; height: 36px; padding: 0; border: 0; border-radius: 50%; cursor: pointer;
  background: var(--mlsvisio-accent); color: #fff; transition: opacity 0.2s var(--ease), transform 0.35s var(--ease);
}
.send:active { transform: scale(0.9); transition-duration: 0.08s; }
.send:disabled { opacity: 0.35; cursor: default; transform: none; }

/* Voile d'accueil : l'image reste visible derrière, floutée */
.veil {
  position: absolute; inset: 0; z-index: 2; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: 24px;
  background: rgba(0, 0, 0, 0.5); -webkit-backdrop-filter: blur(30px) saturate(140%); backdrop-filter: blur(30px) saturate(140%);
}
.card { position: relative; width: min(400px, 100%); display: flex; flex-direction: column; gap: 16px; padding: 28px; border-radius: 36px; background: var(--glass-strong); }
.card > * { position: relative; }
.card h1 { margin: 0; font-size: 24px; line-height: 1.2; font-weight: 700; letter-spacing: -0.03em; }
.card p { margin: 0; color: var(--mlsvisio-text-2); }
.link { display: flex; align-items: center; gap: 8px; padding: 4px 4px 4px 18px; border-radius: 999px; background: rgba(255, 255, 255, 0.1); box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.2); }
.link > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; color: var(--mlsvisio-text-2); font-variant-numeric: tabular-nums; }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 50px; padding: 0 24px; border: 0; border-radius: 999px;
  font-weight: 600; font-size: 16px; letter-spacing: -0.01em; cursor: pointer; background: var(--fill); color: var(--mlsvisio-text);
  transition: background-color 0.2s var(--ease), transform 0.35s var(--ease);
}
.btn:hover { background: var(--fill-hover); }
.btn:active { transform: scale(0.96); transition-duration: 0.08s; }
.btn.primary { background: var(--mlsvisio-accent); color: var(--mlsvisio-on-accent); }
.btn.primary:hover { filter: brightness(1.1); }
.btn.small { height: 38px; padding: 0 16px; font-size: 14px; }
.err { color: #ff6961; white-space: pre-line; }

@media (max-width: 560px) {
  /* Deux groupes empilés : outils au-dessus, appel en dessous. Boutons ronds de 44 à 52 px, jamais coupés. */
  .bar { bottom: max(12px, env(safe-area-inset-bottom)); gap: 4px; padding: 6px; }
  .tools {
    left: 50%; top: auto; bottom: calc(max(12px, env(safe-area-inset-bottom)) + 64px);
    transform: translateX(-50%); flex-direction: row; gap: 4px; padding: 6px; border-radius: 999px;
  }
  .ctl { width: 44px; height: 44px; }
  .stage.guest .bar { gap: 6px; }
  @media (min-width: 340px) { .ctl { width: 48px; height: 48px; } .stage.guest .ctl { width: 52px; height: 52px; } }
  .bar .sep { display: none; }
  .link { flex-direction: column; align-items: stretch; padding: 12px; border-radius: 24px; }
  .link > span { padding: 0 4px; }
  .shots { left: 16px; bottom: 136px; }
  .sheet { bottom: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .sheet, .sheet[data-open] { transition: opacity 0.2s linear, visibility 0s; transform: none; opacity: 0; }
  .sheet[data-open] { opacity: 1; }
  .ctl, .btn { transition: none; }
  .toast { animation: none; transition: opacity 0.2s linear; }
  .toast[data-leaving] { transform: none; }
  .thumb .big { transform: none; transition: opacity 0.2s linear; }
}
@media (prefers-reduced-transparency: reduce) {
  :host { --glass: #2c2c30; --glass-strong: #2c2c30; --glass-blur: none; }
  .status::before, .bar::before, .tools::before, .toast::before, .sheet::before, .card::before { display: none; }
  .veil { background: #000; -webkit-backdrop-filter: none; backdrop-filter: none; }
}
@media (prefers-contrast: more) {
  :host { --glass: #2c2c30; --glass-strong: #2c2c30; --glass-blur: none; --glass-edge: 0 0 0 2px #fff; }
  .vf { border-color: #fff; }
}
`;
