import { httpClient, unwrap } from '../../composables/httpClient'
import type { DefaultResponse } from '../../composables/httpClient'
import type { Flashcard, FlashcardAudio, FlashcardDeck } from './types'

const PAGE_SIZE = 100

interface AudioPayload {
  provider?: string | null
  fileId?: string | null
  name?: string | null
  mimeType?: string | null
  sizeBytes?: number | string | null
}

interface CardPayload {
  id: string
  deckId?: string | null
  front?: string | null
  back?: string | null
  dueDate?: string | null
  intervalDays?: number | null
  easeFactor?: number | null
  repetitions?: number | null
  lastReviewedAt?: string | null
  audio?: AudioPayload | null
}

interface DeckPayload {
  id: string
  name?: string | null
  description?: string | null
  cards?: CardPayload[] | null
  dueCount?: number | null
}

interface PagePayload<T> { items?: T[] }

function toAudio(p: AudioPayload | null | undefined): FlashcardAudio | null {
  if (!p || !p.provider || !p.fileId) return null
  const size = typeof p.sizeBytes === 'number' ? p.sizeBytes : Number(p.sizeBytes ?? 0)
  return {
    provider: p.provider,
    fileId: p.fileId,
    name: p.name ?? '',
    mimeType: p.mimeType ?? '',
    sizeBytes: Number.isFinite(size) ? size : 0
  }
}

function toCard(p: CardPayload): Flashcard {
  return {
    id: p.id,
    deckId: p.deckId ?? null,
    front: p.front ?? '',
    back: p.back ?? '',
    dueDate: p.dueDate ?? new Date().toISOString(),
    intervalDays: p.intervalDays ?? 0,
    easeFactor: p.easeFactor ?? 2.5,
    repetitions: p.repetitions ?? 0,
    lastReviewedAt: p.lastReviewedAt ?? null,
    audio: toAudio(p.audio)
  }
}

function toDeck(p: DeckPayload): FlashcardDeck {
  return {
    id: p.id,
    name: p.name ?? '',
    description: p.description ?? null,
    cards: (p.cards ?? []).map(toCard),
    dueCount: p.dueCount ?? 0
  }
}

export async function getDecks(): Promise<FlashcardDeck[]> {
  const res = await httpClient<DefaultResponse<PagePayload<DeckPayload>>>(`/study/flashcards/decks?page=0&size=${PAGE_SIZE}`)
  return (unwrap(res).items ?? []).map(toDeck)
}

export async function createDeck(name: string, description?: string): Promise<FlashcardDeck> {
  const payload = unwrap(await httpClient<DefaultResponse<DeckPayload>>('/study/flashcards/decks', {
    method: 'POST', body: JSON.stringify({ name, description: description || null })
  }))
  return toDeck(payload)
}

export async function updateDeck(id: string, name: string, description?: string): Promise<FlashcardDeck> {
  const payload = unwrap(await httpClient<DefaultResponse<DeckPayload>>(`/study/flashcards/decks/${id}`, {
    method: 'PUT', body: JSON.stringify({ name, description: description || null })
  }))
  return toDeck(payload)
}

export async function deleteDeck(id: string): Promise<void> {
  await httpClient<DefaultResponse<null>>(`/study/flashcards/decks/${id}`, { method: 'DELETE' })
}

export async function getCards(deckId: string): Promise<Flashcard[]> {
  const res = await httpClient<DefaultResponse<PagePayload<CardPayload>>>(`/study/flashcards/decks/${deckId}/cards?page=0&size=500`)
  return (unwrap(res).items ?? []).map(toCard)
}

export async function getDueCards(): Promise<Flashcard[]> {
  const res = await httpClient<DefaultResponse<PagePayload<CardPayload>>>(`/study/flashcards/due?page=0&size=500`)
  return (unwrap(res).items ?? []).map(toCard)
}

export async function createCard(deckId: string, front: string, back: string, audio?: FlashcardAudio): Promise<Flashcard> {
  const body: { front: string; back: string; audio?: FlashcardAudio } = { front, back }
  if (audio) body.audio = audio
  const payload = unwrap(await httpClient<DefaultResponse<CardPayload>>(`/study/flashcards/decks/${deckId}/cards`, {
    method: 'POST', body: JSON.stringify(body)
  }))
  return toCard(payload)
}

export async function updateCard(id: string, patch: { front: string; back: string; dueDate?: string; audio?: FlashcardAudio }): Promise<Flashcard> {
  const body: { front: string; back: string; dueDate?: string; audio?: FlashcardAudio } = { front: patch.front, back: patch.back }
  if (patch.dueDate) body.dueDate = patch.dueDate
  if (patch.audio) body.audio = patch.audio
  const payload = unwrap(await httpClient<DefaultResponse<CardPayload>>(`/study/flashcards/cards/${id}`, {
    method: 'PUT', body: JSON.stringify(body)
  }))
  return toCard(payload)
}

export async function removeFlashcardAudio(cardId: string): Promise<void> {
  await httpClient<DefaultResponse<null>>(`/study/flashcards/cards/${cardId}/audio`, { method: 'DELETE' })
}

export async function reviewCard(id: string, quality: 'again' | 'good'): Promise<Flashcard> {
  const payload = unwrap(await httpClient<DefaultResponse<CardPayload>>(`/study/flashcards/cards/${id}/review`, {
    method: 'POST', body: JSON.stringify({ quality })
  }))
  return toCard(payload)
}

export async function deleteCard(id: string): Promise<void> {
  await httpClient<DefaultResponse<null>>(`/study/flashcards/cards/${id}`, { method: 'DELETE' })
}
