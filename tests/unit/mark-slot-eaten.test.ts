import './helpers/quasar'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createMemoryHistory, createRouter } from 'vue-router'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import type { HomeSlotsResponse, MealSlot } from 'src/types/meal-slot'

// "Ya lo comí" de punta a punta: tarjeta → useMarkSlotEaten → PATCH → handler MSW
// (doneAt en memoria) → refetch. Preset dia_normal con la hora simulada a las
// 10:45 (la misma que guarda el DevPanel): el Brunch está sin planear.

vi.mock('src/mocks/scenario', async () => {
  const { DAY_PRESETS } = await import('src/mocks/home-slots.mock')
  return { activeMockPlan: () => DAY_PRESETS.dia_normal.plan }
})

const { homeHandlers } = await import('src/mocks/handlers/home.handler')
const { MOCK_SLOT_IDS, resetMockSlotUpdates } = await import('src/mocks/home-slots.mock')
const { HOME_ENDPOINTS } = await import('src/services/home.service')
const { HOME_SLOTS_KEY } = await import('src/composables/useHomeData')
const { clearClockOverride, setClockOverride, toLocalMinuteIso } = await import('src/utils/clock')
const { default: HomeSlotsSection } = await import('src/components/home/HomeSlotsSection.vue')

const server = setupServer(...homeHandlers)

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  // El servicio usa rutas relativas (/api/home/...): en Node se resuelven contra
  // jsdom. Se toma fetch después de listen() para pasar por el interceptor de MSW.
  const realFetch = globalThis.fetch
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    realFetch(typeof input === 'string' ? new URL(input, window.location.href) : input, init),
  )
  Element.prototype.scrollTo = vi.fn()
  Element.prototype.scrollBy = vi.fn()
})

beforeEach(() => {
  const today = new Date()
  today.setHours(10, 45, 0, 0)
  setClockOverride('frozen', toLocalMinuteIso(today))
})

afterEach(() => {
  server.resetHandlers()
  resetMockSlotUpdates()
  clearClockOverride()
})

afterAll(() => {
  server.close()
  vi.unstubAllGlobals()
})

async function mountHome() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/week', name: 'week', component: { template: '<div />' } },
      { path: '/meals/:slotId', name: 'meal-detail', component: { template: '<div />' } },
      { path: '/alerts', name: 'alerts-list', component: { template: '<div />' } },
    ],
  })
  const wrapper = mount(HomeSlotsSection, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
  })
  await vi.waitFor(() => expect(wrapper.find('.meal-carousel').exists()).toBe(true))
  const brunch = (): MealSlot | undefined =>
    queryClient
      .getQueryData<HomeSlotsResponse>(HOME_SLOTS_KEY)
      ?.slots.find((s) => s.id === MOCK_SLOT_IDS.brunch)
  return { wrapper, queryClient, router, brunch }
}

const brunchCard = (wrapper: Awaited<ReturnType<typeof mountHome>>['wrapper']) =>
  wrapper.findAll('.meal-hero').find((card) => card.text().includes('Brunch · 11:00 am'))

describe('"Ya lo comí" (useMarkSlotEaten + PATCH /api/home/slots/:id)', () => {
  it('a las 10:45 la tarjeta del Brunch dice "Tienes granola y yogurt" y "Ya lo comí"', async () => {
    const { wrapper } = await mountHome()
    const card = brunchCard(wrapper)
    expect(card?.text()).toContain('Tienes granola y yogurt')
    expect(card?.text()).toContain('Ya lo comí')
  })

  it('lleva el slot a done (optimista), y el refetch lo conserva', async () => {
    const { wrapper, queryClient, router, brunch } = await mountHome()
    const push = vi.spyOn(router, 'push')
    const patch = vi.fn()
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'PATCH') patch(new URL(request.url).pathname)
    })

    const cta = brunchCard(wrapper)
      ?.findAll('button')
      .find((b) => b.text() === 'Ya lo comí')
    await cta?.trigger('click')

    // Optimista: ya está en done y la tarjeta sale del carrusel, sin navegar
    await vi.waitFor(() => expect(brunch()?.status).toBe('done'))
    expect(brunch()).toMatchObject({
      recipe: { id: 'recipe-3', name: 'Yogurt con granola' },
      suggestion: null,
    })
    await flushPromises()
    expect(brunchCard(wrapper)).toBeUndefined()
    expect(push).not.toHaveBeenCalled()

    // El PATCH llegó al handler y el GET siguiente devuelve la comida como hecha
    await vi.waitFor(() => expect(patch).toHaveBeenCalledWith('/api/home/slots/slot-brunch'))
    await queryClient.refetchQueries({ queryKey: HOME_SLOTS_KEY })
    expect(brunch()?.status).toBe('done')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('si el PATCH falla, el cache vuelve al estado anterior y se muestra un error', async () => {
    server.use(
      http.patch(HOME_ENDPOINTS.slot, () =>
        HttpResponse.json({ message: 'falló' }, { status: 500 }),
      ),
    )
    const { wrapper, queryClient, brunch } = await mountHome()
    const before = structuredClone(queryClient.getQueryData<HomeSlotsResponse>(HOME_SLOTS_KEY))

    const cta = brunchCard(wrapper)
      ?.findAll('button')
      .find((b) => b.text() === 'Ya lo comí')
    await cta?.trigger('click')

    await vi.waitFor(() =>
      expect(wrapper.find('[role="alert"]').text()).toContain('No pudimos guardar que ya comiste'),
    )
    expect(queryClient.getQueryData(HOME_SLOTS_KEY)).toEqual(before)
    expect(brunch()?.status).toBe('unplanned')
    await flushPromises()
    expect(brunchCard(wrapper)?.text()).toContain('Ya lo comí')
  })
})
