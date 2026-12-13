<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import PageSkeleton from '../components/PageSkeleton.vue'
import ThemeToggle from '../components/ThemeToggle.vue'
import LanguageToggle from '../components/LanguageToggle.vue'
import { useI18n } from '../composables/useI18n'
import type { AppPage } from '../composables/useNavigation'
import { useNotes } from '../features/notes/useNotes'
import { useSimulation } from '../features/simulations/useSimulation'

defineEmits<{ navigate: [page: AppPage] }>()
const { t } = useI18n()
const { folders, loading: notesLoading, error: notesError, load: loadNotes } = useNotes()
const { simulation, loading, error, answers, submitted, generate, choose, submit, score, reset } = useSimulation()

const selectedFolderIds = ref<string[]>([])
const selectedNoteIds = ref<string[]>([])
const questionCount = ref(5)
const difficulty = ref<'easy' | 'medium' | 'hard'>('medium')

onMounted(() => { void loadNotes() })

const allNotes = computed(() => folders.value.flatMap(f => f.notes.map(n => ({ ...n, folderName: f.name }))))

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

    <p v-if="notesError" class="sync-error">{{ notesError }} <button @click="loadNotes()">{{ t('retry') }}</button></p>
    <p v-if="error" class="sync-error">{{ error }}</p>
    <PageSkeleton v-if="notesLoading" layout="split" :label="t('simulationLoadingNotes')" />

    <div v-else class="sim-layout">
      <article class="card">
        <div class="card-title"><h2>{{ t('simulationSourceTitle') }}</h2></div>
        <p class="muted">{{ t('simulationSourceHint') }}</p>

        <h3 class="subhead">{{ t('foldersTitle') }}</h3>
        <p v-if="!folders.length" class="empty-note">{{ t('noFolders') }}</p>
        <label v-for="folder in folders" :key="folder.id" class="pick-row">
          <input type="checkbox" :checked="selectedFolderIds.includes(folder.id)" @change="toggleFolder(folder.id)" />
          <span>{{ folder.name }}</span>
          <small class="muted">{{ folder.notes.length }}</small>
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
            <select v-model="difficulty">
              <option value="easy">{{ t('simulationEasy') }}</option>
              <option value="medium">{{ t('simulationMedium') }}</option>
              <option value="hard">{{ t('simulationHard') }}</option>
            </select>
          </label>
        </div>

        <div class="row">
          <button class="button" type="button" :disabled="!canGenerate" @click="run">{{ loading ? t('simulationGenerating') : t('simulationGenerate') }}</button>
          <button v-if="simulation" class="link" type="button" @click="reset">{{ t('simulationClear') }}</button>
        </div>
      </article>

      <article class="card">
        <div class="card-title">
          <h2>{{ simulation?.title || t('simulationResultTitle') }}</h2>
          <small v-if="submitted" class="score">{{ t('simulationScore', { correct: result.correct, total: result.total }) }}</small>
        </div>

        <p v-if="loading" class="empty-note">{{ t('simulationGeneratingHint') }}</p>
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

          <div class="row submit-row" v-if="!submitted">
            <button class="button" type="button" @click="submit">{{ t('simulationSubmit') }}</button>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.sim-layout{display:grid;grid-template-columns:minmax(280px,420px) minmax(0,1fr);gap:20px;align-items:start}
.muted{color:var(--color-muted);font-size:12px}
.subhead{margin:16px 0 8px;font-size:13px;color:var(--color-muted);text-transform:uppercase;letter-spacing:.04em}
.pick-row{display:flex;align-items:flex-start;gap:10px;padding:8px 0;border-bottom:1px solid var(--color-border);cursor:pointer}
.pick-row:last-of-type{border-bottom:0}
.note-pick{display:flex;flex-direction:column;gap:2px}
.options{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}
.field{display:grid;gap:6px}
.field span{font-size:13px;color:var(--color-muted)}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px}
.empty-note{color:var(--color-muted);padding:12px 0}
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
@media (max-width: 900px){.sim-layout{grid-template-columns:1fr}.options{grid-template-columns:1fr}}
</style>
