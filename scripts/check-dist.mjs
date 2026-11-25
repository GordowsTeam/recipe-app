// Verifica que un build de staging/producción no traiga código de pruebas.
// Uso: node scripts/check-dist.mjs <carpeta-del-build>   (ej. dist/spa)
// Sale con código 1 si encuentra alguna cadena prohibida, el centinela de los
// mocks o mockServiceWorker.js.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

// Claves de localStorage y nombres que solo existen en test
const FORBIDDEN_STRINGS = [
  'DevPanel',
  'numa-test-overrides',
  'numa-test-clock',
  'numa-test-scenario',
  'numa-test-auth',
]
const FORBIDDEN_FILES = ['mockServiceWorker.js']
const TEXT_FILE = /\.(js|mjs|cjs|css|html|json|map|txt|svg|webmanifest)$/i

// Centinela de los datos de los mocks: cada archivo de src/mocks importa
// src/mocks/sentinel.ts por efecto, así que si cualquier módulo de mocks llega
// al bundle, llega esta cadena. Se lee del propio archivo (una sola fuente).
const SENTINEL_FILE = join(dirname(fileURLToPath(import.meta.url)), '../src/mocks/sentinel.ts')
const sentinelMatch = /MOCK_DATA_SENTINEL = '([^']+)'/.exec(readFileSync(SENTINEL_FILE, 'utf-8'))
if (!sentinelMatch) {
  console.error(`✖ No encontré MOCK_DATA_SENTINEL en ${SENTINEL_FILE}`)
  process.exit(2)
}
const MOCK_DATA_SENTINEL = sentinelMatch[1]
const dir = process.argv[2]
if (!dir) {
  console.error('Uso: node scripts/check-dist.mjs <carpeta-del-build>')
  process.exit(2)
}

let files
try {
  files = walk(dir)
} catch {
  console.error(`✖ No existe la carpeta del build: ${dir}`)
  process.exit(2)
}

const problems = []
for (const file of files) {
  const rel = relative(dir, file)
  const name = rel.split(/[\\/]/).pop()
  if (FORBIDDEN_FILES.includes(name)) problems.push(`${rel}: archivo de mocks en el build`)
  if (!TEXT_FILE.test(file)) continue
  const content = readFileSync(file, 'utf-8')
  for (const needle of FORBIDDEN_STRINGS) {
    if (content.includes(needle)) problems.push(`${rel}: contiene "${needle}"`)
  }
  if (content.includes(MOCK_DATA_SENTINEL)) {
    problems.push(`${rel}: contiene datos de mocks (centinela de src/mocks/sentinel.ts)`)
  }
}

if (problems.length > 0) {
  console.error(`✖ El build en ${dir} contiene código de pruebas:`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

console.log(`✔ ${dir}: ${files.length} archivos revisados, sin código de pruebas`)

function walk(folder) {
  return readdirSync(folder).flatMap((entry) => {
    const path = join(folder, entry)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}
