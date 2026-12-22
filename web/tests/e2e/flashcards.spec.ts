import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { mockApi, signIn } from './support/mockApi'
import type { MockFlashcard, MockFlashcardDeck, MockState } from './support/mockApi'
import { mockGoogleDrive } from './support/mockGoogleDrive'

const pastDate = () => new Date(Date.now() - 86_400_000).toISOString()

const AUDIO_ONE = {
  provider: 'GOOGLE_DRIVE',
  fileId: 'drive-file-1',
  name: 'aula.mp3',
  mimeType: 'audio/mpeg',
  sizeBytes: 2048
}

const AUDIO_TWO = {
  provider: 'GOOGLE_DRIVE',
  fileId: 'drive-file-2',
  name: 'resumo.ogg',
  mimeType: 'audio/ogg',
  sizeBytes: 4096
}

const DRIVE_FILES = [
  { id: 'drive-file-1', name: 'aula.mp3', mimeType: 'audio/mpeg', sizeBytes: 2048 },
  { id: 'drive-file-2', name: 'resumo.ogg', mimeType: 'audio/ogg', sizeBytes: 4096 }
]

function deck(id: string, name: string): MockFlashcardDeck {
  return { id, name, description: null, cards: [], dueCount: 0 }
}

function card(id: string, deckId: string, audio: MockFlashcard['audio'] = null): MockFlashcard {
  return {
    id,
    deckId,
    front: 'Pergunta',
    back: 'Resposta',
    dueDate: pastDate(),
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    lastReviewedAt: null,
    audio
  }
}

async function openFlashcards(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Flashcards' }).click()
  await expect(page.getByRole('heading', { name: 'Flashcards', level: 1 })).toBeVisible()
}

test('cria cartão com áudio do Drive e exibe nome e tamanho na lista', async ({ page }) => {
  const state: MockState = {
    folders: [],
    flashcardDecks: [deck('deck-1', 'Biologia')],
    flashcards: []
  }
  await signIn(page)
  await mockApi(page, state)
  const drive = await mockGoogleDrive(page, DRIVE_FILES)

  await openFlashcards(page)
  await drive.queuePick('drive-file-1')

  await page.getByRole('button', { name: 'Anexar áudio do Drive' }).click()
  await expect(page.getByText('aula.mp3')).toBeVisible()
  await expect(page.getByText('2 KB · audio/mpeg')).toBeVisible()

  await page.getByPlaceholder('Pergunta / termo').fill('O que é mitose?')
  await page.getByPlaceholder('Resposta / definição').fill('Divisão celular')
  await page.getByRole('button', { name: 'Adicionar cartão' }).click()

  await expect(page.getByText('O que é mitose?')).toBeVisible()
  await expect(page.getByText('Áudio: aula.mp3 (2 KB)')).toBeVisible()

  const createRequest = state.requests?.find(
    entry => entry.method === 'POST' && entry.path === '/study/flashcards/decks/deck-1/cards'
  )
  const body = createRequest?.body as { audio?: unknown } | undefined
  expect(body?.audio).toEqual(AUDIO_ONE)
})

test('edita cartão sem reenviar áudio e remove o áudio pelo endpoint dedicado', async ({ page }) => {
  const state: MockState = {
    folders: [],
    flashcardDecks: [deck('deck-1', 'Biologia')],
    flashcards: [card('card-1', 'deck-1', AUDIO_ONE)]
  }
  await signIn(page)
  await mockApi(page, state)
  await mockGoogleDrive(page, DRIVE_FILES)

  await openFlashcards(page)
  await expect(page.getByText('Áudio: aula.mp3 (2 KB)')).toBeVisible()

  await page.locator('.flashcard-row').getByRole('button', { name: 'Editar' }).click()
  await page.locator('.flashcard-row').getByRole('textbox', { name: 'Frente' }).fill('Pergunta revisada')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()

  await expect(page.getByText('Pergunta revisada')).toBeVisible()
  const putRequest = state.requests?.find(
    entry => entry.method === 'PUT' && entry.path === '/study/flashcards/cards/card-1'
  )
  expect(putRequest).toBeTruthy()
  expect(Object.prototype.hasOwnProperty.call(putRequest?.body, 'audio')).toBe(false)

  await page.locator('.flashcard-row').getByRole('button', { name: 'Editar' }).click()
  await page.getByRole('button', { name: 'Remover' }).click()

  await expect(page.locator('.audio-chip')).toHaveCount(0)
  expect(state.flashcards?.[0].audio).toBeNull()
  expect(state.requests?.some(
    entry => entry.method === 'DELETE' && entry.path === '/study/flashcards/cards/card-1/audio'
  )).toBe(true)

  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByText('Áudio: aula.mp3 (2 KB)')).toHaveCount(0)
})

test('troca o áudio na edição enviando os novos metadados no PUT', async ({ page }) => {
  const state: MockState = {
    folders: [],
    flashcardDecks: [deck('deck-1', 'Biologia')],
    flashcards: [card('card-1', 'deck-1', AUDIO_ONE)]
  }
  await signIn(page)
  await mockApi(page, state)
  const drive = await mockGoogleDrive(page, DRIVE_FILES)

  await openFlashcards(page)
  await page.locator('.flashcard-row').getByRole('button', { name: 'Editar' }).click()
  await drive.queuePick('drive-file-2')
  await page.getByRole('button', { name: 'Trocar áudio' }).click()
  await expect(page.getByText('resumo.ogg')).toBeVisible()
  await page.getByRole('button', { name: 'Salvar alterações' }).click()

  await expect(page.getByText('Áudio: resumo.ogg (4 KB)')).toBeVisible()
  const putRequest = state.requests?.find(
    entry => entry.method === 'PUT' && entry.path === '/study/flashcards/cards/card-1'
  )
  const body = putRequest?.body as { audio?: unknown } | undefined
  expect(body?.audio).toEqual(AUDIO_TWO)
})

test('toca o áudio do cartão no modo de estudo via blob autenticado', async ({ page }) => {
  const state: MockState = {
    folders: [],
    flashcardDecks: [deck('deck-1', 'Biologia')],
    flashcards: [card('card-1', 'deck-1', AUDIO_ONE)]
  }
  await signIn(page)
  await mockApi(page, state)
  const drive = await mockGoogleDrive(page, DRIVE_FILES)

  await openFlashcards(page)
  await page.getByRole('button', { name: /Estudar/ }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Ouvir áudio' }).click()

  const audio = dialog.locator('audio.audio-element')
  await expect(audio).toHaveCount(1)
  await expect(audio).toHaveAttribute('src', /^blob:/)
  expect(drive.state.mediaRequests).toEqual(['drive-file-1'])
})

test('mostra Revincular quando o acesso ao Drive se perde e salva o novo arquivo', async ({ page }) => {
  const state: MockState = {
    folders: [],
    flashcardDecks: [deck('deck-1', 'Biologia')],
    flashcards: [card('card-1', 'deck-1', AUDIO_ONE)]
  }
  await signIn(page)
  await mockApi(page, state)
  const drive = await mockGoogleDrive(page, DRIVE_FILES)
  drive.state.mediaStatus['drive-file-1'] = 403

  await openFlashcards(page)
  await page.getByRole('button', { name: /Estudar/ }).click()

  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Ouvir áudio' }).click()
  await expect(dialog.getByText('Revincular')).toBeVisible()
  await expect(dialog.locator('audio.audio-element')).toHaveCount(0)

  await drive.queuePick('drive-file-2')
  await dialog.getByRole('button', { name: 'Revincular' }).click()

  await expect(dialog.getByRole('button', { name: 'Ouvir áudio' })).toBeVisible()
  const putRequest = state.requests?.find(
    entry => entry.method === 'PUT' && entry.path === '/study/flashcards/cards/card-1'
  )
  const body = putRequest?.body as { audio?: unknown } | undefined
  expect(body?.audio).toEqual(AUDIO_TWO)
  expect(state.flashcards?.[0].audio).toEqual(AUDIO_TWO)

  await dialog.getByRole('button', { name: 'Ouvir áudio' }).click()
  const audio = dialog.locator('audio.audio-element')
  await expect(audio).toHaveAttribute('src', /^blob:/)
  expect(drive.state.mediaRequests).toEqual(['drive-file-1', 'drive-file-2'])
})
