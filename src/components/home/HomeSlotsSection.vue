<template>
  <div class="home-slots">
    <!-- CARGANDO: una tarjeta y sus puntos -->
    <div v-if="slotsQuery.isLoading.value" class="home-slots__group" aria-busy="true">
      <q-skeleton height="300px" class="home-slots__skeleton-card" />
      <div class="home-slots__skeleton-dots">
        <q-skeleton type="circle" size="8px" />
        <q-skeleton type="circle" size="8px" />
        <q-skeleton type="circle" size="8px" />
      </div>
    </div>

    <!-- ERROR, con reintento -->
    <SectionError
      v-else-if="slotsQuery.isError.value"
      message="No pudimos cargar las comidas de hoy"
      @retry="slotsQuery.refetch()"
    />

    <!-- VACÍO: el usuario no tiene slots -->
    <div v-else-if="!slots.length" class="home-slots__message">
      Aún no tienes comidas configuradas.
    </div>

    <!-- ÉXITO -->
    <template v-else>
      <div class="home-slots__group">
        <MealSlotCarousel
          v-if="slides.length"
          :slides="slides"
          :summaries="summaries"
          :now="now"
          :interactive="clickable"
          @open="openSlot"
          @open-alerts="(slot) => openSlot(slot, 'alerts')"
          @action="onAction"
          @more-options="(slot) => openSlot(slot)"
        />
        <!-- "Ya lo comí" no se guardó: el cache ya volvió al estado anterior.
             Independiente de la tarjeta de fin del día. -->
        <div v-if="markEaten.isError.value" class="home-slots__save-error" role="alert">
          <i class="ti ti-alert-circle" aria-hidden="true" />
          No pudimos guardar que ya comiste. Intenta de nuevo.
        </div>
        <!-- Solo sin ninguna comida en el carrusel (todas hechas, omitidas o pasadas) -->
        <q-card v-if="!slides.length" flat bordered class="home-slots__done">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium">Ya terminaste por hoy</div>
            <router-link v-if="showWeek" :to="{ name: 'week' }" class="home-slots__link">
              Planear mañana
            </router-link>
          </q-card-section>
        </q-card>

        <router-link v-if="showWeek" :to="{ name: 'week' }" class="home-slots__link">
          Ver comidas de hoy
          <i class="ti ti-chevron-right" aria-hidden="true" />
        </router-link>
      </div>
    </template>

    <!-- AVISOS: generales y comidas sin registrar. Espera a que los slots
         resuelvan para no mostrar un aviso que luego se mueve a una tarjeta. -->
    <HomeAlertsCompact
      v-if="!slotsQuery.isLoading.value"
      :items="stripItems"
      :error="alertsQuery.isError.value"
      @select="onSelectStripItem"
      @retry="alertsQuery.refetch()"
      @see-all="router.push({ name: 'alerts-list' })"
    />
  </div>
</template>

<script setup lang="ts">
import '@tabler/icons-webfont/dist/tabler-icons.min.css'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import type { AlertItem, SlotAlertSummary, StripItem } from 'src/types/home.types'
import type { MealSlot, SlotAction } from 'src/types/meal-slot'
import { useHomeAlerts, useHomeSlots, useMarkSlotEaten } from 'src/composables/useHomeData'
import { isEnabled, isPageEnabled, useFeatureFlags } from 'src/composables/useFeatureFlags'
import { useNow } from 'src/composables/useNow'
import { carouselSlots, deriveSlotDisplayState } from 'src/utils/meal-slots'
import {
  buildStripItems,
  cardAlertSlotIds,
  partitionAlerts,
  summarizeAlertsForSlot,
} from 'src/utils/alerts'
import SectionError from 'src/components/common/SectionError.vue'
import MealSlotCarousel from 'src/components/home/MealSlotCarousel.vue'
import HomeAlertsCompact from 'src/components/home/HomeAlertsCompact.vue'

// Comidas de hoy (carrusel) + bloque Avisos. Se muestra con home.mealSlots
// prendido y reemplaza a la sección de avisos sin carrusel. Un aviso vive en un solo
// lugar: en la tarjeta de su comida si está en el carrusel (y entre las primeras
// ALERTS_IN_CARD_MAX_SLOTS), si no en Avisos. La regla vive en src/utils/alerts.ts.
const emit = defineEmits<{ action: [slot: MealSlot, action: SlotAction] }>()

const router = useRouter()
const flags = useFeatureFlags()
const clickable = isEnabled(flags.home.clickableMealSlot)
const showWeek = isPageEnabled('week')

const slotsQuery = useHomeSlots()
const alertsQuery = useHomeAlerts()
const markEaten = useMarkSlotEaten()
const now = useNow()

const slots = computed<MealSlot[]>(() => slotsQuery.data.value?.slots ?? [])

// home.alerts apagado, cargando o con error → sin avisos; las comidas siguen.
// Con error, el bloque Avisos lo dice en una línea con Reintentar.
const alerts = computed<AlertItem[]>(() =>
  alertsQuery.isError.value ? [] : (alertsQuery.data.value ?? []),
)

const slides = computed(() => carouselSlots(slots.value, now.value))
const partitioned = computed(() => partitionAlerts(alerts.value, cardAlertSlotIds(slides.value)))

// La gravedad depende de la hora (escalado por dueAt): se recalcula con now
const summaries = computed(() => {
  const result: Record<string, SlotAlertSummary | null> = {}
  for (const slot of slides.value) {
    result[slot.id] = summarizeAlertsForSlot(
      partitioned.value.bySlot[slot.id] ?? [],
      slot.id,
      now.value,
    )
  }
  return result
})

const stripItems = computed(() =>
  buildStripItems(
    partitioned.value.general,
    slots.value.filter((slot) => deriveSlotDisplayState(slot, now.value) === 'stale'),
    now.value,
  ),
)

function openSlot(slot: MealSlot, focus?: 'alerts'): void {
  void router.push({
    name: 'meal-detail',
    params: { slotId: slot.id },
    ...(focus && { query: { focus } }),
  })
}

// "Ya lo comí" guarda la comida como hecha y se queda en el Home (la tarjeta sale
// del carrusel). Los demás CTA todavía no tienen lógica: emiten y navegan al placeholder.
function onAction(slot: MealSlot, action: SlotAction): void {
  emit('action', slot, action)
  if (action === 'mark-eaten') {
    markEaten.mutate(slot.id)
    return
  }
  openSlot(slot)
}

function onSelectStripItem(item: StripItem): void {
  if (item.slotId) {
    void router.push({ name: 'meal-detail', params: { slotId: item.slotId } })
  } else {
    void router.push({ name: 'alerts-list' })
  }
}
</script>

<style scoped>
/* Más espacio entre grupos que dentro de cada grupo */
.home-slots {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.home-slots__group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.home-slots__skeleton-card {
  border-radius: 12px;
}

.home-slots__skeleton-dots {
  display: flex;
  justify-content: center;
  gap: 8px;
  padding: 18px 0;
}

.home-slots__message {
  font-size: 14px;
  color: var(--text-secondary);
}

.home-slots__done {
  border-radius: 12px;
}

.home-slots__link {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 2px;
  min-height: 44px;
  color: var(--text-accent);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
}

.home-slots__link:hover {
  text-decoration: underline;
}

.home-slots__save-error {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--numa-alert-critical-bg);
  color: var(--numa-alert-critical-text);
  font-size: 14px;
}
</style>
