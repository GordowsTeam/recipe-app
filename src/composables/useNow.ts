import { onBeforeUnmount, ref, type Ref } from 'vue'
import { getNow, onClockChange } from 'src/utils/clock'

const DEFAULT_INTERVAL_MS = 60_000

// Hora actual reactiva: se actualiza cada `intervalMs` y deja de hacerlo al
// desmontar el componente. Las reglas puras (src/utils/meal-slots.ts) la
// reciben por parámetro, así la comida actual cambia sola sin recargar.
// La hora sale de getNow() (src/utils/clock.ts): en test respeta la hora
// simulada del DevPanel y se actualiza al instante cuando esta cambia.
export function useNow(intervalMs: number = DEFAULT_INTERVAL_MS): Ref<Date> {
  const now = ref(getNow())
  const refresh = (): void => {
    now.value = getNow()
  }
  const timer = setInterval(refresh, intervalMs)
  const stopListening = onClockChange(refresh)
  onBeforeUnmount(() => {
    clearInterval(timer)
    stopListening()
  })
  return now
}
