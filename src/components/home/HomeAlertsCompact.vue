<template>
  <section v-if="items.length || error" class="home-alerts" aria-labelledby="home-alerts-title">
    <div id="home-alerts-title" class="text-subtitle1 text-weight-medium q-mb-xs">Avisos</div>
    <q-list bordered separator class="home-alerts__list">
      <!-- GET /api/home/alerts falló: una línea compacta; las comidas sin registrar siguen -->
      <q-item v-if="error" class="home-alerts__item home-alerts__error" role="alert">
        <q-item-section avatar class="home-alerts__icon-section">
          <i
            class="ti ti-cloud-off home-alerts__icon home-alerts__icon--muted"
            aria-hidden="true"
          />
        </q-item-section>
        <q-item-section class="home-alerts__text">No pudimos cargar los avisos</q-item-section>
        <q-item-section side>
          <q-btn
            flat
            dense
            no-caps
            color="primary"
            label="Reintentar"
            class="home-alerts__retry"
            @click="$emit('retry')"
          />
        </q-item-section>
      </q-item>

      <q-item
        v-for="item in visible"
        :key="item.id"
        clickable
        class="home-alerts__item"
        @click="$emit('select', item)"
      >
        <q-item-section avatar class="home-alerts__icon-section">
          <i
            class="ti home-alerts__icon"
            :class="[SEVERITY_META[item.severity].icon, `home-alerts__icon--${item.severity}`]"
            aria-hidden="true"
          />
        </q-item-section>
        <q-item-section class="home-alerts__text">
          <span class="sr-only">{{ SEVERITY_META[item.severity].label }}: </span>{{ item.text }}
        </q-item-section>
        <q-item-section side>
          <i class="ti ti-chevron-right home-alerts__chevron" aria-hidden="true" />
        </q-item-section>
      </q-item>

      <q-item
        v-if="items.length > visible.length"
        clickable
        class="home-alerts__item home-alerts__all"
        @click="$emit('see-all')"
      >
        <q-item-section>Ver todos ({{ items.length }})</q-item-section>
        <q-item-section side>
          <i class="ti ti-chevron-right home-alerts__chevron" aria-hidden="true" />
        </q-item-section>
      </q-item>
    </q-list>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { StripItem } from 'src/types/home.types'
import type { AlertSeverity } from 'src/types/meal-slot'
import { ALERTS_STRIP_MAX_ITEMS } from 'src/config/meal-slots'

// Bloque Avisos compacto: avisos generales y comidas sin registrar, ya
// ordenados por urgencia (buildStripItems). Con error (no cargaron los avisos)
// muestra además una línea con Reintentar. Sin items ni error no se renderiza.
interface HomeAlertsCompactProps {
  items: StripItem[]
  error?: boolean | undefined
}

const props = defineProps<HomeAlertsCompactProps>()

defineEmits<{
  select: [item: StripItem]
  'see-all': []
  retry: []
}>()

// La gravedad se distingue también por ícono y por texto oculto, no solo por color
const SEVERITY_META: Record<AlertSeverity, { icon: string; label: string }> = {
  info: { icon: 'ti-info-circle', label: 'Aviso' },
  warning: { icon: 'ti-alert-triangle', label: 'Atención' },
  critical: { icon: 'ti-alert-octagon', label: 'Urgente' },
}

const visible = computed(() => props.items.slice(0, ALERTS_STRIP_MAX_ITEMS))
</script>

<style scoped>
.home-alerts__list {
  border-radius: 12px;
}

.home-alerts__item {
  min-height: 48px;
}

.home-alerts__icon-section {
  min-width: 32px;
}

.home-alerts__icon {
  font-size: 20px;
}

.home-alerts__icon--info {
  color: var(--text-accent);
}

.home-alerts__icon--warning {
  color: var(--numa-alert-warning);
}

.home-alerts__icon--critical {
  color: var(--numa-alert-critical);
}

.home-alerts__icon--muted {
  color: var(--text-muted);
}

.home-alerts__retry {
  min-height: 44px;
}

.home-alerts__text {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
}

.home-alerts__chevron {
  font-size: 18px;
  color: var(--text-muted);
}

.home-alerts__all {
  color: var(--text-accent);
  font-weight: 500;
  font-size: 14px;
}
</style>
