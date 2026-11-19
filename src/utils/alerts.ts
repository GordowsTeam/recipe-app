import type { AlertItem, SlotAlertSummary, StripItem } from 'src/types/home.types'
import type { AlertSeverity, MealSlot } from 'src/types/meal-slot'
import { ALERT_ESCALATION_MIN, ALERTS_IN_CARD_MAX_SLOTS } from 'src/config/meal-slots'

// Reglas puras de los avisos del Home con el carrusel de comidas. Un aviso vive en un solo
// lugar: en la tarjeta de su comida si está en el carrusel, si no en el bloque Avisos.
// Sin Vue y sin leer el reloj: now siempre entra por parámetro.

const SEVERITY_RANK: Record<AlertSeverity, number> = { info: 0, warning: 1, critical: 2 }

const ESCALATION_MS = ALERT_ESCALATION_MIN * 60_000

// Gravedad declarada (o derivada de type) y escalada por tiempo: un warning
// con dueAt a menos de ALERT_ESCALATION_MIN (o ya vencido) se trata como critical.
export function severityOf(alert: AlertItem, now: Date): AlertSeverity {
  const declared = alert.severity ?? (alert.type === 'warning' ? 'warning' : 'info')
  if (declared !== 'warning' || alert.dueAt === undefined) return declared
  const remaining = new Date(alert.dueAt).getTime() - now.getTime()
  return remaining < ESCALATION_MS ? 'critical' : 'warning'
}

// Tarjetas del carrusel que alojan avisos: las primeras ALERTS_IN_CARD_MAX_SLOTS.
// Es la entrada de partitionAlerts; los componentes no repiten esta regla.
export function cardAlertSlotIds(
  slides: readonly MealSlot[],
  max: number = ALERTS_IN_CARD_MAX_SLOTS,
): string[] {
  return slides.slice(0, Math.max(0, max)).map((slot) => slot.id)
}

// Sin dueAt va al final
function compareDueAt(a: string | undefined, b: string | undefined): number {
  if (a === undefined) return b === undefined ? 0 : 1
  if (b === undefined) return -1
  return new Date(a).getTime() - new Date(b).getTime()
}

function compareUrgency(
  a: { severity: AlertSeverity; dueAt?: string | undefined },
  b: { severity: AlertSeverity; dueAt?: string | undefined },
): number {
  return SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || compareDueAt(a.dueAt, b.dueAt)
}

// top = mayor gravedad; empate: menor dueAt; empate: orden original (sort estable).
// maxSeverity sale de la gravedad, nunca de la cantidad.
export function summarizeAlertsForSlot(
  alerts: AlertItem[],
  slotId: string,
  now: Date,
): SlotAlertSummary | null {
  const [top, ...rest] = alerts
    .filter((alert) => alert.slotId === slotId)
    .map((alert) => ({ alert, severity: severityOf(alert, now), dueAt: alert.dueAt }))
    .sort(compareUrgency)
  if (!top) return null
  return { count: rest.length + 1, maxSeverity: top.severity, top: top.alert }
}

export interface PartitionedAlerts {
  bySlot: Record<string, AlertItem[]>
  general: AlertItem[]
}

export function partitionAlerts(
  alerts: AlertItem[],
  visibleSlotIds: readonly string[],
): PartitionedAlerts {
  const visible = new Set(visibleSlotIds)
  const bySlot: Record<string, AlertItem[]> = {}
  const general: AlertItem[] = []
  for (const alert of alerts) {
    if (alert.slotId != null && visible.has(alert.slotId)) {
      ;(bySlot[alert.slotId] ??= []).push(alert)
    } else {
      general.push(alert)
    }
  }
  return { bySlot, general }
}

const KIND_RANK: Record<StripItem['kind'], number> = { alert: 0, stale: 1 }

// Orden: gravedad desc, dueAt asc (sin dueAt al final), alert antes que stale
export function buildStripItems(
  general: AlertItem[],
  staleSlots: MealSlot[],
  now: Date,
): StripItem[] {
  const items = new Map<string, StripItem>()
  for (const alert of general) {
    if (items.has(alert.id)) continue
    items.set(alert.id, {
      id: alert.id,
      kind: 'alert',
      text: alert.title,
      severity: severityOf(alert, now),
      ...(alert.slotId != null && { slotId: alert.slotId }),
      ...(alert.dueAt !== undefined && { dueAt: alert.dueAt }),
    })
  }
  for (const slot of staleSlots) {
    const id = `stale-${slot.id}`
    if (items.has(id)) continue
    items.set(id, {
      id,
      kind: 'stale',
      text: `${slot.label} sin registrar`,
      severity: 'warning',
      slotId: slot.id,
    })
  }
  return [...items.values()].sort(
    (a, b) => compareUrgency(a, b) || KIND_RANK[a.kind] - KIND_RANK[b.kind],
  )
}
