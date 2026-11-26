# Rama `feature/home-claude` — Feature flags, mocks por sección y camino al back

> Actualizado el 2026-11-26.
> Base: commit `195414c feat: Agrega cambios para manejo de mocks`. Todo lo de este documento está en commits de la rama `feature/home-claude`. La rama está subida a `origin` hasta `0442eea` (guiones por comida); los commits posteriores están solo en local (ver `git log origin/feature/home-claude..`). No hay cambios sin commitear.

---

## 1. La idea en una frase

Cada **página** y cada **sección / comportamiento** de la app se puede prender o apagar por ambiente, y cada sección decide por separado si sus datos vienen de un **mock** o de la **API real**. Así podemos diseñar y validar con datos simulados, conectar el back sección por sección, y solo dejar visible en staging y producción lo que ya está aprobado.

```
                    ┌──────────── test (local) ────────────┐   staging        producción
Página  (menú+ruta) │ on/off                                │   on/off         on/off
Sección / feature   │ on/off  +  Mock | API  (DevPanel)     │   on/off         on/off
Origen de datos     │ el que diga el flag                   │   siempre API    siempre API
MSW (mocks)         │ arranca si algún flag tiene useMock   │   nunca          nunca
DevPanel (⚙)        │ sí                                    │   no existe      no existe
```

---

## 2. Qué cambió en esta rama

### 2.1 Sistema de feature flags (nuevo)

| Archivo                                            | Qué es                                                                                                                                                                                          |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/types/feature-flags.ts`                       | Forma de los flags. En **test** cada feature es `{ enabled, useMock }`; en **staging/producción** es solo `boolean`. Las páginas son `boolean` en los tres.                                     |
| `src/config/flags.testing.ts`                      | Flags del ambiente test (control total: visible + mock/API). Se llama `.testing` y no `.test` porque Vitest trataría `*.test.ts` como suite.                                                    |
| `src/config/flags.staging.ts`                      | Flags de staging: solo lo aprobado por QA. Sin mocks.                                                                                                                                           |
| `src/config/flags.production.ts`                   | Flags de producción: solo lo listo y aprobado. Sin mocks.                                                                                                                                       |
| `src/config/featureRegistry.ts`                    | Lista documental de todos los features. **Hoy no la usa ningún código**; sirve de índice.                                                                                                       |
| `src/config/navigation.ts`                         | Única fuente de los menús (sidebar, tabs móviles, menú de cuenta). Cada entrada se liga a su flag de página. También dice a qué página pertenece cada grupo de features (`featureSectionPage`). |
| `src/composables/useFeatureFlags.ts`               | Lee `VITE_ENV`, devuelve los flags del ambiente y expone helpers: `isEnabled()`, `useMock()`, `isPageEnabled()`, `isTestEnv()`. En test mezcla los overrides guardados por el DevPanel.         |
| `src/env.d.ts`                                     | Tipado de `VITE_ENV: 'test' \| 'staging' \| 'production'`.                                                                                                                                      |
| `.env.development`, `.env.production`, `.env.test` | Definen `VITE_ENV` para `quasar dev` (test), `quasar build` local (production) y Vitest (test). CI lo define en el workflow. Ver §3.1.                                                          |

### 2.2 Panel de desarrollo (nuevo) — `src/components/dev/DevPanel.vue`

- Botón flotante ⚙ abajo a la derecha, **solo con `VITE_ENV=test`**. En staging/producción el componente ni siquiera se incluye en el build (se importa condicionado en `MainLayout.vue`).
- Lista las páginas agrupadas como el menú (Menú principal / Cuenta). Cada página tiene su check y, desplegados, sus features con:
  - check → `enabled` (se ve o no),
  - toggle **Mock | API** → `useMock`.
- **Aplicar y recargar** guarda los cambios en `localStorage` (`numa-test-overrides`) y recarga. **Reset** los borra y vuelve a lo que diga `flags.testing.ts`.
- Los overrides son **por navegador**: no afectan a nadie más ni se versionan.
- Secciones aparte de los flags, que no dependen de "Aplicar y recargar": **Hora de la app** con **Día de los mocks** y el **guion de cada comida** (se aplican al instante, §2.6 y §2.5.1) y **Sesión simulada** (recarga con su propio botón, §2.7).
- El panel no importa `src/mocks`: lee los controles del día de `src/utils/mock-controls.ts` (§2.5).
- Se agregó `@tabler/icons-webfont` para los íconos del panel.

### 2.3 Navegación y rutas controladas por flags

- `SidebarNav.vue` y `MainLayout.vue` ya no tienen los menús escritos a mano: los leen de `navigation.ts` y solo muestran páginas con flag activo.
- `router/index.ts`: si alguien entra por URL a una página apagada, se le redirige a la primera página activa del menú; si no hay ninguna, a la nueva ruta `page-unavailable` (`/unavailable`, usa `ComingSoon.vue`).

### 2.4 Home: de un solo endpoint a un endpoint por sección

Antes: `GET /api/home` traía todo; si fallaba, se caía la Home completa.
Ahora:

| Sección                 | Flag                  | Endpoint                      | Composable          |
| ----------------------- | --------------------- | ----------------------------- | ------------------- |
| Saludo                  | `home.welcomeMessage` | `GET /api/home/greeting`      | `useHomeGreeting()` |
| Avisos                  | `home.alerts`         | `GET /api/home/alerts`        | `useHomeAlerts()`   |
| Hoy (comidas, carrusel) | `home.mealSlots`      | `GET /api/home/slots`         | `useHomeSlots()`    |
| Casa                    | `home.houseMembers`   | `GET /api/home/house-members` | `useHouseMembers()` |

- `services/home.service.ts`: `HOME_ENDPOINTS` + una función `fetch` por sección. Si el servidor responde algo que no es JSON (el dev server devuelve `index.html` cuando el endpoint no existe) se trata como error.
- `composables/useHomeData.ts`: una query de TanStack por sección; si el flag está apagado, **no se hace la petición** (`enabled: false`).
- `pages/HomePage.vue`: cada sección tiene sus propios estados — **cargando** (skeleton), **error** (`SectionError` con Reintentar), **vacío**, **éxito**. El banner de **sin conexión** se mantiene a nivel página. Una falla ya no tumba al resto (regla 6 de los 5 estados).
- **Avisos con `home.mealSlots` prendido:** la sección de Avisos de `HomePage` (tarjetas `AlertBanner`) no se muestra (`showAlerts = alerts && !mealSlots`). En su lugar, `HomeSlotsSection` muestra el carrusel y debajo **su propio bloque "Avisos"** (`HomeAlertsCompact`, usa también `GET /api/home/alerts`). Ese bloque reúne: los avisos **generales** (sin `slotId`), los de **comidas fuera del carrusel** o más allá de `ALERTS_IN_CARD_MAX_SLOTS`, y las líneas "{comida} sin registrar" (stale). Muestra 2 y "Ver todos (n)". Los avisos de las comidas del carrusel viven en su tarjeta; un aviso nunca está en los dos lugares (`src/utils/alerts.ts`).
  - **Diseño:** los avisos generales y los de comidas fuera del carrusel viven en el bloque Avisos. Hoy el código lo cumple.
  - **Si `GET /api/home/alerts` falla:** el bloque muestra una línea compacta "No pudimos cargar los avisos" con **Reintentar**, además de las líneas "{comida} sin registrar" (esas salen de los slots, no de los avisos).
- **Tarjetas del carrusel** (`MealSlotHero`):
  - Miembros: "Cass · 2/4 pasos" cuando viene `doneSteps` (con nombres, desde el ancho `sm`; en `xs` solo se ven los círculos y el texto queda en `title` y `aria-label`).
  - Preparación anticipada (`preparedAhead`, §6.2): "Adelantada · Cass, anoche" (`partial`), "Preparada el domingo · en el refri" (`full` + `fridge`) o "Congelada" (`full` + `frozen`; el descongelado lo cuentan los avisos). El texto relativo sale de `relativeDay(date, now)` en `src/utils/relative-day.ts` (pura, con test).
  - Una comida omitida (`skipped`) sale del carrusel igual que una hecha. `outOfHome` todavía no se muestra.
  - "Ya terminaste por hoy" sale solo cuando el carrusel no tiene ninguna comida; el aviso de error de "Ya lo comí" es independiente.
- Con `home.mealSlots` apagado no se renderiza ni se pide nada de comidas, y los avisos se ven en la sección independiente de `HomePage`.
- `components/common/SectionError.vue` (nuevo): error de una sola sección con botón Reintentar.
- `types/home.types.ts`: `HomeData` pasa a `HomeGreeting` (solo usuario y fecha).

### 2.5 Mocks (MSW) gobernados por flags

- `boot/msw.ts`: antes arrancaba en cualquier `DEV`. Ahora arranca **solo si `VITE_ENV=test` y al menos un feature tiene `useMock: true`**. En staging/producción nunca.
- `mocks/handlers/home.handler.ts`: un mock por endpoint. Cada handler pregunta al flag: si `useMock` → responde el mock; si no → `passthrough()` (la petición sigue a la API real).
- `mocks/handlers/recipe.handler.ts` (nuevo): mocks de "Mis recetas" (listar, borrar, crear) con estado en memoria. Usa `*/api/...` porque `src/api/recipe.ts` llama a `VITE_API_URL` (otro origen). ⚠️ Estos handlers **no** consultan flags (ver §7.3).
- `mocks/browser.ts`: registra ambos grupos de handlers.
- **Los mocks no salen de `src/mocks`.** Ningún archivo fuera de `src/mocks` importa de ahí, salvo el import dinámico de `src/boot/msw.ts` (solo corre en test). Lo impone ESLint (`no-restricted-imports` en `eslint.config.js`, con un mensaje que explica por qué). Lo que antes se importaba directo:
  - `MainLayout`: el usuario del menú sale de `useHomeGreeting()` (la misma caché que el saludo). Sin dato, `SidebarNav` muestra un skeleton mientras carga, o un avatar genérico con "Tu cuenta" si hay error o la sección está apagada. Nunca un nombre inventado.
  - `DevPanel`: `boot/msw.ts` registra los controles del día (`src/mocks/controls.ts`) en `src/utils/mock-controls.ts`, y el panel los lee de ahí. Sin MSW activo no hay controles y la sección se oculta.
- **Centinela:** cada archivo de `src/mocks` importa por efecto `src/mocks/sentinel.ts`, que asigna `NUMA_MOCK_DATA_SENTINEL_…` a `globalThis`. `tests/unit/mock-sentinel.test.ts` exige ese import en cada archivo. `check-dist` falla si la cadena llega a `dist/` (§3.1).

#### 2.5.1 Mocks del Home: guiones por comida

Los mocks de `GET /api/home/slots` y de sus avisos ya no son "escenarios" (un día distinto con estados fijos, que producían estados imposibles como un desayuno hecho a las 7:30). Ahora:

- **Día base, igual en todos los presets** (`DAY_MEALS` en `src/mocks/home-slots.mock.ts`): Desayuno 08:00 (base), Brunch 11:00 (personalizada), Comida 14:00 (base), Cena 20:30 (base), sobre el día local de `getNow()`. La única comida temporal es **Lonche 17:30** (`TEMPORARY_MEALS`): existe solo si el plan le asigna un guion (hoy solo `dia_rescate`, para probar 5 comidas con el carrusel limitado a 4).
- **Guiones** (`src/mocks/meal-scripts.ts`): un guion es una función pura que recibe la comida y su hora **T**, y devuelve la receta planeada, el tiempo estimado, los eventos (`plannedAt`, `startedAt`, `doneAt`, `skippedAt`), los miembros con `assignedSteps` y pasos adelantados, los avisos (`visibleFrom`, `hiddenFrom`, `dueAt`), la sugerencia y la preparación anticipada. **Todas las horas son offsets en minutos respecto a T**; nada es relativo a la hora simulada.

| Guion                     | Qué pasa (T = hora de la comida)                                                                                                                                                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unplanned` (por defecto) | Sin receta, con la sugerencia de su comida: Desayuno "La de siempre", Brunch "Yogurt con granola" (1 paso), Comida "Con lo que tienes", Cena "Tu favorita", Lonche "Popular"                                                                        |
| `ready_solo`              | 40 min, Cass con todos los pasos. Empieza T-40, hecha T+15                                                                                                                                                                                          |
| `ready_shared`            | 60 min, pasos entre Cass, Adrián y Alejandra. Empieza T-60, hecha T+15                                                                                                                                                                              |
| `delayed`                 | 40 min, debía empezar T-40 y nunca empieza. 4 avisos desde T-90 (pollo, verduras, "Falta {ingrediente}: Adrián iba a comprarlo" con dueAt T-40, "Alejandra no ha llegado"). Regla: un aviso sobre una persona nunca habla del usuario actual (Cass) |
| `missing_ingredient`      | "Falta comprar {ingrediente} antes de las {T-40}" desde T-3h, dueAt T-40. El ingrediente no se compra: nunca empieza                                                                                                                                |
| `in_progress_solo`        | 50 min, una persona. Empieza T-50, hecha T+5                                                                                                                                                                                                        |
| `in_progress_shared`      | 50 min, Cass y Adrián; aviso info "Adrián confirmó que el pollo está descongelado" desde que empieza                                                                                                                                                |
| `done`                    | Empieza T-60, hecha T-5                                                                                                                                                                                                                             |
| `ingredient_at_risk`      | "La jícama lleva 14 días" desde las 00:00, dueAt T-60. Empieza T-40, hecha T+10                                                                                                                                                                     |
| `skipped_ate_out`         | Omitida a T-30 (`skipReason: 'ate_out'`, `outOfHome: { place: 'Fonda' }`); aviso info "Adrián comió fuera; se liberaron los ingredientes" desde T-30                                                                                                |
| `prepped_partial`         | 40 min; Cass adelantó 2 de 4 pasos la noche anterior a las 21:00 → quedan 20 min. Empieza T-20, hecha T+5. Antes de empezar ya marca 50%                                                                                                            |
| `prepared_fridge`         | "Calentar {receta} ({preparada/os} el domingo)" (concuerda con la receta: "Calentar caldo de res (preparado el domingo)"), 1 paso, 10 min, guardada en el refri el domingo anterior. Empieza T-10, hecha T                                          |
| `prepared_frozen`         | Como la anterior pero congelada y **no se descongeló**: "Saca {receta} del congelador" desde T-24h (dueAt T-8h) y, desde T-60, crítico "No se descongeló a tiempo". Nunca empieza                                                                   |

- **Resolución con la hora** (`resolveMeal(meal, scriptId, now)`, pura):
  - Un evento posterior a `now` no ocurrió. El estado guardado sale del último evento ocurrido: sin receta → `unplanned`; con receta → `planned`; `startedAt ≤ now` → `in_progress`; `doneAt ≤ now` → `done`; `skippedAt ≤ now` → `skipped`.
  - `delayed_start`, `delayed_end` y `stale` siguen saliendo de `deriveSlotDisplayState`; no se duplican.
  - `startBy` = T − tiempo restante; `estimatedEndAt` = inicio + tiempo restante (o T si no empezó). El tiempo restante descuenta los pasos adelantados.
  - `progress` es lineal entre el inicio y el fin estimado, partiendo de lo adelantado; no se guarda fijo. `doneSteps` de cada miembro avanza igual.
  - Un aviso existe solo si `visibleFrom ≤ now` (y antes de `hiddenFrom`). Se va cuando la comida queda hecha u omitida, salvo los que hablan de la omisión. La escalada por `dueAt` sigue siendo de `severityOf`.
  - **"Ya lo comí"**: el PATCH registra `doneAt = getNow()` en memoria (por día y comida). Es un evento más: si la hora simulada vuelve a antes de ese `doneAt`, se ignora.
- **Presets** (`DAY_PRESETS`): el estado del mock es un **plan `slotId → scriptId`**, no un nombre de escenario. Un preset es solo un plan con hora sugerida. `setMealScript(slotId, scriptId)` (`src/mocks/scenario.ts`) cambia el guion de una comida sin tocar las demás, y `setTemporaryMeal` agrega o quita el Lonche. Si el plan ya no coincide con ningún preset, es "Personalizado".

| Preset            | Hora sugerida | Desayuno           | Brunch    | Comida             | Lonche     | Cena            |
| ----------------- | ------------- | ------------------ | --------- | ------------------ | ---------- | --------------- |
| `por_defecto`     | 07:30         | unplanned          | unplanned | unplanned          | —          | unplanned       |
| `dia_normal`      | 07:30         | ready_shared       | unplanned | delayed            | —          | ready_solo      |
| `dia_desordenado` | 13:30         | unplanned          | unplanned | delayed            | —          | skipped_ate_out |
| `dia_rescate`     | 12:30         | ingredient_at_risk | done      | missing_ingredient | ready_solo | prepared_frozen |
| `dia_prep`        | 13:00         | prepared_fridge    | unplanned | prepped_partial    | —          | prepared_frozen |

- **Cómo se elige:** DevPanel → **Día de los mocks** (reemplaza el plan completo y aplica su hora sugerida) o `/spa/?scenario=dia_normal`. Debajo, una fila por comida (nombre y hora) con un select del guion en español ("Sin planear (con sugerencia)", "Con retraso", "Comió fuera"…) y un interruptor para el Lonche temporal. Cambiar una comida se aplica al instante (se invalidan las queries) y el selector de día pasa a "Personalizado".
- **Clave de localStorage:** `numa-test-scenario` guarda el plan completo como `{ "plan": { slotId: scriptId } }` y sobrevive a recargar. También acepta el id de un preset (`dia_normal`), que es lo que escribe `yarn shots`. Comidas o guiones desconocidos se ignoran.
- El panel lee todo de `src/utils/mock-controls.ts` (registrado por `boot/msw.ts` desde `src/mocks/controls.ts`, donde viven los nombres en español de los guiones); no importa `src/mocks`.

### 2.6 Hora simulada (solo test)

- **Para qué:** ver cómo se comporta el Home en distintos momentos del día sin esperar a que lleguen.
- **Cómo se usa:** DevPanel (⚙) → sección **Hora de la app**. Eliges fecha y hora (con el selector nativo del celular) o tocas un atajo (07:30, 14:00, 20:00, 23:30). **Congelada** deja la hora fija; **Corriendo** parte de esa hora y avanza. **Hora real** borra el override. Se aplica al instante, sin recargar. Con MSW activo, **Día de los mocks** elige el preset de guiones (§2.5.1) y pone su hora sugerida; **Usar hora sugerida** vuelve a esa hora. También se puede elegir por URL: `/spa/?scenario=dia_normal`. El plan se guarda en `numa-test-scenario`. Debajo del preset se cambia el guion de cada comida (§2.5.1). Los atajos de hora solo mueven el reloj: el mismo día se ve distinto a cada hora porque los guiones deciden qué eventos ya ocurrieron.
- Mientras hay hora simulada, el Home muestra la etiqueta _"Hora simulada · 14:00 · congelada"_ abajo a la izquierda (junto a "Sesión simulada" si está activa, §2.7). Al tocarla se abre el panel en esa sección.
- **Dónde vive:** `src/utils/clock.ts` → `getNow()` es la única función que lee la hora. `useNow()`, los mocks y los handlers MSW la usan; las reglas puras siguen recibiendo `now` por parámetro.
- **Clave de localStorage:** `numa-test-clock` → `{ mode: 'frozen' | 'running', iso: 'YYYY-MM-DDTHH:MM' (hora local), offsetMs?: number }`. Se guarda aparte de `numa-test-overrides`. Si el valor es inválido se ignora.
- **Solo afecta al cliente:** las secciones en modo API usan la hora real del backend (el panel lo avisa).
- **No existe fuera de test:** la rama del override está detrás de `import.meta.env.VITE_ENV === 'test'` y el build la elimina. En el `dist/` de staging no aparece `numa-test-clock`.
- **Mocks:** horas fijas (desayuno 8:00, brunch 11:00, comida 2:00 pm, cena 8:30 pm; lonche 5:30 pm solo en `dia_rescate`) sobre el día de `getNow()`. Cambiar la hora cambia qué eventos de cada guion ya ocurrieron y los estados derivados (`delayed_*`, `stale`). Ver §2.5.1.

### 2.7 Sesión simulada (solo test)

- **Para qué:** abrir la app y revisar pantallas sin pasar por Cognito.
- **Cómo se usa:** abre `/spa/?mockAuth=1` (el parámetro se guarda y se quita de la URL), o DevPanel → **Sesión simulada** → _Prender y recargar_. `?mockAuth=0` o _Apagar y recargar_ la apaga. **Por defecto está apagada:** sin ella, `quasar dev` pide Cognito como siempre.
- **Qué hace:**
  - El guard del router (`src/router/index.ts`) no redirige a `/login`, así que no se llama a Cognito.
  - La app usa un usuario falso coherente con los mocks: Cass, owner de la casa (`mockSessionUser()`). `MainLayout` lo muestra en el menú mientras el saludo no trae dato.
  - No hay cierre por inactividad. _Cerrar sesión_ apaga la sesión simulada sin llamar a Cognito y vuelve a `/login`.
  - **No hay token:** las peticiones a la API real fallan, y es lo esperado. Las secciones en modo API muestran su estado de error.
- Mientras está activa, abajo a la izquierda aparece la etiqueta **"Sesión simulada"** en cualquier página (junto a la de hora simulada en el Home). Al tocarla se abre el panel en esa sección.
- **Dónde vive:** `src/utils/test-auth.ts`. **Clave de localStorage:** `numa-test-auth` (`'1'` = activa).
- **No existe fuera de test:** todo va detrás del literal `import.meta.env.VITE_ENV === 'test'`, y el build lo elimina. `check-dist` prohíbe `numa-test-auth`.

### 2.8 Capturas con Playwright (`yarn shots`)

- **Para qué:** revisar pantallas del Home a ancho de teléfono de forma repetible, sin depender de la ventana del navegador.
- **Cómo se usa:** con `quasar dev` corriendo, `yarn shots` (todas) o `yarn shots dia_normal` (un preset). Si el dev server no responde, el script lo dice y termina. Otra URL: `SHOTS_URL=… yarn shots`.
- **Qué hace** (`scripts/shots.ts`, Node ≥ 23 ejecuta el TypeScript directo): abre Chromium a 390×844 con emulación táctil y móvil. Antes de cargar la página escribe en localStorage `numa-test-auth`, `numa-test-clock` (congelada, día de hoy) y el preset en `numa-test-scenario`. Toma una captura de página completa por cada par (preset, hora) de la lista `SHOTS` del propio script.
- **Lista inicial:** `dia_normal` 07:30, 08:30, 13:30 y 21:00; `dia_desordenado` 13:30 y 21:00; `dia_rescate` 12:30; `dia_prep` 13:00; `por_defecto` 07:30.
- **Salida:** `screenshots/{preset}-{HHMM}.png`, ignorado en `.gitignore`. `/test` es dependencia de desarrollo (solo Chromium: `npx playwright install chromium`); nada de esto entra al `dist/`.

---

## 3. Ambientes: qué se permite y qué no

|                                | **test** (local / dev)    | **staging**                             | **producción**                         |
| ------------------------------ | ------------------------- | --------------------------------------- | -------------------------------------- |
| Archivo de flags               | `flags.testing.ts`        | `flags.staging.ts`                      | `flags.production.ts`                  |
| Prender/apagar páginas         | ✅ archivo + DevPanel     | ✅ solo archivo (requiere deploy)       | ✅ solo archivo (requiere deploy)      |
| Prender/apagar secciones       | ✅ archivo + DevPanel     | ✅ solo archivo                         | ✅ solo archivo                        |
| Usar mocks                     | ✅ por sección            | ❌ nunca (`useMock()` devuelve `false`) | ❌ nunca                               |
| DevPanel                       | ✅                        | ❌ no está en el build                  | ❌ no está en el build                 |
| Features en desarrollo         | ✅ visibles para trabajar | ❌ apagados hasta aprobación QA         | ❌ apagados hasta estar listos         |
| Si `VITE_ENV` no está definido | —                         | —                                       | **cae en producción** (default seguro) |

Regla de promoción: **test → staging → producción**. Un feature se prende en staging solo cuando ya funciona contra la API real y QA lo aprobó; en producción, cuando además está validado con usuarios (regla 7).

Estado actual de los flags:

| Feature                                                          | test      | staging | prod |
| ---------------------------------------------------------------- | --------- | ------- | ---- |
| `home.welcomeMessage`                                            | on · Mock | on      | on   |
| `home.mealSlots`                                                 | on · Mock | off     | off  |
| `home.alerts`                                                    | on · Mock | off     | off  |
| `home.houseMembers`                                              | on · Mock | off     | off  |
| `home.clickableMealSlot`                                         | on · Mock | off     | off  |
| `home.moodSelector`                                              | on · Mock | off     | off  |
| `home.ingredientConflict` / `preCookChecklist` / `nightReminder` | off       | off     | off  |
| `inventory.base`                                                 | on · API  | on      | on   |
| `inventory.reservations` / `approximateQuantity`                 | off       | off     | off  |
| `recipes.detail`                                                 | on · API  | on      | on   |
| `recipes.conditionalSteps` / `aiGeneration`                      | off       | off     | off  |
| `calendar`, `shopping`                                           | off       | off     | off  |
| Todas las páginas                                                | on        | on      | on   |

> ⚠️ Staging y producción tienen `welcomeMessage` encendido, pero `GET /api/home/greeting` **todavía no existe en el back**. Si hoy se desplegara, esa sección mostraría su estado de error. `mealSlots` está apagado en ambos hasta que exista `GET /api/home/slots`.

---

## 3.1 Cómo se activan los mocks

Los mocks (MSW) y el DevPanel existen **solo** si `VITE_ENV=test`. La app lee `import.meta.env.VITE_ENV`, que resuelve **Vite** (no Quasar). Quasar le pasa `mode: development` con `quasar dev` y `mode: production` con `quasar build`.

**Archivos `.env` y prioridad** (gana el de arriba):

| Fuente                                             | Versionado    | Para qué                                                                           |
| -------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------- |
| Variable del shell / `env:` del workflow           | —             | CI: `VITE_ENV=staging` o `production` explícito en el paso de build                |
| `.env.development.local` / `.env.production.local` | ❌ (ignorado) | Forzar otro ambiente en tu máquina                                                 |
| `.env.development`                                 | ✅            | `VITE_ENV=test` → `quasar dev` arranca con mocks al clonar                         |
| `.env.production`                                  | ✅            | `VITE_ENV=production` → un `quasar build` local sale como producción               |
| `.env.local`                                       | ❌ (ignorado) | Valores personales. **No** sobrescribe `VITE_ENV` (los archivos por modo le ganan) |
| `.env`                                             | ❌ (ignorado) | URL de la API y Cognito (secretos)                                                 |

`.env.test` lo usa Vitest (modo `test`). `.env.staging` hoy no lo carga nada: staging se define con la variable del workflow.

**Qué hace cada ambiente:**

- **test**: carga `flags.testing.ts` y los overrides del DevPanel. MSW arranca solo si algún flag tiene `useMock: true`. Incluye `mockServiceWorker.js` y el DevPanel.
- **staging / production**: sus flags fijos, sin mocks. El build elimina las ramas de test. El plugin `numa:drop-mock-service-worker` (`quasar.config.ts`) borra `mockServiceWorker.js` del resultado (sigue en `public/`). `scripts/check-dist.mjs` hace fallar el deploy si el build trae:

  - `DevPanel`, `numa-test-overrides`, `numa-test-clock`, `numa-test-scenario` o `numa-test-auth`;
  - `mockServiceWorker.js`;
  - **cualquier dato de mocks**, detectado por el centinela de `src/mocks/sentinel.ts` (§2.5).

  Por qué un centinela y no buscar textos de los mocks: cada archivo de `src/mocks` lo importa por efecto, y un efecto (asignar a `globalThis`) no se puede eliminar por tree-shaking ni minificación. Si cualquier módulo de mocks entra al bundle, entra la cadena, sin importar qué dato se filtró ni cómo se renombró. `check-dist` lee la cadena del propio `sentinel.ts`, así que hay una sola fuente. Probado: con un import temporal de `mockHomeGreeting` en un componente, el build de staging falla en `check-dist`.

- **Valor desconocido o ausente**: se usa la configuración de producción y se avisa en consola.

**Aviso en consola** (uno por carga, `src/utils/app-env.ts`):

- `[Numa] Mocks activos para: home.mealSlots, …` o `[Numa] Mocks desactivados: ningún flag con useMock` (test)
- `[Numa] Entorno staging: mocks no disponibles` (staging/producción)
- `console.warn`: `[Numa] VITE_ENV="local" no es un entorno conocido: se usa la configuración de producción …`

**Si no cargan los mocks:**

1. Abre la consola. Si dice `Entorno production` o muestra el warn, `VITE_ENV` no llegó como `test`. Revisa que exista `.env.development`, que no lo sobrescriba un `.env.development.local` ni una variable `VITE_ENV` en tu terminal, y reinicia `quasar dev` (los `.env` solo se leen al arrancar).
2. Si dice `Mocks desactivados`, ningún flag tiene `useMock: true`: actívalo en el DevPanel o en `flags.testing.ts`.
3. Si dice `Mocks activos` pero las peticiones van a la red: en DevTools → Application → Service Workers revisa que `mockServiceWorker.js` esté activo bajo `/spa/`. Prueba con _Unregister_ y recarga.

---

## 4. Cómo cambiar los flags manualmente

### 4.1 Cambio rápido, solo en mi navegador (test)

1. Correr la app con `quasar dev`: `VITE_ENV=test` viene de `.env.development` (versionado, ver §3.1).
2. Clic en ⚙ (abajo a la derecha).
3. Marcar/desmarcar páginas o features; elegir **Mock** o **API** por feature.
4. **Aplicar y recargar**. Para volver a lo del repo: **Reset**.

Úsalo para demos y pruebas. No se comparte con nadie.

### 4.2 Cambio para todo el equipo (versionado)

Editar el archivo del ambiente y hacer commit:

```ts
// src/config/flags.testing.ts
home: {
  alerts: { enabled: true, useMock: true },   // visible, datos simulados
  alerts: { enabled: true, useMock: false },  // visible, datos de la API real
  alerts: { enabled: false, useMock: true },  // oculto (no hace petición)
}

// src/config/flags.staging.ts  /  flags.production.ts
home: {
  alerts: true,   // visible (siempre contra la API real)
  alerts: false,  // oculto
}
```

- **Página completa** (menú + ruta): `pages.<pagina>: true | false`. Si se apaga, desaparece del menú y su URL redirige.
- **Sección o comportamiento**: `<grupo>.<feature>`.
- Recuerda: si tienes overrides del DevPanel guardados, **ganan sobre el archivo** en tu navegador. Haz Reset si no ves tu cambio.

---

## 5. Cómo agregar algo nuevo (mock primero)

> Antes de tocar código: el dolor tiene que estar en `docs/Features.md` (regla 1).

### 5.1 Nueva sección con datos (ej. "Conflicto de ingredientes" en la Home)

1. **Declarar el flag** — TypeScript obliga a que los tres ambientes lo tengan:
   - `src/types/feature-flags.ts` → agregar el key en `TestFlags.home` y `EnvFlags.home`.
   - `flags.testing.ts` → `{ enabled: true, useMock: true }`.
   - `flags.staging.ts` y `flags.production.ts` → `false`.
   - `featureRegistry.ts` → agregarlo a la lista (documental).
2. **Contrato de datos** — tipo en `src/types/home.types.ts` y endpoint en `HOME_ENDPOINTS` + función `fetch` en `home.service.ts`. Este contrato es lo que se acuerda con back.
3. **Query** — composable con `useQuery({ ..., enabled: isEnabled(useFeatureFlags().home.<feature>) })`.
4. **Mock** — en `home.handler.ts`: datos `mock<Algo>` y un `http.get(ENDPOINT, mockOrPassthrough('<feature>', datos))`. Agregar el key al tipo `HomeFlagKey`.
5. **UI** — en la página: `v-if="isEnabled(flags.home.<feature>)"` y los cinco estados (cargando, vacío, éxito, error con `SectionError`, sin conexión).
6. Validar con usuarios usando mocks. Probar el estado de error poniendo el toggle en **API** en el DevPanel (sin back, la sección debe mostrar error, no romper la página).

### 5.2 Nuevo comportamiento (sin datos propios)

Ej. `clickableMealSlot`, `moodSelector` (los flags ya existen pero **todavía ningún componente los consulta**).

- Declarar el flag igual que en 5.1 paso 1.
- En el componente: `const canClick = isEnabled(flags.home.clickableMealSlot)` y condicionar el comportamiento (`@click`, cursor, botón, etc.).
- `useMock` solo importa si el comportamiento llama a un endpoint (ej. guardar el ánimo); en ese caso se le agrega handler como en 5.1.

### 5.3 Nueva página

1. `PageKey` en `feature-flags.ts` + `pages.<pagina>` en los tres archivos de flags.
2. Ruta en `router/routes.ts` con un `name`.
3. Entrada en `navigation.ts` (`mainNavItems` o `accountNavItems`) con ese `routeName`. Si la página tiene rutas hijas fuera del menú (como `recipe-detail`), agregarlas a `extraRoutePages`.
4. Si la página tendrá su propio grupo de features, crear el grupo en `TestFlags`/`EnvFlags` y ligarlo en `featureSectionPage` (TypeScript lo exige).

---

## 6. Qué cambia cuando el back esté listo

Para cada sección, en orden:

1. **Back implementa el endpoint** con el contrato del tipo TS (§5.1 paso 2).
2. **En test**, cambiar a `useMock: false` (primero en el DevPanel para probar, luego en `flags.testing.ts`). El handler hace `passthrough()` y la petición llega al back real. No se toca el componente.
3. Verificar los cinco estados contra la API real.
4. **Staging**: poner el flag en `true` en `flags.staging.ts` → deploy → QA.
5. **Producción**: poner el flag en `true` en `flags.production.ts` cuando esté aprobado y validado.
6. **Limpieza** (cuando la sección lleve un tiempo estable): borrar su mock del handler. Cuando ya no quede ningún `useMock: true`, MSW deja de arrancar solo.

El código de mocks nunca corre en staging/producción, así que convivir con él mientras se migra no tiene riesgo para usuarios.

### 6.1 Propuesta para Alberto: "Ya lo comí", `keyIngredients` y `stepCount`

> Estado: **propuesta**. El front ya lo usa contra mocks (guion `unplanned` del Desayuno y del Brunch, §2.5.1). Nada de esto existe en el back todavía.

**Campos opcionales nuevos en `SlotSuggestion`** (`GET /api/home/slots`, `src/types/meal-slot.ts`). Si no vienen, la tarjeta se ve como antes.

| Campo            | Tipo              | Qué es                                                                     | Qué hace el front                                                                                                                                        |
| ---------------- | ----------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source`         | `+ 'most_cooked'` | La receta que más se ha cocinado para esa comida                           | Etiqueta "La de siempre"                                                                                                                                 |
| `keyIngredients` | `string[]?`       | Ingredientes **principales de la receta sugerida** (no todo el inventario) | Con `readyToCook: true`: "Tienes granola y yogurt"                                                                                                       |
| `stepCount`      | `number?`         | Número de pasos de la receta                                               | Con `stepCount <= QUICK_RECIPE_MAX_STEPS` (hoy 1, en `src/config/meal-slots.ts`) la acción principal es **"Ya lo comí"**, sin "en preparación" ni avance |

Etiquetas de `source` en la tarjeta: `favorite` → "Tu favorita", `unassigned_ingredients` → "Con lo que tienes", `popular` → "Popular", `most_cooked` → "La de siempre".

**Endpoint nuevo: `PATCH /api/home/slots/:id`**

```http
PATCH /api/home/slots/slot-brunch
Content-Type: application/json

{ "status": "done" }
```

- **200**: devuelve el `MealSlot` actualizado. `status: 'done'`, `recipe` = la receta de la sugerencia si no tenía, `suggestion: null`.
- **400** si `status` no es `"done"` (hoy es lo único que se puede cambiar). **404** si la comida no existe.
- El siguiente `GET /api/home/slots` debe devolver la comida como `done`.
- Front: `useMarkSlotEaten()` (`src/composables/useHomeData.ts`) hace actualización optimista del cache `['home','slots']` con `markSlotEaten()` (`src/utils/slot-updates.ts`). Si el PATCH falla, restaura el cache y muestra "No pudimos guardar que ya comiste. Intenta de nuevo." Nunca da por guardado algo que no se guardó.
- Mock: el handler MSW respeta `mockOrPassthrough` (flag `home.mealSlots`). Registra `doneAt` en memoria, por día, hasta recargar la página (§2.5.1).

**Pregunta abierta para Alberto: `mealTypes` de las recetas.** Hoy `Recipe.mealTypes` guarda etiquetas en español para mostrar (`'Comida'`, `'Botana'`). Propuesta: guardar **claves estables** (`breakfast`, `lunch`, `dinner`, `snack`, `dessert`) y que la etiqueta la resuelva el front. Mientras no se decida, "Yogurt con granola" va con `mealTypes: []` y no se cambian las etiquetas existentes.

**Recetas de los mocks del Home que no existen en "Mis recetas"** (sin corregir todavía): `r-03` (Huevos a la mexicana), `r-07` (Sopa de fideo), `r-12` (Chilaquiles verdes), `r-22` (Caldo de res), `r-31` (Enchiladas poblanas; en "Mis recetas" existe como `recipe-1`), `r-48` (Tostadas de tinga), `r-55` (Calabacitas a la mexicana), `r-61` (Molletes con pico de gallo). La única que sí existe es `recipe-3` (Yogurt con granola, el Brunch).

### 6.2 Propuesta para Alberto: pasos hechos, preparación anticipada y comidas fuera de casa

> Estado: **propuesta**. Todos los campos son **opcionales** en `GET /api/home/slots` (`src/types/meal-slot.ts`). Los mocks ya los mandan (guiones de §2.5.1). La tarjeta muestra `doneSteps` y `preparedAhead` (§2.4); `skipReason` y `outOfHome` todavía no tienen pantalla.

| Campo                 | Tipo                                                                                                      | Qué es                                                                                                                                                                                                 | Guion que lo usa                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| `members[].doneSteps` | `number?`                                                                                                 | Pasos ya hechos de los `assignedSteps` de esa persona                                                                                                                                                  | todos los que tienen receta                             |
| `preparedAhead`       | `{ kind: 'partial' \| 'full'; storage?: 'fridge' \| 'frozen'; preparedAt: string; preparedBy?: string }?` | `partial`: pasos adelantados (cuentan en `doneSteps` y en `progress`). `full`: el platillo ya está hecho y guardado; `storage` dice dónde. `preparedAt` en ISO con offset; `preparedBy` es un `userId` | `prepped_partial`, `prepared_fridge`, `prepared_frozen` |
| `skipReason`          | `'ate_out' \| 'not_hungry' \| 'moved' \| 'other'`?                                                        | Por qué no se hizo la comida. Solo con `status: 'skipped'`                                                                                                                                             | `skipped_ate_out`                                       |
| `outOfHome`           | `{ place?: string; cost?: { amount: number; currency: string }; paidBy?: string } \| null`?               | Dónde se comió y cuánto costó, con `skipReason: 'ate_out'`. `paidBy` es un `userId`                                                                                                                    | `skipped_ate_out`                                       |

Preguntas para Alberto:

- ¿`progress` lo calcula el back (ponderado por duración, como hoy) o el front a partir de `doneSteps`?
- Con `preparedAhead.kind = 'partial'`, ¿`startBy` ya descuenta lo adelantado? En los mocks sí.
- ¿Los avisos de una comida dejan de existir cuando la comida queda `done`/`skipped`? En los mocks sí, salvo el aviso de la omisión misma.

---

## 7. Pendientes y riesgos detectados

### 7.1 `VITE_ENV` no llega a los builds desplegados ✅ resuelto

> Resuelto: `deploys3.yml` y `build-apk.yml` definen `VITE_ENV` en el paso de build (main → `production`, otras ramas → `staging`) y verifican el resultado con `scripts/check-dist.mjs`. Desarrollo usa `.env.development` (versionado). Ver §3.1. Pendiente: confirmar que `release/test` deba desplegarse como `staging` y no como `test`. El análisis original queda abajo como historial (la causa real era que Vite solo carga `.env.[development|production]`).

- Quasar (app-vite 2.0.8) solo carga `.env`, `.env.local`, `.env.dev|prod`, `.env.local.dev|prod`, `.env.<modo>` (spa, capacitor…). **No** carga `.env.test`, `.env.staging` ni `.env.production`.
- En local funciona porque tu `.env.local` (no versionado) tiene `VITE_ENV=test`.
- El workflow `deploys3.yml` crea el `.env` sin `VITE_ENV` → **cualquier deploy (incluido `release/test`) usa los flags de producción**.
- Opciones: agregar `echo "VITE_ENV=staging" >> .env` en el workflow según la rama, o configurar `build.envFiles` en `quasar.config.ts` para leer el archivo correcto. Hay que decidir también si el ambiente desplegado de `release/test` es "test" (con DevPanel y mocks) o "staging".

### 7.2 Endpoints de la Home son relativos

`home.service.ts` llama a `/api/home/...` en el mismo origen de la SPA, mientras `src/api/recipe.ts` usa `VITE_API_URL`. Al conectar el back hay que usar `VITE_API_URL` (y ajustar los handlers a `*/api/home/...`) o configurar un proxy.

### 7.3 Mocks de "Mis recetas" sin flag

`recipe.handler.ts` siempre responde con mock cuando MSW está activo, y no tiene flag propio. Consecuencias: no se puede pasar a API desde el DevPanel, y si todos los demás flags están en API, MSW no arranca y "Mis recetas" deja de tener mocks. Falta un flag (ej. `myRecipes.list`) y usar el mismo patrón `mockOrPassthrough`.

### 7.4 Flags sin código detrás

`clickableMealSlot`, `moodSelector`, `ingredientConflict`, `preCookChecklist`, `nightReminder`, `inventory.*`, `recipes.*`, `calendar`, `shopping` existen en configuración pero ningún componente los consulta todavía. Prenderlos no cambia nada hasta implementarlos.

### 7.5 Staging/producción con secciones sin back

Ver nota en §3: `welcomeMessage` encendido sin endpoint real. `mealSlots` se prende cuando exista `GET /api/home/slots`.

### 7.6 Menores

- `featureRegistry.ts` no se usa; o se elimina o se usa para validar los archivos de flags.
- No hay tests unitarios para `useFeatureFlags` (mezcla de overrides) ni para el guard del router.
- **Barra inferior invisible en móvil (sin arreglar):** en `MainLayout.vue` el `q-footer` tiene `bg-white`, pero sus pestañas heredan el texto blanco del footer y no se ven. Se nota en las capturas de `yarn shots` (franja blanca abajo).
- **Pendiente de §7.1:** confirmar si `release/test` se despliega como `staging` (hoy) o como `test` (con DevPanel y mocks).

---

## 8. Hacia dónde vamos

1. **Ahora:** diseñar y validar la Home (y siguientes vistas) con mocks por sección en test, sin depender del back.
2. **Contrato:** cada sección define su tipo y endpoint; eso se acuerda con back antes de implementarlo.
3. **Integración gradual:** sección por sección, `useMock: false` en test → staging → producción, sin tocar componentes.
4. **Releases seguros:** lo que no está aprobado vive en el código pero apagado en staging/producción; se libera cambiando un flag.
5. **Siguiente paso técnico:** §7.2 (endpoints relativos) y §7.3 (mocks de "Mis recetas" sin flag). §7.1 está resuelto salvo la pregunta de `release/test`.
