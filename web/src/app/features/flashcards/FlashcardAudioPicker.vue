<script setup lang="ts">
import { onMounted } from 'vue'
import { useI18n } from '../../composables/useI18n'
import { formatAudioSize } from './driveAudio.api'
import { useGoogleDriveAudio } from './useGoogleDriveAudio'
import type { FlashcardAudio } from './types'

const props = defineProps<{
  audio: FlashcardAudio | null
  busy?: boolean
}>()
const emit = defineEmits<{
  select: [audio: FlashcardAudio]
  remove: []
}>()

const { t } = useI18n()
const { driveEnabled, picking, selectError, pickAudioFile, preload } = useGoogleDriveAudio()

onMounted(preload)

const choose = async () => {
  const picked = await pickAudioFile()
  if (picked) emit('select', picked)
}
</script>

<template>
  <div class="audio-picker">
    <span class="audio-label">{{ t('flashcardAudioLabel') }}</span>
    <div v-if="props.audio" class="audio-chip">
      <div class="audio-chip-info">
        <strong class="audio-name">{{ props.audio.name }}</strong>
        <small class="muted">{{ formatAudioSize(props.audio.sizeBytes) }} · {{ props.audio.mimeType }}</small>
      </div>
      <div class="row">
        <button v-if="driveEnabled" class="link" type="button" :disabled="props.busy || picking" @click="choose">
          {{ picking ? t('flashcardAudioPicking') : t('flashcardAudioChange') }}
        </button>
        <button class="link danger" type="button" :disabled="props.busy || picking" @click="emit('remove')">
          {{ t('flashcardAudioRemoveAction') }}
        </button>
      </div>
    </div>
    <div v-else class="row">
      <button class="button secondary" type="button" :disabled="props.busy || picking || !driveEnabled" @click="choose">
        {{ picking ? t('flashcardAudioPicking') : t('flashcardAudioAttach') }}
      </button>
    </div>
    <p v-if="!driveEnabled" class="audio-hint">{{ t('flashcardAudioUnavailable') }}</p>
    <p v-if="selectError" class="form-error" role="alert">{{ selectError }}</p>
  </div>
</template>

<style scoped>
.audio-picker{display:grid;gap:6px}
.audio-label{font-size:12.5px;font-weight:600;color:var(--color-muted)}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.audio-chip{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--color-border);border-radius:10px;background:var(--color-surface)}
.audio-chip-info{min-width:0;display:grid;gap:2px}
.audio-name{font-size:13.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.muted{color:var(--color-muted);font-size:12px}
.audio-hint{margin:0;font-size:12px;color:var(--color-muted)}
</style>
