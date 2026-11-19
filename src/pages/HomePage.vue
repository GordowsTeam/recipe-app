<template>
  <q-page class="q-pa-md" :class="{ 'home-page--slots': showMealSlots }">
    <!-- SIN CONEXIÓN -->
    <q-banner v-if="!isOnline" class="bg-warning text-white q-mb-md" dense rounded>
      <template #avatar>
        <q-icon name="wifi_off" />
      </template>
      Sin conexión. Estás viendo la última información disponible.
    </q-banner>

    <!-- Cada sección tiene su endpoint, su flag y sus propios estados
         (cargando / error / vacío / éxito); una falla no tumba a las demás. -->

    <!-- SALUDO · GET /api/home/greeting -->
    <template v-if="showGreeting">
      <q-skeleton
        v-if="greeting.isLoading.value"
        type="text"
        width="260px"
        height="40px"
        class="q-mb-md"
      />
      <div v-else class="q-mb-md">
        <div class="text-h5">
          {{ greetingText
          }}<template v-if="greeting.data.value">, {{ greeting.data.value.user.name }}</template>
        </div>
        <div v-if="greeting.isError.value" class="text-caption text-grey-7">
          No pudimos cargar tus datos ·
          <a href="#" class="text-primary" @click.prevent="greeting.refetch()">Reintentar</a>
        </div>
      </div>
    </template>

    <!-- AVISOS · GET /api/home/alerts -->
    <template v-if="showAlerts">
      <div v-if="alerts.isLoading.value" class="row q-col-gutter-md q-mb-md">
        <div v-for="n in 2" :key="n" class="col-12 col-sm-6">
          <q-skeleton height="72px" />
        </div>
      </div>
      <SectionError
        v-else-if="alerts.isError.value"
        message="No pudimos cargar tus avisos"
        class="q-mb-md"
        @retry="alerts.refetch()"
      />
      <div v-else-if="alerts.data.value?.length" class="row q-col-gutter-md q-mb-md">
        <div v-for="alert in alerts.data.value" :key="alert.id" class="col-12 col-sm-6">
          <AlertBanner
            :type="alert.type"
            :title="alert.title"
            :subtitle="alert.subtitle"
            :progress="alert.progress"
          />
        </div>
      </div>
      <!-- VACÍO: sin avisos no se muestra nada que distraiga -->
    </template>

    <!-- COMIDAS (carrusel) + AVISOS · GET /api/home/slots + /api/home/alerts
         Con mealSlots reemplaza a la sección de avisos de arriba. -->
    <HomeSlotsSection v-if="showMealSlots" class="q-mb-lg" />

    <!-- CASA · GET /api/home/house-members -->
    <template v-if="showHouseMembers">
      <div class="text-subtitle1 text-weight-medium q-mb-sm">Casa</div>
      <div v-if="houseMembers.isLoading.value" class="row q-col-gutter-md">
        <div v-for="n in 2" :key="n" class="col-12 col-sm-6">
          <q-skeleton height="72px" />
        </div>
      </div>
      <SectionError
        v-else-if="houseMembers.isError.value"
        message="No pudimos cargar a tu casa"
        @retry="houseMembers.refetch()"
      />
      <div v-else-if="houseMembers.data.value?.length" class="row q-col-gutter-md">
        <div v-for="member in houseMembers.data.value" :key="member.id" class="col-12 col-sm-6">
          <HouseMemberCard
            :name="member.name"
            :initial="member.initial"
            :role="member.role"
            :is-current-user="member.isCurrentUser"
            :task="member.task"
            :task-status="member.taskStatus"
            :color="member.color"
          />
        </div>
      </div>
      <!-- VACÍO -->
      <div v-else class="text-body2 text-grey-6">Todavía no hay nadie más en tu casa.</div>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onBeforeUnmount, ref } from 'vue'
import AlertBanner from 'src/components/common/AlertBanner.vue'
import HouseMemberCard from 'src/components/common/HouseMemberCard.vue'
import SectionError from 'src/components/common/SectionError.vue'
import { useHomeAlerts, useHomeGreeting, useHouseMembers } from 'src/composables/useHomeData'
import { isEnabled, useFeatureFlags } from 'src/composables/useFeatureFlags'
import { useNow } from 'src/composables/useNow'

defineOptions({ name: 'HomePage' })

// Carga diferida: su chunk (y el CSS de Tabler que importa) solo se descarga
// si mealSlots está prendido; con el flag apagado el Home no lo pide.
const HomeSlotsSection = defineAsyncComponent(
  () => import('src/components/home/HomeSlotsSection.vue'),
)

const flags = useFeatureFlags()
const showGreeting = isEnabled(flags.home.welcomeMessage)
// El carrusel trae su propio bloque de avisos: con mealSlots prendido la
// sección de avisos de arriba no se muestra (no se duplican)
const showMealSlots = isEnabled(flags.home.mealSlots)
const showAlerts = isEnabled(flags.home.alerts) && !showMealSlots
const showHouseMembers = isEnabled(flags.home.houseMembers)

const greeting = useHomeGreeting()
const alerts = useHomeAlerts()
const houseMembers = useHouseMembers()

const isOnline = ref(navigator.onLine)
const updateOnlineStatus = () => {
  isOnline.value = navigator.onLine
}
onMounted(() => {
  window.addEventListener('online', updateOnlineStatus)
  window.addEventListener('offline', updateOnlineStatus)
})
onBeforeUnmount(() => {
  window.removeEventListener('online', updateOnlineStatus)
  window.removeEventListener('offline', updateOnlineStatus)
})

// El saludo sigue la hora de la app (getNow vía useNow): respeta la hora simulada
const now = useNow()
const greetingText = computed(() => {
  const hour = now.value.getHours()
  if (hour < 12) return 'Buenos días'
  if (hour < 19) return 'Buenas tardes'
  return 'Buenas noches'
})
</script>

<style scoped>
/* mealSlots: contenido centrado con ancho máximo (caben hasta 3 tarjetas de 420 px) */
.home-page--slots > * {
  max-width: 1280px;
  margin-left: auto;
  margin-right: auto;
}
</style>
