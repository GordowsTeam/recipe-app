import type { MealSlot } from 'src/types/meal-slot'

// Textos de fechas relativas para las tarjetas ("anoche", "el domingo").
// Funciones puras: now siempre entra por parámetro, nunca se lee el reloj.

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

const EVENING_HOUR = 19 // desde las 7 pm de ayer es "anoche"
const AFTERNOON_HOUR = 12

// Días de calendario local entre dos fechas (no múltiplos de 24 h: respeta el cambio de horario)
function calendarDaysBetween(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate())
  return Math.round((b - a) / 86_400_000)
}

// Cuándo pasó `date` visto desde `now`, con artículo si lo lleva:
// "esta mañana", "esta tarde", "hoy", "anoche", "ayer", "el domingo",
// "el jueves pasado", "el 3 de nov". Una fecha futura cuenta como "hoy".
export function relativeDay(date: Date, now: Date): string {
  const days = calendarDaysBetween(date, now)
  const hour = date.getHours()
  if (days <= 0) {
    if (hour < AFTERNOON_HOUR) return 'esta mañana'
    if (hour < EVENING_HOUR) return 'esta tarde'
    return 'hoy'
  }
  if (days === 1) return hour >= EVENING_HOUR ? 'anoche' : 'ayer'
  const weekday = WEEKDAYS[date.getDay()] ?? ''
  if (days < 7) return `el ${weekday}`
  if (days === 7) return `el ${weekday} pasado`
  return `el ${date.getDate()} de ${MONTHS[date.getMonth()] ?? ''}`
}

// Etiqueta de la preparación anticipada de una comida, o null si no hay:
// - partial: "Adelantada · Cass, anoche" (sin nombre si no se sabe quién)
// - full + fridge: "Preparada el domingo · en el refri"
// - full + frozen: "Congelada" (el descongelado lo cuentan los avisos)
export function preparedAheadLabel(slot: MealSlot, now: Date): string | null {
  const prepared = slot.preparedAhead
  if (!prepared) return null
  const when = relativeDay(new Date(prepared.preparedAt), now)
  if (prepared.kind === 'partial') {
    const by = slot.members.find((member) => member.userId === prepared.preparedBy)?.name
    return `Adelantada · ${by ? `${by}, ${when}` : when}`
  }
  if (prepared.storage === 'frozen') return 'Congelada'
  if (prepared.storage === 'fridge') return `Preparada ${when} · en el refri`
  return `Preparada ${when}`
}
