<template>
  <q-chip dense :ripple="false" class="slot-status" :class="`slot-status--${meta.tone}`">
    <i class="ti slot-status__icon" :class="meta.icon" aria-hidden="true" />
    {{ meta.label }}
  </q-chip>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { SlotDisplayState } from 'src/types/meal-slot'

// El estado siempre se lee como texto; el color y el ícono solo refuerzan.
type ChipTone = 'dashed' | 'neutral' | 'accent' | 'warning' | 'success' | 'muted'

interface SlotStatusChipProps {
  state: SlotDisplayState
}

const props = defineProps<SlotStatusChipProps>()

const STATE_META: Record<SlotDisplayState, { label: string; tone: ChipTone; icon: string }> = {
  unplanned: { label: 'Sin planear', tone: 'dashed', icon: 'ti-circle-dashed' },
  planned: { label: 'Planeada', tone: 'neutral', icon: 'ti-clock' },
  in_progress: { label: 'En preparación', tone: 'accent', icon: 'ti-flame' },
  delayed_start: { label: 'Hay que empezar', tone: 'warning', icon: 'ti-alarm' },
  delayed_end: { label: 'Va tarde', tone: 'warning', icon: 'ti-hourglass-high' },
  stale: { label: 'Sin registrar', tone: 'warning', icon: 'ti-help-circle' },
  done: { label: 'Lista', tone: 'success', icon: 'ti-check' },
  skipped: { label: 'Saltada', tone: 'muted', icon: 'ti-player-skip-forward' },
}

const meta = computed(() => STATE_META[props.state])
</script>

<style scoped>
.slot-status {
  margin: 0;
  border: 1px solid transparent;
  font-weight: 500;
}

.slot-status__icon {
  margin-right: 4px;
  font-size: 14px;
}

.slot-status--dashed {
  color: var(--text-neutral);
  background: transparent;
  border: 1px dashed var(--border-neutral);
}

.slot-status--neutral {
  color: var(--text-neutral);
  background: var(--bg-neutral);
}

.slot-status--accent {
  color: var(--text-accent);
  background: var(--bg-accent);
}

.slot-status--warning {
  color: var(--text-warning);
  background: var(--bg-warning);
}

.slot-status--success {
  color: var(--text-success);
  background: var(--bg-success);
}

.slot-status--muted {
  color: var(--text-muted);
  background: var(--bg-neutral);
}
</style>
