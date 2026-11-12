import type { MealSlot, SlotDisplayState } from 'src/types/meal-slot'
import { CAROUSEL_MAX_SLIDES, STALE_GRACE_MIN } from 'src/config/meal-slots'

// Reglas puras de los slots del Home: sin Vue, sin efectos, sin leer el reloj
// (now siempre entra por parámetro).

const GRACE_MS = STALE_GRACE_MIN * 60_000

// Estados con los que una comida todavía se puede atender hoy
const ACTIONABLE_STATES: ReadonlySet<SlotDisplayState> = new Set<SlotDisplayState>([
  'in_progress',
  'delayed_end',
  'delayed_start',
  'planned',
  'unplanned',
])

const COOKING_STATES: ReadonlySet<SlotDisplayState> = new Set<SlotDisplayState>([
  'in_progress',
  'delayed_end',
])

function toMs(iso: string): number {
  return new Date(iso).getTime()
}

// Precedencia: stale > delayed_* > estado guardado
export function deriveSlotDisplayState(slot: MealSlot, now: Date): SlotDisplayState {
  const t = now.getTime()
  switch (slot.status) {
    case 'unplanned':
      return t > toMs(slot.targetTime) + GRACE_MS ? 'stale' : 'unplanned'
    case 'planned':
      if (t > toMs(slot.targetTime) + GRACE_MS) return 'stale'
      if (slot.startBy !== undefined && t > toMs(slot.startBy)) return 'delayed_start'
      return 'planned'
    case 'in_progress':
      if (t > toMs(slot.estimatedEndAt ?? slot.targetTime) + GRACE_MS) return 'stale'
      if (slot.estimatedEndAt !== undefined && t > toMs(slot.estimatedEndAt)) return 'delayed_end'
      return 'in_progress'
    case 'done':
    case 'skipped':
      return slot.status
  }
}

export function isActionable(state: SlotDisplayState): boolean {
  return ACTIONABLE_STATES.has(state)
}

// sort es estable: a igual targetTime se respeta el orden original
function byTargetTime(a: MealSlot, b: MealSlot): number {
  return toMs(a.targetTime) - toMs(b.targetTime)
}

export function pickProtagonist(slots: MealSlot[], now: Date): MealSlot | null {
  const candidates = slots
    .filter((slot) => isActionable(deriveSlotDisplayState(slot, now)))
    .sort(byTargetTime)
  const cooking = candidates.find((slot) => COOKING_STATES.has(deriveSlotDisplayState(slot, now)))
  return cooking ?? candidates[0] ?? null
}

export interface GroupedSlots {
  protagonist: MealSlot | null
  upcoming: MealSlot[]
  past: MealSlot[]
}

export function groupSlots(slots: MealSlot[], now: Date): GroupedSlots {
  const protagonist = pickProtagonist(slots, now)
  const sorted = [...slots].sort(byTargetTime)
  return {
    protagonist,
    upcoming: sorted.filter(
      (slot) => slot !== protagonist && isActionable(deriveSlotDisplayState(slot, now)),
    ),
    past: sorted.filter((slot) => !isActionable(deriveSlotDisplayState(slot, now))),
  }
}

export function carouselSlots(slots: MealSlot[], now: Date): MealSlot[] {
  const { protagonist, upcoming } = groupSlots(slots, now)
  if (!protagonist) return []
  return [protagonist, ...upcoming].slice(0, CAROUSEL_MAX_SLIDES)
}
