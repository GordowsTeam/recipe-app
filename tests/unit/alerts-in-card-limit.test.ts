import './helpers/quasar'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { AlertItem, StripItem } from 'src/types/home.types'
import type { HomeSlotsResponse } from 'src/types/meal-slot'
import type * as MealSlotsConfig from 'src/config/meal-slots'
import {
  buildMockAlerts,
  buildMockSlots,
  MOCK_SLOT_IDS,
  mockScenarioNow,
} from 'src/mocks/home-slots.mock'

// Con ALERTS_IN_CARD_MAX_SLOTS = 2 solo las dos primeras tarjetas alojan avisos:
// los de la tercera (la cena) pasan al bloque Avisos.
vi.mock('src/config/meal-slots', async (importOriginal) => ({
  ...(await importOriginal<typeof MealSlotsConfig>()),
  ALERTS_IN_CARD_MAX_SLOTS: 2,
}))

const NOW = mockScenarioNow('mixed', new Date('2026-11-09T12:00:00'))
const response: HomeSlotsResponse = buildMockSlots('mixed', NOW)
const dinnerAlert: AlertItem = {
  id: 'alert-dinner-beans',
  type: 'warning',
  title: 'Pon a remojar los frijoles para la cena',
  subtitle: '',
  slotId: MOCK_SLOT_IDS.dinner,
  severity: 'warning',
}
const alerts = [...buildMockAlerts('mixed', response.slots, NOW), dinnerAlert]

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
    expect(cards).toHaveLength(3) // comida, lonche, cena
    expect(cards[2]?.text()).toContain('Cena')
    expect(cards[2]?.find('.slot-alert-badge').exists()).toBe(false)
    expect(cards[2]?.classes()).not.toContain('meal-hero--warning')

    const items = wrapper.getComponent(HomeAlertsCompact).props('items') as StripItem[]
    expect(items.map((i) => i.id)).toContain('alert-dinner-beans')
    // Las dos primeras tarjetas conservan sus avisos
    expect(items.map((i) => i.id)).not.toContain('alert-lunch-cream-expires')
    expect(cards[0]?.find('.slot-alert-badge').exists()).toBe(true)
  })
})
