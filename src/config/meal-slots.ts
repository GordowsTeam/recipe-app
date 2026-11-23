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

// Una receta con este número de pasos o menos (p. ej. "Yogurt con granola", un
// paso) no se "prepara": su acción principal es "Ya lo comí", que la deja hecha
// sin pasar por "en preparación".
export const QUICK_RECIPE_MAX_STEPS = 1
