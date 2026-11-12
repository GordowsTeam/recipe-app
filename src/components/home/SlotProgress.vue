<template>
  <div v-if="hasProgress || readyAt" class="slot-progress">
    <q-linear-progress
      v-if="hasProgress"
      :value="percent / 100"
      color="primary"
      rounded
      size="8px"
      class="slot-progress__bar"
      aria-label="Avance de la preparación"
    />
    <div class="slot-progress__labels">
      <span v-if="hasProgress" class="slot-progress__percent">{{ percent }}%</span>
      <span v-if="readyAt" class="slot-progress__ready">Listo ~{{ readyAt }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { formatTime } from 'src/utils/format'

// El avance lo calcula el backend (ponderado por duración de pasos); aquí solo
// se pinta. Si falta un dato, se omite su parte.
interface SlotProgressProps {
  progress?: number | undefined // 0-100
  estimatedEndAt?: string | undefined
}

const props = defineProps<SlotProgressProps>()

const hasProgress = computed(() => props.progress !== undefined)
const percent = computed(() => Math.round(Math.min(100, Math.max(0, props.progress ?? 0))))
const readyAt = computed(() =>
  props.estimatedEndAt !== undefined ? formatTime(props.estimatedEndAt) : null,
)
</script>

<style scoped>
@media (prefers-reduced-motion: reduce) {
  .slot-progress__bar :deep(.q-linear-progress__model) {
    transition: none;
  }
}

.slot-progress__labels {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;
  font-size: 13px;
  color: var(--text-secondary);
}

.slot-progress__percent {
  font-weight: 600;
  color: var(--text-primary);
}

.slot-progress__ready {
  margin-left: auto;
}
</style>
