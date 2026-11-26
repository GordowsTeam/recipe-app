<template>
  <ul
    v-if="members.length"
    class="avatar-stack"
    :class="{ 'avatar-stack--names': showNames }"
    :aria-label="ariaLabel"
  >
    <li
      v-for="member in visible"
      :key="member.userId"
      class="avatar-stack__item"
      :class="{ 'avatar-stack__item--me': member.isCurrentUser }"
      :title="memberText(member)"
      aria-hidden="true"
    >
      <!-- Con nombres: un chip por persona -->
      <q-chip v-if="showNames" dense :ripple="false" class="avatar-stack__chip">
        <q-avatar size="22px" class="avatar-stack__avatar">{{ member.initial }}</q-avatar>
        <span class="avatar-stack__name">{{ member.name }}</span>
        <q-badge v-if="member.isCurrentUser" rounded class="avatar-stack__me">Tú</q-badge>
        <span class="avatar-stack__steps">· {{ stepsText(member) }}</span>
      </q-chip>
      <!-- Sin nombres: solo círculos encimados -->
      <q-avatar v-else size="28px" class="avatar-stack__avatar">{{ member.initial }}</q-avatar>
    </li>
    <li v-if="hiddenCount > 0" class="avatar-stack__item" aria-hidden="true">
      <q-chip v-if="showNames" dense :ripple="false" class="avatar-stack__chip">
        +{{ hiddenCount }}
      </q-chip>
      <q-avatar v-else size="28px" class="avatar-stack__avatar avatar-stack__avatar--more">
        +{{ hiddenCount }}
      </q-avatar>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { SlotMember } from 'src/types/meal-slot'

// Quién participa en una comida. El padre decide showNames (en xs solo círculos).
// El usuario actual lleva anillo y, con nombres, la marca "Tú".
interface MemberAvatarStackProps {
  members: SlotMember[]
  showNames: boolean
  max?: number
}

const props = withDefaults(defineProps<MemberAvatarStackProps>(), { max: 3 })

const visible = computed(() => props.members.slice(0, props.max))
const hiddenCount = computed(() => Math.max(0, props.members.length - props.max))

// "4 pasos", o "2/4 pasos" cuando viene doneSteps
function stepsText(member: SlotMember): string {
  const steps = member.assignedSteps
  const unit = steps === 1 ? 'paso' : 'pasos'
  return member.doneSteps === undefined
    ? `${steps} ${unit}`
    : `${member.doneSteps}/${steps} ${unit}`
}

function memberText(member: SlotMember): string {
  const name = member.isCurrentUser ? `${member.name} (tú)` : member.name
  return `${name} · ${stepsText(member)}`
}

// Un solo texto para lectores de pantalla, con todos los participantes
const ariaLabel = computed(() => `Participan: ${props.members.map(memberText).join(', ')}`)
</script>

<style scoped>
.avatar-stack {
  display: flex;
  align-items: center;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.avatar-stack__item {
  display: flex;
  min-width: 0;
}

.avatar-stack:not(.avatar-stack--names) .avatar-stack__item + .avatar-stack__item {
  margin-left: -8px;
}

.avatar-stack__avatar {
  color: var(--text-accent);
  background: var(--bg-accent);
  font-size: 13px;
  font-weight: 600;
}

.avatar-stack:not(.avatar-stack--names) .avatar-stack__avatar {
  border: 2px solid #fff;
}

.body--dark .avatar-stack:not(.avatar-stack--names) .avatar-stack__avatar {
  border-color: var(--q-dark-page);
}

.avatar-stack__item--me .avatar-stack__avatar {
  box-shadow: 0 0 0 2px var(--border-accent);
}

.avatar-stack__avatar--more {
  color: var(--text-neutral);
  background: var(--bg-neutral);
}

.avatar-stack--names {
  flex-wrap: wrap;
  gap: 6px;
}

.avatar-stack__chip {
  max-width: 100%;
  margin: 0;
  color: var(--text-neutral);
  background: var(--bg-neutral);
}

.avatar-stack__name {
  min-width: 0;
  max-width: 14ch;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.avatar-stack__me {
  margin-left: 4px;
  color: var(--text-accent);
  background: var(--bg-accent);
}

.avatar-stack__steps {
  margin-left: 4px;
  white-space: nowrap;
}
</style>
