import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, type Ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useNow } from 'src/composables/useNow'
import { clearClockOverride, setClockOverride } from 'src/utils/clock'

function mountWithNow(): { now: Ref<Date>; unmount: () => void } {
  let now!: Ref<Date>
  const wrapper = mount(
    defineComponent({
      setup() {
        now = useNow()
        return () => h('div')
      },
    }),
  )
  return { now, unmount: () => wrapper.unmount() }
}

describe('useNow', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-09T13:00:00-05:00'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('se actualiza cada 60 s', () => {
    const { now, unmount } = mountWithNow()
    const start = now.value.getTime()
    vi.advanceTimersByTime(59_999)
    expect(now.value.getTime()).toBe(start)
    vi.advanceTimersByTime(1)
    expect(now.value.getTime()).toBe(start + 60_000)
    unmount()
  })

  it('deja de actualizarse al desmontar', () => {
    const { now, unmount } = mountWithNow()
    unmount()
    const frozen = now.value.getTime()
    vi.advanceTimersByTime(180_000)
    expect(now.value.getTime()).toBe(frozen)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('toma la hora simulada del DevPanel al instante, sin esperar el intervalo', () => {
    vi.stubEnv('VITE_ENV', 'test')
    const { now, unmount } = mountWithNow()
    setClockOverride('frozen', '2026-11-09T20:30')
    expect([now.value.getHours(), now.value.getMinutes()]).toEqual([20, 30])
    clearClockOverride()
    expect(now.value.getTime()).toBe(Date.now())
    unmount()
    vi.unstubAllEnvs()
  })
})
