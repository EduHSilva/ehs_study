import { computed, ref } from 'vue'
import { useI18n } from '../../composables/useI18n'
import { onSessionCacheReset } from '../../composables/useSessionCache'
import { createFolder, createNote as createNoteRequest, deleteFolder, deleteNote, getFolders, renameFolder as renameFolderRequest, saveNote } from './notes.api'
import { findFolder, findFolderByNoteId, flattenFolders } from './folderTree'
import type { NoteFolder } from './types'

// Nota que outra tela (o dashboard) pediu para abrir. O pedido é consumido no próximo `load`,
// quando as pastas chegam e dá para localizar a nota.
const requestedNoteId = ref<string | null>(null)

export const requestOpenNote = (id: string) => {
  requestedNoteId.value = id
}

// Cache de módulo: pastas e seleção sobrevivem à troca de tela; ao voltar, a tela aparece na
// hora e a lista é revalidada em segundo plano.
const folders = ref<NoteFolder[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const selectedFolderId = ref<string | null>(null)
const selectedNoteId = ref<string | null>(null)
let loaded = false
let inFlight: Promise<void> | null = null
let cacheEpoch = 0

onSessionCacheReset(() => {
  cacheEpoch += 1
  loaded = false
  inFlight = null
  requestedNoteId.value = null
  folders.value = []
  selectedFolderId.value = null
  selectedNoteId.value = null
  loading.value = true
  error.value = null
})

export function useNotes() {
  const { t } = useI18n()
  const saving = ref(false)

  const selectedFolder = computed(() => findFolder(folders.value, selectedFolderId.value))
  const folderNotes = computed(() => selectedFolder.value?.notes ?? [])
  const selectedNote = computed(() => folderNotes.value.find(note => note.id === selectedNoteId.value) ?? null)

  const load = (): Promise<void> => {
    // Prefetch disparado pelo hover pode estar em andamento quando a tela pede uma nota
    // específica; nesse caso espera a busca atual e roda de novo já com o pedido.
    if (inFlight) return inFlight.then(() => (requestedNoteId.value ? load() : undefined))
    const epoch = cacheEpoch
    const requested = requestedNoteId.value
    requestedNoteId.value = null
    loading.value = !loaded
    error.value = null
    inFlight = (async () => {
      try {
        const nextFolders = await getFolders()
        if (epoch !== cacheEpoch) return
        folders.value = nextFolders
        const requestedFolder = requested ? findFolderByNoteId(nextFolders, requested) : null
        if (requestedFolder) {
          selectedFolderId.value = requestedFolder.id
          selectedNoteId.value = requested
        } else if (!findFolder(nextFolders, selectedFolderId.value)) {
          // Sem seleção válida (primeira visita ou pasta removida), abre a primeira pasta.
          const firstFolder = nextFolders[0] ?? null
          selectedFolderId.value = firstFolder?.id ?? null
          selectedNoteId.value = firstFolder?.notes[0]?.id ?? null
        } else if (!folderNotes.value.some(note => note.id === selectedNoteId.value)) {
          selectedNoteId.value = folderNotes.value[0]?.id ?? null
        }
        loaded = true
      } catch {
        if (epoch !== cacheEpoch) return
        error.value = t('notesLoadFailed')
      } finally {
        if (epoch === cacheEpoch) {
          loading.value = false
          inFlight = null
        }
      }
    })()
    return inFlight
  }

  const selectFolder = (id: string) => {
    selectedFolderId.value = id
    selectedNoteId.value = findFolder(folders.value, id)?.notes[0]?.id ?? null
  }

  const selectNote = (id: string) => {
    selectedNoteId.value = id
  }

  const saveSelected = async (title: string, content: string): Promise<boolean> => {
    if (!selectedNote.value) return false
    saving.value = true
    error.value = null
    try {
      Object.assign(selectedNote.value, await saveNote(selectedNote.value.id, { title, content }))
      return true
    } catch {
      error.value = t('noteSaveFailed')
      return false
    } finally {
      saving.value = false
    }
  }

  const addNote = async (title: string, content: string): Promise<boolean> => {
    const folder = selectedFolder.value
    if (!folder) return false
    if (!title.trim()) {
      error.value = t('noteTitleRequired')
      return false
    }
    saving.value = true
    error.value = null
    try {
      const note = await createNoteRequest(folder.id, title.trim(), content)
      folder.notes.push(note)
      selectedNoteId.value = note.id
      return true
    } catch {
      error.value = t('noteCreateFailed')
      return false
    } finally {
      saving.value = false
    }
  }

  const addFolder = async (parentId?: string) => {
    error.value = null
    try {
      if (parentId) {
        const parent = findFolder(folders.value, parentId)
        if (!parent || parent.parentId) return
        const folder = await createFolder(`${t('newSubfolder')} ${parent.subfolders.length + 1}`, parent.id)
        parent.subfolders.push(folder)
        selectFolder(folder.id)
        return
      }
      const folder = await createFolder(`${t('newFolder')} ${folders.value.length + 1}`)
      folders.value.push(folder)
      selectFolder(folder.id)
    } catch {
      error.value = t('folderCreateFailed')
    }
  }

  const removeSelectedNote = async () => {
    const note = selectedNote.value
    if (!note) return
    error.value = null
    try {
      await deleteNote(note.id)
      const folder = selectedFolder.value
      if (folder) folder.notes = folder.notes.filter(item => item.id !== note.id)
      selectedNoteId.value = folderNotes.value[0]?.id ?? null
    } catch {
      error.value = t('noteDeleteFailed')
    }
  }

  const removeFolder = async (id: string) => {
    error.value = null
    try {
      const target = findFolder(folders.value, id)
      const parentId = target?.parentId ?? null
      await deleteFolder(id)
      if (parentId) {
        const parent = findFolder(folders.value, parentId)
        if (parent) parent.subfolders = parent.subfolders.filter(folder => folder.id !== id)
      } else {
        folders.value = folders.value.filter(folder => folder.id !== id)
      }
      if (!findFolder(folders.value, selectedFolderId.value)) {
        const fallback = findFolder(folders.value, parentId) ?? folders.value[0] ?? null
        selectedFolderId.value = fallback?.id ?? null
        selectedNoteId.value = fallback?.notes[0]?.id ?? null
      }
    } catch {
      error.value = t('folderDeleteFailed')
    }
  }

  const moveNote = async (noteId: string, targetFolderId: string): Promise<boolean> => {
    const source = flattenFolders(folders.value).find(folder => folder.notes.some(note => note.id === noteId)) ?? null
    const note = source?.notes.find(item => item.id === noteId) ?? null
    const target = findFolder(folders.value, targetFolderId)
    if (!source || !note || !target || source.id === target.id) return false
    saving.value = true
    error.value = null
    try {
      const saved = await saveNote(note.id, { title: note.title, content: note.content, folderId: target.id })
      note.title = saved.title
      note.content = saved.content
      note.folderId = target.id
      source.notes = source.notes.filter(item => item.id !== note.id)
      target.notes.push(note)
      selectedFolderId.value = target.id
      selectedNoteId.value = note.id
      return true
    } catch {
      error.value = t('noteMoveFailed')
      return false
    } finally {
      saving.value = false
    }
  }

  const renameFolder = async (id: string, name: string) => {
    const folder = findFolder(folders.value, id)
    if (!folder || !name.trim()) return false
    error.value = null
    try {
      const renamed = await renameFolderRequest(id, name.trim())
      folder.name = renamed.name
      return true
    } catch {
      error.value = t('folderRenameFailed')
      return false
    }
  }

  return { folders, folderNotes, selectedFolder, selectedNote, loading, saving, error, selectedFolderId, selectedNoteId, load, selectFolder, selectNote, saveSelected, addFolder, addNote, removeSelectedNote, removeFolder, moveNote, renameFolder }
}
