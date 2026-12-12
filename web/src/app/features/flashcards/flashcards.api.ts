import { httpClient, unwrap } from '../../composables/httpClient'
import type { DefaultResponse } from '../../composables/httpClient'
import type { Flashcard, FlashcardDeck } from './types'

const PAGE_SIZE = 100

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
}

interface DeckPayload {
  id: string
  name?: string | null
  description?: string | null
  cards?: CardPayload[] | null
  dueCount?: number | null
}

interface PagePayload<T> { items?: T[] }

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
    lastReviewedAt: p.lastReviewedAt ?? null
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

export async function createCard(deckId: string, front: string, back: string): Promise<Flashcard> {
  const payload = unwrap(await httpClient<DefaultResponse<CardPayload>>(`/study/flashcards/decks/${deckId}/cards`, {
    method: 'POST', body: JSON.stringify({ front, back })
  }))
  return toCard(payload)
}

export async function updateCard(id: string, patch: { front: string; back: string; dueDate?: string }): Promise<Flashcard> {
  const payload = unwrap(await httpClient<DefaultResponse<CardPayload>>(`/study/flashcards/cards/${id}`, {
    method: 'PUT', body: JSON.stringify(patch)
  }))
  return toCard(payload)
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
