import './helpers/quasar'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { MealSlot } from 'src/types/meal-slot'
import { preparedAheadLabel, relativeDay } from 'src/utils/relative-day'
import { carouselSlots } from 'src/utils/meal-slots'
import { buildMockDay, DAY_PRESETS, MOCK_SLOT_IDS } from 'src/mocks/home-slots.mock'
import MemberAvatarStack from 'src/components/common/MemberAvatarStack.vue'

// Jueves 26 de noviembre de 2026, 13:00 (hora local)
const NOW = new Date(2026, 10, 26, 13, 0)
const at = (day: number, hours: number, minutes = 0): Date =>
  new Date(2026, 10, day, hours, minutes)

describe('relativeDay', () => {
  it.each([
    [at(26, 9), 'esta mañana'],
    [at(26, 15), 'esta tarde'],
    [at(26, 20), 'hoy'],
    [at(25, 21), 'anoche'],
    [at(25, 19), 'anoche'],
    [at(25, 18, 59), 'ayer'],
    [at(25, 8), 'ayer'],
    [at(24, 12), 'el martes'],
    [at(22, 18), 'el domingo'],
    [at(20, 10), 'el viernes'],
    [at(19, 10), 'el jueves pasado'],
    [at(3, 10), 'el 3 de nov'],
    [new Date(2026, 9, 30, 10), 'el 30 de oct'],
  ])('%s → %s', (date, expected) => {
    expect(relativeDay(date, NOW)).toBe(expected)
  })

  it('cruza el cambio de mes y de año por días de calendario', () => {
    expect(relativeDay(new Date(2026, 11, 31, 22), new Date(2027, 0, 1, 8))).toBe('anoche')
  })

  it('una fecha futura cuenta como hoy', () => {
    expect(relativeDay(at(27, 9), NOW)).toBe('esta mañana')
  })
})

function slotWith(preparedAhead: MealSlot['preparedAhead']): MealSlot {
  return {
    id: 's',
    kind: 'base',
    label: 'Comida',
    targetTime: '2026-11-26T14:00:00-06:00',
    status: 'planned',
    members: [
      {
        userId: 'u1',
        name: 'Cass',
        initial: 'C',
        isCurrentUser: true,
        assignedSteps: 4,
      },
    ],
    ...(preparedAhead && { preparedAhead }),
  }
}

describe('preparedAheadLabel', () => {
  it('sin preparación no hay etiqueta', () => {
    expect(preparedAheadLabel(slotWith(undefined), NOW)).toBeNull()
  })

  it('partial: quién y cuándo', () => {
    const slot = slotWith({
      kind: 'partial',
      preparedAt: at(25, 21).toISOString(),
      preparedBy: 'u1',
    })
    expect(preparedAheadLabel(slot, NOW)).toBe('Adelantada · Cass, anoche')
  })

  it('partial sin saber quién: solo cuándo', () => {
    const slot = slotWith({ kind: 'partial', preparedAt: at(25, 21).toISOString() })
    expect(preparedAheadLabel(slot, NOW)).toBe('Adelantada · anoche')
  })

  it('full en el refri: el día y dónde', () => {
    const slot = slotWith({
      kind: 'full',
      storage: 'fridge',
      preparedAt: at(22, 18).toISOString(),
    })
    expect(preparedAheadLabel(slot, NOW)).toBe('Preparada el domingo · en el refri')
  })

  it('full congelada: solo "Congelada" (el descongelado va en los avisos)', () => {
    const slot = slotWith({
      kind: 'full',
      storage: 'frozen',
      preparedAt: at(15, 18).toISOString(),
    })
    expect(preparedAheadLabel(slot, NOW)).toBe('Congelada')
  })

  it('con los mocks de dia_prep a las 13:00', () => {
    const { response } = buildMockDay(DAY_PRESETS.dia_prep.plan, NOW)
    const byId = (id: string) => response.slots.find((slot) => slot.id === id)!
    expect(preparedAheadLabel(byId(MOCK_SLOT_IDS.lunch), NOW)).toBe('Adelantada · Cass, anoche')
    expect(preparedAheadLabel(byId(MOCK_SLOT_IDS.dinner), NOW)).toBe('Congelada')
    const breakfast = buildMockDay(DAY_PRESETS.dia_prep.plan, at(26, 7, 30)).response.slots.find(
      (slot) => slot.id === MOCK_SLOT_IDS.breakfast,
    )!
    expect(preparedAheadLabel(breakfast, at(26, 7, 30))).toBe('Preparada el domingo · en el refri')
  })
})

describe('pasos de cada persona', () => {
  const member = {
    userId: 'u1',
    name: 'Cass',
    initial: 'C',
    isCurrentUser: true,
    assignedSteps: 4,
  }

  it('con doneSteps: "2/4 pasos"', () => {
    const wrapper = mount(MemberAvatarStack, {
      props: { members: [{ ...member, doneSteps: 2 }], showNames: true },
    })
    expect(wrapper.text()).toContain('Cass')
    expect(wrapper.text()).toContain('· 2/4 pasos')
    expect(wrapper.find('ul').attributes('aria-label')).toBe('Participan: Cass (tú) · 2/4 pasos')
  })

  it('sin doneSteps: "4 pasos"', () => {
    const wrapper = mount(MemberAvatarStack, { props: { members: [member], showNames: true } })
    expect(wrapper.text()).toContain('· 4 pasos')
  })
})

describe('comida omitida', () => {
  it('sale del carrusel como una hecha y su aviso de "comió fuera" sigue', () => {
    const now = at(26, 20, 15) // antes de su hora: sin omitir estaría en el carrusel
    const { response, alerts } = buildMockDay(DAY_PRESETS.dia_desordenado.plan, now)
    const dinner = response.slots.find((slot) => slot.id === MOCK_SLOT_IDS.dinner)!
    expect(dinner.status).toBe('skipped')
    expect(carouselSlots(response.slots, now).map((slot) => slot.id)).not.toContain(dinner.id)
    expect(
      alerts.some((alert) => alert.slotId === dinner.id && /comió fuera/.test(alert.title)),
    ).toBe(true)
  })
})
