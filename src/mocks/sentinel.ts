// Centinela de los datos de los mocks (solo test).
//
// Cada archivo de src/mocks lo importa por efecto (`import 'src/mocks/sentinel'`;
// tests/unit/mock-sentinel.test.ts lo verifica). La asignación a globalThis es un
// efecto observable: ni el tree-shaking ni el minificador pueden quitarla
// mientras algún módulo de mocks llegue al bundle. scripts/check-dist.mjs busca
// la cadena en dist/ y falla si la encuentra. Así no importa qué dato concreto se
// filtre (un objeto, una función, un texto): si entra cualquier módulo de mocks,
// entra el centinela.

export const MOCK_DATA_SENTINEL = 'NUMA_MOCK_DATA_SENTINEL_7f3c'
;(globalThis as { __numaMockData?: string }).__numaMockData = MOCK_DATA_SENTINEL
