import './helpers/quasar'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { SlotDisplayState, SlotMember } from 'src/types/meal-slot'
import { formatTime } from 'src/utils/format'
import SlotStatusChip from 'src/components/home/SlotStatusChip.vue'
import SlotAlertBadge from 'src/components/home/SlotAlertBadge.vue'
import SlotProgress from 'src/components/home/SlotProgress.vue'
import MemberAvatarStack from 'src/components/common/MemberAvatarStack.vue'

describe('formatTime', () => {
  it('formatea en 12 h como "2:00 pm"', () => {
    expect(formatTime(new Date(2026, 10, 9, 14, 0).toISOString())).toBe('2:00 pm')
    expect(formatTime(new Date(2026, 10, 9, 9, 5).toISOString())).toBe('9:05 am')
  })
})

describe('SlotStatusChip', () => {
  const cases: [SlotDisplayState, string][] = [
    ['unplanned', 'Sin planear'],
    ['planned', 'Planeada'],
    ['in_progress', 'En preparación'],
    ['delayed_start', 'Hay que empezar'],
    ['delayed_end', 'Va tarde'],
    ['stale', 'Sin registrar'],
    ['done', 'Lista'],
    ['skipped', 'Saltada'],
  ]
  it.each(cases)('%s siempre muestra texto: "%s"', (state, label) => {
    expect(mount(SlotStatusChip, { props: { state } }).text()).toBe(label)
  })
})

describe('SlotAlertBadge', () => {
  it('no se renderiza con count = 0', () => {
    const wrapper = mount(SlotAlertBadge, { props: { count: 0, maxSeverity: 'info' } })
    expect(wrapper.find('button').exists()).toBe(false)
  })
  it('muestra el número, su aria-label y emite open', async () => {
    const wrapper = mount(SlotAlertBadge, { props: { count: 2, maxSeverity: 'critical' } })
    const button = wrapper.get('button')
    expect(button.text()).toBe('2')
    expect(button.attributes('aria-label')).toBe('2 alertas, crítica')
    expect(button.classes()).toContain('slot-alert-badge--critical')
    await button.trigger('click')
    expect(wrapper.emitted('open')).toHaveLength(1)
  })
  it('usa singular con un solo aviso', () => {
    const wrapper = mount(SlotAlertBadge, { props: { count: 1, maxSeverity: 'warning' } })
    expect(wrapper.get('button').attributes('aria-label')).toBe('1 alerta, advertencia')
  })
})

describe('SlotProgress', () => {
  const end = new Date(2026, 10, 9, 13, 55).toISOString()
  it('pinta porcentaje y hora estimada', () => {
    const wrapper = mount(SlotProgress, { props: { progress: 45, estimatedEndAt: end } })
    // QLinearProgress usa la escala 0-1
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('0.45')
    expect(wrapper.text()).toContain('45%')
    expect(wrapper.text()).toContain('Listo ~1:55 pm')
  })
  it('sin estimatedEndAt omite la hora', () => {
    const wrapper = mount(SlotProgress, { props: { progress: 45 } })
    expect(wrapper.text()).not.toContain('Listo')
  })
  it('sin progress omite barra y porcentaje', () => {
    const wrapper = mount(SlotProgress, { props: { estimatedEndAt: end } })
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(false)
    expect(wrapper.text()).toBe('Listo ~1:55 pm')
  })
  it('sin ninguno de los dos no pinta nada', () => {
    expect(mount(SlotProgress).find('.slot-progress').exists()).toBe(false)
  })
})

describe('MemberAvatarStack', () => {
  const member = (userId: string, name: string, extra: Partial<SlotMember> = {}): SlotMember => ({
    userId,
    name,
    initial: name.charAt(0),
    isCurrentUser: false,
    assignedSteps: 1,
    ...extra,
  })
  const four = [
    member('u1', 'Sofía', { isCurrentUser: true, assignedSteps: 2 }),
    member('u2', 'Adrián'),
    member('u3', 'Alejandra Montserrat', { assignedSteps: 3 }),
    member('u4', 'Mateo'),
  ]

  it('con 4 miembros muestra 3 avatares y +1', () => {
    const wrapper = mount(MemberAvatarStack, { props: { members: four, showNames: false } })
    expect(wrapper.findAll('.avatar-stack__avatar')).toHaveLength(4)
    expect(wrapper.get('.avatar-stack__avatar--more').text()).toBe('+1')
  })
  it('con nombres también muestra 3 chips y +1', () => {
    const wrapper = mount(MemberAvatarStack, { props: { members: four, showNames: true } })
    const chips = wrapper.findAll('.avatar-stack__chip')
    expect(chips).toHaveLength(4)
    expect(chips[3]?.text()).toBe('+1')
  })
  it('sin nombres solo pinta iniciales y marca al usuario actual', () => {
    const wrapper = mount(MemberAvatarStack, { props: { members: four, showNames: false } })
    expect(wrapper.find('.avatar-stack__name').exists()).toBe(false)
    expect(wrapper.findAll('.avatar-stack__item--me')).toHaveLength(1)
    expect(wrapper.get('ul').attributes('aria-label')).toContain('Sofía (tú) · 2 pasos')
  })
  it('con nombres pinta "{nombre} · {n} pasos" y "Tú"', () => {
    const wrapper = mount(MemberAvatarStack, { props: { members: four, showNames: true } })
    const text = wrapper.text()
    expect(text).toContain('Sofía')
    expect(text).toContain('Tú')
    expect(text).toContain('· 2 pasos')
    expect(text).toContain('· 1 paso')
  })
  it('sin miembros no se renderiza', () => {
    const wrapper = mount(MemberAvatarStack, { props: { members: [], showNames: true } })
    expect(wrapper.find('ul').exists()).toBe(false)
  })
})
