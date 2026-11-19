<template>
  <section
    class="meal-carousel"
    :class="{ 'meal-carousel--single': isSingle }"
    role="region"
    aria-roledescription="carousel"
    aria-label="Comidas de hoy"
  >
    <!-- Scroll horizontal con snap: se asoma la siguiente tarjeta (señal de "desliza") -->
    <div
      ref="track"
      class="meal-carousel__track"
      tabindex="0"
      @scroll.passive="onScroll"
      @keydown.left.prevent="goTo(activeIndex - 1)"
      @keydown.right.prevent="goTo(activeIndex + 1)"
    >
      <div
        v-for="(slot, index) in slides"
        :key="slot.id"
        class="meal-carousel__slide"
        role="group"
        aria-roledescription="slide"
        :aria-label="`${index + 1} de ${slides.length}: ${slot.label}`"
      >
        <MealSlotHero
          :meal-slot="slot"
          :display-state="deriveSlotDisplayState(slot, now)"
          :alert-summary="summaries[slot.id] ?? null"
          :now="now"
          :interactive="interactive"
          :active="index === activeIndex"
          @open="$emit('open', slot)"
          @open-alerts="$emit('open-alerts', slot)"
          @action="(action) => $emit('action', slot, action)"
          @more-options="$emit('more-options', slot)"
        />
      </div>
    </div>

    <div v-if="!isSingle" class="meal-carousel__controls">
      <q-btn
        v-if="!$q.screen.xs"
        flat
        round
        dense
        class="meal-carousel__arrow"
        aria-label="Comida anterior"
        :disable="atStart"
        @click="step(-1)"
      >
        <i class="ti ti-chevron-left" aria-hidden="true" />
      </q-btn>

      <div class="meal-carousel__dots">
        <button
          v-for="(slot, index) in slides"
          :key="slot.id"
          type="button"
          class="meal-carousel__dot"
          :class="dotClass(slot, index)"
          :aria-label="dotLabel(slot)"
          :aria-current="index === activeIndex"
          @click="goTo(index)"
        >
          <span class="meal-carousel__dot-mark" />
        </button>
      </div>

      <q-btn
        v-if="!$q.screen.xs"
        flat
        round
        dense
        class="meal-carousel__arrow"
        aria-label="Comida siguiente"
        :disable="atEnd"
        @click="step(1)"
      >
        <i class="ti ti-chevron-right" aria-hidden="true" />
      </q-btn>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { SlotAlertSummary } from 'src/types/home.types'
import type { AlertSeverity, MealSlot, SlotAction } from 'src/types/meal-slot'
import { deriveSlotDisplayState } from 'src/utils/meal-slots'
import MealSlotHero from 'src/components/home/MealSlotHero.vue'

// Carrusel con CSS scroll-snap (no QCarousel: muestra una sola diapositiva y no
// deja asomar la siguiente). Sin autoavance. El índice activo sale del scroll.
interface MealSlotCarouselProps {
  slides: MealSlot[]
  summaries: Record<string, SlotAlertSummary | null>
  now: Date
  interactive?: boolean | undefined
}

const props = withDefaults(defineProps<MealSlotCarouselProps>(), { interactive: false })

defineEmits<{
  open: [slot: MealSlot]
  'open-alerts': [slot: MealSlot]
  action: [slot: MealSlot, action: SlotAction]
  'more-options': [slot: MealSlot]
}>()

const track = ref<HTMLElement | null>(null)
const activeIndex = ref(0)
const atStart = ref(true)
const atEnd = ref(false)

const isSingle = computed(() => props.slides.length <= 1)

function slideElements(): HTMLElement[] {
  return track.value
    ? Array.from(track.value.querySelectorAll<HTMLElement>('.meal-carousel__slide'))
    : []
}

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}

// Activa = la tarjeta cuyo inicio queda más cerca del inicio visible
function syncFromScroll(): void {
  const el = track.value
  if (!el) return
  const elements = slideElements()
  let closest = 0
  elements.forEach((slide, index) => {
    const current = elements[closest]
    if (!current) return
    if (Math.abs(slide.offsetLeft - el.scrollLeft) < Math.abs(current.offsetLeft - el.scrollLeft)) {
      closest = index
    }
  })
  activeIndex.value = closest
  atStart.value = el.scrollLeft <= 1
  atEnd.value =
    el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 || closest === props.slides.length - 1
}

let frame = 0
function onScroll(): void {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(syncFromScroll)
}

function goTo(index: number, behavior: ScrollBehavior = scrollBehavior()): void {
  const slide = slideElements()[index]
  if (!track.value || !slide) return
  track.value.scrollTo({ left: slide.offsetLeft, behavior })
  activeIndex.value = index
}

// Flechas: avanzan el ancho de una tarjeta (+ gap)
function step(direction: 1 | -1): void {
  const slide = slideElements()[0]
  if (!track.value || !slide) return
  track.value.scrollBy({ left: direction * (slide.offsetWidth + 8), behavior: scrollBehavior() })
}

// El color del punto también se dice en texto
const SEVERITY_SUFFIX: Record<AlertSeverity, string> = {
  info: '',
  warning: ', con avisos de atención',
  critical: ', con avisos urgentes',
}

function dotLabel(slot: MealSlot): string {
  const severity = props.summaries[slot.id]?.maxSeverity
  return `Ir a ${slot.label}${severity ? SEVERITY_SUFFIX[severity] : ''}`
}

function dotClass(slot: MealSlot, index: number): Record<string, boolean> {
  const severity = props.summaries[slot.id]?.maxSeverity
  return {
    'meal-carousel__dot--active': index === activeIndex.value,
    'meal-carousel__dot--warning': severity === 'warning',
    'meal-carousel__dot--critical': severity === 'critical',
  }
}

// Si cambia la primera tarjeta (p. ej. la actual pasó a lista), vuelve al
// inicio sin animación
watch(
  () => props.slides[0]?.id,
  async (id, previous) => {
    if (id === previous) return
    await nextTick()
    goTo(0, 'auto')
    syncFromScroll()
  },
)

watch(
  () => props.slides.length,
  async () => {
    await nextTick()
    syncFromScroll()
  },
)

onMounted(syncFromScroll)
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<style scoped>
.meal-carousel__track {
  position: relative; /* offsetLeft de cada slide relativo al track */
  display: flex;
  align-items: stretch;
  gap: 8px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  overscroll-behavior-x: contain;
  border-radius: 12px;
}

.meal-carousel__track::-webkit-scrollbar {
  display: none;
}

.meal-carousel__track:focus-visible {
  outline: 2px solid var(--border-accent);
  outline-offset: 2px;
}

.meal-carousel__slide {
  flex: 0 0 min(86%, 420px);
  scroll-snap-align: start;
  min-width: 0;
}

/* Espacio al final para que la última tarjeta pueda alinearse al inicio */
.meal-carousel__track::after {
  content: '';
  flex: 0 0 calc(100% - min(86%, 420px) - 8px);
}

.meal-carousel--single .meal-carousel__slide {
  flex-basis: 100%;
}

.meal-carousel--single .meal-carousel__track::after {
  display: none;
}

@media (prefers-reduced-motion: reduce) {
  .meal-carousel__track {
    scroll-behavior: auto;
  }
}

.meal-carousel__controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  margin-top: 4px;
}

.meal-carousel__arrow {
  width: 44px;
  height: 44px;
  font-size: 20px;
  color: var(--text-secondary);
}

.meal-carousel__dots {
  display: flex;
  align-items: center;
}

/* Área táctil de 44 px; la marca visible es pequeña */
.meal-carousel__dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}

.meal-carousel__dot:focus-visible {
  outline: 2px solid var(--border-accent);
  outline-offset: -8px;
  border-radius: 8px;
}

.meal-carousel__dot-mark {
  display: block;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--border-neutral);
  transition: width 0.2s ease;
}

.meal-carousel__dot--active .meal-carousel__dot-mark {
  width: 22px;
  background: var(--text-primary);
}

/* El punto hereda la gravedad máxima de su comida, también si está activo
   (el activo se distingue por su ancho) */
.meal-carousel__dot--warning .meal-carousel__dot-mark {
  background: var(--numa-alert-warning);
}

.meal-carousel__dot--critical .meal-carousel__dot-mark {
  background: var(--numa-alert-critical);
}

@media (prefers-reduced-motion: reduce) {
  .meal-carousel__dot-mark {
    transition: none;
  }
}
</style>
