import './helpers/quasar'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { AlertItem, SlotAlertSummary, StripItem } from 'src/types/home.types'
import type { HomeSlotsResponse, MealSlot } from 'src/types/meal-slot'
import {
  atClock,
  buildMockDay,
  DAY_PRESET_IDS,
  DAY_PRESETS,
  MOCK_SLOT_IDS,
  type DayPlan,
  type DayPresetId,
} from 'src/mocks/home-slots.mock'
import MealSlotHero from 'src/components/home/MealSlotHero.vue'
import MealSlotCarousel from 'src/components/home/MealSlotCarousel.vue'
import HomeAlertsCompact from 'src/components/home/HomeAlertsCompact.vue'

const NOW = new Date('2026-11-09T13:00:00-05:00')
const at = (min: number): string => new Date(NOW.getTime() + min * 60_000).toISOString()

const scrollToMock = vi.fn()

beforeAll(() => {
  // jsdom no implementa scroll en elementos
  Element.prototype.scrollTo = scrollToMock
  Element.prototype.scrollBy = vi.fn()
})

function baseSlot(extra: Partial<MealSlot> = {}): MealSlot {
  return {
    id: 'slot-lunch',
    kind: 'base',
    baseType: 'lunch',
    label: 'Comida',
    targetTime: at(60),
    status: 'planned',
    members: [],
    ...extra,
  }
}

function summary(severity: SlotAlertSummary['maxSeverity'], title = 'Aviso'): SlotAlertSummary {
  return {
    count: 2,
    maxSeverity: severity,
    top: { id: 'a', type: 'warning', title, subtitle: '', severity },
  }
}

describe('MealSlotHero', () => {
  const hero = (
    slot: MealSlot,
    displayState: string,
    alertSummary: SlotAlertSummary | null = null,
  ) =>
    mount(MealSlotHero, {
      props: {
        mealSlot: slot,
        displayState: displayState as never,
        alertSummary,
        now: NOW,
      },
    })

  it('sin planear con sugerencia: fuente, nombre, tiempo, CTA y "Ver otras opciones"', () => {
    const wrapper = hero(
      baseSlot({
        status: 'unplanned',
        suggestion: {
          recipeId: 'r',
          name: 'Sopa de fideo',
          estimatedTime: 25,
          source: 'favorite',
          readyToCook: true,
        },
      }),
      'unplanned',
    )
    const text = wrapper.text()
    expect(text).toContain('Tu favorita')
    expect(text).toContain('Sopa de fideo')
    expect(text).toContain('25 min')
    expect(text).toContain('Usar esta sugerencia')
    expect(text).toContain('Ver otras opciones')
  })

  it('sin planear y sin sugerencia: "Elegir comida"', () => {
    const wrapper = hero(baseSlot({ status: 'unplanned', suggestion: null }), 'unplanned')
    expect(wrapper.text()).toContain('Elegir comida')
    expect(wrapper.text()).not.toContain('Ver otras opciones')
  })

  it('planeada: hora para empezar, hora de listo y "Empezar preparación"', () => {
    const slot = baseSlot({ startBy: at(10), estimatedEndAt: at(55) })
    const text = hero(slot, 'planned').text()
    expect(text).toMatch(/Empieza antes de \d{1,2}:\d{2} [ap]m/)
    expect(text).toMatch(/Listo ~\d{1,2}:\d{2} [ap]m/)
    expect(text).toContain('Empezar preparación')
  })

  it('hay que empezar: aviso en warning', () => {
    const wrapper = hero(baseSlot({ startBy: at(-10) }), 'delayed_start')
    expect(wrapper.get('.meal-hero__meta--warning').text()).toMatch(/Debías empezar a las/)
    expect(wrapper.text()).toContain('Hay que empezar')
  })

  it('va tarde: progreso, minutos de retraso y "Continuar"', () => {
    const slot = baseSlot({ status: 'in_progress', progress: 80, estimatedEndAt: at(-15) })
    const text = hero(slot, 'delayed_end').text()
    expect(text).toContain('80%')
    expect(text).toContain('Va 15 min tarde')
    expect(text).toContain('Continuar')
  })

  it('el título combina label y hora, y nunca hardcodea nombres', () => {
    const slot = baseSlot({ kind: 'custom', label: 'Lonche de media tarde' })
    delete slot.baseType
    expect(hero(slot, 'planned').get('.meal-hero__title').text()).toMatch(
      /^Lonche de media tarde · \d{1,2}:\d{2} [ap]m$/,
    )
  })

  it('aviso critical: borde rojo, ícono y caja de una línea con role="status"', () => {
    const wrapper = hero(baseSlot(), 'planned', summary('critical', 'Falta comprar crema'))
    const box = wrapper.get('.meal-hero__critical')
    expect(box.text()).toContain('Falta comprar crema')
    expect(box.attributes('role')).toBe('status')
    expect(box.find('.ti-alert-octagon').exists()).toBe(true)
    expect(wrapper.classes()).toContain('meal-hero--critical')
    expect(wrapper.find('.slot-alert-badge .ti-alert-octagon').exists()).toBe(true)
  })

  it('aviso warning: borde ámbar y badge con ícono, sin caja de texto', () => {
    const wrapper = hero(baseSlot(), 'planned', summary('warning'))
    expect(wrapper.classes()).toContain('meal-hero--warning')
    expect(wrapper.find('.slot-alert-badge--warning .ti-alert-triangle').exists()).toBe(true)
    expect(wrapper.find('.meal-hero__critical').exists()).toBe(false)
  })

  it('aviso info: color normal (sin borde de alerta), el badge sigue', () => {
    const wrapper = hero(baseSlot(), 'planned', summary('info'))
    expect(wrapper.classes()).not.toContain('meal-hero--info')
    expect(wrapper.classes()).not.toContain('meal-hero--warning')
    expect(wrapper.classes()).not.toContain('meal-hero--critical')
    expect(wrapper.find('.slot-alert-badge--info').exists()).toBe(true)
  })

  it('el badge dice el número y la gravedad en texto', () => {
    const wrapper = hero(baseSlot(), 'planned', summary('critical'))
    expect(wrapper.get('.slot-alert-badge').attributes('aria-label')).toBe('2 alertas, crítica')
  })

  it('sin interactive la tarjeta no tiene botón para abrir la comida', () => {
    expect(hero(baseSlot(), 'planned').find('.meal-hero__title--link').exists()).toBe(false)
  })

  it('con interactive el título abre la comida', async () => {
    const wrapper = mount(MealSlotHero, {
      props: {
        mealSlot: baseSlot(),
        displayState: 'planned',
        alertSummary: null,
        now: NOW,
        interactive: true,
      },
    })
    await wrapper.get('.meal-hero__title--link').trigger('click')
    expect(wrapper.emitted('open')).toHaveLength(1)
  })

  it('el CTA emite su acción', async () => {
    const wrapper = hero(baseSlot({ status: 'in_progress' }), 'in_progress')
    await wrapper.get('.meal-hero__cta').trigger('click')
    expect(wrapper.emitted('action')?.[0]).toEqual(['continue'])
  })
})

describe('MealSlotCarousel', () => {
  const slides = [
    baseSlot({ id: 'a', label: 'Comida' }),
    baseSlot({ id: 'b', label: 'Lonche de media tarde' }),
    baseSlot({ id: 'c', label: 'Cena' }),
  ]

  it('con una sola tarjeta no hay puntos ni flechas', () => {
    const wrapper = mount(MealSlotCarousel, {
      props: { slides: slides.slice(0, 1), summaries: {}, now: NOW },
    })
    expect(wrapper.classes()).toContain('meal-carousel--single')
    expect(wrapper.find('.meal-carousel__controls').exists()).toBe(false)
  })

  it('un punto por tarjeta con aria-label, y el de una comida con avisos toma su color', () => {
    const wrapper = mount(MealSlotCarousel, {
      props: { slides, summaries: { b: summary('warning'), c: summary('critical') }, now: NOW },
    })
    const dots = wrapper.findAll('.meal-carousel__dot')
    expect(dots.map((d) => d.attributes('aria-label'))).toEqual([
      'Ir a Comida',
      'Ir a Lonche de media tarde, con avisos de atención',
      'Ir a Cena, con avisos urgentes',
    ])
    expect(dots[0]?.classes()).toContain('meal-carousel__dot--active')
    expect(dots[1]?.classes()).toContain('meal-carousel__dot--warning')
    expect(dots[2]?.classes()).toContain('meal-carousel__dot--critical')
  })

  it('el punto activo conserva el color de su gravedad', () => {
    const wrapper = mount(MealSlotCarousel, {
      props: { slides, summaries: { a: summary('critical') }, now: NOW },
    })
    const first = wrapper.findAll('.meal-carousel__dot')[0]
    expect(first?.classes()).toContain('meal-carousel__dot--active')
    expect(first?.classes()).toContain('meal-carousel__dot--critical')
  })

  it('la tarjeta asomada (no activa) también muestra su borde de gravedad', () => {
    const wrapper = mount(MealSlotCarousel, {
      props: { slides, summaries: { b: summary('critical') }, now: NOW },
    })
    const heroes = wrapper.findAll('.meal-hero')
    expect(heroes[1]?.classes()).toContain('meal-hero--critical')
    expect(wrapper.findAll('.meal-hero__cta')[1]?.attributes('tabindex')).toBe('-1')
  })

  it('es una región accesible y responde a las flechas del teclado', async () => {
    const wrapper = mount(MealSlotCarousel, { props: { slides, summaries: {}, now: NOW } })
    expect(wrapper.attributes('aria-roledescription')).toBe('carousel')
    expect(wrapper.attributes('aria-label')).toBe('Comidas de hoy')
    const track = wrapper.get('.meal-carousel__track')
    await track.trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.findAll('.meal-carousel__dot')[1]?.classes()).toContain(
      'meal-carousel__dot--active',
    )
    expect(scrollToMock).toHaveBeenCalled()
  })

  it('solo el CTA de la tarjeta activa queda en el orden de tabulación', () => {
    const wrapper = mount(MealSlotCarousel, { props: { slides, summaries: {}, now: NOW } })
    const tabindexes = wrapper.findAll('.meal-hero__cta').map((b) => b.attributes('tabindex'))
    expect(tabindexes).toEqual(['0', '-1', '-1'])
  })
})

describe('HomeAlertsCompact', () => {
  const item = (id: string, extra: Partial<StripItem> = {}): StripItem => ({
    id,
    kind: 'alert',
    text: `Aviso ${id}`,
    severity: 'warning',
    ...extra,
  })

  it('sin items no se renderiza', () => {
    expect(
      mount(HomeAlertsCompact, { props: { items: [] } })
        .find('section')
        .exists(),
    ).toBe(false)
  })

  it('muestra máximo 2 líneas y "Ver todos (n)"', async () => {
    const wrapper = mount(HomeAlertsCompact, {
      props: { items: [item('1'), item('2'), item('3')] },
    })
    const rows = wrapper.findAll('.home-alerts__item')
    expect(rows).toHaveLength(3)
    expect(rows[2]?.text()).toContain('Ver todos (3)')
    await rows[2]?.trigger('click')
    expect(wrapper.emitted('see-all')).toHaveLength(1)
  })

  it('con 2 o menos no muestra "Ver todos"', () => {
    const wrapper = mount(HomeAlertsCompact, { props: { items: [item('1'), item('2')] } })
    expect(wrapper.text()).not.toContain('Ver todos')
  })

  it('tocar una línea emite el item', async () => {
    const first = item('1', { kind: 'stale', slotId: 's' })
    const wrapper = mount(HomeAlertsCompact, { props: { items: [first] } })
    await wrapper.get('.home-alerts__item').trigger('click')
    expect(wrapper.emitted('select')?.[0]).toEqual([first])
  })
})

// --- HomeSlotsSection: con las queries simuladas ---------------------------

const markEatenState = { mutate: vi.fn(), isError: ref(false) }
const slotsState = {
  data: ref<HomeSlotsResponse | undefined>(undefined),
  isLoading: ref(false),
  isError: ref(false),
  refetch: vi.fn(),
}
const alertsState = {
  data: ref<AlertItem[] | undefined>(undefined),
  isLoading: ref(false),
  isError: ref(false),
  refetch: vi.fn(),
}

vi.mock('src/composables/useHomeData', () => ({
  useHomeSlots: () => slotsState,
  useHomeAlerts: () => alertsState,
  useMarkSlotEaten: () => markEatenState,
}))
const nowState = ref(NOW)
vi.mock('src/composables/useNow', () => ({ useNow: () => nowState }))

const { default: HomeSlotsSection } = await import('src/components/home/HomeSlotsSection.vue')

function mountSection() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/week', name: 'week', component: { template: '<div />' } },
      { path: '/meals/:slotId', name: 'meal-detail', component: { template: '<div />' } },
      { path: '/alerts', name: 'alerts-list', component: { template: '<div />' } },
    ],
  })
  return { router, wrapper: mount(HomeSlotsSection, { global: { plugins: [router] } }) }
}

// Un plan de guiones resuelto a una hora del día de NOW
function loadPlan(plan: DayPlan, hhmm: string): void {
  const now = atClock(NOW, hhmm)
  nowState.value = now
  const { response, alerts } = buildMockDay(plan, now)
  slotsState.data.value = response
  alertsState.data.value = alerts
}
const loadPreset = (preset: DayPresetId, hhmm?: string): void =>
  loadPlan(DAY_PRESETS[preset].plan, hhmm ?? DAY_PRESETS[preset].clock)

const stripIds = (wrapper: ReturnType<typeof mountSection>['wrapper']): string[] => {
  const strip = wrapper.findComponent(HomeAlertsCompact)
  return strip.exists() ? (strip.props('items') as StripItem[]).map((i) => i.id) : []
}

describe('HomeSlotsSection', () => {
  beforeEach(() => {
    slotsState.isLoading.value = false
    slotsState.isError.value = false
    alertsState.isError.value = false
  })

  it('un aviso critical de la comida actual vive en su tarjeta y no en Avisos', () => {
    loadPreset('dia_rescate') // 12:30
    const { wrapper } = mountSection()
    expect(wrapper.get('.meal-hero__critical').text()).toContain(
      'Falta comprar crema antes de las 1:20 pm',
    )
    expect(stripIds(wrapper)).not.toContain(`${MOCK_SLOT_IDS.lunch}:missing`)
  })

  it('ningún aviso aparece a la vez en una tarjeta y en Avisos', () => {
    loadPreset('dia_normal', '13:30')
    const { wrapper } = mountSection()
    expect(wrapper.get('.meal-hero--critical').text()).toContain('Comida')
    expect(stripIds(wrapper).some((id) => id.startsWith(`${MOCK_SLOT_IDS.lunch}:`))).toBe(false)
  })

  it('un slot stale aparece como "{label} sin registrar" en Avisos y no en el carrusel', () => {
    loadPreset('dia_desordenado') // 13:30: desayuno y brunch sin registrar
    const { wrapper } = mountSection()
    const titles = wrapper.findAll('.meal-hero__title').map((t) => t.text())
    expect(titles.some((t) => t.startsWith('Desayuno') || t.startsWith('Brunch'))).toBe(false)
    expect(stripIds(wrapper)).toEqual([
      `stale-${MOCK_SLOT_IDS.breakfast}`,
      `stale-${MOCK_SLOT_IDS.brunch}`,
    ])
    expect(wrapper.get('.home-alerts').text()).toContain('Brunch sin registrar')
  })

  it('un warning a menos de 2 h de su hora límite se ve rojo con su caja', () => {
    loadPreset('dia_prep', '11:00') // sacar el caldo antes de las 12:30 pm
    const { wrapper } = mountSection()
    const card = wrapper.findAll('.meal-hero--critical').find((c) => c.text().includes('Cena'))
    expect(card?.get('[role="status"]').text()).toContain('Saca el caldo de res del congelador')
  })

  it('solo info → color normal; warning lejano → ámbar; stale en Avisos', () => {
    loadPlan(
      {
        [MOCK_SLOT_IDS.brunch]: 'in_progress_shared',
        [MOCK_SLOT_IDS.dinner]: 'prepared_frozen',
      },
      '10:20',
    )
    const { wrapper } = mountSection()
    const heroes = wrapper.findAll('.meal-hero')
    expect(heroes[0]?.text()).toContain('Brunch')
    expect(heroes[0]?.classes()).not.toContain('meal-hero--warning')
    expect(heroes[0]?.classes()).not.toContain('meal-hero--critical')
    expect(heroes[2]?.text()).toContain('Cena')
    expect(heroes[2]?.classes()).toContain('meal-hero--warning')
    expect(stripIds(wrapper)).toEqual([`stale-${MOCK_SLOT_IDS.breakfast}`])
  })

  it.each(DAY_PRESET_IDS)(
    '%s: cada aviso aparece una sola vez (conteos de tarjetas + Avisos)',
    (preset) => {
      loadPreset(preset)
      const { wrapper } = mountSection()
      const inCards = wrapper
        .findAll('.slot-alert-badge__pill')
        .reduce((sum, pill) => sum + Number(pill.text().replace(/\D/g, '')), 0)
      const strip = wrapper.findComponent(HomeAlertsCompact)
      const stripAlerts = strip.exists()
        ? (strip.props('items') as StripItem[]).filter((i) => i.kind === 'alert').length
        : 0
      expect(inCards + stripAlerts).toBe(alertsState.data.value?.length)
    },
  )

  it('con avisos en error las comidas siguen sin avisos', () => {
    loadPreset('dia_rescate')
    alertsState.isError.value = true
    const { wrapper } = mountSection()
    expect(wrapper.find('.meal-carousel').exists()).toBe(true)
    expect(wrapper.find('.slot-alert-badge').exists()).toBe(false)
    expect(stripIds(wrapper).filter((id) => !id.startsWith('stale-'))).toEqual([])
  })

  it('sin comida accionable muestra "Ya terminaste por hoy"', () => {
    loadPreset('dia_normal', '23:30')
    const { wrapper } = mountSection()
    expect(wrapper.find('.meal-carousel').exists()).toBe(false)
    expect(wrapper.text()).toContain('Ya terminaste por hoy')
    expect(wrapper.text()).toContain('Planear mañana')
  })

  it('sin slots muestra el vacío', () => {
    slotsState.data.value = { date: '2026-11-09', slots: [] }
    alertsState.data.value = []
    expect(mountSection().wrapper.text()).toContain('Aún no tienes comidas configuradas')
  })

  it('cargando muestra skeleton y oculta Avisos', () => {
    loadPreset('dia_desordenado')
    slotsState.isLoading.value = true
    const { wrapper } = mountSection()
    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(true)
    expect(wrapper.find('.home-alerts').exists()).toBe(false)
  })

  it('error muestra SectionError con reintento', async () => {
    slotsState.isError.value = true
    const { wrapper } = mountSection()
    expect(wrapper.text()).toContain('No pudimos cargar las comidas de hoy')
    await wrapper.get('button').trigger('click')
    expect(slotsState.refetch).toHaveBeenCalled()
  })

  it('el badge navega a meal-detail con ?focus=alerts', async () => {
    loadPreset('dia_rescate')
    const { wrapper, router } = mountSection()
    await wrapper.get('.slot-alert-badge').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe(`/meals/${MOCK_SLOT_IDS.lunch}?focus=alerts`)
  })

  it('el CTA emite su acción y navega al placeholder', async () => {
    loadPreset('dia_normal') // 7:30: desayuno en preparación
    const { wrapper, router } = mountSection()
    await wrapper.get('.meal-hero__cta').trigger('click')
    await flushPromises()
    expect(wrapper.emitted('action')?.[0]?.[1]).toBe('continue')
    expect(router.currentRoute.value.name).toBe('meal-detail')
  })
})
