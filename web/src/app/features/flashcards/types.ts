export interface FlashcardAudio {
  provider: string
  fileId: string
  name: string
  mimeType: string
  sizeBytes: number
}

export interface Flashcard {
  id: string
  deckId: string | null
  front: string
  back: string
  dueDate: string
  intervalDays: number
  easeFactor: number
  repetitions: number
  lastReviewedAt: string | null
  audio: FlashcardAudio | null
}

export interface FlashcardDeck {
  id: string
  name: string
  description: string | null
  cards: Flashcard[]
  dueCount: number
}
