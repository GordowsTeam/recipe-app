import { afterEach, describe, expect, it, vi } from 'vitest'
import { DAY_PRESETS, MOCK_SLOT_IDS } from 'src/mocks/home-slots.mock'

// Plan del día de los mocks (src/mocks/scenario.ts) y sus controles para el
// DevPanel (src/mocks/controls.ts). scenario.ts lee la URL y localStorage al
// cargar, así que cada caso lo importa de nuevo.
async function load() {
  vi.resetModules()
  const scenario = await import('src/mocks/scenario')
  const { mockDayControls } = await import('src/mocks/controls')
  return { scenario, controls: mockDayControls }
}

const KEY = 'numa-test-scenario'
const ids = MOCK_SLOT_IDS

afterEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('plan del día de los mocks', () => {
  it('sin nada guardado usa por_defecto', async () => {
    const { scenario } = await load()
    expect(scenario.activeMockPreset()).toBe('por_defecto')
  })

  it('?scenario= sigue aceptando presets y se guarda', async () => {
    window.history.replaceState(null, '', '/spa/?scenario=dia_rescate')
    const { scenario } = await load()
    expect(scenario.activeMockPreset()).toBe('dia_rescate')
    expect(scenario.parseStoredPlan(localStorage.getItem(KEY))).toEqual(
      DAY_PRESETS.dia_rescate.plan,
    )
  })

  it('acepta el id de un preset guardado (formato de yarn shots)', async () => {
    localStorage.setItem(KEY, 'dia_prep')
    const { scenario } = await load()
    expect(scenario.activeMockPlan()).toEqual(DAY_PRESETS.dia_prep.plan)
  })

  it('cambiar una comida no toca las demás, pasa a "Personalizado" y sobrevive a recargar', async () => {
    localStorage.setItem(KEY, 'dia_normal')
    const first = await load()
    first.controls.setMealScript(ids.lunch, 'done')
    expect(first.scenario.activeMockPlan()).toEqual({
      ...DAY_PRESETS.dia_normal.plan,
      [ids.lunch]: 'done',
    })
    expect(first.controls.activePreset()).toBeNull()

    const reloaded = await load() // simula recargar la página
    expect(reloaded.scenario.activeMockPlan()[ids.lunch]).toBe('done')
    expect(reloaded.scenario.activeMockPlan()[ids.breakfast]).toBe('ready_shared')
    expect(reloaded.controls.activePreset()).toBeNull()
  })

  it('volver al guion del preset lo reconoce de nuevo', async () => {
    localStorage.setItem(KEY, 'dia_normal')
    const { controls } = await load()
    controls.setMealScript(ids.lunch, 'done')
    controls.setMealScript(ids.lunch, 'delayed')
    expect(controls.activePreset()).toBe('dia_normal')
  })

  it('elegir un preset reemplaza el plan completo', async () => {
    const { scenario, controls } = await load()
    controls.setMealScript(ids.dinner, 'done')
    controls.setTemporaryMeal(ids.snack, true)
    controls.setPreset('dia_prep')
    expect(scenario.activeMockPlan()).toEqual(DAY_PRESETS.dia_prep.plan)
    expect(controls.activePreset()).toBe('dia_prep')
  })

  it('el Lonche se agrega y se quita, y aparece en las filas en orden de hora', async () => {
    const { controls } = await load()
    expect(controls.meals().map((m) => m.slotId)).not.toContain(ids.snack)
    controls.setTemporaryMeal(ids.snack, true)
    expect(controls.meals().map((m) => m.label)).toEqual([
      'Desayuno',
      'Brunch',
      'Comida',
      'Lonche',
      'Cena',
    ])
    expect(controls.meals().find((m) => m.slotId === ids.snack)).toMatchObject({
      clock: '17:30',
      temporary: true,
      scriptId: 'unplanned',
    })
    controls.setTemporaryMeal(ids.snack, false)
    expect(controls.meals().map((m) => m.slotId)).not.toContain(ids.snack)
    expect(controls.activePreset()).toBe('por_defecto')
  })

  it('quitar el Lonche de dia_rescate lo deja como Personalizado', async () => {
    localStorage.setItem(KEY, 'dia_rescate')
    const { controls } = await load()
    controls.setTemporaryMeal(ids.snack, false)
    expect(controls.activePreset()).toBeNull()
  })

  it('un cambio desde el panel quita ?scenario= de la URL', async () => {
    window.history.replaceState(null, '', '/spa/?scenario=dia_normal&x=1')
    const { controls } = await load()
    controls.setMealScript(ids.brunch, 'done')
    expect(window.location.search).toBe('?x=1')
  })

  it('ignora guiones o comidas desconocidos en lo guardado', async () => {
    const { scenario } = await load()
    const raw = JSON.stringify({
      plan: { [ids.lunch]: 'done', [ids.dinner]: 'inventado', 'slot-x': 'done' },
    })
    expect(scenario.parseStoredPlan(raw)).toEqual({ [ids.lunch]: 'done' })
    expect(scenario.parseStoredPlan('{roto')).toBeNull()
  })

  it('cada guion tiene nombre en español', async () => {
    const { controls } = await load()
    expect(controls.scripts).toHaveLength(13)
    expect(controls.scripts.find((s) => s.id === 'skipped_ate_out')?.label).toBe('Comió fuera')
  })
})
