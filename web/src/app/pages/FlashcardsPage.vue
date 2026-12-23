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
      <article class="card decks-card">
        <div class="card-title">
          <h2>{{ t('flashcardDecks') }}</h2>
          <small v-if="decks.length" class="count-pill">{{ decks.length }}</small>
        </div>
        <form class="stack deck-form" @submit.prevent="submitDeck">
          <label class="field">
            <span>{{ t('flashcardDeckName') }}</span>
            <input v-model="deckName" :placeholder="t('flashcardDeckNamePlaceholder')" maxlength="120" />
          </label>
          <label class="field">
            <span>{{ t('flashcardDeckDesc') }}</span>
            <input v-model="deckDesc" :placeholder="t('flashcardDeckDescPlaceholder')" maxlength="500" />
          </label>
          <div class="row">
            <button class="button" type="submit" :disabled="saving">{{ editingDeckId ? t('saveChangesAction') : t('flashcardNewDeck') }}</button>
            <button v-if="editingDeckId" class="link" type="button" @click="cancelEditDeck">{{ t('cancelAction') }}</button>
          </div>
        </form>
        <p v-if="!decks.length" class="empty-note decks-empty">{{ t('flashcardsNoDecks') }}</p>
        <div v-else class="deck-list">
          <button
            v-for="deck in decks"
            :key="deck.id"
            type="button"
            class="deck-row"
            :class="{ selected: deck.id === selectedDeckId }"
            :aria-pressed="deck.id === selectedDeckId"
            @click="selectDeck(deck.id)"
          >
            <svg class="deck-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h9.5A2.5 2.5 0 0 1 18 7v9.5M6 4.5a1.5 1.5 0 0 0-1.5 1.5v10A1.5 1.5 0 0 0 6 17.5h9.5a2.5 2.5 0 0 0 2.5-2.5V7M6 4.5h9.5M4.5 17.5v.5A1.5 1.5 0 0 0 6 19.5h9.5a2.5 2.5 0 0 0 2.5-2.5"/></svg>
            <span class="deck-info">
              <span class="deck-name">{{ deck.name }}</span>
              <small v-if="deck.description" class="deck-desc">{{ deck.description }}</small>
            </span>
            <small v-if="deck.dueCount" class="due-pill" :title="t('flashcardsRemaining', { count: deck.dueCount })">{{ deck.dueCount }}</small>
          </button>
        </div>
      </article>

      <article class="card cards-card">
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
          <p v-if="selectedDeck.description" class="deck-description">{{ selectedDeck.description }}</p>
          <form class="stack card-form" @submit.prevent="submitCard">
            <label class="field"><span>{{ t('flashcardFront') }}</span><textarea v-model="front" rows="2" :placeholder="t('flashcardFrontPlaceholder')" /></label>
            <label class="field"><span>{{ t('flashcardBack') }}</span><textarea v-model="back" rows="2" :placeholder="t('flashcardBackPlaceholder')" /></label>
            <FlashcardAudioPicker :audio="newAudio" :busy="saving" @select="newAudio = $event" @remove="newAudio = null" />
            <div><button class="button" type="submit" :disabled="saving">{{ t('flashcardAddCard') }}</button></div>
          </form>

          <p v-if="!cards.length" class="empty-note cards-empty">{{ t('flashcardsNoCards') }}</p>
          <div v-for="card in cards" :key="card.id" class="flashcard-row">
            <template v-if="editingCard?.id === card.id">
              <div class="stack edit-form">
                <label class="field"><span>{{ t('flashcardFront') }}</span><textarea v-model="editFront" rows="2" :aria-label="t('flashcardFront')" /></label>
                <label class="field"><span>{{ t('flashcardBack') }}</span><textarea v-model="editBack" rows="2" :aria-label="t('flashcardBack')" /></label>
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
              <div class="row row-actions">
                <button class="link" type="button" @click="beginEditCard(card)">{{ t('editAction') }}</button>
                <button class="link danger" type="button" @click="removeCard(card.id)">{{ t('deleteAction') }}</button>
              </div>
            </template>
          </div>
        </template>
        <p v-else class="empty-note cards-empty">{{ t('flashcardsSelectDeck') }}</p>
      </article>
    </div>

    <div v-if="studying && currentStudyCard" class="modal-backdrop" @keydown.esc.stop="stopStudy">
      <div class="modal study-modal" role="dialog" aria-modal="true" aria-labelledby="study-title">
        <div class="study-head">
          <h2 id="study-title">{{ t('flashcardsStudyMode') }}</h2>
          <small class="study-count">{{ t('flashcardsRemaining', { count: dueCards.length }) }}</small>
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
        <div class="modal-actions study-actions">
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
.fc-layout{display:grid;grid-template-columns:minmax(0,330px) minmax(0,1fr);gap:20px;align-items:start;max-width:var(--content-max)}
.decks-card{padding:20px}
.stack{display:grid;gap:12px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.muted{color:var(--color-muted);font-size:12px}
.count-pill{display:grid;place-items:center;min-width:22px;height:22px;padding:0 6px;border:1px solid var(--color-border);border-radius:999px;background:var(--color-bg);color:var(--color-muted);font-size:11px;font-weight:700}
.deck-form{padding-bottom:16px;border-bottom:1px solid var(--color-border)}
.decks-empty{margin-top:16px}
.deck-list{display:grid;gap:4px;margin-top:12px}
.deck-row{width:100%;display:flex;align-items:center;gap:10px;padding:10px 12px;border:0;border-radius:10px;background:transparent;color:var(--color-muted);text-align:left;cursor:pointer;transition:background .15s,color .15s}
.deck-row:hover{background:var(--color-bg);color:var(--color-text)}
.deck-row.selected{background:var(--color-primary-soft);color:var(--color-primary)}
.deck-ico{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.deck-info{flex:1;min-width:0;display:grid;gap:2px}
.deck-name{font-size:13.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.deck-desc{color:var(--color-muted);font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.deck-row.selected .deck-desc{color:var(--color-primary);opacity:.8}
.due-pill,.badge{display:inline-flex;align-items:center;justify-content:center;min-width:22px;padding:2px 8px;border-radius:999px;background:var(--color-primary);color:var(--color-on-primary);font-size:11px;font-weight:700;line-height:1.4}
.due-pill{flex:none;background:var(--color-bg);border:1px solid var(--color-border);color:var(--color-muted)}
.deck-row.selected .due-pill{background:var(--color-surface);border-color:transparent;color:var(--color-primary)}
.deck-description{margin:12px 0 0;color:var(--color-muted);font-size:13px;line-height:1.5}
.card-form{padding:16px;margin:16px 0 4px;border:1px solid var(--color-border);border-radius:14px;background:color-mix(in srgb,var(--color-bg) 45%,var(--color-surface))}
.cards-empty{margin-top:16px}
.flashcard-row{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;padding:14px 0;border-bottom:1px solid var(--color-border)}
.flashcard-row:last-child{border-bottom:0;padding-bottom:0}
.flashcard-text{min-width:0;flex:1;display:grid;gap:4px}
.flashcard-text strong{font-size:14.5px;line-height:1.45;overflow-wrap:anywhere}
.flashcard-text p{margin:0;color:var(--color-muted);font-size:13.5px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}
.row-actions{flex:none}
.edit-form{width:100%}
.edit-form .field.inline{grid-template-columns:auto 1fr;align-items:center}
.study-modal{width:min(640px,100%);max-width:640px}
.study-head{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:14px}
.study-head h2{margin:0}
.study-count{flex:none;padding:3px 10px;border-radius:999px;border:1px solid var(--color-border);background:var(--color-bg);color:var(--color-muted);font-size:11.5px;font-weight:600;white-space:nowrap}
.study-error{margin:0 0 12px}
.study-card{padding:20px;border:1px solid var(--color-border);border-radius:14px;background:color-mix(in srgb,var(--color-bg) 45%,var(--color-surface))}
.study-label{margin:0 0 6px;font-size:12px;font-weight:700;color:var(--color-muted);text-transform:uppercase;letter-spacing:.04em}
.study-text{margin:0;font-size:18px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}
.divider{border:0;border-top:1px solid var(--color-border);margin:16px 0}
.study-actions{margin-top:16px}
.study-modal .button.secondary.danger-btn{color:var(--color-danger);border-color:color-mix(in srgb,var(--color-danger) 40%,var(--color-border-strong))}
.study-modal .button.secondary.danger-btn:hover:not(:disabled){background:var(--color-danger-soft);border-color:var(--color-danger);color:var(--color-danger)}
@media (max-width: 900px){.fc-layout{grid-template-columns:minmax(0,1fr)}}
@media (max-width: 640px){
  .flashcard-row{flex-wrap:wrap}
  .row-actions{margin-left:auto}
  .study-card{padding:16px}
  .study-head{flex-wrap:wrap}
  .study-text{font-size:16px}
}
</style>
