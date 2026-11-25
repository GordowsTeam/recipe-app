import './helpers/quasar'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { StripItem } from 'src/types/home.types'
import type * as MealSlotsConfig from 'src/config/meal-slots'
import { buildMockDay, MOCK_SLOT_IDS } from 'src/mocks/home-slots.mock'

// Con ALERTS_IN_CARD_MAX_SLOTS = 2 solo las dos primeras tarjetas alojan avisos:
// los de la tercera (la cena) pasan al bloque Avisos.
vi.mock('src/config/meal-slots', async (importOriginal) => ({
  ...(await importOriginal<typeof MealSlotsConfig>()),
  ALERTS_IN_CARD_MAX_SLOTS: 2,
}))

// 11:00 am: el desayuno ya pasó; Brunch, Comida (falta crema, visible desde
// las 11:00) y Cena (sacar el caldo del congelador) en el carrusel
const NOW = new Date(2026, 10, 9, 11, 0)
const { response, alerts } = buildMockDay(
  {
    [MOCK_SLOT_IDS.breakfast]: 'ready_solo',
    [MOCK_SLOT_IDS.lunch]: 'missing_ingredient',
    [MOCK_SLOT_IDS.dinner]: 'prepared_frozen',
  },
  NOW,
)
const dinnerAlertId = `${MOCK_SLOT_IDS.dinner}:thaw`
const lunchAlertId = `${MOCK_SLOT_IDS.lunch}:missing`

vi.mock('src/composables/useHomeData', () => ({
  useHomeSlots: () => ({
    data: ref(response),
    isLoading: ref(false),
    isError: ref(false),
    refetch: vi.fn(),
  }),
  useHomeAlerts: () => ({
    data: ref(alerts),
    isLoading: ref(false),
    isError: ref(false),
    refetch: vi.fn(),
  }),
  useMarkSlotEaten: () => ({ mutate: vi.fn(), isError: ref(false) }),
}))
vi.mock('src/composables/useNow', () => ({ useNow: () => ref(NOW) }))

beforeAll(() => {
  Element.prototype.scrollTo = vi.fn()
  Element.prototype.scrollBy = vi.fn()
})

const { default: HomeSlotsSection } = await import('src/components/home/HomeSlotsSection.vue')
const { default: HomeAlertsCompact } = await import('src/components/home/HomeAlertsCompact.vue')

describe('ALERTS_IN_CARD_MAX_SLOTS = 2', () => {
  it('los avisos del tercer slot pasan al bloque Avisos', () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/week', name: 'week', component: { template: '<div />' } },
        { path: '/meals/:slotId', name: 'meal-detail', component: { template: '<div />' } },
        { path: '/alerts', name: 'alerts-list', component: { template: '<div />' } },
      ],
    })
    const wrapper = mount(HomeSlotsSection, { global: { plugins: [router] } })

    const cards = wrapper.findAll('.meal-hero')
    expect(cards).toHaveLength(3) // brunch, comida, cena
    expect(cards[2]?.text()).toContain('Cena')
    expect(cards[2]?.find('.slot-alert-badge').exists()).toBe(false)
    expect(cards[2]?.classes()).not.toContain('meal-hero--warning')

    const items = wrapper.getComponent(HomeAlertsCompact).props('items') as StripItem[]
    expect(items.map((i) => i.id)).toContain(dinnerAlertId)
    // Las dos primeras tarjetas conservan sus avisos
    expect(items.map((i) => i.id)).not.toContain(lunchAlertId)
    expect(cards[1]?.find('.slot-alert-badge').exists()).toBe(true)
  })
})
