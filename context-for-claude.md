# Contexto de sesión — branch `feature/78-Mejorar_Home_Detail`

> Archivo generado el 2026-06-26 para iniciar una nueva sesión de claude.ai con contexto completo del trabajo reciente.

---

## Proyecto

**Numa — recipe-app (numa-frontend)**
Stack: Quasar 2.x + Vue 3 + Pinia + TanStack Query + TypeScript + MSW para mocks.

Branch activa: `feature/78-Mejorar_Home_Detail`
Rama base: `main`

---

## Resumen de los 2 últimos commits

### Commit 2 (más reciente) — `ffe3cb6` · 2026-06-26
**"Restructuracion proyecto recipe para frontend"**

Este commit reorganizó la estructura del monorepo local. Todo el contenido que vivía dentro de la subcarpeta `recipe-app/` se movió a la raíz del repositorio. Al mismo tiempo se eliminó por completo el proyecto paralelo `recipe-app-ux-mockup/` (era un prototipo en Astro que ya no se necesita).

**Archivos movidos (de `recipe-app/` a la raíz):**
- Configuración raíz: `.editorconfig`, `.npmrc`, `.prettierrc.json`, `.gitignore`, `tsconfig.json`, `eslint.config.js`, `postcss.config.js`, `quasar.config.ts`, `index.html`, `package.json`, `package-lock.json`, `README.md`
- CI/CD: `.github/workflows/build&Test-apk.yml`, `build&Test-web.yml`, `build-apk.yml`, `deploys3.yml`
- Editor: `.vscode/extensions.json`, `.vscode/settings.json`, `.vscode/tests/Recipe.test.ts`
- Capacitor/Android: todo `src-capacitor/` (estructura completa de Android)
- Código fuente: todo `src/` — componentes, páginas, layouts, router, composables, boot, mocks, etc.
- Assets: `public/` (favicons e íconos)

**Archivos creados nuevos en este commit:**
- `CLAUDE.md` — instrucciones técnicas del proyecto para Claude Code (180 líneas)
- `src/boot/amplify.ts` — boot de AWS Amplify (105 líneas)

**Archivos eliminados:**
- Todo el proyecto `recipe-app-ux-mockup/` (prototipo Astro: layouts, páginas, estilos globales, datos, config)
- `recipe-app/.gitignore` (reemplazado por el `.gitignore` raíz)

**Archivos modificados con cambios de contenido:**
- `.gitignore` — actualizado (40 líneas cambiadas)
- `tsconfig.json` — ajuste menor (3 líneas)

---

### Commit 1 (anterior) — `3ebc3e0` · 2026-05-29
**"feat: se agregan nuevas vista de home, propuesta hecha con Claude"**

Este commit construyó la nueva propuesta de Home del frontend, rediseñando `HomePage.vue` y extrayendo componentes reutilizables. El trabajo fue una propuesta de UI generada con Claude.

**Archivos creados:**
- `src/components/base/AlertBanner.vue` — componente base de alerta/banner (49 líneas)
- `src/components/house/HouseMemberCard.vue` — tarjeta de miembro del hogar (47 líneas)
- `src/components/meals/MealSlotCard.vue` — tarjeta de slot de comida para el plan semanal (117 líneas)
- `src/components/shared/SidebarNav.vue` — navegación del sidebar extraída como componente propio (52 líneas)
- `src/mocks/home.mock.ts` — datos mock para la vista Home (107 líneas)

**Archivos modificados con cambios de contenido:**
- `src/pages/HomePage.vue` — rediseño completo de la vista Home (170 líneas nuevas + 172 eliminadas = reescritura sustancial)
- `src/layouts/MainLayout.vue` — refactor para extraer la navegación al componente `SidebarNav.vue` (83 líneas eliminadas del layout)
- `src/router/routes.ts` — se agregó una ruta nueva
- `.gitignore` — ajuste menor (1 línea)

---

## Cómo funciona la vista Home actualmente

### Flujo de datos — estado real vs. intención del stack

**La Home hoy usa mocks estáticos importados directamente, NO MSW ni TanStack Query.**

En `src/pages/HomePage.vue`:

```ts
import { mockAlerts, mockMeals, mockHouseMembers } from 'src/mocks/home.mock'

const alerts = mockAlerts       // array estático, asignación directa
const meals = mockMeals         // array estático, asignación directa
const houseMembers = mockHouseMembers  // array estático, asignación directa
```

Los datos se consumen directamente como constantes TypeScript. No hay `useQuery`, no hay `fetch`, no hay HTTP. El componente no sabe que está leyendo datos ficticios — simplemente recibe props, pero esos props los inyecta la propia página desde imports estáticos.

### Qué hace `src/mocks/home.mock.ts`

Es un archivo TypeScript plano con tres arrays exportados:

| Export | Tipo | Contenido |
|---|---|---|
| `mockAlerts` | `AlertItem[]` | 2 alertas: una de ingrediente vencido (warning), una de descongelado con progreso (info, 62%) |
| `mockMeals` | `MealItem[]` | 3 slots: desayuno vacío (`empty`), comida planeada (`planned`) con receta y miembros, cena en rescate (`rescue`) |
| `mockHouseMembers` | `HouseMemberItem[]` | 2 miembros: Sofía (owner, activa), Adrián (member, pendiente) |

Estos tipos están definidos localmente dentro del mismo archivo `.mock.ts`, **no en `src/types/`**. Hay duplicación: `MealMember` está definida tanto en `home.mock.ts` como en `MealSlotCard.vue`.

### Componentes de la Home y su tecnología

**`AlertBanner.vue`** — componente presentacional puro. Recibe `type`, `title`, `subtitle`, `progress?` como props. Renderiza un `q-card` con ícono, texto y opcionalmente un `q-linear-progress`. Sin estado, sin efectos, sin llamadas. Listo para recibir cualquier fuente de datos.

**`MealSlotCard.vue`** — componente presentacional con tres variantes visuales controladas por prop `status`:
- `empty`: muestra ícono + label + botón de agregar
- `planned`: muestra nombre de receta, badge de hora, y chips de miembros con pasos
- `rescue`: muestra advertencia en naranja con mensaje de rescate y botón de sugerencias

Iconos usados: Material Icons integrados en Quasar (`free_breakfast`, `restaurant`, `dinner_dining`, etc.), **no Tabler Icons** como indica la convención del CLAUDE.md.

**`HouseMemberCard.vue`** — componente presentacional. Muestra avatar con inicial coloreado, nombre, badge "Tú" si es el usuario actual, tarea asignada e ícono de estado (`play_circle` / `check_circle` / `schedule`). Sin lógica de negocio.

### Infraestructura de mocks — qué existe y qué falta

| Elemento | Estado |
|---|---|
| `src/mocks/home.mock.ts` | Existe — datos estáticos TypeScript |
| `src/mocks/browser.ts` (setup MSW) | **No existe** |
| `src/mocks/handlers/` (interceptores HTTP) | **No existe** |
| `src/mocks/fixtures/` (datos JSON para MSW) | **No existe** |
| `src/queries/` (useQuery / useMutation) | **No existe** |
| Boot de MSW en `src/boot/` | **No existe** |

El proyecto tiene Axios configurado en `src/boot/axios.ts` apuntando a `https://api.example.com` (placeholder), y boots para Amplify (`amplify.ts`) y Cognito (`cognito.ts`), pero **ningún handler de MSW** ni integración de TanStack Query en ninguna página o componente activo de la Home.

### Diagnóstico: qué tan preparado está para MSW

**No está preparado para MSW en su estado actual.** MSW intercepta peticiones HTTP; la Home no hace ninguna. Para que MSW funcione con la Home se necesita:

1. Migrar `HomePage.vue` para usar `useQuery` de TanStack Query en lugar de imports directos
2. Hacer que `useQuery` dispare peticiones HTTP reales (ej. `GET /api/home` o endpoints separados)
3. Crear `src/mocks/browser.ts` con el service worker de MSW
4. Crear handlers en `src/mocks/handlers/home.ts` que intercepten esas peticiones y devuelvan los datos de `home.mock.ts`
5. Registrar el boot de MSW en Quasar

**La arquitectura que describe `CLAUDE.md` (TanStack Query + MSW) es la intención del proyecto, no la realidad actual de la Home.** El resto del proyecto (ej. `src/components/recipe-search/`) puede tener más madurez en ese patrón — la Home fue prototipada rápidamente con imports directos.

### Lógica propia de `HomePage.vue`

Lo único que calcula la página son dos computed:

```ts
// Saludo según hora del día
const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 12) return 'Buenos días'
  if (h < 19) return 'Buenas tardes'
  return 'Buenas noches'
})

// Fecha en español (es-MX) con weekday completo
const today = computed(() => new Date().toLocaleDateString('es-MX', {
  weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
}))
```

El nombre "Sofía" está hardcodeado en el template (`{{ greeting }}, Sofía`), no viene de ningún store ni API.

### Estados implementados en la Home

La Home actual **no maneja los 5 estados requeridos por convención** (loading, vacío, éxito, error, sin conexión). Al no tener llamadas asíncronas, nunca hay loading ni error — solo existe el estado de éxito con datos estáticos. Esto es deuda técnica que se resolverá al migrar a TanStack Query + MSW.

---

## Estado del trabajo

La branch está limpia (sin cambios sin commitear). La última acción fue la reorganización estructural del repo (commit `ffe3cb6`), que no introdujo lógica nueva — solo reubicó todo el proyecto y agregó el `CLAUDE.md` técnico.

El trabajo funcional de la feature `78-Mejorar_Home_Detail` está en el commit `3ebc3e0`: nueva Home con `MealSlotCard`, `HouseMemberCard`, `AlertBanner`, `SidebarNav` y sus mocks correspondientes.

---

## Archivos clave para la sesión

| Archivo | Rol |
|---|---|
| `src/pages/HomePage.vue` | Vista principal — datos hardcodeados vía import estático |
| `src/components/meals/MealSlotCard.vue` | Tarjeta de slot (3 variantes: empty / planned / rescue) |
| `src/components/house/HouseMemberCard.vue` | Tarjeta de miembro del hogar |
| `src/components/base/AlertBanner.vue` | Banner de alerta (warning / info con barra de progreso) |
| `src/components/shared/SidebarNav.vue` | Navegación del sidebar |
| `src/mocks/home.mock.ts` | Datos estáticos mock — importados directamente, no via MSW |
| `src/layouts/MainLayout.vue` | Layout principal (refactorizado) |
| `src/boot/axios.ts` | Axios configurado, base URL placeholder |
| `CLAUDE.md` | Convenciones técnicas del proyecto |
