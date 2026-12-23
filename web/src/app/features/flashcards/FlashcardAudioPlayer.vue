<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '../../composables/useI18n'
import { DriveAudioAccessError, formatAudioSize } from './driveAudio.api'
import { useGoogleDriveAudio } from './useGoogleDriveAudio'
import type { FlashcardAudio } from './types'

const props = defineProps<{ audio: FlashcardAudio }>()
const emit = defineEmits<{ relink: [audio: FlashcardAudio] }>()

const { t } = useI18n()
const { driveEnabled, picking, selectError, downloadAudio, pickAudioFile } = useGoogleDriveAudio()

type PlayerState = 'idle' | 'loading' | 'ready' | 'lost' | 'error'

const state = ref<PlayerState>('idle')
const relinking = ref(false)
const sourceUrl = ref<string | null>(null)
const audioEl = ref<HTMLAudioElement | null>(null)

const revoke = () => {
  if (sourceUrl.value) {
    URL.revokeObjectURL(sourceUrl.value)
    sourceUrl.value = null
  }
}

const load = async () => {
  if (!driveEnabled || state.value === 'loading') return
  revoke()
  state.value = 'loading'
  try {
    const blob = await downloadAudio(props.audio)
    sourceUrl.value = URL.createObjectURL(new Blob([blob], { type: props.audio.mimeType }))
    state.value = 'ready'
    await nextTick()
    void audioEl.value?.play().catch(() => undefined)
  } catch (error) {
    if (error instanceof DriveAudioAccessError && [401, 403, 404].includes(error.status)) {
      state.value = 'lost'
    } else {
      state.value = 'error'
    }
  }
}

const relink = async () => {
  if (relinking.value) return
  relinking.value = true
  try {
    const picked = await pickAudioFile(true)
    if (picked) emit('relink', picked)
  } finally {
    relinking.value = false
  }
}

watch(() => `${props.audio.provider}:${props.audio.fileId}`, () => {
  revoke()
  state.value = 'idle'
  selectError.value = null
})

onBeforeUnmount(revoke)
</script>

<template>
  <div class="audio-player">
    <div class="audio-player-head">
      <span class="audio-label">{{ t('flashcardAudioLabel') }}</span>
      <small class="muted">{{ props.audio.name }} · {{ formatAudioSize(props.audio.sizeBytes) }}</small>
    </div>
    <template v-if="driveEnabled">
      <div v-if="state === 'ready' && sourceUrl">
        <audio ref="audioEl" class="audio-element" controls :src="sourceUrl" :aria-label="props.audio.name" />
      </div>
      <div v-else-if="state === 'lost'" class="audio-lost">
        <p class="form-error">{{ t('flashcardAudioRelinkHint') }}</p>
        <div class="row">
          <button class="button secondary" type="button" :disabled="relinking || picking" @click="relink">
            {{ picking ? t('flashcardAudioPicking') : t('flashcardAudioRelink') }}
          </button>
        </div>
      </div>
      <div v-else-if="state === 'error'" class="row">
        <button class="button secondary" type="button" @click="load">{{ t('retry') }}</button>
        <small class="muted">{{ t('flashcardAudioLoadFailed') }}</small>
      </div>
      <div v-else class="row">
        <button class="button secondary" type="button" :disabled="state === 'loading'" @click="load">
          {{ state === 'loading' ? t('flashcardAudioLoading') : t('flashcardAudioPlay') }}
        </button>
      </div>
      <p v-if="selectError" class="form-error" role="alert">{{ selectError }}</p>
    </template>
    <p v-else class="audio-hint">{{ t('flashcardAudioUnavailable') }}</p>
  </div>
</template>

<style scoped>
.audio-player{display:grid;gap:10px;margin:12px 0 0;padding:12px 14px;border:1px solid var(--color-border);border-radius:12px;background:var(--color-surface)}
.audio-player-head{display:flex;align-items:center;justify-content:space-between;gap:6px 12px;flex-wrap:wrap}
.audio-label{font-size:12.5px;font-weight:600;color:var(--color-muted)}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.muted{min-width:0;color:var(--color-muted);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.audio-lost{display:grid;gap:8px}
.audio-lost .form-error{margin:0}
.audio-element{width:100%;accent-color:var(--color-primary)}
.audio-hint{margin:0;font-size:12px;color:var(--color-muted)}
</style>
