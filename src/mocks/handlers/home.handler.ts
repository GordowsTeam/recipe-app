import 'src/mocks/sentinel'
import { http, HttpResponse, passthrough, type HttpResponseResolver, type JsonBodyType } from 'msw'
import type { TestFlag } from 'src/types/feature-flags'
import type { AlertItem, HomeGreeting, HouseMember } from 'src/types/home.types'
import { isEnabled, useFeatureFlags, useMock } from 'src/composables/useFeatureFlags'
import { HOME_ENDPOINTS } from 'src/services/home.service'
import { buildMockDay, markMockSlotDone } from 'src/mocks/home-slots.mock'
import { activeMockPlan } from 'src/mocks/scenario'
import { getNow } from 'src/utils/clock'

// Fuente de verdad de los datos simulados del home, uno por endpoint.
// Nada fuera de src/mocks los importa (eslint.config.js): MainLayout toma el
// usuario del menú de GET /api/home/greeting, que en test responde este mock.
export const mockHomeGreeting: HomeGreeting = {
  user: { name: 'Cass', initial: 'C', plan: 'free' },
  date: 'Martes 8 de enero',
}

export const mockHomeAlerts: AlertItem[] = [
  {
    id: '1',
    type: 'warning',
    title: 'La jícama lleva 14 días',
    subtitle: 'Revísala antes de planear la cena',
  },
  {
    id: '2',
    type: 'info',
    title: 'Pollo descongelando · 62%',
    subtitle: 'Listo aprox. 2:00 pm',
    progress: 62,
  },
]

export const mockHouseMembers: HouseMember[] = [
  {
    id: '1',
    name: 'Cass',
    initial: 'C',
    role: 'owner',
    isCurrentUser: true,
    task: 'Cocinar pollo · 8am',
    taskStatus: 'active',
    color: 'info',
  },
  {
    id: '2',
    name: 'Adrián',
    initial: 'A',
    role: 'member',
    isCurrentUser: false,
    task: 'Tatemar chiles · 8am',
    taskStatus: 'pending',
    color: 'warning',
  },
]

// Cada handler responde con el mock solo si su flag tiene useMock: true.
// Con useMock: false la petición sigue a la red (API real) — si el endpoint
// todavía no existe, la sección muestra su estado de error.
// `data` puede ser una función para los mocks que dependen de la hora de la petición.
type HomeFlagKey = 'welcomeMessage' | 'alerts' | 'mealSlots' | 'houseMembers'

function mockOrPassthrough<T extends JsonBodyType>(flagKey: HomeFlagKey, data: T | (() => T)) {
  return mockOrPassthroughWith(flagKey, () =>
    HttpResponse.json(typeof data === 'function' ? data() : data),
  )
}

// Igual que mockOrPassthrough, para los mocks que leen la petición (PATCH)
function mockOrPassthroughWith<P extends Record<string, string>>(
  flagKey: HomeFlagKey,
  resolver: HttpResponseResolver<P>,
): HttpResponseResolver<P> {
  return (info) => {
    const flag: TestFlag | boolean = useFeatureFlags().home[flagKey]
    if (!useMock(flag)) return passthrough()
    return resolver(info)
  }
}

// Plan del día elegido en el DevPanel o por URL (ver src/mocks/scenario.ts),
// resuelto con la hora de la app
const mockSlots = () => buildMockDay(activeMockPlan(), getNow()).response

// PATCH /api/home/slots/:id con { status: 'done' }: registra doneAt = getNow()
// en memoria; el siguiente GET devuelve la comida como hecha (mientras la hora
// simulada no vuelva a antes de ese doneAt).
const patchMockSlot = mockOrPassthroughWith<{ id: string }>(
  'mealSlots',
  async ({ request, params }) => {
    const body = (await request.json().catch(() => null)) as { status?: unknown } | null
    if (body?.status !== 'done') {
      return HttpResponse.json({ message: 'status debe ser "done"' }, { status: 400 })
    }
    const updated = markMockSlotDone(activeMockPlan(), params.id, getNow())
    if (!updated) return HttpResponse.json({ message: 'Comida no encontrada' }, { status: 404 })
    return HttpResponse.json(updated)
  },
)

// Con mealSlots los avisos salen de los guiones de las comidas del mismo plan;
// sin él, el mock de siempre (sección de avisos sin carrusel).
function mockAlerts(): AlertItem[] {
  if (!isEnabled(useFeatureFlags().home.mealSlots)) return mockHomeAlerts
  return buildMockDay(activeMockPlan(), getNow()).alerts
}

export const homeHandlers = [
  http.get(HOME_ENDPOINTS.greeting, mockOrPassthrough('welcomeMessage', mockHomeGreeting)),
  http.get(HOME_ENDPOINTS.alerts, mockOrPassthrough('alerts', mockAlerts)),
  http.get(HOME_ENDPOINTS.slots, mockOrPassthrough('mealSlots', mockSlots)),
  http.patch(HOME_ENDPOINTS.slot, patchMockSlot),
  http.get(HOME_ENDPOINTS.houseMembers, mockOrPassthrough('houseMembers', mockHouseMembers)),
]
