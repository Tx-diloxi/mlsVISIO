export const styles = /* css */ `
:host {
  --mlsvisio-bg: #0d0e0f;
  --mlsvisio-surface: #161718;
  --mlsvisio-surface-2: #1e1f21;
  --mlsvisio-text: #ececed;
  --mlsvisio-text-2: #a4a6a9;
  --mlsvisio-text-3: #858990;
  --mlsvisio-bubble: #2c2d30;
  --mlsvisio-accent: var(--apz-orange, #EB3E0A);
  --mlsvisio-on-accent: #fff;
  --mlsvisio-danger: var(--danger, #D7341E);
  --mlsvisio-ok: var(--success, #1FA971);
  /* Liquid glass : matière translucide teintée, reflet sur le bord haut, ombre portée douce */
  --dock-bg: rgba(28, 29, 33, 0.34);
  --dock-fg: #fff;
  --dock-fg-2: rgba(255, 255, 255, 0.72);
  --dock-hover: rgba(255, 255, 255, 0.14);
  --dock-on: rgba(255, 255, 255, 0.26);
  --dock-on-fg: #fff;
  --dock-blur: blur(22px) saturate(190%) brightness(1.08);
  --dock-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.5),
    inset 0 -1px 0 rgba(255, 255, 255, 0.1),
    inset 1px 0 0 rgba(255, 255, 255, 0.16),
    inset -1px 0 0 rgba(255, 255, 255, 0.16),
    0 0 0 1px rgba(255, 255, 255, 0.1),
    0 12px 32px -6px rgba(0, 0, 0, 0.45);
  --line: rgba(255, 255, 255, 0.08);
  --glass: rgba(22, 23, 24, 0.64);
  --ease: cubic-bezier(0.22, 1, 0.36, 1);
  display: block;
  position: relative;
  height: 100%;
  min-height: 420px;
  color: var(--mlsvisio-text);
  font: 400 14px/1.5 var(--mlsvisio-font);
  -webkit-tap-highlight-color: transparent;
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }

.stage { position: absolute; inset: 0; overflow: hidden; background: var(--mlsvisio-bg); }
.frame { position: absolute; inset: 0; }
.frame.mirror { transform: scaleX(-1); }
video { display: block; background: transparent; }
.main { width: 100%; height: 100%; object-fit: contain; }
.ann { position: absolute; touch-action: none; }

/* Signature : coins de viseur calés sur l'image réelle (positionnés par le script) */
.vfbox { position: absolute; pointer-events: none; z-index: 1; }
.vf { position: absolute; width: 20px; height: 20px; border: 0 solid rgba(255, 255, 255, 0.42); }
.vf.tl { top: 0; left: 0; border-top-width: 1.5px; border-left-width: 1.5px; border-top-left-radius: 8px; }
.vf.tr { top: 0; right: 0; border-top-width: 1.5px; border-right-width: 1.5px; border-top-right-radius: 8px; }
.vf.bl { bottom: 0; left: 0; border-bottom-width: 1.5px; border-left-width: 1.5px; border-bottom-left-radius: 8px; }
.vf.br { bottom: 0; right: 0; border-bottom-width: 1.5px; border-right-width: 1.5px; border-bottom-right-radius: 8px; }

.status {
  position: absolute; z-index: 3; top: 24px; left: 40px; display: flex; align-items: center; gap: 8px;
  height: 32px; padding: 0 12px; border-radius: 999px; font-size: 13px; font-weight: 500; color: var(--dock-fg);
  background: var(--dock-bg); box-shadow: var(--dock-shadow); text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
  backdrop-filter: var(--dock-blur); -webkit-backdrop-filter: var(--dock-blur);
}
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--mlsvisio-text-3); transition: background-color 0.2s var(--ease); }
.status[data-state="live"] .dot { background: var(--mlsvisio-ok); }
.status[data-state="waiting"] .dot, .status[data-state="connecting"] .dot { background: var(--mlsvisio-accent); }
.status[data-state="error"] .dot { background: var(--mlsvisio-danger); }

.pip {
  width: clamp(96px, 22%, 176px); aspect-ratio: 3 / 4; border-radius: 16px; overflow: hidden;
  background: var(--mlsvisio-surface-2); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--line);
  cursor: grab; will-change: transform; z-index: 3;
}
.pip[data-dragging] { cursor: grabbing; }
.pip video { width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
.pip.mirror video { transform: scaleX(-1); }

.bar, .tools {
  position: absolute; z-index: 4; display: flex; align-items: center; gap: 8px; padding: 8px;
  background: var(--dock-bg); color: var(--dock-fg); box-shadow: var(--dock-shadow);
  backdrop-filter: var(--dock-blur); -webkit-backdrop-filter: var(--dock-blur);
}
/* Reflet : lumière qui glisse sur la surface, un blanc translucide, jamais une teinte */
.bar::before, .tools::before, .status::before {
  content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
  background: radial-gradient(120% 140% at 20% 0%, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 55%);
}
.status::before { z-index: -1; }
.bar { left: 50%; bottom: 20px; transform: translateX(-50%); max-width: calc(100% - 24px); border-radius: 999px; }
.tools { left: 24px; top: 50%; transform: translateY(-50%); flex-direction: column; border-radius: 28px; }
.sep { width: 1px; height: 24px; margin: 0 4px; background: rgba(255, 255, 255, 0.22); }
button { font: inherit; color: inherit; }
.ctl {
  position: relative; display: grid; place-items: center; width: 48px; height: 48px; padding: 0; border: 0;
  border-radius: 50%; background: transparent; color: var(--dock-fg); cursor: pointer;
  transition: background-color 0.16s var(--ease), transform 0.1s ease-out, color 0.16s var(--ease);
}
.ctl { filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.35)); }
.ctl:hover { background: var(--dock-hover); }
.ctl:active { transform: scale(0.94); }
.ctl[aria-pressed="true"] { background: var(--dock-on); color: var(--dock-on-fg); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45), inset 0 0 0 1px rgba(255, 255, 255, 0.18); }
.ctl.accent[aria-pressed="true"] { background: color-mix(in srgb, var(--mlsvisio-accent) 82%, transparent); color: var(--mlsvisio-on-accent); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5), 0 4px 14px -4px var(--mlsvisio-accent); }
.ctl.danger, .ctl.danger:hover { background: color-mix(in srgb, var(--mlsvisio-danger) 88%, transparent); color: #fff; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.4); }
.ctl.danger:hover { filter: brightness(0.92); }
.ctl .badge { position: absolute; top: 10px; right: 10px; width: 8px; height: 8px; border-radius: 50%; background: var(--mlsvisio-accent); }
.ctl:focus-visible, .btn:focus-visible, .thumb:focus-visible, input:focus-visible { outline: 2px solid var(--mlsvisio-accent); outline-offset: 2px; }

.shots { position: absolute; left: 24px; bottom: 88px; display: flex; gap: 8px; z-index: 4; max-width: calc(100% - 48px); }
.thumb { position: relative; width: 72px; height: 56px; border-radius: 10px; background: var(--mlsvisio-surface-2); box-shadow: 0 0 0 1px var(--line), 0 6px 16px rgba(0,0,0,.4); }
.thumb .small { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 10px; }
.thumb.pending .small, .thumb.pending .acts, .thumb.pending .big { display: none; }
.thumb .acts { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 4px; border-radius: 10px; background: rgba(13,14,15,.62); opacity: 0; transition: opacity 0.16s var(--ease); }
.thumb:hover .acts, .thumb:focus-within .acts { opacity: 1; }
/* Aperçu agrandi au survol, au-dessus de la vignette */
.thumb .big {
  position: absolute; left: 0; bottom: calc(100% + 8px); width: min(360px, 70vw); pointer-events: none; z-index: 2;
  border-radius: 16px; overflow: hidden; background: var(--mlsvisio-surface); box-shadow: 0 16px 40px rgba(0,0,0,.55), 0 0 0 1px var(--line);
  opacity: 0; transform: translateY(4px); transition: opacity 0.16s var(--ease), transform 0.16s var(--ease);
}
.thumb .big img { display: block; width: 100%; max-height: 50vh; object-fit: contain; }
.thumb:hover .big, .thumb:focus-within .big { opacity: 1; transform: none; }

/* Notifications : en haut à droite, 320px au plus, 3 au maximum */
.toasts { position: absolute; top: 24px; right: 24px; z-index: 7; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; width: min(320px, calc(100% - 48px)); pointer-events: none; }
.toast {
  pointer-events: auto; display: flex; align-items: flex-start; gap: 12px; max-width: 100%; padding: 12px 16px; border-radius: 16px;
  background: var(--glass); color: var(--mlsvisio-text);
  backdrop-filter: blur(24px) saturate(160%); -webkit-backdrop-filter: blur(24px) saturate(160%);
  box-shadow: 0 12px 32px rgba(0,0,0,.4), 0 0 0 1px var(--line);
  animation: toast-in 0.22s var(--ease);
  transition: opacity 0.2s var(--ease), transform 0.2s var(--ease), background-color 0.16s var(--ease);
}
@keyframes toast-in { from { opacity: 0; transform: translateX(12px); } }
.toast svg { flex: none; margin-top: 2px; color: var(--mlsvisio-text-2); }
.toast .body { min-width: 0; display: flex; flex-direction: column; }
.toast .who { font-weight: 500; font-size: 13px; line-height: 1.4; color: var(--mlsvisio-text-2); }
.toast .txt { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.toast.action { cursor: pointer; }
.toast.action:hover { background: rgba(44, 45, 48, 0.8); }
.toast.action:focus-visible { outline: 2px solid var(--mlsvisio-accent); outline-offset: 2px; }
.toast[data-leaving] { opacity: 0; transform: translateX(8px); }
.flash { position: absolute; inset: 0; z-index: 6; background: #fff; opacity: 0; pointer-events: none; }
.thumb .acts a, .thumb .acts button { display: grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 8px; background: rgba(255,255,255,.14); color: var(--mlsvisio-text); cursor: pointer; }

.sheet {
  position: absolute; top: 12px; right: 12px; bottom: 84px; z-index: 5; width: min(340px, calc(100% - 24px));
  display: flex; flex-direction: column; border-radius: 20px; overflow: hidden; background: var(--glass);
  backdrop-filter: blur(28px) saturate(160%); -webkit-backdrop-filter: blur(28px) saturate(160%);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5), 0 0 0 1px var(--line);
  transform: translateX(calc(100% + 24px)); transition: transform 0.32s var(--ease), visibility 0s linear 0.32s; visibility: hidden;
}
.sheet[data-open] { transform: none; visibility: visible; transition: transform 0.32s var(--ease), visibility 0s; }
.sheet header { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 12px 16px; border-bottom: 1px solid var(--line); }
.sheet h2 { margin: 0; font-size: 15px; font-weight: 500; }
.msgs { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
.msg { max-width: 82%; padding: 8px 12px; border-radius: 16px; background: var(--mlsvisio-surface-2); overflow-wrap: anywhere; }
.msg.me { align-self: flex-end; background: var(--mlsvisio-bubble); }
.empty { margin: auto; color: var(--mlsvisio-text-3); text-align: center; }
form.compose { display: flex; gap: 8px; padding: 12px; border-top: 1px solid var(--line); }
input[type="text"] { flex: 1; min-width: 0; height: 44px; padding: 0 14px; border-radius: 12px; border: 1px solid var(--line); background: var(--mlsvisio-surface); color: inherit; font: inherit; }
input::placeholder { color: var(--mlsvisio-text-3); }

/* Sous la vignette et la barre : on garde la main sur son micro et sur « raccrocher » pendant l'attente */
.veil { position: absolute; inset: 0; z-index: 2; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: 24px; background: rgba(13, 14, 15, 0.9); }
.card { width: min(400px, 100%); display: flex; flex-direction: column; gap: 16px; padding: 24px; border-radius: 20px; background: var(--mlsvisio-surface); box-shadow: 0 0 0 1px var(--line); }
.card h1 { margin: 0; font-size: 22px; line-height: 1.2; font-weight: 500; letter-spacing: -0.02em; }
.card p { margin: 0; color: var(--mlsvisio-text-2); }
.link { display: flex; align-items: center; gap: 8px; padding: 4px 4px 4px 16px; border-radius: 12px; background: var(--mlsvisio-bg); box-shadow: 0 0 0 1px var(--line); }
.link > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; color: var(--mlsvisio-text-2); font-variant-numeric: tabular-nums; }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 44px; padding: 0 18px; border: 0; border-radius: 12px;
  font-weight: 500; cursor: pointer; background: var(--mlsvisio-surface-2); transition: background-color 0.16s var(--ease), transform 0.1s ease-out;
}
.btn:active { transform: scale(0.97); }
.btn.primary { background: var(--mlsvisio-accent); color: var(--mlsvisio-on-accent); }
.btn.primary:hover { background: #f5c565; }
.btn.small { height: 36px; padding: 0 12px; border-radius: 10px; }
.err { color: #e58a85; white-space: pre-line; }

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
  .link { flex-direction: column; align-items: stretch; padding: 12px; }
  .link > span { padding: 0 4px; }
  .shots { left: 16px; bottom: 136px; }
}
@media (prefers-reduced-motion: reduce) {
  .sheet, .sheet[data-open] { transition: opacity 0.2s linear, visibility 0s; transform: none; opacity: 0; }
  .sheet[data-open] { opacity: 1; }
  .ctl, .btn { transition: none; }
  .toast { animation: none; transition: opacity 0.2s linear; }
  .toast[data-leaving] { transform: none; }
  .thumb .big { transform: none; transition: opacity 0.16s linear; }
}
@media (prefers-reduced-transparency: reduce) {
  :host { --dock-bg: #1c1d21; --dock-blur: none; }
  .bar::before, .tools::before, .status::before { display: none; }
  .sheet, .veil { background: var(--mlsvisio-surface); backdrop-filter: none; -webkit-backdrop-filter: none; }
}
@media (prefers-contrast: more) {
  :host { --dock-bg: #1c1d21; --dock-blur: none; --dock-shadow: 0 0 0 2px #fff; }
  .sheet { background: var(--mlsvisio-surface); box-shadow: 0 0 0 1px rgba(255,255,255,.4); }
  .vf { border-color: #fff; }
}
`;
