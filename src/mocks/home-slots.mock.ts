import type { AlertItem } from 'src/types/home.types'
import type { HomeMockScenario, HomeSlotsResponse, MealSlot, SlotMember } from 'src/types/meal-slot'

// Datos simulados de GET /api/home/slots y de los avisos ligados a slots.
// Los horarios son relativos a `now` para que el estado mostrado de cada
// escenario sea determinista sin importar la hora real (por eso un desayuno
// puede quedar "en la noche"). Solo se guardan estados persistidos: los
// derivados (delayed_*, stale) salen de src/utils/meal-slots.ts.

export const HOME_MOCK_SCENARIOS: readonly HomeMockScenario[] = [
  'in_progress',
  'unplanned',
  'delayed',
  'stale',
  'all_done',
  'critical_alert',
  'next_meal_alert',
]

export const DEFAULT_HOME_MOCK_SCENARIO: HomeMockScenario = 'in_progress'

export const MOCK_SLOT_IDS = {
  breakfast: 'slot-breakfast',
  lunch: 'slot-lunch',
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

export function buildMockSlots(
  scenario: HomeMockScenario,
  now: Date = new Date(),
): HomeSlotsResponse {
  // Minutos relativos a now → ISO con offset
  const at = (minutes: number): string => toLocalIso(new Date(now.getTime() + minutes * 60_000))

  const breakfast = (slot: Partial<MealSlot>): MealSlot => ({
    id: MOCK_SLOT_IDS.breakfast,
    kind: 'base',
    baseType: 'breakfast',
    label: 'Desayuno',
    targetTime: at(-300),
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
    targetTime: at(40),
    status: 'in_progress',
    recipe: { id: 'r-31', name: 'Enchiladas poblanas' },
    startBy: at(-55),
    startedAt: at(-50),
    estimatedEndAt: at(35),
    progress: 45,
    lastUpdatedAt: at(-10),
    members: [sofia, adrian],
    suggestion: null,
    ...slot,
  })
  const snack = (slot: Partial<MealSlot>): MealSlot => ({
    id: MOCK_SLOT_IDS.snack,
    kind: 'custom',
    label: 'Lonche de media tarde',
    targetTime: at(150),
    status: 'planned',
    recipe: { id: 'r-48', name: 'Tostadas de tinga de pollo con crema y queso fresco' },
    startBy: at(90),
    estimatedEndAt: at(145),
    members: [sofia, adrian, alejandra, mateo],
    suggestion: null,
    ...slot,
  })
  const dinner = (slot: Partial<MealSlot>): MealSlot => ({
    id: MOCK_SLOT_IDS.dinner,
    kind: 'base',
    baseType: 'dinner',
    label: 'Cena',
    targetTime: at(360),
    status: 'unplanned',
    members: [],
    suggestion: null,
    ...slot,
  })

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
  const inProgressDay = (): MealSlot[] => [
    breakfast({}),
    lunch({}),
    snack({}),
    dinner({}), // sin sugerencia → "Elegir comida"
  ]

  switch (scenario) {
    case 'in_progress':
    case 'critical_alert':
    case 'next_meal_alert':
      return { date, slots: inProgressDay() }

    case 'unplanned':
      return {
        date,
        slots: [
          breakfast({ status: 'skipped' }),
          withoutPlan(
            lunch({
              ...unplanned,
              targetTime: at(60),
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
              targetTime: at(180),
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

    case 'delayed':
      return {
        date,
        slots: [
          breakfast({}),
          // Ya debía estar lista → "Va tarde"
          lunch({
            targetTime: at(-20),
            startBy: at(-110),
            startedAt: at(-100),
            estimatedEndAt: at(-15),
            progress: 80,
            lastUpdatedAt: at(-25),
          }),
          // Ya debía empezar → "Hay que empezar"
          snack({ targetTime: at(60), startBy: at(-10), estimatedEndAt: at(55) }),
          dinner({
            status: 'planned',
            targetTime: at(300),
            recipe: { id: 'r-22', name: 'Caldo de res' },
            startBy: at(180),
            estimatedEndAt: at(290),
            members: [alejandra],
          }),
        ],
      }

    case 'stale':
      return {
        date,
        slots: [
          // Pasaron más de STALE_GRACE_MIN sin registrarse → "sin registrar"
          breakfast({ status: 'planned', targetTime: at(-200), startBy: at(-240) }),
          withoutPlan(lunch({ ...unplanned, targetTime: at(-120) })),
          snack({ targetTime: at(90), startBy: at(30), estimatedEndAt: at(85) }),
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

    case 'all_done':
      return {
        date,
        slots: [
          breakfast({}),
          lunch({ status: 'done', targetTime: at(-240), progress: 100 }),
          snack({ status: 'skipped', targetTime: at(-120) }),
          dinner({
            status: 'done',
            targetTime: at(-30),
            recipe: { id: 'r-22', name: 'Caldo de res' },
            members: [alejandra],
          }),
        ],
      }
  }
}

// Avisos del escenario. Los ligados a una comida usan los slotId del mismo
// escenario; si el slot no existe, el aviso queda como general.
export function buildMockAlerts(
  scenario: HomeMockScenario,
  slots: MealSlot[],
  now: Date = new Date(),
): AlertItem[] {
  const at = (minutes: number): string => toLocalIso(new Date(now.getTime() + minutes * 60_000))
  const slotIdOf = (id: string): string | null => slots.find((slot) => slot.id === id)?.id ?? null

  const general: AlertItem[] = [
    {
      id: 'alert-jicama',
      type: 'warning',
      title: 'La jícama lleva 14 días',
      subtitle: 'Revísala antes de planear la cena',
      slotId: null,
      severity: 'warning',
    },
    {
      id: 'alert-chicken-thaw',
      type: 'info',
      title: 'Pollo descongelando · 62%',
      subtitle: 'Listo aprox. en 1 h',
      progress: 62,
      severity: 'info',
      dueAt: at(60),
    },
    // Su comida ya pasó: no está en el carrusel, así que cae en Avisos
    {
      id: 'alert-breakfast-leftovers',
      type: 'info',
      title: 'Guarda las sobras del desayuno',
      subtitle: 'Duran 3 días en el refrigerador',
      slotId: slotIdOf(MOCK_SLOT_IDS.breakfast),
    },
  ]

  switch (scenario) {
    case 'critical_alert':
      return [
        ...general,
        {
          id: 'alert-lunch-chicken',
          type: 'warning',
          title: 'El pollo de las enchiladas sigue congelado',
          subtitle: 'Descongélalo en agua fría o cambia la receta',
          slotId: slotIdOf(MOCK_SLOT_IDS.lunch),
          severity: 'critical',
          dueAt: at(15),
        },
        {
          id: 'alert-lunch-cream',
          type: 'warning',
          title: 'La crema caduca hoy',
          subtitle: 'Úsala en las enchiladas',
          slotId: slotIdOf(MOCK_SLOT_IDS.lunch),
          severity: 'warning',
        },
      ]

    case 'next_meal_alert':
      return [
        ...general,
        {
          id: 'alert-snack-tostadas',
          type: 'warning',
          title: 'Faltan tostadas para el lonche',
          subtitle: 'Agrégalas a la lista de compras',
          slotId: slotIdOf(MOCK_SLOT_IDS.snack),
          severity: 'warning',
          dueAt: at(60),
        },
      ]

    case 'delayed':
      return [
        ...general,
        {
          id: 'alert-lunch-step',
          type: 'info',
          title: 'Adrián no ha marcado su paso',
          subtitle: 'Tatemar chiles',
          slotId: slotIdOf(MOCK_SLOT_IDS.lunch),
        },
      ]

    default:
      return general
  }
}
