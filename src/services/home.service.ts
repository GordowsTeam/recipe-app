import type { AlertItem, HomeGreeting, HouseMember } from 'src/types/home.types'
import type { HomeSlotsResponse, MealSlot, SlotStatusUpdate } from 'src/types/meal-slot'

// Un endpoint por sección del home: cada uno se prende/apaga y se pasa de
// mock a API por separado (ver src/config/flags.*.ts y home.handler.ts).
export const HOME_ENDPOINTS = {
  greeting: '/api/home/greeting',
  alerts: '/api/home/alerts',
  slots: '/api/home/slots',
  slot: '/api/home/slots/:id', // PATCH (propuesta, ver RESUMEN §6.1)
  houseMembers: '/api/home/house-members',
} as const

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  if (!response.ok) throw new Error(`Error ${response.status} en ${url}`)
  // Sin backend, el dev server responde index.html con 200 a cualquier ruta
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`${url} no respondió JSON (¿endpoint aún no disponible?)`)
  }
  return response.json() as Promise<T>
}

export function fetchHomeGreeting(): Promise<HomeGreeting> {
  return getJson<HomeGreeting>(HOME_ENDPOINTS.greeting)
}

export function fetchHomeAlerts(): Promise<AlertItem[]> {
  return getJson<AlertItem[]>(HOME_ENDPOINTS.alerts)
}

export function fetchHomeSlots(): Promise<HomeSlotsResponse> {
  return getJson<HomeSlotsResponse>(HOME_ENDPOINTS.slots)
}

export function fetchHouseMembers(): Promise<HouseMember[]> {
  return getJson<HouseMember[]>(HOME_ENDPOINTS.houseMembers)
}

// Guarda el nuevo estado de una comida (hoy solo "done": "Ya lo comí")
export function updateHomeSlotStatus(slotId: string, body: SlotStatusUpdate): Promise<MealSlot> {
  const url = HOME_ENDPOINTS.slot.replace(':id', encodeURIComponent(slotId))
  return getJson<MealSlot>(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}
