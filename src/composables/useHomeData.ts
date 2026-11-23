import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import type { HomeSlotsResponse } from 'src/types/meal-slot'
import { markSlotEaten } from 'src/utils/slot-updates'
import {
  fetchHomeAlerts,
  fetchHomeGreeting,
  fetchHomeSlots,
  fetchHouseMembers,
  updateHomeSlotStatus,
} from 'src/services/home.service'
import { isEnabled, useFeatureFlags } from 'src/composables/useFeatureFlags'

const STALE_TIME = 1000 * 60 * 2 // 2 minutos

// Una query por sección: cada una carga, falla y se reintenta por separado.
// Si el feature está apagado, la query no hace la petición (enabled: false).
export function useHomeGreeting() {
  return useQuery({
    queryKey: ['home', 'greeting'],
    queryFn: fetchHomeGreeting,
    staleTime: STALE_TIME,
    enabled: isEnabled(useFeatureFlags().home.welcomeMessage),
  })
}

export function useHomeAlerts() {
  return useQuery({
    queryKey: ['home', 'alerts'],
    queryFn: fetchHomeAlerts,
    staleTime: STALE_TIME,
    enabled: isEnabled(useFeatureFlags().home.alerts),
  })
}

// Comidas de hoy (carrusel), flag home.mealSlots. Los slots no traen avisos:
// esos siguen viniendo de useHomeAlerts() (misma caché).
export const HOME_SLOTS_KEY = ['home', 'slots'] as const

export function useHomeSlots() {
  return useQuery({
    queryKey: HOME_SLOTS_KEY,
    queryFn: fetchHomeSlots,
    staleTime: STALE_TIME,
    enabled: isEnabled(useFeatureFlags().home.mealSlots),
  })
}

export function useHouseMembers() {
  return useQuery({
    queryKey: ['home', 'house-members'],
    queryFn: fetchHouseMembers,
    staleTime: STALE_TIME,
    enabled: isEnabled(useFeatureFlags().home.houseMembers),
  })
}

// "Ya lo comí": PATCH /api/home/slots/:id { status: 'done' } con actualización
// optimista. Si el PATCH falla se restaura el cache anterior y el error queda en
// la mutación (la pantalla lo muestra); nunca se da por guardado.
export function useMarkSlotEaten() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (slotId: string) => updateHomeSlotStatus(slotId, { status: 'done' }),
    onMutate: async (slotId: string) => {
      await queryClient.cancelQueries({ queryKey: HOME_SLOTS_KEY })
      const previous = queryClient.getQueryData<HomeSlotsResponse>(HOME_SLOTS_KEY)
      if (previous) queryClient.setQueryData(HOME_SLOTS_KEY, markSlotEaten(previous, slotId))
      return { previous }
    },
    onError: (_error, _slotId, context) => {
      if (context?.previous) queryClient.setQueryData(HOME_SLOTS_KEY, context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: HOME_SLOTS_KEY }),
  })
}
