<script setup lang="ts">
import { computed, ref } from 'vue'
import ThemeToggle from '../components/ThemeToggle.vue'
import LanguageToggle from '../components/LanguageToggle.vue'
import CreditsPanel from '../components/CreditsPanel.vue'
import { useI18n } from '../composables/useI18n'
import type { AppPage } from '../composables/useNavigation'
import { useReview } from '../features/review/useReview'

defineEmits<{ navigate: [page: AppPage] }>()
const { t } = useI18n()
const { report, loading, error, analyzeFile, analyzeUrl, reset } = useReview()

const MAX_BYTES = 20 * 1024 * 1024
const mode = ref<'file' | 'link'>('file')
const file = ref<File | null>(null)
const link = ref('')
const localError = ref<string | null>(null)
const dragging = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

const passedCount = computed(() => report.value?.abntChecks.filter(c => c.passed).length ?? 0)
const totalChecks = computed(() => report.value?.abntChecks.length ?? 0)

const pickFile = (candidate: File | null) => {
  localError.value = null
  if (!candidate) return
  const name = candidate.name.toLowerCase()
  if (!name.endsWith('.pdf') && !name.endsWith('.docx')) {
    localError.value = t('reviewInvalidFile')
    return
  }
  if (candidate.size > MAX_BYTES) {
    localError.value = t('reviewFileTooLarge')
    return
  }
  file.value = candidate
}

const onFileChange = (event: Event) => {
  const input = event.target as HTMLInputElement
  pickFile(input.files?.[0] ?? null)
}

const onDrop = (event: DragEvent) => {
  dragging.value = false
  pickFile(event.dataTransfer?.files?.[0] ?? null)
}

const changeMode = (next: 'file' | 'link') => {
  mode.value = next
  localError.value = null
}

const run = async () => {
  localError.value = null
  if (mode.value === 'file') {
    if (!file.value) {
      localError.value = t('reviewFileRequired')
      return
    }
    await analyzeFile(file.value)
  } else {
    const url = link.value.trim()
    if (!/^https?:\/\//i.test(url)) {
      localError.value = t('reviewUrlRequired')
      return
    }
    await analyzeUrl(url)
  }
}

const startOver = () => {
  reset()
  file.value = null
  link.value = ''
  localError.value = null
  if (fileInput.value) fileInput.value.value = ''
}
</script>

<template>
  <section class="content">
    <header class="page-header">
      <div>
        <h1>{{ t('reviewTitle') }}</h1>
        <p>{{ t('reviewSubtitle') }}</p>
      </div>
      <div class="header-actions"><LanguageToggle /><ThemeToggle /></div>
    </header>

    <CreditsPanel />

    <p v-if="error" class="sync-error">{{ error }}</p>

    <div v-if="!report" class="card review-upload">
      <h2>{{ t('reviewUploadTitle') }}</h2>
      <p class="upload-hint">{{ t('reviewUploadHint') }}</p>

      <nav class="mode-tabs">
        <button type="button" :class="{ selected: mode === 'file' }" @click="changeMode('file')">{{ t('reviewModeFile') }}</button>
        <button type="button" :class="{ selected: mode === 'link' }" @click="changeMode('link')">{{ t('reviewModeLink') }}</button>
      </nav>

      <div v-if="mode === 'file'" class="drop-zone" :class="{ dragging }" @dragover.prevent="dragging = true" @dragleave.prevent="dragging = false" @drop.prevent="onDrop">
        <input ref="fileInput" type="file" accept=".pdf,.docx" hidden @change="onFileChange" />
        <p class="drop-title">{{ t('reviewDropTitle') }}</p>
        <p class="upload-hint">{{ t('reviewDropHint') }}</p>
        <button type="button" class="button ghost" @click="fileInput?.click()">{{ t('reviewChooseFile') }}</button>
        <p v-if="file" class="selected-file">📄 {{ file.name }} <span class="muted">({{ Math.ceil(file.size / 1024) }} KB)</span></p>
      </div>

      <div v-else class="field">
        <span>{{ t('reviewLinkLabel') }}</span>
        <input v-model="link" type="url" :placeholder="t('reviewLinkPlaceholder')" @keyup.enter="run" />
        <small class="muted">{{ t('reviewLinkHint') }}</small>
      </div>

      <p v-if="localError" class="sync-error">{{ localError }}</p>

      <div class="upload-actions">
        <button class="button" type="button" :disabled="loading" @click="run">
          {{ loading ? t('reviewAnalyzing') : t('reviewAnalyze') }}
        </button>
      </div>
    </div>

    <template v-else>
      <div class="review-actions">
        <button class="button ghost" type="button" @click="startOver">{{ t('reviewNewAnalysis') }}</button>
      </div>

      <div class="review-layout">
        <article class="card document-preview">
          <h2>{{ t('previewA4') }}</h2>
          <div class="paper">
            <strong>{{ report.documentTitle }}</strong>
            <p>{{ report.excerpt }}</p>
          </div>
          <p class="muted doc-meta">
            <template v-if="report.fileName">{{ report.fileName }} · </template>
            {{ t('reviewWordCount', { count: report.wordCount }) }} · {{ t('reviewCharCount', { count: report.characterCount }) }}
          </p>
        </article>

        <article class="card review-panel">
          <div class="checks-head">
            <h2>{{ t('reviewChecksTitle') }}</h2>
            <span class="score-pill">{{ passedCount }}/{{ totalChecks }}</span>
          </div>
          <p v-for="check in report.abntChecks" :key="check.label" class="checkline" :class="{ error: !check.passed }">
            <span class="mark">{{ check.passed ? '✓' : '×' }}</span>
            <span class="check-body">
              <strong>{{ check.label }}</strong>
              <small v-if="!check.passed && check.hint">{{ check.hint }}</small>
            </span>
          </p>

          <h3>{{ t('reviewReferencesTitle') }}</h3>
          <p v-if="!report.references.length" class="muted">{{ t('reviewNoReferences') }}</p>
          <p v-for="item in report.references" :key="item.citation" class="reference">
            <span>{{ item.citation }} <span class="ref-status" :class="{ warn: item.status !== 'Válida' }">{{ item.status === 'Válida' ? t('referenceValid') : t('referenceAttention') }}</span></span>
            <small v-if="item.hint" class="muted">{{ item.hint }}</small>
          </p>

          <h3>{{ t('reviewSuggestionsTitle') }}</h3>
          <p v-if="!report.suggestions.length" class="muted">{{ t('reviewNoSuggestions') }}</p>
          <ul v-else class="suggestions">
            <li v-for="suggestion in report.suggestions" :key="suggestion">{{ suggestion }}</li>
          </ul>
        </article>
      </div>
    </template>
  </section>
</template>

<style scoped>
.muted{color:var(--color-muted);font-size:12px}
.review-upload{max-width:720px}
.upload-hint{margin:6px 0 14px;color:var(--color-muted);font-size:13px;line-height:1.5}
.mode-tabs{display:inline-flex;gap:4px;padding:4px;border:1px solid var(--color-border);border-radius:999px;margin-bottom:16px}
.mode-tabs button{border:0;background:transparent;color:var(--color-muted);padding:6px 14px;border-radius:999px;cursor:pointer;font:600 13px var(--font-body)}
.mode-tabs button.selected{background:var(--color-primary-soft);color:var(--color-primary)}
.drop-zone{display:grid;justify-items:center;gap:8px;padding:28px 20px;border:2px dashed var(--color-border);border-radius:14px;text-align:center;transition:border-color .15s,background .15s}
.drop-zone.dragging{border-color:var(--color-primary);background:var(--color-primary-soft)}
.drop-title{margin:0;font-weight:600}
.selected-file{margin:6px 0 0;font-size:13px}
.upload-actions{display:flex;justify-content:flex-end;margin-top:18px}
.review-actions{display:flex;justify-content:flex-end;margin-bottom:12px}
.review-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start}
.document-preview h2,.review-panel h2{margin-bottom:12px}
.paper{border:1px solid var(--color-border);border-radius:10px;background:var(--color-bg);padding:18px;min-height:240px;font-size:14px;line-height:1.65}
.paper strong{display:block;margin-bottom:10px;font-size:15px}
.paper p{margin:0;color:var(--color-muted)}
.doc-meta{margin-top:10px}
.checks-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.score-pill{flex:none;padding:4px 12px;border-radius:999px;background:var(--color-primary-soft);color:var(--color-primary);font-weight:700;font-size:13px}
.review-panel h3{margin:20px 0 8px;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:var(--color-muted)}
.checkline{display:flex;gap:10px;align-items:flex-start;margin:0;padding:8px 0;border-bottom:1px solid var(--color-border)}
.checkline:last-of-type{border-bottom:0}
.checkline .mark{flex:none;width:20px;height:20px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;background:rgba(58,157,106,.14);color:#3a9d6a}
.checkline.error .mark{background:rgba(217,119,119,.14);color:#d97777}
.check-body{display:grid;gap:2px;font-size:13.5px}
.check-body small{color:var(--color-muted);font-size:12px;line-height:1.45}
.reference{display:grid;gap:3px;padding:9px 0;border-bottom:1px solid var(--color-border);font-size:13px;line-height:1.5}
.reference:last-of-type{border-bottom:0}
.ref-status{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;background:rgba(58,157,106,.14);color:#3a9d6a;font-size:11px;font-weight:700}
.ref-status.warn{background:rgba(217,119,119,.14);color:#d97777}
.suggestions{margin:0;padding-left:18px;display:grid;gap:6px;font-size:13px;line-height:1.5;color:var(--color-muted)}
@media (max-width: 900px){.review-layout{grid-template-columns:1fr}}
</style>
