import { http, HttpResponse, passthrough, type JsonBodyType } from 'msw'
import type { TestFlag } from 'src/types/feature-flags'
import type { AlertItem, HomeGreeting, HouseMember } from 'src/types/home.types'
import { isEnabled, useFeatureFlags, useMock } from 'src/composables/useFeatureFlags'
import { HOME_ENDPOINTS } from 'src/services/home.service'
import { buildMockAlerts, buildMockSlots } from 'src/mocks/home-slots.mock'
import { activeMockScenario } from 'src/mocks/scenario'
import { getNow } from 'src/utils/clock'

// Fuente de verdad de los datos simulados del home, uno por endpoint.
// MainLayout.vue reutiliza `mockHomeGreeting.user` como placeholder del usuario
// hasta que exista sesión/casa real (ver docs/Numa_Features_Context.md).
export const mockHomeGreeting: HomeGreeting = {
  user: { name: 'Cass', initial: 'S', plan: 'free' },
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
    initial: 'S',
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
  return () => {
    const flag: TestFlag | boolean = useFeatureFlags().home[flagKey]
    if (!useMock(flag)) return passthrough()
    return HttpResponse.json(typeof data === 'function' ? data() : data)
  }
}

// Escenario por URL (?scenario=...), si no el de siempre (ver src/mocks/scenario.ts)
const mockScenario = activeMockScenario

// Con mealSlots los avisos se ligan a los slots del mismo escenario; sin él,
// el mock de siempre (sección de avisos sin carrusel).
function mockAlerts(): AlertItem[] {
  if (!isEnabled(useFeatureFlags().home.mealSlots)) return mockHomeAlerts
  const scenario = mockScenario()
  const now = getNow()
  return buildMockAlerts(scenario, buildMockSlots(scenario, now).slots, now)
}

export const homeHandlers = [
  http.get(HOME_ENDPOINTS.greeting, mockOrPassthrough('welcomeMessage', mockHomeGreeting)),
  http.get(HOME_ENDPOINTS.alerts, mockOrPassthrough('alerts', mockAlerts)),
  http.get(
    HOME_ENDPOINTS.slots,
    mockOrPassthrough('mealSlots', () => buildMockSlots(mockScenario(), getNow())),
  ),
  http.get(HOME_ENDPOINTS.houseMembers, mockOrPassthrough('houseMembers', mockHouseMembers)),
]
