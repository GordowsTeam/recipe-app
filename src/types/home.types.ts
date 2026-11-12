import type { AlertSeverity } from 'src/types/meal-slot'

export type MealStatus = 'empty' | 'planned' | 'rescue'
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'dessert'
export type AlertType = 'warning' | 'info'
export type MemberColor = 'info' | 'warning' | 'success'

export interface MealMember {
  initial: string
  name: string
  steps: number
  color: MemberColor
}

export interface MealSlot {
  id: string
  type: MealType
  status: MealStatus
  recipe?: {
    name: string
    readyAt?: string
    readyLabel?: string
  }
  members?: MealMember[]
  rescueMessage?: string
}

export interface AlertItem {
  id: string
  type: AlertType
  title: string
  subtitle: string
  progress?: number // 0–100, solo para info (descongelado)
  // Aditivos para el Home con slotsV2; la UI vieja los ignora
  slotId?: string | null // slot al que pertenece; null o ausente si es general
  severity?: AlertSeverity // si no viene, se deriva de type (src/utils/alerts.ts)
  dueAt?: string // ISO 8601 con offset; hora límite para atenderlo
}

// Resumen de los avisos de una comida, para su tarjeta del carrusel
export interface SlotAlertSummary {
  count: number
  maxSeverity: AlertSeverity
  top: AlertItem
}

// Línea del bloque Avisos: un aviso general o una comida sin registrar
export type StripItemKind = 'alert' | 'stale'

export interface StripItem {
  id: string
  kind: StripItemKind
  text: string
  severity: AlertSeverity
  slotId?: string
  dueAt?: string
}

export interface HouseMember {
  id: string
  name: string
  initial: string
  role: 'owner' | 'member' | 'guest'
  isCurrentUser: boolean
  task?: string
  taskStatus?: 'active' | 'pending' | 'done'
  color: MemberColor
}

export interface HomeUser {
  name: string
  initial: string
  plan: 'free' | 'pro' | 'family'
}

// Respuesta de GET /api/home/greeting — lo primero que se carga al entrar
export interface HomeGreeting {
  user: HomeUser
  date: string
}
