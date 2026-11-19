import { setupWorker } from 'msw/browser'
import { homeHandlers } from './handlers/home.handler'
import { recipeHandlers } from './handlers/recipe.handler'
import { installScenarioClock } from './scenario'

// ?scenario=... mueve el reloj antes de que arranque la app (ver scenario.ts)
installScenarioClock()

export const worker = setupWorker(...homeHandlers, ...recipeHandlers)
