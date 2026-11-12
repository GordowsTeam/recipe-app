import { onBeforeUnmount, ref, type Ref } from 'vue'

const DEFAULT_INTERVAL_MS = 60_000

// Hora actual reactiva: se actualiza cada `intervalMs` y deja de hacerlo al
// desmontar el componente. Las reglas puras (src/utils/meal-slots.ts) la
// reciben por parámetro, así la comida actual cambia sola sin recargar.
export function useNow(intervalMs: number = DEFAULT_INTERVAL_MS): Ref<Date> {
  const now = ref(new Date())
  const timer = setInterval(() => {
    now.value = new Date()
  }, intervalMs)
  onBeforeUnmount(() => clearInterval(timer))
  return now
}
