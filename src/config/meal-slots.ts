// Reglas del carrusel de comidas del Home (home.mealSlots) (ver src/utils/meal-slots.ts y src/utils/alerts.ts)

export const STALE_GRACE_MIN = 90 // minutos tras targetTime antes de "sin registrar"
export const CAROUSEL_MAX_SLIDES = 4
export const ALERTS_STRIP_MAX_ITEMS = 2

// Cuántas tarjetas del carrusel (en orden, desde la actual) alojan sus avisos.
// Si es menor que el largo del carrusel, los avisos de las demás tarjetas se
// muestran en el bloque Avisos. Un aviso vive en un solo lugar (src/utils/alerts.ts).
export const ALERTS_IN_CARD_MAX_SLOTS = 4

// Minutos antes de dueAt en que un aviso "warning" pasa a tratarse como "critical".
// Un aviso sin dueAt conserva su gravedad; un "info" nunca escala.
export const ALERT_ESCALATION_MIN = 120
