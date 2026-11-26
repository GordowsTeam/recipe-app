import './helpers/quasar'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createMemoryHistory, createRouter } from 'vue-router'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

// "Ya terminaste por hoy" solo sale cuando el carrusel no tiene ninguna comida.
// El aviso de error de "Ya lo comí" es independiente de esa tarjeta.
// Preset dia_normal con la hora simulada.

vi.mock('src/mocks/scenario', async () => {
  const { DAY_PRESETS } = await import('src/mocks/home-slots.mock')
  return { activeMockPlan: () => DAY_PRESETS.dia_normal.plan }
})

const { homeHandlers } = await import('src/mocks/handlers/home.handler')
const { resetMockSlotUpdates } = await import('src/mocks/home-slots.mock')
const { HOME_ENDPOINTS } = await import('src/services/home.service')
const { clearClockOverride, setClockOverride, toLocalMinuteIso } = await import('src/utils/clock')
const { default: HomeSlotsSection } = await import('src/components/home/HomeSlotsSection.vue')

const server = setupServer(...homeHandlers)

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  const realFetch = globalThis.fetch
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    realFetch(typeof input === 'string' ? new URL(input, window.location.href) : input, init),
  )
  Element.prototype.scrollTo = vi.fn()
  Element.prototype.scrollBy = vi.fn()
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

function at(hours: number, minutes: number): void {
  const day = new Date()
  day.setHours(hours, minutes, 0, 0)
  setClockOverride('frozen', toLocalMinuteIso(day))
}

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
  await vi.waitFor(() => expect(wrapper.find('[aria-busy="true"]').exists()).toBe(false))
  await flushPromises()
  return wrapper
}

const DONE_TEXT = 'Ya terminaste por hoy'

describe('"Ya terminaste por hoy"', () => {
  it.each([
    [7, 30],
    [8, 30],
    [13, 30],
  ])('con comidas pendientes (%i:%i) no aparece', async (hours, minutes) => {
    at(hours, minutes)
    const wrapper = await mountHome()
    expect(wrapper.find('.meal-carousel').exists()).toBe(true)
    expect(wrapper.text()).not.toContain(DONE_TEXT)
  })

  it.each([
    [21, 0],
    [23, 30],
  ])('sin comidas en el carrusel (%i:%i) sí aparece', async (hours, minutes) => {
    at(hours, minutes)
    const wrapper = await mountHome()
    expect(wrapper.find('.meal-carousel').exists()).toBe(false)
    expect(wrapper.text()).toContain(DONE_TEXT)
  })

  it('el error de "Ya lo comí" no la muestra ni la oculta', async () => {
    at(10, 45) // el Brunch está sin planear y se puede marcar
    server.use(
      http.patch(HOME_ENDPOINTS.slot, () =>
        HttpResponse.json({ message: 'falló' }, { status: 500 }),
      ),
    )
    const wrapper = await mountHome()
    const brunch = wrapper.findAll('.meal-hero').find((card) => card.text().includes('Brunch'))
    const button = brunch?.findAll('button').find((b) => b.text().includes('Ya lo comí'))
    expect(button).toBeDefined()
    await button?.trigger('click')
    await vi.waitFor(() => expect(wrapper.find('.home-slots__save-error').exists()).toBe(true))
    expect(wrapper.text()).not.toContain(DONE_TEXT)
  })
})

describe('bloque Avisos cuando falla GET /api/home/alerts', () => {
  it('muestra "No pudimos cargar los avisos" con Reintentar, además de las comidas sin registrar', async () => {
    at(13, 30) // el Brunch quedó sin registrar
    let fail = true
    server.use(
      http.get(HOME_ENDPOINTS.alerts, () =>
        fail ? HttpResponse.json({ message: 'falló' }, { status: 500 }) : undefined,
      ),
    )
    const wrapper = await mountHome()
    await vi.waitFor(() => expect(wrapper.text()).toContain('No pudimos cargar los avisos'))
    const block = wrapper.find('.home-alerts')
    expect(block.text()).toContain('Brunch sin registrar')

    fail = false
    const retry = block.findAll('button').find((b) => b.text().includes('Reintentar'))
    await retry?.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).not.toContain('No pudimos cargar los avisos'))
    expect(wrapper.find('.home-alerts').text()).toContain('Brunch sin registrar')
  })
})
