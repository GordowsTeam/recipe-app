const timeFormatter = new Intl.DateTimeFormat('es-MX', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

// "2:00 pm" — Intl de es-MX devuelve "2:00 p.m." (a veces con espacios duros)
export function formatTime(iso: string): string {
  return timeFormatter
    .format(new Date(iso))
    .replace(
      /\s*([ap])\.?\s*m\.?$/i,
      (_match: string, period: string) => ` ${period.toLowerCase()}m`,
    )
}

// ["granola", "yogurt", "fresas"] → "granola, yogurt y fresas"
export function formatList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`
}
