<template>
  <div class="dev-panel">
    <q-btn
      round
      unelevated
      color="dark"
      class="dev-panel__fab"
      aria-label="Abrir panel de desarrollo"
      @click="open = true"
    >
      <i class="ti ti-settings dev-panel__icon" />
      <q-badge v-if="hasOverrides || clockOverride || mockAuth" floating color="warning" rounded />
    </q-btn>

    <!-- Etiquetas de estado simulado, abajo a la izquierda. La de hora solo en el Home;
         la de sesión en cualquier página mientras esté activa. -->
    <div v-if="showClockTag || mockAuth" class="dev-tags">
      <button
        v-if="mockAuth"
        type="button"
        class="dev-clock-tag"
        aria-label="Sesión simulada. Abrir el panel en Sesión simulada"
        @click="openSection('session')"
      >
        <i class="ti ti-user-check dev-clock-tag__icon" aria-hidden="true" />
        Sesión simulada
      </button>
      <button
        v-if="showClockTag"
        type="button"
        class="dev-clock-tag"
        :aria-label="`${clockTagText}. Abrir el panel en Hora de la app`"
        @click="openSection('clock')"
      >
        <i class="ti ti-clock dev-clock-tag__icon" aria-hidden="true" />
        {{ clockTagText }}
      </button>
    </div>

    <q-dialog v-model="open" position="right" full-height @show="onDialogShow">
      <q-card class="dev-panel__card column no-wrap">
        <q-card-section class="row items-center q-pb-sm">
          <i class="ti ti-flask dev-panel__icon q-mr-sm" />
          <div class="text-subtitle1 text-weight-medium">Panel de desarrollo · test</div>
          <q-space />
          <q-btn flat round dense aria-label="Cerrar" @click="open = false">
            <i class="ti ti-x dev-panel__icon" />
          </q-btn>
        </q-card-section>

        <q-card-section class="q-pt-none text-caption text-grey-7">
          <template v-if="hasOverrides">
            Hay overrides guardados en este navegador sobre <code>flags.testing.ts</code>.
          </template>
          <template v-else>Usando los valores de <code>flags.testing.ts</code>.</template>
        </q-card-section>

        <q-separator />

        <q-card-section class="col scroll q-px-none">
          <!-- HORA DE LA APP: se guarda aparte (numa-test-clock) y aplica al instante -->
          <section
            ref="clockSection"
            class="dev-clock q-px-md q-pb-md"
            aria-labelledby="dev-clock-title"
          >
            <div id="dev-clock-title" class="text-overline">Hora de la app</div>
            <div class="text-caption text-grey-7 q-mb-sm">
              <template v-if="clockOverride">
                {{ clockTagText }}. Se aplica sin recargar.
              </template>
              <template v-else>Usando la hora real del dispositivo.</template>
            </div>

            <div class="dev-clock__fields">
              <label class="dev-clock__field">
                <span class="text-caption">Fecha</span>
                <input
                  v-model="clockDate"
                  type="date"
                  class="dev-clock__input"
                  @change="applyClock"
                />
              </label>
              <label class="dev-clock__field">
                <span class="text-caption">Hora</span>
                <input
                  v-model="clockTime"
                  type="time"
                  class="dev-clock__input"
                  @change="applyClock"
                />
              </label>
            </div>

            <div class="dev-clock__shortcuts" role="group" aria-label="Atajos de hora">
              <q-btn
                v-for="time in clockShortcuts"
                :key="time"
                outline
                no-caps
                color="primary"
                class="dev-clock__shortcut"
                :aria-label="`Simular las ${time}`"
                :aria-pressed="clockOverride !== null && clockTime === time"
                @click="applyClockTime(time)"
              >
                {{ time }}
              </q-btn>
            </div>

            <q-btn-toggle
              v-model="clockMode"
              :options="clockModeOptions"
              spread
              unelevated
              no-caps
              toggle-color="primary"
              class="dev-clock__mode"
              aria-label="Modo de la hora simulada"
              @update:model-value="onClockModeChange"
            />

            <!-- Día de los mocks del Home (preset de guiones): al elegirlo se aplica su hora sugerida -->
            <label v-if="controls" class="dev-clock__field">
              <span class="text-caption">Día de los mocks</span>
              <select v-model="scenarioName" class="dev-clock__input" @change="applyScenario">
                <option v-if="scenarioName === ''" value="" disabled>Personalizado</option>
                <option v-for="preset in controls.presets" :key="preset.id" :value="preset.id">
                  {{ preset.id }} · {{ preset.clock }}
                </option>
              </select>
            </label>

            <!-- Guion de cada comida: se aplica al instante y no toca las demás -->
            <div v-if="controls" class="dev-meals" role="group" aria-label="Guion de cada comida">
              <label v-for="meal in mealRows" :key="meal.slotId" class="dev-clock__field">
                <span class="text-caption">{{ meal.label }} · {{ meal.clock }}</span>
                <select
                  :value="meal.scriptId"
                  class="dev-clock__input"
                  @change="onMealScriptChange(meal.slotId, $event)"
                >
                  <option v-for="script in controls.scripts" :key="script.id" :value="script.id">
                    {{ script.label }}
                  </option>
                </select>
              </label>
              <q-toggle
                v-for="meal in controls.temporaryMeals"
                :key="meal.slotId"
                :model-value="mealRows.some((row) => row.slotId === meal.slotId)"
                :label="`${meal.label} temporal · ${meal.clock}`"
                class="dev-meals__toggle"
                @update:model-value="(on: boolean) => onTemporaryMealToggle(meal.slotId, on)"
              />
            </div>

            <q-btn
              v-if="suggestedTime"
              flat
              no-caps
              color="primary"
              class="dev-clock__action full-width"
              :aria-label="`Usar hora sugerida del escenario ${scenarioName}: ${suggestedTime}`"
              @click="applyClockTime(suggestedTime)"
            >
              Usar hora sugerida ({{ scenarioName }} · {{ suggestedTime }})
            </q-btn>

            <q-btn
              flat
              no-caps
              color="negative"
              class="dev-clock__action full-width"
              :disable="!clockOverride"
              @click="useRealClock"
            >
              <i class="ti ti-clock-off dev-panel__icon q-mr-xs" aria-hidden="true" />
              Hora real
            </q-btn>

            <div v-if="hasApiSections" class="dev-clock__note text-caption" role="note">
              Hay secciones en modo API: la hora simulada solo afecta al cliente; el backend usa su
              hora real.
            </div>
          </section>

          <q-separator />

          <!-- SESIÓN SIMULADA: se guarda aparte (numa-test-auth); aplica al recargar -->
          <section
            ref="sessionSection"
            class="dev-clock q-px-md q-py-md"
            aria-labelledby="dev-session-title"
          >
            <div id="dev-session-title" class="text-overline">Sesión simulada</div>
            <div class="text-caption text-grey-7">
              <template v-if="mockAuth">
                Entraste como Cass (owner de la casa) sin Cognito. Las secciones en modo API
                mostrarán su error: no hay token.
              </template>
              <template v-else>
                Apagada: la app pide Cognito. También se prende con <code>?mockAuth=1</code>.
              </template>
            </div>
            <q-btn
              unelevated
              no-caps
              :color="mockAuth ? 'negative' : 'primary'"
              class="dev-clock__action full-width"
              @click="toggleMockAuth"
            >
              <i
                :class="[
                  'ti',
                  mockAuth ? 'ti-logout' : 'ti-user-check',
                  'dev-panel__icon',
                  'q-mr-xs',
                ]"
                aria-hidden="true"
              />
              {{ mockAuth ? 'Apagar y recargar' : 'Prender y recargar' }}
            </q-btn>
          </section>

          <q-separator />

          <!-- Agrupado por vista: cada página con su check y, desplegados, sus features -->
          <q-list dense>
            <template v-for="block in blocks" :key="block.title">
              <q-item-label header class="text-overline q-pb-xs">{{ block.title }}</q-item-label>

              <template v-for="group in block.groups" :key="group.key">
                <q-expansion-item
                  v-if="group.entries.length"
                  dense
                  :default-opened="group.page !== null && group.page === currentPage"
                >
                  <template #header>
                    <q-item-section>
                      <!-- @click.stop: marcar la página no abre/cierra el grupo -->
                      <div v-if="group.page" @click.stop>
                        <q-checkbox v-model="draft.pages[group.page]" :label="group.label" dense />
                      </div>
                      <div v-else class="text-body2">{{ group.label }}</div>
                    </q-item-section>
                    <q-item-section side class="text-caption">
                      {{ summary(group.entries) }}
                    </q-item-section>
                  </template>

                  <div class="q-pl-lg q-pr-md q-pb-sm">
                    <div
                      v-if="group.page && !draft.pages[group.page]"
                      class="text-caption text-warning q-pb-xs"
                    >
                      Página apagada: estos features no se ven aunque estén activos.
                    </div>
                    <!-- Una fila por feature: prendido/apagado + de dónde vienen sus datos -->
                    <div
                      v-for="entry in group.entries"
                      :key="entryKey(entry)"
                      class="row items-center no-wrap q-py-xs"
                    >
                      <q-checkbox
                        v-model="entry.flag.enabled"
                        :label="entry.feature ?? sectionLabels[entry.section]"
                        dense
                        class="col"
                      />
                      <q-btn-toggle
                        v-model="entry.flag.useMock"
                        :options="dataSourceOptions"
                        :disable="!entry.flag.enabled"
                        dense
                        unelevated
                        no-caps
                        size="sm"
                        toggle-color="primary"
                      />
                    </div>
                  </div>
                </q-expansion-item>

                <!-- Página sin features: solo su check -->
                <q-item v-else-if="group.page">
                  <q-item-section>
                    <q-checkbox v-model="draft.pages[group.page]" :label="group.label" dense />
                  </q-item-section>
                  <q-item-section side class="text-caption">Sin features</q-item-section>
                </q-item>
              </template>
            </template>
          </q-list>
        </q-card-section>

        <q-separator />

        <q-card-actions align="between" class="q-pa-md">
          <q-btn flat no-caps color="negative" @click="reset">
            <i class="ti ti-restore dev-panel__icon q-mr-xs" />
            Reset
          </q-btn>
          <q-btn unelevated no-caps color="primary" :disable="!isDirty" @click="apply">
            <i class="ti ti-refresh dev-panel__icon q-mr-xs" />
            Aplicar y recargar
          </q-btn>
        </q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup lang="ts">
import '@tabler/icons-webfont/dist/tabler-icons.min.css'
import { computed, nextTick, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import type { FeatureSection, PageKey, TestFlags } from 'src/types/feature-flags'
import {
  TEST_OVERRIDES_KEY,
  anyMockActive,
  listTestFlags,
  useFeatureFlags,
  type TestFlagEntry,
} from 'src/composables/useFeatureFlags'
import { useNow } from 'src/composables/useNow'
import {
  clearClockOverride,
  getNow,
  readClockOverride,
  setClockOverride,
  toLocalMinuteIso,
  type TestClockMode,
} from 'src/utils/clock'
import { mockControls, type MockMealRow } from 'src/utils/mock-controls'
import { isMockAuthActive, setMockAuth } from 'src/utils/test-auth'
import {
  accountNavItems,
  featureSectionPage,
  mainNavItems,
  pageForRoute,
  type NavItem,
} from 'src/config/navigation'

// Solo se monta con VITE_ENV=test (ver MainLayout.vue). Edita una copia de los
// flags vigentes (testFlags + overrides) y la persiste en localStorage.
const current = useFeatureFlags() as TestFlags
const currentSnapshot = JSON.stringify(current)

const open = ref(false)
const draft = ref<TestFlags>(structuredClone(current))
const hasOverrides = readHasOverrides()

// Nombre de cada grupo de features (fila de los flags únicos como calendar/shopping
// y título de las funcionalidades sin vista)
const sectionLabels: Record<FeatureSection, string> = {
  home: 'Inicio',
  inventory: 'Inventario',
  recipes: 'Recetas',
  calendar: 'Calendario',
  shopping: 'Compras',
}

const dataSourceOptions = [
  { label: 'Mock', value: true },
  { label: 'API', value: false },
]

// Página en la que está el usuario: su grupo aparece desplegado al abrir el panel
const route = useRoute()
const router = useRouter()
const currentPage = typeof route.name === 'string' ? pageForRoute(route.name) : undefined

interface PanelGroup {
  key: string
  label: string
  page: PageKey | null
  entries: TestFlagEntry[]
}

interface PanelBlock {
  title: string
  groups: PanelGroup[]
}

const entries = computed(() => listTestFlags(draft.value))

function pageGroup(item: NavItem): PanelGroup {
  return {
    key: item.page,
    label: item.label,
    page: item.page,
    entries: entries.value.filter((entry) => featureSectionPage[entry.section] === item.page),
  }
}

const blocks = computed<PanelBlock[]>(() => {
  const orphanSections = (Object.keys(featureSectionPage) as FeatureSection[]).filter(
    (section) => featureSectionPage[section] === null,
  )
  return [
    { title: 'Menú principal', groups: mainNavItems.map(pageGroup) },
    { title: 'Cuenta', groups: accountNavItems.map(pageGroup) },
    {
      title: 'Funcionalidades sin vista',
      groups: orphanSections.map((section) => ({
        key: section,
        label: sectionLabels[section],
        page: null,
        entries: entries.value.filter((entry) => entry.section === section),
      })),
    },
  ].filter((block) => block.groups.length > 0)
})

// "3/7 activos · 1 en API" — estado del grupo sin tener que desplegarlo
function summary(groupEntries: TestFlagEntry[]): string {
  const active = groupEntries.filter((entry) => entry.flag.enabled)
  const onApi = active.filter((entry) => !entry.flag.useMock).length
  const base = `${active.length}/${groupEntries.length} activos`
  return onApi > 0 ? `${base} · ${onApi} en API` : base
}

const isDirty = computed(() => JSON.stringify(draft.value) !== currentSnapshot)

function entryKey(entry: TestFlagEntry): string {
  return entry.feature === null ? entry.section : `${entry.section}.${entry.feature}`
}

function readHasOverrides(): boolean {
  try {
    return localStorage.getItem(TEST_OVERRIDES_KEY) !== null
  } catch {
    return false
  }
}

function apply(): void {
  try {
    localStorage.setItem(TEST_OVERRIDES_KEY, JSON.stringify(draft.value))
  } catch {
    /* sin localStorage no hay overrides; se recarga con testFlags */
  }
  window.location.reload()
}

// --- Hora de la app (numa-test-clock, aparte de los overrides de flags) ---

const queryClient = useQueryClient()
const now = useNow()
const clockSection = ref<HTMLElement | null>(null)
let focusOnShow: 'clock' | 'session' | null = null

const clockOverride = ref(readClockOverride())
const initialClock = toLocalMinuteIso(
  clockOverride.value ? new Date(clockOverride.value.iso) : getNow(),
)
const clockDate = ref(initialClock.slice(0, 10))
const clockTime = ref(initialClock.slice(11, 16))
const clockMode = ref<TestClockMode>(clockOverride.value?.mode ?? 'frozen')

const clockShortcuts = ['07:30', '14:00', '20:00', '23:30'] as const
const clockModeOptions = [
  { label: 'Congelada', value: 'frozen' },
  { label: 'Corriendo', value: 'running' },
]

// Preset del día de los mocks y su hora sugerida, solo con MSW activo.
// '' = el plan ya no corresponde a un preset (se cambió el guion de una comida).
// Los controles los registra boot/msw.ts (src/utils/mock-controls.ts): el panel no
// importa src/mocks. Sin MSW activo no hay controles y la sección se oculta.
const controls = anyMockActive(current) ? mockControls() : null
const scenarioName = ref<string>(controls?.activePreset() ?? '')
const presetClock = (id: string): string | null =>
  controls?.presets.find((preset) => preset.id === id)?.clock ?? null
const suggestedTime = computed(() => presetClock(scenarioName.value))

// Comidas del plan activo con su guion (incluye el Lonche si está en el día)
const mealRows = ref<MockMealRow[]>(controls?.meals() ?? [])

// Relee el plan: filas por comida y preset ('' = "Personalizado")
function refreshPlan(): void {
  if (!controls) return
  mealRows.value = controls.meals()
  scenarioName.value = controls.activePreset() ?? ''
}

// Cambia todo el día al preset (reemplaza el plan completo) y pone su hora sugerida
function applyScenario(): void {
  const clock = presetClock(scenarioName.value)
  if (!controls || clock === null) return
  controls.setPreset(scenarioName.value)
  refreshPlan()
  applyClockTime(clock)
}

function onMealScriptChange(slotId: string, event: Event): void {
  if (!controls) return
  controls.setMealScript(slotId, (event.target as HTMLSelectElement).value)
  refreshPlan()
  void queryClient.invalidateQueries()
}

function onTemporaryMealToggle(slotId: string, on: boolean): void {
  if (!controls) return
  controls.setTemporaryMeal(slotId, on)
  refreshPlan()
  void queryClient.invalidateQueries()
}

const hasApiSections = listTestFlags(current).some(({ flag }) => flag.enabled && !flag.useMock)

// "Hora simulada · 14:00 · congelada"; corriendo muestra la hora que avanza
const clockTagText = computed(() => {
  const override = clockOverride.value
  if (!override) return ''
  const shown = override.mode === 'frozen' ? new Date(override.iso) : now.value
  const hhmm = toLocalMinuteIso(shown).slice(11, 16)
  return `Hora simulada · ${hhmm} · ${override.mode === 'frozen' ? 'congelada' : 'corriendo'}`
})

const showClockTag = computed(() => clockOverride.value !== null && route.name === 'home')

// Guarda el override y lo aplica sin recargar: useNow() se entera por evento y
// los mocks se vuelven a pedir para tomar el día de la hora simulada
function applyClock(): void {
  if (!clockDate.value || !clockTime.value) return
  setClockOverride(clockMode.value, `${clockDate.value}T${clockTime.value}`)
  clockOverride.value = readClockOverride()
  void queryClient.invalidateQueries()
}

function applyClockTime(time: string): void {
  clockTime.value = time
  applyClock()
}

// Cambiar de modo solo reaplica si ya hay una hora simulada
function onClockModeChange(): void {
  if (clockOverride.value) applyClock()
}

function useRealClock(): void {
  clearClockOverride()
  clockOverride.value = null
  const real = toLocalMinuteIso(getNow())
  clockDate.value = real.slice(0, 10)
  clockTime.value = real.slice(11, 16)
  void queryClient.invalidateQueries()
}

// Abre el panel y lleva el foco a la sección de la etiqueta tocada
function openSection(section: 'clock' | 'session'): void {
  focusOnShow = section
  open.value = true
}

function onDialogShow(): void {
  const section = focusOnShow
  focusOnShow = null
  if (!section) return
  void nextTick(() => {
    const target = section === 'clock' ? clockSection.value : sessionSection.value
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' })
    const focusable =
      section === 'clock'
        ? target?.querySelector<HTMLInputElement>('input[type="time"]')
        : target?.querySelector<HTMLButtonElement>('button')
    focusable?.focus()
  })
}

// --- Sesión simulada (numa-test-auth, src/utils/test-auth.ts) ---
// El guard del router lee la sesión al navegar: se recarga en el Home al prenderla
// y en /login (Cognito) al apagarla.
const mockAuth = isMockAuthActive()
const sessionSection = ref<HTMLElement | null>(null)

function toggleMockAuth(): void {
  setMockAuth(!mockAuth)
  window.location.assign(router.resolve(mockAuth ? '/login' : '/').href)
}

function reset(): void {
  try {
    localStorage.removeItem(TEST_OVERRIDES_KEY)
  } catch {
    /* nada que borrar */
  }
  window.location.reload()
}
</script>

<style scoped>
.dev-panel__fab {
  position: fixed;
  right: 16px;
  bottom: 88px; /* sobre el q-footer de navegación en móvil */
  z-index: 3000;
  width: 44px;
  height: 44px;
}

.dev-panel__icon {
  font-size: 20px;
  line-height: 1;
}

.dev-panel__card {
  width: 360px;
  max-width: 100vw;
}

/* Etiquetas discretas a la izquierda del FAB, sobre la barra inferior */
.dev-tags {
  position: fixed;
  left: 16px;
  bottom: 96px;
  z-index: 3000;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: calc(100vw - 92px); /* no choca con el FAB */
}

.dev-clock-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  max-width: 100%;
  padding: 4px 10px;
  border: 0;
  border-radius: 999px;
  background: rgba(33, 33, 33, 0.88);
  color: #fff;
  font-size: 12px;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.dev-clock-tag__icon {
  font-size: 14px;
}

.dev-clock {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dev-clock__fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.dev-clock__field {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.dev-clock__input {
  min-height: 44px;
  width: 100%;
  min-width: 0;
  padding: 0 8px;
  border: 1px solid rgba(0, 0, 0, 0.24);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 16px; /* evita el zoom automático de iOS al enfocar */
}

.dev-clock__shortcuts {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.dev-clock__shortcut,
.dev-clock__mode,
.dev-clock__action {
  min-height: 44px;
}

.dev-clock__shortcut[aria-pressed='true'] {
  background: var(--q-primary) !important;
  color: #fff !important;
}

.dev-meals {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 0;
}

.dev-meals__toggle {
  min-height: 44px;
}

.dev-clock__note {
  padding: 8px;
  border-radius: 8px;
  background: rgba(242, 192, 55, 0.18);
}
</style>
