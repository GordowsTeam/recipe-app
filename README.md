# RecipeApp (quasar-project)
Repositorio que contiene la aplicacion front end del proyecto recipe

## Install the dependencies
```bash
yarn
# or
npm install
```

### Start the app in development mode (hot-code reloading, error reporting, etc.)
```bash
quasar dev
```

> **Mocks y DevPanel al clonar:** `quasar dev` arranca con `VITE_ENV=test` desde `.env.development` (versionado), así que los mocks (MSW) y el DevPanel funcionan sin configurar nada. Sí necesitas tu propio `.env` (no versionado) con la URL de la API y Cognito. Al abrir la app, la consola muestra `[Numa] Mocks activos para: …` o el ambiente en uso. Si los mocks no cargan, ve a "Cómo se activan los mocks" en `RESUMEN-RAMA-feature-home-claude.md`.


### Lint the files
```bash
yarn lint
# or
npm run lint
```


### Format the files
```bash
yarn format
# or
npm run format
```


### Build the app for production
```bash
quasar build
```

### Customize the configuration
See [Configuring quasar.config.js](https://v2.quasar.dev/quasar-cli-vite/quasar-config-js).

nvm use 20
npm install
quasar dev

nvm alias default 20

