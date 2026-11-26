import { defineRouter } from '#q-app/wrappers'
import {
  createMemoryHistory,
  createRouter,
  createWebHashHistory,
  createWebHistory,
  type RouteRecordNameGeneric,
} from 'vue-router'
import routes from './routes'
import { isPageEnabled } from 'src/composables/useFeatureFlags'
import { mainNavItems, pageForRoute } from 'src/config/navigation'
import { isMockAuthActive } from 'src/utils/test-auth'

interface JwtPayload {
  exp?: number
}

const clearAuthTokens = (): void => {
  localStorage.removeItem('access_token')
  localStorage.removeItem('id_token')
  localStorage.removeItem('refresh_token')
  localStorage.removeItem('expires_at')
}

const isPageDisabled = (routeName: RouteRecordNameGeneric | null | undefined): boolean => {
  if (typeof routeName !== 'string') return false
  const page = pageForRoute(routeName)
  return page !== undefined && !isPageEnabled(page)
}

const hasValidSession = (): boolean => {
  const token = localStorage.getItem('id_token')
  if (!token) return false

  try {
    const payloadBase64 = token.split('.')[1]
    if (!payloadBase64) {
      clearAuthTokens()
      return false
    }
    const payload = JSON.parse(atob(payloadBase64)) as JwtPayload
    if (!payload.exp) {
      clearAuthTokens()
      return false
    }

    const nowInSeconds = Math.floor(Date.now() / 1000)
    const isValid = payload.exp > nowInSeconds
    if (!isValid) clearAuthTokens()
    return isValid
  } catch {
    clearAuthTokens()
    return false
  }
}

/*
 * If not building with SSR mode, you can
 * directly export the Router instantiation;
 *
 * The function below can be async too; either use
 * async/await or return a Promise which resolves
 * with the Router instance.
 */

export default defineRouter(function (/* { store, ssrContext } */) {
  const createHistory = process.env.SERVER
    ? createMemoryHistory
    : process.env.VUE_ROUTER_MODE === 'history'
      ? createWebHistory
      : createWebHashHistory

  const Router = createRouter({
    scrollBehavior: () => ({ left: 0, top: 0 }),
    routes,

    // Leave this as is and make changes in quasar.conf.js instead!
    // quasar.conf.js -> build -> vueRouterMode
    // quasar.conf.js -> build -> publicPath
    history: createHistory(process.env.VUE_ROUTER_BASE ?? '/'),
  })

  Router.beforeEach((to, from, next) => {
    // Sesión simulada (solo test, src/utils/test-auth.ts): no se pasa por Cognito
    const isAuthenticated = isMockAuthActive() || hasValidSession()
    if (to.path === '/auth/callback') {
      next()
    } else if (to.path === '/login' && isAuthenticated) {
      next('/')
    } else if (to.path !== '/login' && !isAuthenticated) {
      next('/login')
    } else if (isPageDisabled(to.name)) {
      // Página apagada por feature flag: a la primera página activa del menú
      const fallback = mainNavItems.find((item) => isPageEnabled(item.page))
      next({ name: fallback?.routeName ?? 'page-unavailable' })
    } else {
      next()
    }
  })

  return Router
})
