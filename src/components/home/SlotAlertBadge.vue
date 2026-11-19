<template>
  <q-btn
    v-if="count > 0"
    flat
    dense
    no-caps
    padding="0"
    class="slot-alert-badge"
    :class="`slot-alert-badge--${maxSeverity}`"
    :aria-label="ariaLabel"
    @click.stop="$emit('open')"
  >
    <span class="slot-alert-badge__pill">
      <i class="ti slot-alert-badge__icon" :class="SEVERITY_ICON[maxSeverity]" aria-hidden="true" />
      {{ count }}
    </span>
  </q-btn>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AlertSeverity } from 'src/types/meal-slot'

// Número de avisos de una comida. El botón mide 44 px aunque la píldora sea
// más chica (área táctil). @click.stop: no dispara el click de la tarjeta.
interface SlotAlertBadgeProps {
  count: number
  maxSeverity: AlertSeverity
}

const props = defineProps<SlotAlertBadgeProps>()
defineEmits<{ open: [] }>()

// El color nunca va solo: cada gravedad tiene su ícono
const SEVERITY_ICON: Record<AlertSeverity, string> = {
  info: 'ti-info-circle',
  warning: 'ti-alert-triangle',
  critical: 'ti-alert-octagon',
}

const SEVERITY_LABEL: Record<AlertSeverity, string> = {
  info: 'informativa',
  warning: 'advertencia',
  critical: 'crítica',
}

const ariaLabel = computed(
  () =>
    `${props.count} ${props.count === 1 ? 'alerta' : 'alertas'}, ${SEVERITY_LABEL[props.maxSeverity]}`,
)
</script>

<style scoped>
.slot-alert-badge {
  min-width: 44px;
  min-height: 44px;
  margin: -8px -8px -8px 0; /* el área táctil no empuja el layout de la fila */
}

.slot-alert-badge__pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border: 1px solid;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
}

.slot-alert-badge__icon {
  font-size: 14px;
}

/* info: color normal de la app, sin color de alerta */
.slot-alert-badge--info .slot-alert-badge__pill {
  color: var(--text-neutral);
  background: var(--bg-neutral);
  border-color: var(--border-neutral);
}

.slot-alert-badge--warning .slot-alert-badge__pill {
  color: var(--numa-alert-warning-text);
  background: var(--numa-alert-warning-bg);
  border-color: var(--numa-alert-warning);
}

.slot-alert-badge--warning .slot-alert-badge__icon {
  color: var(--numa-alert-warning);
}

.slot-alert-badge--critical .slot-alert-badge__pill {
  color: var(--numa-alert-critical-text);
  background: var(--numa-alert-critical-bg);
  border-color: var(--numa-alert-critical);
}
</style>
