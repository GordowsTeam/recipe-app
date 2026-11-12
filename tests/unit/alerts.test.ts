import { describe, expect, it } from 'vitest'
import type { AlertItem } from 'src/types/home.types'
import type { MealSlot } from 'src/types/meal-slot'
import {
  buildStripItems,
  partitionAlerts,
  severityOf,
  summarizeAlertsForSlot,
} from 'src/utils/alerts'
import { carouselSlots } from 'src/utils/meal-slots'
import { buildMockAlerts, buildMockSlots, MOCK_SLOT_IDS } from 'src/mocks/home-slots.mock'

function alert(id: string, extra: Partial<AlertItem> = {}): AlertItem {
  return { id, type: 'info', title: `Aviso ${id}`, subtitle: '', ...extra }
}

function staleSlot(id: string, label: string): MealSlot {
  return {
    id,
    kind: 'base',
    label,
    targetTime: '2026-11-09T08:00:00-05:00',
    status: 'unplanned',
    members: [],
  }
}

describe('severityOf', () => {
  it('usa severity si viene', () => {
    expect(severityOf(alert('a', { type: 'info', severity: 'critical' }))).toBe('critical')
  })
  it('sin severity la deriva de type', () => {
    expect(severityOf(alert('a', { type: 'warning' }))).toBe('warning')
    expect(severityOf(alert('b', { type: 'info' }))).toBe('info')
  })
})

describe('summarizeAlertsForSlot', () => {
  it('sin avisos del slot devuelve null', () => {
    expect(summarizeAlertsForSlot([alert('a', { slotId: 'otro' })], 'slot-1')).toBeNull()
    expect(summarizeAlertsForSlot([], 'slot-1')).toBeNull()
  })
  it('cuenta solo los del slot y el principal es el de mayor gravedad', () => {
    const alerts = [
      alert('info', { slotId: 'slot-1' }),
      alert('crit', { slotId: 'slot-1', severity: 'critical' }),
      alert('warn', { slotId: 'slot-1', type: 'warning' }),
      alert('ajeno', { slotId: 'slot-2', severity: 'critical' }),
    ]
    const summary = summarizeAlertsForSlot(alerts, 'slot-1')
    expect(summary?.count).toBe(3)
    expect(summary?.maxSeverity).toBe('critical')
    expect(summary?.top.id).toBe('crit')
  })
  it('a igual gravedad gana el de menor dueAt; sin dueAt al final', () => {
    const alerts = [
      alert('sin-hora', { slotId: 's', severity: 'warning' }),
      alert('tarde', { slotId: 's', severity: 'warning', dueAt: '2026-11-09T15:00:00-05:00' }),
      alert('pronto', { slotId: 's', severity: 'warning', dueAt: '2026-11-09T13:30:00-05:00' }),
    ]
    expect(summarizeAlertsForSlot(alerts, 's')?.top.id).toBe('pronto')
  })
  it('a igual gravedad y dueAt respeta el orden original', () => {
    const alerts = [
      alert('primero', { slotId: 's', severity: 'warning' }),
      alert('segundo', { slotId: 's', severity: 'warning' }),
    ]
    expect(summarizeAlertsForSlot(alerts, 's')?.top.id).toBe('primero')
  })
})

describe('partitionAlerts', () => {
  it('agrupa por slot visible y manda el resto a general', () => {
    const alerts = [
      alert('general'),
      alert('null', { slotId: null }),
      alert('visible', { slotId: 'slot-1' }),
      alert('fuera', { slotId: 'slot-pasado' }),
    ]
    const { bySlot, general } = partitionAlerts(alerts, ['slot-1', 'slot-2'])
    expect(bySlot['slot-1']?.map((a) => a.id)).toEqual(['visible'])
    expect(bySlot['slot-2']).toBeUndefined()
    expect(general.map((a) => a.id)).toEqual(['general', 'null', 'fuera'])
  })
  it('ningún aviso queda a la vez en una tarjeta y en general', () => {
    const now = new Date('2026-11-09T13:00:00-05:00')
    const { slots } = buildMockSlots('critical_alert', now)
    const alerts = buildMockAlerts('critical_alert', slots, now)
    const { bySlot, general } = partitionAlerts(
      alerts,
      carouselSlots(slots, now).map((s) => s.id),
    )
    const inCards = Object.values(bySlot).flat()
    expect(inCards.length + general.length).toBe(alerts.length)
    expect(inCards.filter((a) => general.includes(a))).toEqual([])
    expect(bySlot[MOCK_SLOT_IDS.lunch]?.some((a) => a.severity === 'critical')).toBe(true)
  })
})

describe('buildStripItems', () => {
  it('ordena por gravedad, luego dueAt (sin dueAt al final), luego alert antes que stale', () => {
    const general = [
      alert('info'),
      alert('warn-sin-hora', { type: 'warning' }),
      alert('warn-tarde', { type: 'warning', dueAt: '2026-11-09T18:00:00-05:00' }),
      alert('crit', { severity: 'critical' }),
      alert('warn-pronto', { type: 'warning', dueAt: '2026-11-09T14:00:00-05:00' }),
    ]
    const items = buildStripItems(general, [staleSlot('slot-b', 'Desayuno')])
    expect(items.map((i) => i.id)).toEqual([
      'crit',
      'warn-pronto',
      'warn-tarde',
      'warn-sin-hora',
      'stale-slot-b',
      'info',
    ])
  })
  it('cada slot stale genera una línea sintética "{label} sin registrar"', () => {
    const [item] = buildStripItems([], [staleSlot('slot-x', 'Lonche de media tarde')])
    expect(item).toEqual({
      id: 'stale-slot-x',
      kind: 'stale',
      text: 'Lonche de media tarde sin registrar',
      severity: 'warning',
      slotId: 'slot-x',
    })
  })
  it('conserva slotId y dueAt del aviso y usa su title como texto', () => {
    const [item] = buildStripItems(
      [alert('a', { title: 'La jícama lleva 14 días', slotId: 'slot-1', dueAt: 'x' })],
      [],
    )
    expect(item).toEqual({
      id: 'a',
      kind: 'alert',
      text: 'La jícama lleva 14 días',
      severity: 'info',
      slotId: 'slot-1',
      dueAt: 'x',
    })
  })
  it('no duplica avisos ni slots stale repetidos', () => {
    const repeated = alert('a')
    const stale = staleSlot('slot-x', 'Cena')
    const items = buildStripItems([repeated, repeated], [stale, stale])
    expect(items.map((i) => i.id)).toEqual(['stale-slot-x', 'a'])
  })
})
