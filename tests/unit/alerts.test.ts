import { describe, expect, it } from 'vitest'
import type { AlertItem } from 'src/types/home.types'
import type { MealSlot } from 'src/types/meal-slot'
import { ALERT_ESCALATION_MIN, ALERTS_IN_CARD_MAX_SLOTS } from 'src/config/meal-slots'
import {
  buildStripItems,
  cardAlertSlotIds,
  partitionAlerts,
  severityOf,
  summarizeAlertsForSlot,
} from 'src/utils/alerts'
import { carouselSlots, deriveSlotDisplayState } from 'src/utils/meal-slots'
import {
  buildMockAlerts,
  buildMockSlots,
  HOME_MOCK_SCENARIOS,
  MOCK_SLOT_IDS,
  mockScenarioNow,
} from 'src/mocks/home-slots.mock'

const NOW = new Date('2026-11-09T13:00:00-05:00')
const inMin = (min: number): string => new Date(NOW.getTime() + min * 60_000).toISOString()

function alert(id: string, extra: Partial<AlertItem> = {}): AlertItem {
  return { id, type: 'info', title: `Aviso ${id}`, subtitle: '', ...extra }
}

function slot(id: string, extra: Partial<MealSlot> = {}): MealSlot {
  return {
    id,
    kind: 'base',
    label: id,
    targetTime: inMin(60),
    status: 'planned',
    members: [],
    ...extra,
  }
}

function staleSlot(id: string, label: string): MealSlot {
  return slot(id, { label, targetTime: '2026-11-09T08:00:00-05:00', status: 'unplanned' })
}

describe('constantes', () => {
  it('ALERTS_IN_CARD_MAX_SLOTS = 4 y ALERT_ESCALATION_MIN = 120', () => {
    expect(ALERTS_IN_CARD_MAX_SLOTS).toBe(4)
    expect(ALERT_ESCALATION_MIN).toBe(120)
  })
})

describe('severityOf', () => {
  it('usa severity si viene', () => {
    expect(severityOf(alert('a', { type: 'info', severity: 'critical' }), NOW)).toBe('critical')
  })
  it('sin severity la deriva de type', () => {
    expect(severityOf(alert('a', { type: 'warning' }), NOW)).toBe('warning')
    expect(severityOf(alert('b', { type: 'info' }), NOW)).toBe('info')
  })
  it('un warning con dueAt a 119 min es critical; a 121 min sigue siendo warning', () => {
    expect(severityOf(alert('a', { severity: 'warning', dueAt: inMin(119) }), NOW)).toBe('critical')
    expect(severityOf(alert('b', { severity: 'warning', dueAt: inMin(121) }), NOW)).toBe('warning')
  })
  it('justo en el límite (120 min) todavía no escala', () => {
    expect(severityOf(alert('a', { severity: 'warning', dueAt: inMin(120) }), NOW)).toBe('warning')
  })
  it('un warning vencido es critical', () => {
    expect(severityOf(alert('a', { type: 'warning', dueAt: inMin(-5) }), NOW)).toBe('critical')
  })
  it('un warning sin dueAt conserva su gravedad', () => {
    expect(severityOf(alert('a', { severity: 'warning' }), NOW)).toBe('warning')
  })
  it('un info nunca escala', () => {
    expect(severityOf(alert('a', { severity: 'info', dueAt: inMin(1) }), NOW)).toBe('info')
    expect(severityOf(alert('b', { type: 'info', dueAt: inMin(-30) }), NOW)).toBe('info')
  })
})

describe('summarizeAlertsForSlot', () => {
  it('sin avisos del slot devuelve null', () => {
    expect(summarizeAlertsForSlot([alert('a', { slotId: 'otro' })], 'slot-1', NOW)).toBeNull()
    expect(summarizeAlertsForSlot([], 'slot-1', NOW)).toBeNull()
  })
  it('cuenta solo los del slot y el principal es el de mayor gravedad', () => {
    const alerts = [
      alert('info', { slotId: 'slot-1' }),
      alert('crit', { slotId: 'slot-1', severity: 'critical' }),
      alert('warn', { slotId: 'slot-1', type: 'warning' }),
      alert('ajeno', { slotId: 'slot-2', severity: 'critical' }),
    ]
    const summary = summarizeAlertsForSlot(alerts, 'slot-1', NOW)
    expect(summary?.count).toBe(3)
    expect(summary?.maxSeverity).toBe('critical')
    expect(summary?.top.id).toBe('crit')
  })
  it('cinco avisos info dan color normal (info), no por cantidad', () => {
    const alerts = ['a', 'b', 'c', 'd', 'e'].map((id) => alert(id, { slotId: 's' }))
    const summary = summarizeAlertsForSlot(alerts, 's', NOW)
    expect(summary?.count).toBe(5)
    expect(summary?.maxSeverity).toBe('info')
  })
  it('un solo critical da rojo (critical)', () => {
    const summary = summarizeAlertsForSlot(
      [alert('c', { slotId: 's', severity: 'critical' })],
      's',
      NOW,
    )
    expect(summary?.count).toBe(1)
    expect(summary?.maxSeverity).toBe('critical')
  })
  it('usa la gravedad escalada por tiempo', () => {
    const alerts = [
      alert('info', { slotId: 's' }),
      alert('pronto', { slotId: 's', severity: 'warning', dueAt: inMin(30) }),
    ]
    const summary = summarizeAlertsForSlot(alerts, 's', NOW)
    expect(summary?.maxSeverity).toBe('critical')
    expect(summary?.top.id).toBe('pronto')
    // Mismo aviso, tres horas antes: sigue siendo warning
    expect(
      summarizeAlertsForSlot(alerts, 's', new Date(NOW.getTime() - 3 * 3_600_000))?.maxSeverity,
    ).toBe('warning')
  })
  it('a igual gravedad gana el de menor dueAt; sin dueAt al final', () => {
    const alerts = [
      alert('sin-hora', { slotId: 's', severity: 'warning' }),
      alert('tarde', { slotId: 's', severity: 'warning', dueAt: inMin(300) }),
      alert('pronto', { slotId: 's', severity: 'warning', dueAt: inMin(150) }),
    ]
    expect(summarizeAlertsForSlot(alerts, 's', NOW)?.top.id).toBe('pronto')
  })
  it('a igual gravedad y dueAt respeta el orden original', () => {
    const alerts = [
      alert('primero', { slotId: 's', severity: 'warning' }),
      alert('segundo', { slotId: 's', severity: 'warning' }),
    ]
    expect(summarizeAlertsForSlot(alerts, 's', NOW)?.top.id).toBe('primero')
  })
})

describe('partitionAlerts + cardAlertSlotIds', () => {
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
  it('por defecto aloja avisos en las primeras ALERTS_IN_CARD_MAX_SLOTS tarjetas', () => {
    const slides = ['a', 'b', 'c', 'd', 'e'].map((id) => slot(id))
    expect(cardAlertSlotIds(slides)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('con un máximo de 2, los avisos del tercer slot pasan a general', () => {
    const slides = [slot('a'), slot('b'), slot('c')]
    const alerts = [alert('en-a', { slotId: 'a' }), alert('en-c', { slotId: 'c' })]
    const { bySlot, general } = partitionAlerts(alerts, cardAlertSlotIds(slides, 2))
    expect(bySlot['a']?.map((x) => x.id)).toEqual(['en-a'])
    expect(bySlot['c']).toBeUndefined()
    expect(general.map((x) => x.id)).toEqual(['en-c'])
  })
})

// Invariante: cada aviso del escenario aparece exactamente una vez entre las
// tarjetas y el bloque Avisos (las líneas stale son sintéticas y no cuentan).
describe.each(HOME_MOCK_SCENARIOS)('escenario %s', (scenario) => {
  const now = mockScenarioNow(scenario, NOW)
  const { slots } = buildMockSlots(scenario, now)
  const alerts = buildMockAlerts(scenario, slots, now)

  it('cada aviso aparece exactamente una vez entre tarjetas y Avisos', () => {
    const slides = carouselSlots(slots, now)
    const { bySlot, general } = partitionAlerts(alerts, cardAlertSlotIds(slides))
    const stale = slots.filter((s) => deriveSlotDisplayState(s, now) === 'stale')
    const strip = buildStripItems(general, stale, now)

    const inCards = slides.flatMap((s) => (bySlot[s.id] ?? []).map((a) => a.id))
    const inStrip = strip.filter((item) => item.kind === 'alert').map((item) => item.id)
    expect([...inCards, ...inStrip].sort()).toEqual(alerts.map((a) => a.id).sort())
    // Los conteos de las tarjetas suman lo que hay en tarjetas
    const counted = slides.reduce(
      (sum, s) => sum + (summarizeAlertsForSlot(bySlot[s.id] ?? [], s.id, now)?.count ?? 0),
      0,
    )
    expect(counted).toBe(inCards.length)
  })

  it('los avisos de comida llevan un slotId real del escenario', () => {
    const ids = new Set(slots.map((s) => s.id))
    for (const a of alerts) {
      if (a.slotId != null) expect(ids.has(a.slotId)).toBe(true)
    }
  })
})

describe('mocks de gravedad', () => {
  function summaryOf(scenario: (typeof HOME_MOCK_SCENARIOS)[number], slotId: string) {
    const now = mockScenarioNow(scenario, NOW)
    const { slots } = buildMockSlots(scenario, now)
    const alerts = buildMockAlerts(scenario, slots, now)
    const { bySlot } = partitionAlerts(alerts, cardAlertSlotIds(carouselSlots(slots, now)))
    return summarizeAlertsForSlot(bySlot[slotId] ?? [], slotId, now)
  }

  it('critical_alert: la comida queda en rojo', () => {
    expect(summaryOf('critical_alert', MOCK_SLOT_IDS.lunch)?.maxSeverity).toBe('critical')
  })
  it('next_meal_alert: el lonche queda en ámbar', () => {
    expect(summaryOf('next_meal_alert', MOCK_SLOT_IDS.snack)?.maxSeverity).toBe('warning')
  })
  it('warning_escalates: el warning del lonche a menos de 2 h se ve rojo', () => {
    expect(summaryOf('warning_escalates', MOCK_SLOT_IDS.snack)?.maxSeverity).toBe('critical')
  })
  it('mixed: comida en ámbar (info + warning) y lonche en color normal (solo info)', () => {
    const lunch = summaryOf('mixed', MOCK_SLOT_IDS.lunch)
    expect(lunch).toMatchObject({ count: 2, maxSeverity: 'warning' })
    expect(summaryOf('mixed', MOCK_SLOT_IDS.snack)?.maxSeverity).toBe('info')
  })
  it('"Pollo descongelando" está ligado al lonche (la tinga de pollo)', () => {
    const now = mockScenarioNow('mixed', NOW)
    const { slots } = buildMockSlots('mixed', now)
    const thaw = buildMockAlerts('mixed', slots, now).find((a) => a.title.startsWith('Pollo'))
    expect(thaw?.slotId).toBe(MOCK_SLOT_IDS.snack)
  })
  it('in_progress (por defecto): comida en rojo, lonche y cena en ámbar', () => {
    expect(summaryOf('in_progress', MOCK_SLOT_IDS.lunch)?.maxSeverity).toBe('critical')
    expect(summaryOf('in_progress', MOCK_SLOT_IDS.snack)?.maxSeverity).toBe('warning')
    expect(summaryOf('in_progress', MOCK_SLOT_IDS.dinner)?.maxSeverity).toBe('warning')
  })
})

describe('buildStripItems', () => {
  it('ordena por gravedad, luego dueAt (sin dueAt al final), luego alert antes que stale', () => {
    const general = [
      alert('info'),
      alert('warn-sin-hora', { type: 'warning' }),
      alert('warn-tarde', { type: 'warning', dueAt: inMin(300) }),
      alert('crit', { severity: 'critical' }),
      alert('warn-pronto', { type: 'warning', dueAt: inMin(150) }),
    ]
    const items = buildStripItems(general, [staleSlot('slot-b', 'Desayuno')], NOW)
    expect(items.map((i) => i.id)).toEqual([
      'crit',
      'warn-pronto',
      'warn-tarde',
      'warn-sin-hora',
      'stale-slot-b',
      'info',
    ])
  })
  it('un warning que escala se ordena como critical', () => {
    const general = [
      alert('crit-sin-hora', { severity: 'critical' }),
      alert('warn-escala', { severity: 'warning', dueAt: inMin(60) }),
      alert('warn', { severity: 'warning' }),
    ]
    const items = buildStripItems(general, [], NOW)
    expect(items.map((i) => [i.id, i.severity])).toEqual([
      ['warn-escala', 'critical'],
      ['crit-sin-hora', 'critical'],
      ['warn', 'warning'],
    ])
  })
  it('cada slot stale genera una línea sintética "{label} sin registrar"', () => {
    const [item] = buildStripItems([], [staleSlot('slot-x', 'Lonche de media tarde')], NOW)
    expect(item).toEqual({
      id: 'stale-slot-x',
      kind: 'stale',
      text: 'Lonche de media tarde sin registrar',
      severity: 'warning',
      slotId: 'slot-x',
    })
  })
  it('conserva slotId y dueAt del aviso y usa su title como texto', () => {
    const due = inMin(600)
    const [item] = buildStripItems(
      [alert('a', { title: 'La jícama lleva 14 días', slotId: 'slot-1', dueAt: due })],
      [],
      NOW,
    )
    expect(item).toEqual({
      id: 'a',
      kind: 'alert',
      text: 'La jícama lleva 14 días',
      severity: 'info',
      slotId: 'slot-1',
      dueAt: due,
    })
  })
  it('no duplica avisos ni slots stale repetidos', () => {
    const repeated = alert('a')
    const stale = staleSlot('slot-x', 'Cena')
    const items = buildStripItems([repeated, repeated], [stale, stale], NOW)
    expect(items.map((i) => i.id)).toEqual(['stale-slot-x', 'a'])
  })
})
