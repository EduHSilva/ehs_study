<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import PageSkeleton from '../components/PageSkeleton.vue'
import ThemeToggle from '../components/ThemeToggle.vue'
import LanguageToggle from '../components/LanguageToggle.vue'
import CreditsPanel from '../components/CreditsPanel.vue'
import { useI18n } from '../composables/useI18n'
import type { AppPage } from '../composables/useNavigation'
import { useNotes } from '../features/notes/useNotes'
import { folderRows } from '../features/notes/folderTree'
import { useSimulation } from '../features/simulations/useSimulation'
import type { SimulationSummary } from '../features/simulations/types'

defineEmits<{ navigate: [page: AppPage] }>()
const { t, locale } = useI18n()
const { folders, loading: notesLoading, error: notesError, load: loadNotes } = useNotes()
const {
  simulation,
  loading,
  detailLoading,
  submitting,
  deletingId,
  error,
  answers,
  submitted,
  history,
  historyLoading,
  historyError,
  loadHistory,
  generate,
  openSimulation,
  choose,
  submit,
  score,
  redo,
  reset,
  removeSimulation
} = useSimulation()

const selectedFolderIds = ref<string[]>([])
const selectedNoteIds = ref<string[]>([])
const questionCount = ref(5)
const difficulty = ref<'easy' | 'medium' | 'hard'>('medium')

onMounted(() => {
  void loadNotes()
  void loadHistory()
})

const folderList = computed(() => folderRows(folders.value))
const allNotes = computed(() => folderList.value.flatMap(({ folder, parentName }) => folder.notes.map(n => ({ ...n, folderName: parentName ? `${parentName} / ${folder.name}` : folder.name }))))

const toggleFolder = (id: string) => {
  selectedFolderIds.value = selectedFolderIds.value.includes(id)
    ? selectedFolderIds.value.filter(x => x !== id)
    : [...selectedFolderIds.value, id]
}
const toggleNote = (id: string) => {
  selectedNoteIds.value = selectedNoteIds.value.includes(id)
    ? selectedNoteIds.value.filter(x => x !== id)
    : [...selectedNoteIds.value, id]
}

const canGenerate = computed(() => !loading.value && (selectedFolderIds.value.length > 0 || selectedNoteIds.value.length > 0))

const run = async () => {
  await generate({
    folderIds: selectedFolderIds.value,
    noteIds: selectedNoteIds.value,
    questionCount: questionCount.value,
    difficulty: difficulty.value
  })
}

const result = computed(() => score())

const formatDate = (value: string | null | undefined) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(locale.value === 'en' ? 'en-US' : 'pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(date)
}

const difficultyLabel = (value: string) => {
  const labels: Record<string, string> = {
    easy: t('simulationEasy'),
    medium: t('simulationMedium'),
    hard: t('simulationHard')
  }
  return labels[value] ?? value
}

const summaryMeta = (item: SimulationSummary) => [
  formatDate(item.createdAt),
  t('simulationQuestionsCount', { count: item.questionCount }),
  difficultyLabel(item.difficulty)
].join(' · ')

const summaryStats = (item: SimulationSummary) => {
  if (!item.attemptsCount) return t('simulationHistoryNothing')
  const parts = [t('simulationHistoryAttempts', { count: item.attemptsCount })]
  if (item.bestCorrect !== null) parts.push(t('simulationHistoryBest', { correct: item.bestCorrect, total: item.questionCount }))
  if (item.lastCorrect !== null) parts.push(t('simulationHistoryLast', { correct: item.lastCorrect, total: item.questionCount }))
  if (item.lastAttemptAt) parts.push(formatDate(item.lastAttemptAt))
  return parts.join(' · ')
}

const confirmDelete = async (id: string) => {
  if (typeof window !== 'undefined' && !window.confirm(t('simulationDeleteConfirm'))) return
  await removeSimulation(id)
}
</script>

<template>
  <section class="content">
    <header class="page-header">
      <div>
        <h1>{{ t('simulationTitle') }}</h1>
        <p>{{ t('simulationSubtitle') }}</p>
      </div>
      <div class="header-actions"><LanguageToggle /><ThemeToggle /></div>
    </header>

    <CreditsPanel />

    <p v-if="notesError" class="sync-error">{{ notesError }} <button @click="loadNotes()">{{ t('retry') }}</button></p>
    <p v-if="error" class="sync-error">{{ error }}</p>
    <PageSkeleton v-if="notesLoading" layout="split" :label="t('simulationLoadingNotes')" />

    <div v-else class="sim-layout">
      <article class="card">
        <div class="card-title"><h2>{{ t('simulationSourceTitle') }}</h2></div>
        <p class="muted">{{ t('simulationSourceHint') }}</p>

        <h3 class="subhead">{{ t('foldersTitle') }}</h3>
        <p v-if="!folders.length" class="empty-note">{{ t('noFolders') }}</p>
        <label v-for="row in folderList" :key="row.folder.id" class="pick-row" :class="{ sub: row.depth > 0 }">
          <input type="checkbox" :checked="selectedFolderIds.includes(row.folder.id)" @change="toggleFolder(row.folder.id)" />
          <span>{{ row.folder.name }}</span>
          <small class="muted">{{ row.folder.notes.length }}</small>
        </label>

        <h3 class="subhead">{{ t('simulationNotesLabel') }}</h3>
        <p v-if="!allNotes.length" class="empty-note">{{ t('simulationNoNotes') }}</p>
        <label v-for="note in allNotes" :key="note.id" class="pick-row">
          <input type="checkbox" :checked="selectedNoteIds.includes(note.id)" @change="toggleNote(note.id)" />
          <span class="note-pick"><strong>{{ note.title || t('untitledNote') }}</strong><small class="muted">{{ note.folderName }}</small></span>
        </label>

        <div class="options">
          <label class="field"><span>{{ t('simulationQuestionCount') }}</span>
            <input v-model.number="questionCount" type="number" min="1" max="20" />
          </label>
          <label class="field"><span>{{ t('simulationDifficulty') }}</span>
            <select v-model="difficulty" class="select">
              <option value="easy">{{ t('simulationEasy') }}</option>
              <option value="medium">{{ t('simulationMedium') }}</option>
              <option value="hard">{{ t('simulationHard') }}</option>
            </select>
          </label>
        </div>

        <div class="row">
          <button class="button" type="button" :disabled="!canGenerate" @click="run">{{ loading ? t('simulationGenerating') : t('simulationGenerate') }}</button>
          <button v-if="simulation" class="link" type="button" @click="reset">{{ t('simulationNew') }}</button>
        </div>
      </article>

      <article class="card">
        <div class="card-title">
          <h2>{{ simulation?.title || t('simulationResultTitle') }}</h2>
          <small v-if="submitted" class="score">{{ t('simulationScore', { correct: result.correct, total: result.total }) }}</small>
        </div>

        <p v-if="detailLoading" class="empty-note">{{ t('simulationDetailLoading') }}</p>
        <p v-else-if="loading" class="empty-note">{{ t('simulationGeneratingHint') }}</p>
        <p v-else-if="!simulation" class="empty-note">{{ t('simulationEmpty') }}</p>

        <div v-else class="questions">
          <section v-for="(q, qi) in simulation.questions" :key="qi" class="question">
            <div class="q-head">
              <span class="q-num">{{ qi + 1 }}</span>
              <div>
                <p class="q-prompt">{{ q.prompt }}</p>
                <small v-if="q.sourceNoteTitle" class="muted">{{ t('simulationSource') }}: {{ q.sourceNoteTitle }}</small>
              </div>
            </div>
            <div class="opts">
              <button
                v-for="(opt, oi) in q.options"
                :key="oi"
                type="button"
                class="opt"
                :class="{
                  selected: answers[qi] === oi,
                  correct: submitted && oi === q.correctIndex,
                  wrong: submitted && answers[qi] === oi && oi !== q.correctIndex
                }"
                @click="choose(qi, oi)"
              >
                <span class="opt-letter">{{ String.fromCharCode(65 + oi) }}</span>
                <span>{{ opt }}</span>
              </button>
            </div>
            <p v-if="submitted && q.explanation" class="explanation"><strong>{{ t('simulationExplanation') }}:</strong> {{ q.explanation }}</p>
          </section>

          <div class="row submit-row">
            <button v-if="!submitted" class="button" type="button" :disabled="submitting" @click="submit">
              {{ submitting ? t('simulationSubmitting') : t('simulationSubmit') }}
            </button>
            <button v-else class="button" type="button" @click="redo">{{ t('simulationRedo') }}</button>
            <button v-if="simulation.id" class="link" type="button" @click="reset">{{ t('simulationNew') }}</button>
          </div>

          <div v-if="simulation.attempts.length" class="attempts">
            <h3 class="subhead">{{ t('simulationAttemptHistory') }}</h3>
            <div v-for="item in simulation.attempts" :key="item.id" class="attempt-row">
              <strong>{{ t('simulationScore', { correct: item.correct, total: item.total }) }}</strong>
              <small class="muted">{{ formatDate(item.submittedAt) }}</small>
            </div>
          </div>
        </div>
      </article>
    </div>

    <article class="card history-card">
      <div class="card-title">
        <h2>{{ t('simulationHistoryTitle') }}</h2>
        <button class="link" type="button" :disabled="historyLoading" @click="loadHistory()">{{ t('simulationHistoryRefresh') }}</button>
      </div>
      <p class="muted">{{ t('simulationHistoryHint') }}</p>

      <p v-if="historyError" class="sync-error">{{ historyError }} <button @click="loadHistory()">{{ t('retry') }}</button></p>
      <p v-if="historyLoading" class="empty-note">{{ t('simulationHistoryLoading') }}</p>
      <p v-else-if="!history.length" class="empty-note">{{ t('simulationHistoryEmpty') }}</p>

      <div v-else class="history-list">
        <div v-for="item in history" :key="item.id" class="history-row">
          <div class="history-info">
            <strong>{{ item.title || t('simulationResultTitle') }}</strong>
            <small class="muted">{{ summaryMeta(item) }}</small>
            <small class="muted">{{ summaryStats(item) }}</small>
          </div>
          <div class="history-actions">
            <button class="button" type="button" :disabled="detailLoading" @click="openSimulation(item.id)">{{ t('simulationHistoryOpen') }}</button>
            <button class="link danger" type="button" :disabled="deletingId === item.id" @click="confirmDelete(item.id)">
              {{ deletingId === item.id ? t('simulationDeleting') : t('simulationHistoryDelete') }}
            </button>
          </div>
        </div>
      </div>
    </article>
  </section>
</template>

<style scoped>
.sim-layout{display:grid;grid-template-columns:minmax(280px,420px) minmax(0,1fr);gap:20px;align-items:start}
.muted{color:var(--color-muted);font-size:12px}
.subhead{margin:16px 0 8px;font-size:13px;color:var(--color-muted);text-transform:uppercase;letter-spacing:.04em}
.pick-row{display:flex;align-items:flex-start;gap:10px;padding:8px 0;border-bottom:1px solid var(--color-border);cursor:pointer}
.pick-row:last-of-type{border-bottom:0}
.pick-row.sub{padding-left:28px}
.note-pick{display:flex;flex-direction:column;gap:2px}
.options{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px}
.questions{display:grid;gap:16px}
.question{padding:14px;border:1px solid var(--color-border);border-radius:12px;background:var(--color-bg)}
.q-head{display:flex;gap:12px;align-items:flex-start;margin-bottom:12px}
.q-num{flex:none;width:28px;height:28px;border-radius:999px;background:var(--color-primary-soft);color:var(--color-primary);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px}
.q-prompt{margin:0;font-size:15px;line-height:1.5}
.opts{display:grid;gap:8px}
.opt{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid var(--color-border);border-radius:10px;background:transparent;color:var(--color-text);text-align:left;cursor:pointer}
.opt.selected{border-color:var(--color-primary);background:var(--color-primary-soft)}
.opt.correct{border-color:#3a9d6a;background:rgba(58,157,106,.12)}
.opt.wrong{border-color:#d97777;background:rgba(217,119,119,.10)}
.opt-letter{flex:none;font-weight:700;color:var(--color-muted);width:18px}
.explanation{margin:10px 0 0;font-size:13px;color:var(--color-muted);line-height:1.5}
.score{font-weight:700;color:var(--color-primary)}
.submit-row{margin-top:4px}
.attempts{margin-top:8px;padding-top:12px;border-top:1px solid var(--color-border)}
.attempt-row{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:6px 0}
.history-card{margin-top:20px}
.history-list{display:grid;gap:10px;margin-top:12px}
.history-row{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:12px;border:1px solid var(--color-border);border-radius:12px;background:var(--color-bg)}
.history-info{display:flex;flex-direction:column;gap:3px;min-width:0}
.history-info strong{overflow-wrap:anywhere}
.history-actions{display:flex;align-items:center;gap:10px;flex:none}
.danger{color:#d97777}
@media (max-width: 900px){
  .sim-layout{grid-template-columns:1fr}
  .options{grid-template-columns:1fr}
  .history-row{flex-direction:column;align-items:flex-start}
  .history-actions{flex-wrap:wrap}
}
</style>
