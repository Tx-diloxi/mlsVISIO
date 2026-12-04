# mlsVISIO

Visio-assistance web sur ApiRTC : un agent guide un invité qui montre son problème avec sa caméra.

- `packages/core` : `@mlsvisio/core`, logique d'appel en TypeScript pur (aucun framework)
- `packages/elements` : `@mlsvisio/elements`, balises `<mlsvisio-agent>` et `<mlsvisio-guest>` (Web Components)
- `apps/demo` : page agent (`/`) et page invité (`/join.html?room=…`)

## Lancer

```powershell
npm install
npm run dev
```

La clé ApiRTC est lue dans `apps/demo/.env` (`VITE_APIRTC_KEY`, voir `.env.example`).
Ajoutez chaque domaine utilisé (`127.0.0.1`, `localhost`, votre domaine) dans cloud.apirtc.com > API > Credentials,
sinon la connexion échoue avec « applicationUUID is not authorized ».

Les mobiles exigent HTTPS pour la caméra : exposez le serveur de dev via un tunnel HTTPS (et autorisez ce domaine).

## Intégrer dans une autre application

```html
<script src="https://cdn.apirtc.com/apiRTC/apiRTC-latest.min.js"></script>
<script type="module" src="mlsvisio.js"></script>

<mlsvisio-agent api-key="…" room="viz-abc" invite-url="https://exemple.fr/join?room=viz-abc" autostart></mlsvisio-agent>
<mlsvisio-guest api-key="…" room="viz-abc"></mlsvisio-guest>
```

Événements DOM : `mlsvisio-state`, `mlsvisio-ended`, `mlsvisio-error`. Thème : variables CSS `--mlsvisio-accent`, `--mlsvisio-bg`, `--mlsvisio-font`…
Build bibliothèque : `npm run build -w @mlsvisio/elements` (ESM et IIFE dans `packages/elements/dist`).

## Déploiement GitHub Pages

1. Réglages du dépôt > Pages > Source : « GitHub Actions ».
2. Réglages > Secrets and variables > Actions : créer le secret `APIRTC_KEY` (clé ApiRTC).
3. Dans cloud.apirtc.com, autoriser le domaine `tx-diloxi.github.io`.
4. Pousser sur `main` : le workflow `.github/workflows/deploy.yml` teste, construit et publie `apps/demo/dist`.

Agent : `https://tx-diloxi.github.io/mlsVISIO/` · invité : lien généré par la page agent.
