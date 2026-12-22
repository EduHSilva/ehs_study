import { computed, ref } from 'vue'
import { useI18n } from '../../composables/useI18n'
import { onSessionCacheReset } from '../../composables/useSessionCache'
import { createCard, createDeck, deleteCard, deleteDeck, getCards, getDecks, getDueCards, removeFlashcardAudio, reviewCard, updateCard, updateDeck } from './flashcards.api'
import type { Flashcard, FlashcardAudio, FlashcardDeck } from './types'

const decks = ref<FlashcardDeck[]>([])
const cards = ref<Flashcard[]>([])
const dueCards = ref<Flashcard[]>([])
const selectedDeckId = ref<string | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
let loaded = false
let inFlight: Promise<void> | null = null
let cacheEpoch = 0

onSessionCacheReset(() => {
  cacheEpoch += 1
  loaded = false
  inFlight = null
  decks.value = []
  cards.value = []
  dueCards.value = []
  selectedDeckId.value = null
  loading.value = true
  error.value = null
})

export function useFlashcards() {
  const { t } = useI18n()
  const saving = ref(false)
  const studying = ref(false)
  const studyIndex = ref(0)
  const revealed = ref(false)

  const selectedDeck = computed(() => decks.value.find(d => d.id === selectedDeckId.value) ?? null)
  const currentStudyCard = computed(() => dueCards.value[studyIndex.value] ?? null)
  const dueTotal = computed(() => decks.value.reduce((sum, d) => sum + (d.dueCount || 0), 0))

  const load = (): Promise<void> => {
    if (inFlight) return inFlight
    const epoch = cacheEpoch
    loading.value = !loaded
    error.value = null
    inFlight = (async () => {
      try {
        const [nextDecks, nextDue] = await Promise.all([getDecks(), getDueCards()])
        if (epoch !== cacheEpoch) return
        decks.value = nextDecks
        dueCards.value = nextDue
        if (!nextDecks.some(d => d.id === selectedDeckId.value)) {
          selectedDeckId.value = nextDecks[0]?.id ?? null
        }
        if (selectedDeckId.value) {
          const nextCards = await getCards(selectedDeckId.value)
          if (epoch !== cacheEpoch) return
          cards.value = nextCards
        } else {
          cards.value = []
        }
        loaded = true
      } catch {
        if (epoch !== cacheEpoch) return
        error.value = t('flashcardsLoadFailed')
      } finally {
        if (epoch === cacheEpoch) { loading.value = false; inFlight = null }
      }
    })()
    return inFlight
  }

  const selectDeck = async (id: string) => {
    selectedDeckId.value = id
    error.value = null
    try {
      cards.value = await getCards(id)
    } catch {
      error.value = t('flashcardsLoadFailed')
    }
  }

  const addDeck = async (name: string, description?: string) => {
    if (!name.trim()) { error.value = t('flashcardDeckNameRequired'); return false }
    saving.value = true; error.value = null
    try {
      const deck = await createDeck(name.trim(), description)
      decks.value.unshift(deck)
      selectedDeckId.value = deck.id
      cards.value = []
      return true
    } catch { error.value = t('flashcardDeckCreateFailed'); return false }
    finally { saving.value = false }
  }

  const editDeck = async (id: string, name: string, description?: string) => {
    if (!name.trim()) return false
    saving.value = true; error.value = null
    try {
      const updated = await updateDeck(id, name.trim(), description)
      const idx = decks.value.findIndex(d => d.id === id)
      if (idx >= 0) decks.value[idx] = { ...decks.value[idx], ...updated }
      return true
    } catch { error.value = t('flashcardDeckSaveFailed'); return false }
    finally { saving.value = false }
  }

  const removeDeck = async (id: string) => {
    error.value = null
    try {
      await deleteDeck(id)
      decks.value = decks.value.filter(d => d.id !== id)
      if (selectedDeckId.value === id) {
        selectedDeckId.value = decks.value[0]?.id ?? null
        cards.value = selectedDeckId.value ? await getCards(selectedDeckId.value) : []
      }
    } catch { error.value = t('flashcardDeckDeleteFailed') }
  }

  const addCard = async (front: string, back: string, audio?: FlashcardAudio | null) => {
    const deck = selectedDeck.value
    if (!deck) return false
    if (!front.trim() || !back.trim()) { error.value = t('flashcardFieldsRequired'); return false }
    saving.value = true; error.value = null
    try {
      const card = await createCard(deck.id, front.trim(), back.trim(), audio ?? undefined)
      cards.value.unshift(card)
      deck.dueCount = (deck.dueCount || 0) + 1
      dueCards.value = await getDueCards()
      return true
    } catch { error.value = t('flashcardCreateFailed'); return false }
    finally { saving.value = false }
  }

  const replaceCard = (updated: Flashcard) => {
    const ci = cards.value.findIndex(c => c.id === updated.id)
    if (ci >= 0) cards.value[ci] = updated
    const di = dueCards.value.findIndex(c => c.id === updated.id)
    if (di >= 0) dueCards.value[di] = updated
  }

  const editCard = async (id: string, front: string, back: string, dueDate?: string, audio?: FlashcardAudio) => {
    saving.value = true; error.value = null
    try {
      const updated = await updateCard(id, { front: front.trim(), back: back.trim(), dueDate, audio })
      replaceCard(updated)
      return true
    } catch { error.value = t('flashcardSaveFailed'); return false }
    finally { saving.value = false }
  }

  const removeCardAudio = async (id: string): Promise<Flashcard | null> => {
    error.value = null
    const existing = cards.value.find(c => c.id === id) ?? dueCards.value.find(c => c.id === id)
    try {
      await removeFlashcardAudio(id)
      cards.value = cards.value.map(c => (c.id === id ? { ...c, audio: null } : c))
      dueCards.value = dueCards.value.map(c => (c.id === id ? { ...c, audio: null } : c))
      return existing ? { ...existing, audio: null } : null
    } catch { error.value = t('flashcardAudioRemoveFailed'); return null }
  }

  const relinkCardAudio = async (card: Flashcard, audio: FlashcardAudio) => {
    saving.value = true; error.value = null
    try {
      const updated = await updateCard(card.id, { front: card.front, back: card.back, audio })
      replaceCard(updated)
      return true
    } catch { error.value = t('flashcardAudioSaveFailed'); return false }
    finally { saving.value = false }
  }

  const removeCard = async (id: string) => {
    error.value = null
    try {
      await deleteCard(id)
      cards.value = cards.value.filter(c => c.id !== id)
      dueCards.value = dueCards.value.filter(c => c.id !== id)
      const deck = selectedDeck.value
      if (deck) deck.dueCount = Math.max(0, (deck.dueCount || 0) - 1)
    } catch { error.value = t('flashcardDeleteFailed') }
  }

  const startStudy = async () => {
    error.value = null
    try {
      dueCards.value = await getDueCards()
      studyIndex.value = 0
      revealed.value = false
      studying.value = dueCards.value.length > 0
      if (!dueCards.value.length) error.value = t('flashcardsNoneDue')
    } catch { error.value = t('flashcardsLoadFailed') }
  }

  const reveal = () => { revealed.value = true }

  const answer = async (quality: 'again' | 'good') => {
    const card = currentStudyCard.value
    if (!card) return
    saving.value = true; error.value = null
    try {
      const updated = await reviewCard(card.id, quality)
      // update local copies
      const ci = cards.value.findIndex(c => c.id === updated.id)
      if (ci >= 0) cards.value[ci] = updated
      // remove from due queue for this session (it was reviewed now)
      dueCards.value.splice(studyIndex.value, 1)
      if (studyIndex.value >= dueCards.value.length) studyIndex.value = 0
      revealed.value = false
      // refresh deck counts
      const deckList = await getDecks()
      decks.value = deckList
      if (!dueCards.value.length) studying.value = false
    } catch { error.value = t('flashcardReviewFailed') }
    finally { saving.value = false }
  }

  const stopStudy = () => { studying.value = false; revealed.value = false; studyIndex.value = 0 }

  const formatDue = (iso: string) => {
    try { return new Date(iso).toLocaleDateString() } catch { return iso }
  }

  return {
    decks, cards, dueCards, selectedDeck, selectedDeckId, loading, saving, error,
    studying, revealed, currentStudyCard, dueTotal,
    load, selectDeck, addDeck, editDeck, removeDeck, addCard, editCard, removeCard,
    removeCardAudio, relinkCardAudio,
    startStudy, reveal, answer, stopStudy, formatDue
  }
}
