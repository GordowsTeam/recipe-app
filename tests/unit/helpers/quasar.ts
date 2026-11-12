import { config } from '@vue/test-utils'
import { Quasar } from 'quasar'

// Los q-* se auto-importan (plugin de Quasar en vitest.config.ts); aquí solo
// se instala Quasar en cada mount. Importar este archivo antes de montar.
config.global.plugins.push([Quasar, {}])
