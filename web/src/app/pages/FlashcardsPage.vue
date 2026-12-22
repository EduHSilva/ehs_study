<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import PageSkeleton from '../components/PageSkeleton.vue'
import ThemeToggle from '../components/ThemeToggle.vue'
import LanguageToggle from '../components/LanguageToggle.vue'
import { useI18n } from '../composables/useI18n'
import type { AppPage } from '../composables/useNavigation'
import { useFlashcards } from '../features/flashcards/useFlashcards'
import type { Flashcard, FlashcardAudio } from '../features/flashcards/types'
import { formatAudioSize } from '../features/flashcards/driveAudio.api'
import FlashcardAudioPicker from '../features/flashcards/FlashcardAudioPicker.vue'
import FlashcardAudioPlayer from '../features/flashcards/FlashcardAudioPlayer.vue'

defineEmits<{ navigate: [page: AppPage] }>()
const { t } = useI18n()
const {
  decks, cards, dueCards, selectedDeck, selectedDeckId, loading, saving, error,
  studying, revealed, currentStudyCard, dueTotal,
  load, selectDeck, addDeck, editDeck, removeDeck, addCard, editCard, removeCard,
  removeCardAudio, relinkCardAudio,
  startStudy, reveal, answer, stopStudy, formatDue
} = useFlashcards()

const deckName = ref('')
const deckDesc = ref('')
const front = ref('')
const back = ref('')
const newAudio = ref<FlashcardAudio | null>(null)
const editingDeckId = ref<string | null>(null)
const editingCard = ref<Flashcard | null>(null)
const editFront = ref('')
const editBack = ref('')
const editDue = ref('')
const editAudio = ref<FlashcardAudio | null>(null)

onMounted(load)

watch(selectedDeckId, () => { editingCard.value = null; editAudio.value = null })

const submitDeck = async () => {
  if (editingDeckId.value) {
    const ok = await editDeck(editingDeckId.value, deckName.value, deckDesc.value)
    if (ok) { editingDeckId.value = null; deckName.value = ''; deckDesc.value = '' }
  } else {
    const ok = await addDeck(deckName.value, deckDesc.value)
    if (ok) { deckName.value = ''; deckDesc.value = '' }
  }
}
const beginEditDeck = () => {
  if (!selectedDeck.value) return
  editingDeckId.value = selectedDeck.value.id
  deckName.value = selectedDeck.value.name
  deckDesc.value = selectedDeck.value.description ?? ''
}
const cancelEditDeck = () => { editingDeckId.value = null; deckName.value = ''; deckDesc.value = '' }

const submitCard = async () => {
  const ok = await addCard(front.value, back.value, newAudio.value)
  if (ok) { front.value = ''; back.value = ''; newAudio.value = null }
}

const beginEditCard = (card: Flashcard) => {
  editingCard.value = card
  editFront.value = card.front
  editBack.value = card.back
  editAudio.value = null
  const d = new Date(card.dueDate)
  editDue.value = isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
}
const cancelEditCard = () => { editingCard.value = null; editAudio.value = null }
const saveCardEdit = async () => {
  if (!editingCard.value) return
  const dueDate = editDue.value ? new Date(editDue.value + 'T00:00:00').toISOString() : undefined
  const ok = await editCard(editingCard.value.id, editFront.value, editBack.value, dueDate, editAudio.value ?? undefined)
  if (ok) { editingCard.value = null; editAudio.value = null }
}
const removeEditAudio = async () => {
  if (!editingCard.value) return
  if (editAudio.value) { editAudio.value = null; return }
  const updated = await removeCardAudio(editingCard.value.id)
  if (updated) editingCard.value = updated
}
const relinkStudyAudio = async (audio: FlashcardAudio) => {
  const card = currentStudyCard.value
  if (!card) return
  await relinkCardAudio(card, audio)
}
</script>

<template>
  <section class="content">
    <header class="page-header">
      <div>
        <h1>{{ t('flashcardsTitle') }}</h1>
        <p>{{ t('flashcardsSubtitle') }}</p>
      </div>
      <div class="header-actions">
        <button class="button secondary" type="button" :disabled="loading" @click="startStudy">
          {{ t('flashcardsStudy') }} <span v-if="dueTotal" class="badge">{{ dueTotal }}</span>
        </button>
        <LanguageToggle /><ThemeToggle />
      </div>
    </header>

    <p v-if="error" class="sync-error">{{ error }} <button @click="load">{{ t('retry') }}</button></p>
    <PageSkeleton v-if="loading" layout="split" :label="t('flashcardsLoading')" />

    <div v-else class="fc-layout">
      <article class="card">
        <div class="card-title"><h2>{{ t('flashcardDecks') }}</h2></div>
        <form class="stack" @submit.prevent="submitDeck">
          <input v-model="deckName" :placeholder="t('flashcardDeckNamePlaceholder')" :aria-label="t('flashcardDeckName')" maxlength="120" />
          <input v-model="deckDesc" :placeholder="t('flashcardDeckDescPlaceholder')" :aria-label="t('flashcardDeckDesc')" maxlength="500" />
          <div class="row">
            <button class="button" type="submit" :disabled="saving">{{ editingDeckId ? t('saveChangesAction') : t('flashcardNewDeck') }}</button>
            <button v-if="editingDeckId" class="link" type="button" @click="cancelEditDeck">{{ t('cancelAction') }}</button>
          </div>
        </form>
        <p v-if="!decks.length" class="empty-note">{{ t('flashcardsNoDecks') }}</p>
        <button v-for="deck in decks" :key="deck.id" class="deck-row" :class="{ selected: deck.id === selectedDeckId }" @click="selectDeck(deck.id)">
          <span class="deck-name">{{ deck.name }}</span>
          <small v-if="deck.dueCount" class="due-pill">{{ deck.dueCount }}</small>
        </button>
      </article>

      <article class="card">
        <div class="card-title">
          <div>
            <h2>{{ selectedDeck?.name ?? t('flashcardCards') }}</h2>
            <small v-if="selectedDeck" class="muted">{{ t('flashcardCardCount', { count: cards.length }) }}</small>
          </div>
          <div v-if="selectedDeck" class="row">
            <button class="link" type="button" @click="beginEditDeck">{{ t('editAction') }}</button>
            <button class="link danger" type="button" @click="removeDeck(selectedDeck.id)">{{ t('deleteAction') }}</button>
          </div>
        </div>

        <template v-if="selectedDeck">
          <form class="stack card-form" @submit.prevent="submitCard">
            <label class="field"><span>{{ t('flashcardFront') }}</span><textarea v-model="front" rows="2" :placeholder="t('flashcardFrontPlaceholder')" /></label>
            <label class="field"><span>{{ t('flashcardBack') }}</span><textarea v-model="back" rows="2" :placeholder="t('flashcardBackPlaceholder')" /></label>
            <FlashcardAudioPicker :audio="newAudio" :busy="saving" @select="newAudio = $event" @remove="newAudio = null" />
            <div><button class="button" type="submit" :disabled="saving">{{ t('flashcardAddCard') }}</button></div>
          </form>

          <p v-if="!cards.length" class="empty-note">{{ t('flashcardsNoCards') }}</p>
          <div v-for="card in cards" :key="card.id" class="flashcard-row">
            <template v-if="editingCard?.id === card.id">
              <div class="stack" style="width:100%">
                <textarea v-model="editFront" rows="2" :aria-label="t('flashcardFront')" />
                <textarea v-model="editBack" rows="2" :aria-label="t('flashcardBack')" />
                <label class="field inline"><span>{{ t('flashcardDueDate') }}</span><input v-model="editDue" type="date" /></label>
                <FlashcardAudioPicker :audio="editAudio ?? editingCard.audio" :busy="saving" @select="editAudio = $event" @remove="removeEditAudio" />
                <div class="row">
                  <button class="button" type="button" :disabled="saving" @click="saveCardEdit">{{ t('saveChangesAction') }}</button>
                  <button class="link" type="button" @click="cancelEditCard">{{ t('cancelAction') }}</button>
                </div>
              </div>
            </template>
            <template v-else>
              <div class="flashcard-text">
                <strong>{{ card.front }}</strong>
                <p>{{ card.back }}</p>
                <small class="muted">{{ t('flashcardDueLabel') }}: {{ formatDue(card.dueDate) }} · {{ t('flashcardInterval', { days: card.intervalDays }) }}</small>
                <small v-if="card.audio" class="muted audio-line">{{ t('flashcardAudioAttached', { name: card.audio.name, size: formatAudioSize(card.audio.sizeBytes) }) }}</small>
              </div>
              <div class="row">
                <button class="link" type="button" @click="beginEditCard(card)">{{ t('editAction') }}</button>
                <button class="link danger" type="button" @click="removeCard(card.id)">{{ t('deleteAction') }}</button>
              </div>
            </template>
          </div>
        </template>
        <p v-else class="empty-note">{{ t('flashcardsSelectDeck') }}</p>
      </article>
    </div>

    <div v-if="studying && currentStudyCard" class="modal-backdrop" @keydown.esc.stop="stopStudy">
      <div class="modal study-modal" role="dialog" aria-modal="true" aria-labelledby="study-title">
        <div class="study-head">
          <h2 id="study-title">{{ t('flashcardsStudyMode') }}</h2>
          <small class="muted">{{ t('flashcardsRemaining', { count: dueCards.length }) }}</small>
        </div>
        <p v-if="error" class="form-error study-error">{{ error }}</p>
        <div class="study-card">
          <p class="study-label">{{ t('flashcardFront') }}</p>
          <p class="study-text">{{ currentStudyCard.front }}</p>
          <FlashcardAudioPlayer
            v-if="currentStudyCard.audio"
            :audio="currentStudyCard.audio"
            @relink="relinkStudyAudio"
          />
          <template v-if="revealed">
            <hr class="divider" />
            <p class="study-label">{{ t('flashcardBack') }}</p>
            <p class="study-text">{{ currentStudyCard.back }}</p>
          </template>
        </div>
        <div class="modal-actions">
          <button type="button" class="link" @click="stopStudy">{{ t('cancelAction') }}</button>
          <button v-if="!revealed" type="button" class="button" @click="reveal">{{ t('flashcardReveal') }}</button>
          <template v-else>
            <button type="button" class="button secondary danger-btn" :disabled="saving" @click="answer('again')">{{ t('flashcardAgain') }}</button>
            <button type="button" class="button" :disabled="saving" @click="answer('good')">{{ t('flashcardGood') }}</button>
          </template>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.fc-layout{display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);gap:20px;align-items:start}
.stack{display:grid;gap:10px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.field{display:grid;gap:6px}
.field span{font-size:13px;color:var(--color-muted)}
.field.inline{grid-template-columns:auto 1fr;align-items:center}
.deck-row{width:100%;display:flex;align-items:center;gap:8px;padding:10px 12px;margin-top:8px;border:1px solid var(--color-border);border-radius:10px;background:transparent;color:var(--color-text);text-align:left;cursor:pointer}
.deck-row.selected{border-color:var(--color-primary);background:var(--color-primary-soft)}
.deck-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.due-pill,.badge{display:inline-flex;align-items:center;justify-content:center;min-width:22px;padding:2px 8px;border-radius:999px;background:var(--color-primary);color:#fff;font-size:11px;font-weight:700}
.badge{margin-left:6px}
.card-form{padding-bottom:16px;margin-bottom:8px;border-bottom:1px solid var(--color-border)}
.flashcard-row{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;padding:12px 0;border-bottom:1px solid var(--color-border)}
.flashcard-row:last-child{border-bottom:0}
.flashcard-text{min-width:0;flex:1}
.flashcard-text strong{display:block;margin-bottom:4px}
.flashcard-text p{margin:0 0 6px;color:var(--color-muted);white-space:pre-wrap}
.audio-line{display:block;margin-top:2px}
.muted{color:var(--color-muted);font-size:12px}
.study-modal{max-width:640px}
.study-head{display:flex;justify-content:space-between;gap:12px;align-items:baseline;margin-bottom:12px}
.study-error{margin:0 0 12px}
.study-card{padding:18px;border:1px solid var(--color-border);border-radius:12px;background:var(--color-bg)}
.study-label{margin:0 0 6px;font-size:12px;font-weight:700;color:var(--color-muted);text-transform:uppercase;letter-spacing:.04em}
.study-text{margin:0;font-size:18px;line-height:1.6;white-space:pre-wrap}
.divider{border:0;border-top:1px solid var(--color-border);margin:16px 0}
.danger-btn{border-color:#d97777;color:#b44}
@media (max-width: 900px){.fc-layout{grid-template-columns:1fr}}
</style>
