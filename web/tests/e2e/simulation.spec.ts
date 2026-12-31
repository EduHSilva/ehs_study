import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { mockApi, signIn } from './support/mockApi'
import type { Folder, MockSimulation, MockState } from './support/mockApi'

const FOLDER = {
  id: 'folder-1',
  name: 'Biologia',
  notes: [{ id: 'note-1', folderId: 'folder-1', title: 'Mitose', content: 'Divisão celular' }]
}

async function openSimulation(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Simulado IA' }).click()
  await expect(page.getByRole('heading', { name: 'Simulado por IA', level: 1 })).toBeVisible()
}

test('gera simulado, envia respostas e exibe a tentativa no histórico', async ({ page }) => {
  const state: MockState = { folders: [FOLDER], simulations: [] }
  await signIn(page)
  await mockApi(page, state)
  await openSimulation(page)

  await page.getByRole('checkbox', { name: 'Biologia 1' }).check()
  await page.getByLabel('Quantidade de questões').fill('2')
  await page.getByRole('button', { name: 'Gerar simulado' }).click()

  await expect(page.locator('.questions .question')).toHaveCount(2)
  await page.locator('.question').nth(0).locator('.opt').nth(0).click()
  await page.locator('.question').nth(1).locator('.opt').nth(1).click()
  await page.getByRole('button', { name: 'Corrigir' }).click()

  await expect(page.locator('.score')).toHaveText('Resultado: 1/2')
  await expect(page.locator('.attempt-row')).toHaveCount(1)
  await expect(page.locator('.history-row')).toHaveCount(1)
  await expect(page.locator('.history-row')).toContainText('Tentativas: 1 · Melhor: 1/2 · Última: 1/2')

  const submitRequest = state.requests?.find(
    entry => entry.method === 'POST' && entry.path === '/study/simulations/simulation-10/attempts'
  )
  expect(submitRequest?.body).toEqual({ answers: [0, 1] })
})

test('permite selecionar uma subpasta como fonte do simulado', async ({ page }) => {
  const folder: Folder = {
    id: 'folder-1',
    name: 'Biologia',
    notes: [{ id: 'note-1', folderId: 'folder-1', title: 'Mitose', content: 'Divisão celular' }],
    subfolders: [
      {
        id: 'folder-1-1',
        name: 'Citologia',
        parentId: 'folder-1',
        notes: [{ id: 'note-2', folderId: 'folder-1-1', title: 'Membrana', content: 'Transporte celular' }]
      }
    ]
  }
  const state: MockState = { folders: [folder], simulations: [] }
  await signIn(page)
  await mockApi(page, state)
  await openSimulation(page)

  await expect(page.getByRole('checkbox', { name: 'Biologia 1' })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Citologia 1' }).check()
  await page.getByRole('button', { name: 'Gerar simulado' }).click()

  await expect(page.locator('.questions .question')).toHaveCount(5)
  const generateRequest = state.requests?.find(
    entry => entry.method === 'POST' && entry.path === '/study/simulations/generate'
  )
  expect(generateRequest?.body).toMatchObject({ folderIds: ['folder-1-1'] })
})

test('abre simulado salvo com o último resultado, refaz e exclui do histórico', async ({ page }) => {
  const simulation: MockSimulation = {
    id: 'simulation-1',
    title: 'Simulado de História',
    difficulty: 'hard',
    questionCount: 2,
    createdAt: new Date().toISOString(),
    questions: [
      { prompt: 'Pergunta 1?', options: ['A', 'B'], correctIndex: 0, explanation: null, sourceNoteTitle: null },
      { prompt: 'Pergunta 2?', options: ['A', 'B'], correctIndex: 1, explanation: null, sourceNoteTitle: null }
    ],
    attempts: [{
      id: 'attempt-1',
      simulationId: 'simulation-1',
      correct: 1,
      total: 2,
      answers: [0, 0],
      submittedAt: new Date().toISOString()
    }]
  }
  const state: MockState = { folders: [], simulations: [simulation] }
  await signIn(page)
  await mockApi(page, state)
  await openSimulation(page)

  await expect(page.locator('.history-row')).toHaveCount(1)
  await page.locator('.history-row').getByRole('button', { name: 'Abrir' }).click()
  await expect(page.locator('.score')).toHaveText('Resultado: 1/2')
  await expect(page.locator('.question').nth(1).locator('.opt').nth(0)).toHaveClass(/wrong/)

  await page.getByRole('button', { name: 'Refazer' }).click()
  await expect(page.locator('.score')).toHaveCount(0)
  await page.locator('.question').nth(0).locator('.opt').nth(0).click()
  await page.locator('.question').nth(1).locator('.opt').nth(1).click()
  await page.getByRole('button', { name: 'Corrigir' }).click()

  await expect(page.locator('.score')).toHaveText('Resultado: 2/2')
  await expect(page.locator('.attempt-row')).toHaveCount(2)

  page.once('dialog', dialog => dialog.accept())
  await page.locator('.history-row').getByRole('button', { name: 'Excluir' }).click()

  await expect(page.getByText('Nenhum simulado salvo ainda.')).toBeVisible()
  expect(state.simulations).toHaveLength(0)
})
