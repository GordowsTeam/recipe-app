import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// scripts/check-dist.mjs detecta mocks en el build por el centinela de
// src/mocks/sentinel.ts. Solo funciona si cada archivo de src/mocks lo importa.
const MOCKS_DIR = join(process.cwd(), 'src/mocks')

function walk(folder: string): string[] {
  return readdirSync(folder).flatMap((entry) => {
    const path = join(folder, entry)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}

const files = walk(MOCKS_DIR)
  .filter((file) => /\.(ts|js)$/.test(file) && !file.endsWith('sentinel.ts'))
  .map((file) => relative(process.cwd(), file).replace(/\\/g, '/'))

describe('centinela de los mocks', () => {
  it('hay archivos de mocks que revisar', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it.each(files)('%s importa src/mocks/sentinel', (file) => {
    const source = readFileSync(join(process.cwd(), file), 'utf-8')
    expect(source).toMatch(/^import 'src\/mocks\/sentinel'$/m)
  })
})
