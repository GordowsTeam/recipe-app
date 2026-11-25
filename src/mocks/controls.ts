import 'src/mocks/sentinel'
import type { MockControls } from 'src/utils/mock-controls'
import { DAY_PRESET_IDS, DAY_PRESETS } from 'src/mocks/home-slots.mock'
import { activeMockPreset, setMockPreset } from 'src/mocks/scenario'

// Controles del día de los mocks que boot/msw.ts registra para el DevPanel
// (src/utils/mock-controls.ts)
export const mockDayControls: MockControls = {
  presets: DAY_PRESET_IDS.map((id) => ({ id, clock: DAY_PRESETS[id].clock })),
  activePreset: activeMockPreset,
  setPreset: (id) => {
    const preset = DAY_PRESET_IDS.find((candidate) => candidate === id)
    if (preset) setMockPreset(preset)
  },
}
