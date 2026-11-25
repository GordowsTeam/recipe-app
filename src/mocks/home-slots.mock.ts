import type { AlertItem } from 'src/types/home.types'
import type { HomeMockScenario, HomeSlotsResponse, MealSlot, SlotMember } from 'src/types/meal-slot'
import { getNow } from 'src/utils/clock'
import { markSlotDone } from 'src/utils/slot-updates'

// Datos simulados de GET /api/home/slots y de los avisos ligados a slots.
// Horas fijas y coherentes entre sí (no offsets relativos a now), aplicadas sobre
// el día local de `now` (por defecto getNow(), que respeta la hora simulada del
// DevPanel): cambiar la hora cambia los estados derivados sin tocar los datos.
// Cada escenario tiene una hora sugerida (MOCK_SCENARIO_CLOCK): con
// now = mockScenarioNow(scenario) el estado derivado es el que el escenario
// describe. Solo se guardan estados persistidos: los derivados (delayed_*,
// stale) salen de src/utils/meal-slots.ts.

export const HOME_MOCK_SCENARIOS: readonly HomeMockScenario[] = [
  'in_progress',
  'unplanned',
  'delayed',
  'stale',
  'all_done',
  'critical_alert',
  'next_meal_alert',
  'warning_escalates',
  'mixed',
  'breakfast_unplanned',
  'brunch_custom',
]

export const DEFAULT_HOME_MOCK_SCENARIO: HomeMockScenario = 'in_progress'

// Hora local ("HH:MM") a la que se lee cada escenario
export const MOCK_SCENARIO_CLOCK: Record<HomeMockScenario, string> = {
  in_progress: '13:20',
  unplanned: '13:20',
  delayed: '13:20',
  stale: '13:20',
  all_done: '21:15',
  critical_alert: '13:20',
  next_meal_alert: '13:20',
  warning_escalates: '13:20',
  mixed: '13:20',
  breakfast_unplanned: '07:30',
  brunch_custom: '10:45',
}

export const MOCK_SLOT_IDS = {
  breakfast: 'slot-breakfast',
  lunch: 'slot-lunch',
  brunch: 'slot-brunch',
  snack: 'slot-afternoon-snack',
  dinner: 'slot-dinner',
} as const

const sofia: SlotMember = {
  userId: 'u1',
  name: 'Cass',
  initial: 'C',
  isCurrentUser: true,
  assignedSteps: 2,
}
const adrian: SlotMember = {
  userId: 'u2',
  name: 'Adrián',
  initial: 'A',
  isCurrentUser: false,
  assignedSteps: 1,
}
const alejandra: SlotMember = {
  userId: 'u3',
  name: 'Alejandra Montserrat',
  initial: 'Al',
  isCurrentUser: false,
  assignedSteps: 3,
}
const mateo: SlotMember = {
  userId: 'u4',
  name: 'Mateo',
  initial: 'M',
  isCurrentUser: false,
  assignedSteps: 1,
}

const pad = (n: number): string => String(n).padStart(2, '0')

// ISO 8601 con el offset local (como lo manda el backend), no en UTC
function toLocalIso(date: Date): string {
  const offset = -date.getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  const abs = Math.abs(offset)
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  )
}

// "HH:MM" en el día local de `day`
function atClock(day: Date, hhmm: string): Date {
  const [hours = 0, minutes = 0] = hhmm.split(':').map(Number)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes)
}

// La hora de referencia del escenario en el día local de `day`
export function mockScenarioNow(scenario: HomeMockScenario, day: Date = getNow()): Date {
  return atClock(day, MOCK_SCENARIO_CLOCK[scenario])
}

export function buildMockSlots(
  scenario: HomeMockScenario,
  now: Date = getNow(),
): HomeSlotsResponse {
  const at = (hhmm: string): string => toLocalIso(atClock(now, hhmm))

  // Día base: desayuno 8:00 · comida 2:00 pm · lonche 5:30 pm · cena 8:30 pm
  const breakfast = (slot: Partial<MealSlot>): MealSlot => ({
    id: MOCK_SLOT_IDS.breakfast,
    kind: 'base',
    baseType: 'breakfast',
    label: 'Desayuno',
    targetTime: at('08:00'),
    status: 'done',
    recipe: { id: 'r-12', name: 'Chilaquiles verdes' },
    members: [sofia],
    ...slot,
  })
  const lunch = (slot: Partial<MealSlot>): MealSlot => ({
    id: MOCK_SLOT_IDS.lunch,
    kind: 'base',
    baseType: 'lunch',
    label: 'Comida',
    targetTime: at('14:00'),
    status: 'in_progress',
    recipe: { id: 'r-31', name: 'Enchiladas poblanas' },
    startBy: at('12:45'),
    startedAt: at('12:50'),
    estimatedEndAt: at('13:55'),
    progress: 45,
    lastUpdatedAt: at('13:10'),
    members: [sofia, adrian],
    suggestion: null,
    ...slot,
  })
  const snack = (slot: Partial<MealSlot>): MealSlot => ({
    id: MOCK_SLOT_IDS.snack,
    kind: 'custom',
    label: 'Lonche de media tarde',
    targetTime: at('17:30'),
    status: 'planned',
    recipe: { id: 'r-48', name: 'Tostadas de tinga de pollo con crema y queso fresco' },
    startBy: at('16:30'),
    estimatedEndAt: at('17:25'),
    members: [sofia, adrian, alejandra, mateo],
    suggestion: null,
    ...slot,
  })
  const dinner = (slot: Partial<MealSlot>): MealSlot => ({
    id: MOCK_SLOT_IDS.dinner,
    kind: 'base',
    baseType: 'dinner',
    label: 'Cena',
    targetTime: at('20:30'),
    status: 'unplanned',
    members: [],
    suggestion: null,
    ...slot,
  })

  // Comida personalizada de media mañana (solo en brunch_custom)
  const brunch = (slot: Partial<MealSlot>): MealSlot => ({
    id: MOCK_SLOT_IDS.brunch,
    kind: 'custom',
    label: 'Brunch',
    targetTime: at('11:00'),
    status: 'unplanned',
    members: [],
    suggestion: null,
    ...slot,
  })
  // Comida planeada que todavía no empieza (para las mañanas)
  const lunchNotStarted = (): MealSlot => {
    const copy = lunch({ status: 'planned' })
    delete copy.startedAt
    delete copy.progress
    delete copy.lastUpdatedAt
    return copy
  }

  // Comida sin planear: sin receta, sin horarios de preparación ni miembros
  const unplanned: Partial<MealSlot> = { status: 'unplanned', members: [] }
  const withoutPlan = (slot: MealSlot): MealSlot => {
    const copy = { ...slot }
    delete copy.recipe
    delete copy.startBy
    delete copy.startedAt
    delete copy.estimatedEndAt
    delete copy.progress
    delete copy.lastUpdatedAt
    return copy
  }

  const date = toLocalIso(now).slice(0, 10)

  switch (scenario) {
    // 1:20 pm: la comida va a medias, el lonche planeado, la cena sin planear
    case 'in_progress':
    case 'critical_alert':
    case 'next_meal_alert':
    case 'warning_escalates':
    case 'mixed':
      return { date, slots: [breakfast({}), lunch({}), snack({}), dinner({})] }

    case 'unplanned':
      return {
        date,
        slots: [
          breakfast({ status: 'skipped' }),
          withoutPlan(
            lunch({
              ...unplanned,
              suggestion: {
                recipeId: 'r-55',
                name: 'Calabacitas a la mexicana',
                estimatedTime: 35,
                source: 'unassigned_ingredients',
                readyToCook: false,
                missingIngredients: ['Elote', 'Queso fresco'],
              },
            }),
          ),
          withoutPlan(
            snack({
              ...unplanned,
              suggestion: {
                recipeId: 'r-61',
                name: 'Molletes con pico de gallo',
                estimatedTime: 20,
                source: 'popular',
                readyToCook: true,
              },
            }),
          ),
          dinner({
            suggestion: {
              recipeId: 'r-07',
              name: 'Sopa de fideo',
              estimatedTime: 25,
              source: 'favorite',
              readyToCook: true,
            },
          }),
        ],
      }

    // 1:20 pm: la comida debía estar a la 1:05 ("Va tarde"); el lonche debía
    // empezar a la 1:10 ("Hay que empezar")
    case 'delayed':
      return {
        date,
        slots: [
          breakfast({}),
          lunch({
            targetTime: at('13:00'),
            startBy: at('11:30'),
            startedAt: at('11:40'),
            estimatedEndAt: at('13:05'),
            progress: 80,
            lastUpdatedAt: at('12:55'),
          }),
          snack({ targetTime: at('14:20'), startBy: at('13:10'), estimatedEndAt: at('14:15') }),
          dinner({
            status: 'planned',
            targetTime: at('18:20'),
            recipe: { id: 'r-22', name: 'Caldo de res' },
            startBy: at('16:20'),
            estimatedEndAt: at('18:10'),
            members: [alejandra],
          }),
        ],
      }

    // 1:20 pm: desayuno (9:40) y comida (11:20) pasaron STALE_GRACE_MIN sin registrarse
    case 'stale':
      return {
        date,
        slots: [
          breakfast({ status: 'planned', targetTime: at('09:40'), startBy: at('09:00') }),
          withoutPlan(lunch({ ...unplanned, targetTime: at('11:20') })),
          snack({ targetTime: at('14:50'), startBy: at('13:50'), estimatedEndAt: at('14:45') }),
          dinner({
            suggestion: {
              recipeId: 'r-61',
              name: 'Molletes con pico de gallo',
              estimatedTime: 20,
              source: 'popular',
              readyToCook: true,
            },
          }),
        ],
      }

    // 7:30 am: el desayuno (8:00) sin planear, con "La de siempre"; la comida
    // planeada sin empezar → el carrusel arranca en el desayuno
    case 'breakfast_unplanned':
      return {
        date,
        slots: [
          withoutPlan(
            breakfast({
              ...unplanned,
              suggestion: {
                recipeId: 'r-03',
                name: 'Huevos a la mexicana',
                estimatedTime: 15,
                source: 'most_cooked',
                readyToCook: true,
              },
            }),
          ),
          lunchNotStarted(),
          snack({}),
          dinner({}),
        ],
      }

    // 10:45 am: desayuno hecho; Brunch (11:00, personalizado) sin planear con una
    // receta de un paso que se puede hacer con lo que hay (recipe-3 de "Mis recetas")
    case 'brunch_custom':
      return {
        date,
        slots: [
          breakfast({}),
          brunch({
            suggestion: {
              recipeId: 'recipe-3',
              name: 'Yogurt con granola',
              estimatedTime: 5,
              source: 'unassigned_ingredients',
              readyToCook: true,
              keyIngredients: ['granola', 'yogurt'],
              stepCount: 1,
            },
          }),
          lunchNotStarted(),
          snack({}),
          dinner({}),
        ],
      }

    // 9:15 pm: todo resuelto
    case 'all_done':
      return {
        date,
        slots: [
          breakfast({}),
          lunch({ status: 'done', progress: 100 }),
          snack({ status: 'skipped' }),
          dinner({
            status: 'done',
            recipe: { id: 'r-22', name: 'Caldo de res' },
            members: [alejandra],
          }),
        ],
      }
  }
}

// Avisos del escenario. Los de una comida llevan el slotId real del escenario;
// si el slot no existe, el aviso queda como general.
export function buildMockAlerts(
  scenario: HomeMockScenario,
  slots: MealSlot[],
  now: Date = getNow(),
): AlertItem[] {
  const at = (hhmm: string): string => toLocalIso(atClock(now, hhmm))
  const slotIdOf = (id: string): string | null => slots.find((slot) => slot.id === id)?.id ?? null

  // General: no pertenece a ninguna comida → bloque Avisos
  const jicama: AlertItem = {
    id: 'alert-jicama',
    type: 'warning',
    title: 'La jícama lleva 14 días',
    subtitle: 'Revísala antes de planear la cena',
    slotId: null,
    severity: 'warning',
  }
  // El pollo es para la tinga del lonche (empieza 4:30 pm); queda listo a las 3:00 pm
  const chickenThaw: AlertItem = {
    id: 'alert-chicken-thaw',
    type: 'info',
    title: 'Pollo descongelando · 62%',
    subtitle: 'Listo aprox. a las 3:00 pm para la tinga',
    progress: 62,
    slotId: slotIdOf(MOCK_SLOT_IDS.snack),
    severity: 'info',
    dueAt: at('15:00'),
  }
  // Su comida (el desayuno) ya pasó: no está en el carrusel → bloque Avisos
  const breakfastLeftovers: AlertItem = {
    id: 'alert-breakfast-leftovers',
    type: 'info',
    title: 'Guarda las sobras del desayuno',
    subtitle: 'Duran 3 días en el refrigerador',
    slotId: slotIdOf(MOCK_SLOT_IDS.breakfast),
    severity: 'info',
  }
  const lunchStep: AlertItem = {
    id: 'alert-lunch-step',
    type: 'info',
    title: 'Adrián no ha marcado su paso',
    subtitle: 'Tatemar chiles',
    slotId: slotIdOf(MOCK_SLOT_IDS.lunch),
    severity: 'info',
  }

  switch (scenario) {
    // Escenario por defecto: muestra los tres colores a la 1:20 pm.
    // Comida en rojo (warning que escala: dueAt 1:45 pm, a 25 min), lonche en
    // ámbar (pollo por revisar, sin hora límite) y cena en ámbar (sin planear,
    // dueAt 6:00 pm: pasa a rojo a las 4:00 pm conforme avanza el reloj).
    case 'in_progress':
      return [
        jicama,
        breakfastLeftovers,
        {
          id: 'alert-lunch-step-late',
          type: 'warning',
          title: 'Adrián no ha terminado de tatemar los chiles',
          subtitle: 'Las enchiladas los necesitan a la 1:45 pm',
          slotId: slotIdOf(MOCK_SLOT_IDS.lunch),
          severity: 'warning',
          dueAt: at('13:45'),
        },
        {
          id: 'alert-chicken-thaw-check',
          type: 'warning',
          title: 'Ya es hora de revisar el pollo',
          subtitle: 'Debía terminar de descongelarse a la 1:00 pm para la tinga',
          slotId: slotIdOf(MOCK_SLOT_IDS.snack),
          severity: 'warning',
        },
        {
          id: 'alert-dinner-unplanned',
          type: 'warning',
          title: 'La cena no está planeada',
          subtitle: 'Decide qué cenar antes de las 6:00 pm',
          slotId: slotIdOf(MOCK_SLOT_IDS.dinner),
          severity: 'warning',
          dueAt: at('18:00'),
        },
      ]

    // Comida (2:00 pm) con un aviso critical y uno info → tarjeta en rojo
    case 'critical_alert':
      return [
        jicama,
        chickenThaw,
        breakfastLeftovers,
        {
          id: 'alert-lunch-cream',
          type: 'warning',
          title: 'Falta comprar crema antes de las 2:00 pm',
          subtitle: 'Las enchiladas la necesitan para servirse',
          slotId: slotIdOf(MOCK_SLOT_IDS.lunch),
          severity: 'critical',
          dueAt: at('14:00'),
        },
        lunchStep,
      ]

    // Lonche con un warning a 3 h 10 min de su hora límite → ámbar
    case 'next_meal_alert':
      return [
        jicama,
        chickenThaw,
        breakfastLeftovers,
        {
          id: 'alert-snack-tostadas',
          type: 'warning',
          title: 'Faltan tostadas para el lonche',
          subtitle: 'Cómpralas antes de las 4:30 pm',
          slotId: slotIdOf(MOCK_SLOT_IDS.snack),
          severity: 'warning',
          dueAt: at('16:30'),
        },
      ]

    // Warning con dueAt a 1 h 40 min (< ALERT_ESCALATION_MIN) → se ve rojo
    case 'warning_escalates':
      return [
        jicama,
        chickenThaw,
        breakfastLeftovers,
        {
          id: 'alert-snack-tostadas',
          type: 'warning',
          title: 'Compra tostadas antes de las 3:00 pm',
          subtitle: 'La tienda de la esquina cierra a las 3:00 pm',
          slotId: slotIdOf(MOCK_SLOT_IDS.snack),
          severity: 'warning',
          dueAt: at('15:00'),
        },
      ]

    // Comida con info + warning (ámbar), lonche solo con info (color normal),
    // un aviso general (jícama) y uno de una comida fuera del carrusel (desayuno)
    case 'mixed':
      return [
        jicama,
        chickenThaw,
        breakfastLeftovers,
        lunchStep,
        {
          id: 'alert-lunch-cream-expires',
          type: 'warning',
          title: 'La crema caduca hoy',
          subtitle: 'Úsala en las enchiladas',
          slotId: slotIdOf(MOCK_SLOT_IDS.lunch),
          severity: 'warning',
        },
      ]

    case 'delayed':
      return [jicama, breakfastLeftovers, lunchStep]

    case 'unplanned':
    case 'stale':
    case 'breakfast_unplanned':
    case 'brunch_custom':
      return [jicama]

    case 'all_done':
      return [jicama, breakfastLeftovers]
  }
}

// --- Estado en memoria de PATCH /api/home/slots/:id (solo mocks) -----------
// Las comidas marcadas como hechas se guardan por día; el siguiente GET las
// devuelve como done. Se reinicia al recargar la página.

const doneSlots = new Set<string>()
const doneKey = (date: string, slotId: string): string => `${date}|${slotId}`

export function applyMockSlotUpdates(response: HomeSlotsResponse): HomeSlotsResponse {
  return {
    ...response,
    slots: response.slots.map((slot) =>
      doneSlots.has(doneKey(response.date, slot.id)) ? markSlotDone(slot) : slot,
    ),
  }
}

// Marca la comida como hecha. Devuelve el slot actualizado, o null si no existe.
export function markMockSlotDone(response: HomeSlotsResponse, slotId: string): MealSlot | null {
  const slot = response.slots.find((s) => s.id === slotId)
  if (!slot) return null
  doneSlots.add(doneKey(response.date, slotId))
  return markSlotDone(slot)
}

// Para tests y al cambiar de escenario (src/mocks/scenario.ts)
export function resetMockSlotUpdates(): void {
  doneSlots.clear()
}
