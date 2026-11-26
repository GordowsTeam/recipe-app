<template>
  <q-card
    flat
    bordered
    class="meal-hero"
    :class="[
      alertSummary && alertSummary.maxSeverity !== 'info'
        ? `meal-hero--${alertSummary.maxSeverity}`
        : null,
      { 'meal-hero--interactive': interactive },
    ]"
  >
    <q-card-section class="meal-hero__body">
      <!-- Fila superior: "{label} · {hora}" y avisos -->
      <div class="meal-hero__head">
        <!-- Con clickableMealSlot el título es el botón que abre la comida y su
             área (::after) cubre toda la tarjeta; CTA y badge quedan encima. -->
        <button
          v-if="interactive"
          type="button"
          class="meal-hero__title meal-hero__title--link"
          @click="$emit('open')"
        >
          {{ title }}
        </button>
        <div v-else class="meal-hero__title">{{ title }}</div>
        <SlotAlertBadge
          v-if="alertSummary"
          class="meal-hero__over"
          :count="alertSummary.count"
          :max-severity="alertSummary.maxSeverity"
          @open="$emit('open-alerts')"
        />
      </div>

      <div v-if="mealSlot.recipe" class="meal-hero__recipe">{{ mealSlot.recipe.name }}</div>

      <SlotStatusChip :state="displayState" class="meal-hero__status" />

      <!-- Preparación anticipada: adelantada, en el refri o congelada -->
      <div v-if="preparedLabel" class="meal-hero__prepared">
        <i
          class="ti"
          :class="
            mealSlot.preparedAhead?.storage === 'frozen' ? 'ti-snowflake' : 'ti-tools-kitchen-2'
          "
          aria-hidden="true"
        />
        {{ preparedLabel }}
      </div>

      <!-- Contenido según estado -->
      <div class="meal-hero__content">
        <template v-if="displayState === 'unplanned'">
          <div v-if="mealSlot.suggestion" class="meal-hero__suggestion">
            <span class="meal-hero__source">{{ SOURCE_LABEL[mealSlot.suggestion.source] }}</span>
            <div class="meal-hero__suggestion-name">{{ mealSlot.suggestion.name }}</div>
            <div class="meal-hero__meta">
              <i class="ti ti-clock" aria-hidden="true" />
              {{ mealSlot.suggestion.estimatedTime }} min
            </div>
            <div v-if="haveText" class="meal-hero__have">
              <i class="ti ti-check" aria-hidden="true" /> {{ haveText }}
            </div>
          </div>
        </template>

        <template v-else-if="displayState === 'planned'">
          <div v-if="startBy" class="meal-hero__meta">
            <i class="ti ti-clock" aria-hidden="true" /> Empieza antes de {{ startBy }}
          </div>
          <div v-if="readyAt" class="meal-hero__meta">Listo ~{{ readyAt }}</div>
        </template>

        <template v-else-if="displayState === 'delayed_start'">
          <div v-if="startBy" class="meal-hero__meta meal-hero__meta--warning">
            <i class="ti ti-alarm" aria-hidden="true" /> Debías empezar a las {{ startBy }}
          </div>
          <div v-if="readyAt" class="meal-hero__meta">Listo ~{{ readyAt }}</div>
        </template>

        <template v-else-if="displayState === 'in_progress' || displayState === 'delayed_end'">
          <SlotProgress :progress="mealSlot.progress" :estimated-end-at="mealSlot.estimatedEndAt" />
          <div
            v-if="displayState === 'delayed_end' && minutesLate !== null"
            class="meal-hero__meta meal-hero__meta--warning"
          >
            <i class="ti ti-hourglass-high" aria-hidden="true" /> Va {{ minutesLate }} min tarde
          </div>
        </template>
      </div>

      <!-- Aviso crítico: el texto del aviso principal en una línea. role="status"
           lo anuncia cuando aparece (p. ej. un warning que escala con la hora). -->
      <div
        v-if="alertSummary?.maxSeverity === 'critical'"
        class="meal-hero__critical"
        role="status"
        aria-atomic="true"
        :title="alertSummary.top.title"
      >
        <i class="ti ti-alert-octagon meal-hero__critical-icon" aria-hidden="true" />
        <span class="meal-hero__critical-text">
          <span class="sr-only">Aviso crítico: </span>{{ alertSummary.top.title }}
        </span>
      </div>

      <MemberAvatarStack
        v-if="mealSlot.members.length"
        :members="mealSlot.members"
        :show-names="!$q.screen.xs"
        class="meal-hero__members"
      />

      <!-- Anclado al fondo: todas las tarjetas alinean su CTA -->
      <div class="meal-hero__actions meal-hero__over">
        <q-btn
          unelevated
          no-caps
          color="primary"
          class="meal-hero__cta"
          :label="cta.label"
          :tabindex="active ? 0 : -1"
          @click="$emit('action', cta.action)"
        />
        <q-btn
          v-if="displayState === 'unplanned' && mealSlot.suggestion"
          flat
          no-caps
          dense
          color="primary"
          class="meal-hero__more"
          :label="moreLabel"
          :tabindex="active ? 0 : -1"
          @click="$emit('more-options')"
        />
      </div>
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { SlotAlertSummary } from 'src/types/home.types'
import type { MealSlot, SlotAction, SlotDisplayState, SuggestionSource } from 'src/types/meal-slot'
import { formatList, formatTime } from 'src/utils/format'
import { isQuickSuggestion } from 'src/utils/slot-updates'
import { preparedAheadLabel } from 'src/utils/relative-day'
import SlotStatusChip from 'src/components/home/SlotStatusChip.vue'
import SlotAlertBadge from 'src/components/home/SlotAlertBadge.vue'
import SlotProgress from 'src/components/home/SlotProgress.vue'
import MemberAvatarStack from 'src/components/common/MemberAvatarStack.vue'

// Tarjeta de UNA comida dentro del carrusel. done, skipped y stale nunca llegan aquí.
interface MealSlotHeroProps {
  mealSlot: MealSlot
  displayState: SlotDisplayState
  alertSummary: SlotAlertSummary | null
  now: Date
  interactive?: boolean | undefined // clickableMealSlot: el cuerpo abre la comida
  active?: boolean | undefined // solo la tarjeta activa deja su CTA en el orden de tabulación
}

const props = withDefaults(defineProps<MealSlotHeroProps>(), {
  interactive: false,
  active: true,
})

defineEmits<{
  open: []
  'open-alerts': []
  action: [action: SlotAction]
  'more-options': []
}>()

const SOURCE_LABEL: Record<SuggestionSource, string> = {
  favorite: 'Tu favorita',
  unassigned_ingredients: 'Con lo que tienes',
  popular: 'Popular',
  most_cooked: 'La de siempre',
}

// "Tienes granola y yogurt": solo si la receta se puede hacer ya
const haveText = computed(() => {
  const suggestion = props.mealSlot.suggestion
  if (!suggestion?.readyToCook || !suggestion.keyIngredients?.length) return null
  return `Tienes ${formatList(suggestion.keyIngredients)}`
})

// Sugerencia armada con lo que hay → la alternativa es una favorita
const moreLabel = computed(() =>
  props.mealSlot.suggestion?.source === 'unassigned_ingredients' && haveText.value
    ? 'Ver una de mis favoritas'
    : 'Ver otras opciones',
)

const preparedLabel = computed(() => preparedAheadLabel(props.mealSlot, props.now))

const title = computed(() => `${props.mealSlot.label} · ${formatTime(props.mealSlot.targetTime)}`)
const startBy = computed(() => (props.mealSlot.startBy ? formatTime(props.mealSlot.startBy) : null))
const readyAt = computed(() =>
  props.mealSlot.estimatedEndAt ? formatTime(props.mealSlot.estimatedEndAt) : null,
)

const minutesLate = computed(() => {
  if (!props.mealSlot.estimatedEndAt) return null
  const late = props.now.getTime() - new Date(props.mealSlot.estimatedEndAt).getTime()
  return Math.max(1, Math.round(late / 60_000))
})

const cta = computed<{ label: string; action: SlotAction }>(() => {
  switch (props.displayState) {
    case 'unplanned':
      if (!props.mealSlot.suggestion) return { label: 'Elegir comida', action: 'choose' }
      // Receta de uno o cero pasos: se come, no se prepara (sin "en preparación")
      return isQuickSuggestion(props.mealSlot)
        ? { label: 'Ya lo comí', action: 'mark-eaten' }
        : { label: 'Usar esta sugerencia', action: 'use-suggestion' }
    case 'in_progress':
    case 'delayed_end':
      return { label: 'Continuar', action: 'continue' }
    default:
      return { label: 'Empezar preparación', action: 'start' }
  }
})
</script>

<style scoped>
.meal-hero {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  border-radius: 12px;
}

/* Borde de 2 px con la gravedad máxima (la sombra interior suma 1 px sin mover
   el layout). También se ve en la tarjeta asomada del carrusel. */
.meal-hero--warning {
  border-color: var(--numa-alert-warning);
  box-shadow: inset 0 0 0 1px var(--numa-alert-warning);
}

.meal-hero--critical {
  border-color: var(--numa-alert-critical);
  box-shadow: inset 0 0 0 1px var(--numa-alert-critical);
}

.meal-hero__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.meal-hero__head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
}

.meal-hero__title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 500;
}

.meal-hero__title--link {
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-secondary);
  cursor: pointer;
}

/* Toda la tarjeta abre la comida */
.meal-hero__title--link::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
}

.meal-hero__title--link:focus-visible {
  outline: none;
}

.meal-hero--interactive:has(.meal-hero__title--link:focus-visible) {
  outline: 2px solid var(--border-accent);
  outline-offset: 2px;
}

.meal-hero__over {
  position: relative;
  z-index: 1;
}

.meal-hero__recipe {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--text-primary);
}

.meal-hero__status {
  align-self: flex-start;
}

.meal-hero__prepared {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 4px;
  max-width: 100%;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--bg-neutral);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
}

.meal-hero__content {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 4px;
}

.meal-hero__meta {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  color: var(--text-secondary);
}

.meal-hero__meta--warning {
  color: var(--text-warning);
  font-weight: 500;
}

.meal-hero__suggestion {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 12px;
  border-radius: 8px;
  background: var(--bg-neutral);
}

.meal-hero__source {
  padding: 0 8px;
  border-radius: 999px;
  background: var(--bg-accent);
  color: var(--text-accent);
  font-size: 12px;
  font-weight: 600;
  line-height: 20px;
}

.meal-hero__have {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  font-size: 13px;
  color: var(--text-success);
}

.meal-hero__suggestion-name {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
}

.meal-hero__critical {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--numa-alert-critical);
  border-radius: 8px;
  background: var(--numa-alert-critical-bg);
  color: var(--numa-alert-critical-text);
  font-size: 14px;
  font-weight: 500;
}

.meal-hero__critical-icon {
  flex: 0 0 auto;
  font-size: 16px;
  color: var(--numa-alert-critical);
}

/* Una sola línea; el texto completo queda en title y en el detalle */
.meal-hero__critical-text {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meal-hero__actions {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  margin-top: auto;
  padding-top: 8px;
}

.meal-hero__cta {
  min-height: 44px;
  border-radius: 8px;
  font-weight: 600;
}

.meal-hero__more {
  align-self: center;
  min-height: 44px;
}
</style>
