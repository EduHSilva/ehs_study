import type { FlashcardAudio } from './types'

export const FLASHCARD_AUDIO_PROVIDER = 'GOOGLE_DRIVE'
export const FLASHCARD_AUDIO_MAX_SIZE_BYTES = 52_428_800
export const FLASHCARD_AUDIO_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/aac',
  'audio/flac',
  'audio/x-flac'
] as const

const DRIVE_API_URL = 'https://www.googleapis.com/drive/v3/files'
const MAX_TEXT_LENGTH = 255

export type AudioValidationReason =
  | 'provider'
  | 'fileId'
  | 'name'
  | 'mimeType'
  | 'sizeInvalid'
  | 'sizeTooLarge'

export type AudioValidationResult =
  | { ok: true; audio: FlashcardAudio }
  | { ok: false; reason: AudioValidationReason }

export interface RawFlashcardAudio {
  provider?: unknown
  fileId?: unknown
  name?: unknown
  mimeType?: unknown
  sizeBytes?: unknown
}

export class DriveAudioValidationError extends Error {
  constructor(readonly reason: AudioValidationReason) {
    super(`Invalid flashcard audio (${reason})`)
    this.name = 'DriveAudioValidationError'
  }
}

export class DriveAudioAccessError extends Error {
  constructor(readonly status: number) {
    super(`Drive request failed (${status})`)
    this.name = 'DriveAudioAccessError'
  }
}

export function normalizeAudioMimeType(value: string): string {
  return value.split(';')[0].trim().toLowerCase()
}

export function validateFlashcardAudio(input: RawFlashcardAudio): AudioValidationResult {
  const provider = typeof input.provider === 'string' ? input.provider.trim().toUpperCase() : ''
  if (provider !== FLASHCARD_AUDIO_PROVIDER) return { ok: false, reason: 'provider' }

  const fileId = typeof input.fileId === 'string' ? input.fileId.trim() : ''
  if (!fileId || fileId.length > MAX_TEXT_LENGTH) return { ok: false, reason: 'fileId' }

  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name || name.length > MAX_TEXT_LENGTH) return { ok: false, reason: 'name' }

  const mimeType = typeof input.mimeType === 'string' ? normalizeAudioMimeType(input.mimeType) : ''
  if (!(FLASHCARD_AUDIO_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return { ok: false, reason: 'mimeType' }
  }

  const sizeBytes = typeof input.sizeBytes === 'number' ? input.sizeBytes : Number(input.sizeBytes)
  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0) return { ok: false, reason: 'sizeInvalid' }
  if (sizeBytes > FLASHCARD_AUDIO_MAX_SIZE_BYTES) return { ok: false, reason: 'sizeTooLarge' }

  return { ok: true, audio: { provider, fileId, name, mimeType, sizeBytes } }
}

export async function fetchDriveAudioMetadata(fileId: string, accessToken: string): Promise<FlashcardAudio> {
  const url = `${DRIVE_API_URL}/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size&supportsAllDrives=true`
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } })
  if (!response.ok) throw new DriveAudioAccessError(response.status)
  const data = await response.json() as { id?: string; name?: string; mimeType?: string; size?: string | number }
  const result = validateFlashcardAudio({
    provider: FLASHCARD_AUDIO_PROVIDER,
    fileId: data.id ?? fileId,
    name: data.name,
    mimeType: data.mimeType,
    sizeBytes: data.size
  })
  if (!result.ok) throw new DriveAudioValidationError(result.reason)
  return result.audio
}

export async function downloadDriveAudio(fileId: string, accessToken: string): Promise<Blob> {
  const url = `${DRIVE_API_URL}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } })
  if (!response.ok) throw new DriveAudioAccessError(response.status)
  return response.blob()
}

export function formatAudioSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${Math.round(kb * 10) / 10} KB`
  const mb = kb / 1024
  return `${Math.round(mb * 10) / 10} MB`
}
