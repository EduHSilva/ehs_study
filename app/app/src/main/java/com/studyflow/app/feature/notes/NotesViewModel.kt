package com.studyflow.app.feature.notes

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.studyflow.app.core.settings.AppSettings
import com.studyflow.app.data.model.Note
import com.studyflow.app.data.model.NoteFolder
import com.studyflow.app.data.repository.NotesRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal fun List<NoteFolder>.findFolderById(id: String?): NoteFolder? {
    if (id == null) return null
    for (folder in this) {
        if (folder.id == id) return folder
        folder.subfolders.findFolderById(id)?.let { return it }
    }
    return null
}

internal fun List<NoteFolder>.flattenFolders(): List<NoteFolder> =
    flatMap { listOf(it) + it.subfolders.flattenFolders() }

internal fun List<NoteFolder>.folderByNoteId(noteId: String): NoteFolder? {
    for (folder in this) {
        if (folder.notes.any { it.id == noteId }) return folder
        folder.subfolders.folderByNoteId(noteId)?.let { return it }
    }
    return null
}

internal fun List<NoteFolder>.mapFolder(id: String, transform: (NoteFolder) -> NoteFolder): List<NoteFolder> =
    map { folder ->
        if (folder.id == id) {
            transform(folder)
        } else {
            folder.copy(subfolders = folder.subfolders.mapFolder(id, transform))
        }
    }

internal fun List<NoteFolder>.removeFolderById(id: String): List<NoteFolder> =
    filterNot { it.id == id }.map { it.copy(subfolders = it.subfolders.removeFolderById(id)) }

internal fun List<NoteFolder>.replaceNote(note: Note): List<NoteFolder> =
    map { folder ->
        if (folder.id == note.folderId) {
            folder.copy(notes = folder.notes.map { if (it.id == note.id) note else it })
        } else {
            folder.copy(subfolders = folder.subfolders.replaceNote(note))
        }
    }

data class NotesUiState(
    val folders: List<NoteFolder> = emptyList(),
    val selectedFolderId: String? = null,
    val selectedNoteId: String? = null,
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val saving: Boolean = false,
    val errorKey: String? = null,
    val savedMessageKey: String? = null,
) {
    val selectedFolder: NoteFolder?
        get() = folders.findFolderById(selectedFolderId)

    val folderNotes: List<Note>
        get() = selectedFolder?.notes.orEmpty()

    val selectedNote: Note?
        get() = folderNotes.firstOrNull { it.id == selectedNoteId }
}

class NotesViewModel(
    private val notesRepository: NotesRepository,
    private val settings: AppSettings,
) : ViewModel() {

    private val _state = MutableStateFlow(NotesUiState())
    val state: StateFlow<NotesUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load(silent: Boolean = false) {
        viewModelScope.launch {
            if (silent) {
                _state.update { it.copy(refreshing = true) }
            } else {
                _state.update { it.copy(loading = true, errorKey = null) }
            }
            try {
                val folders = notesRepository.getFolders()
                _state.update { current ->
                    // Mantém a seleção atual quando ela ainda existe após a recarga.
                    val folderId = current.selectedFolderId?.takeIf { id -> folders.findFolderById(id) != null }
                        ?: folders.firstOrNull()?.id
                    val folder = folders.findFolderById(folderId)
                    val noteId = current.selectedNoteId?.takeIf { id -> folder?.notes?.any { it.id == id } == true }
                        ?: folder?.notes?.firstOrNull()?.id
                    current.copy(
                        folders = folders,
                        selectedFolderId = folderId,
                        selectedNoteId = noteId,
                        loading = false,
                        refreshing = false,
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _state.update {
                    it.copy(loading = false, refreshing = false, errorKey = "notesLoadFailed")
                }
            }
        }
    }

    fun selectFolder(id: String) {
        _state.update { current ->
            val folder = current.folders.findFolderById(id)
            current.copy(
                selectedFolderId = id,
                selectedNoteId = folder?.notes?.firstOrNull()?.id,
                savedMessageKey = null,
            )
        }
    }

    fun selectNote(id: String) {
        _state.update { it.copy(selectedNoteId = id, savedMessageKey = null) }
    }

    /** Seleciona a pasta e a nota pedidas por outra tela; false quando a nota não existe mais. */
    fun openNote(id: String): Boolean {
        val folder = _state.value.folders.folderByNoteId(id) ?: return false
        _state.update { it.copy(selectedFolderId = folder.id, selectedNoteId = id, savedMessageKey = null) }
        return true
    }

    suspend fun saveSelected(title: String, content: String): Boolean {
        val note = _state.value.selectedNote ?: return false
        if (_state.value.saving) return false
        _state.update { it.copy(saving = true, errorKey = null, savedMessageKey = null) }
        return try {
            val saved = notesRepository.saveNote(note.id, title, content)
            val merged = saved.copy(folderId = note.folderId)
            _state.update { current -> current.copy(folders = current.folders.replaceNote(merged)) }
            _state.update { it.copy(savedMessageKey = "savedNow") }
            true
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            _state.update { it.copy(errorKey = "noteSaveFailed") }
            false
        } finally {
            _state.update { it.copy(saving = false) }
        }
    }

    suspend fun createNote(title: String, content: String): Boolean {
        val folder = _state.value.selectedFolder ?: return false
        val trimmed = title.trim()
        if (trimmed.isEmpty()) {
            _state.update { it.copy(errorKey = "noteTitleRequired") }
            return false
        }
        if (_state.value.saving) return false
        _state.update { it.copy(saving = true, errorKey = null, savedMessageKey = null) }
        return try {
            val note = notesRepository.createNote(folder.id, trimmed, content)
            _state.update { current ->
                current.copy(
                    folders = current.folders.mapFolder(folder.id) { it.copy(notes = it.notes + note) },
                    selectedNoteId = note.id,
                    savedMessageKey = "savedNow",
                )
            }
            true
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            _state.update { it.copy(errorKey = "noteCreateFailed") }
            false
        } finally {
            _state.update { it.copy(saving = false) }
        }
    }

    fun moveNote(noteId: String, targetFolderId: String) {
        val current = _state.value
        if (current.saving) return
        val source = current.folders.flattenFolders().firstOrNull { folder ->
            folder.notes.any { it.id == noteId }
        } ?: return
        val note = source.notes.firstOrNull { it.id == noteId } ?: return
        if (source.id == targetFolderId) return
        viewModelScope.launch {
            _state.update { it.copy(saving = true, errorKey = null, savedMessageKey = null) }
            try {
                notesRepository.saveNote(note.id, note.title, note.content, targetFolderId)
                val moved = note.copy(folderId = targetFolderId)
                _state.update { state ->
                    val withoutNote = state.folders.mapFolder(source.id) { folder ->
                        folder.copy(notes = folder.notes.filterNot { it.id == note.id })
                    }
                    val withNote = withoutNote.mapFolder(targetFolderId) { folder ->
                        folder.copy(notes = folder.notes + moved)
                    }
                    state.copy(
                        folders = withNote,
                        selectedFolderId = targetFolderId,
                        selectedNoteId = note.id,
                        savedMessageKey = "savedNow",
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _state.update { it.copy(errorKey = "noteMoveFailed") }
            } finally {
                _state.update { it.copy(saving = false) }
            }
        }
    }

    fun deleteSelectedNote() {
        val current = _state.value
        val note = current.selectedNote ?: return
        val folder = current.selectedFolder ?: return
        viewModelScope.launch {
            _state.update { it.copy(errorKey = null) }
            try {
                notesRepository.deleteNote(note.id)
                _state.update { state ->
                    val remaining = folder.notes.filterNot { it.id == note.id }
                    state.copy(
                        folders = state.folders.mapFolder(folder.id) { it.copy(notes = remaining) },
                        selectedNoteId = remaining.firstOrNull()?.id,
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _state.update { it.copy(errorKey = "noteDeleteFailed") }
            }
        }
    }

    fun addFolder(name: String? = null, parentId: String? = null) {
        val parent = parentId?.let { _state.value.folders.findFolderById(it) }
        if (parentId != null && (parent == null || parent.parentId != null)) return
        val trimmed = name?.trim().orEmpty()
        val folderName = trimmed.ifEmpty {
            if (parentId != null) {
                "${settings.strings()["newSubfolder"]} ${(parent?.subfolders?.size ?: 0) + 1}"
            } else {
                "${settings.strings()["newFolder"]} ${_state.value.folders.size + 1}"
            }
        }
        viewModelScope.launch {
            _state.update { it.copy(errorKey = null) }
            try {
                val folder = notesRepository.createFolder(folderName, parentId)
                _state.update { current ->
                    val folders = if (parentId != null) {
                        current.folders.mapFolder(parentId) { it.copy(subfolders = it.subfolders + folder) }
                    } else {
                        current.folders + folder
                    }
                    current.copy(
                        folders = folders,
                        selectedFolderId = folder.id,
                        selectedNoteId = folder.notes.firstOrNull()?.id,
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _state.update { it.copy(errorKey = "folderCreateFailed") }
            }
        }
    }

    fun renameFolder(id: String, name: String): Boolean {
        val trimmed = name.trim()
        if (trimmed.isEmpty()) return false
        if (_state.value.folders.findFolderById(id) == null) return false
        viewModelScope.launch {
            _state.update { it.copy(errorKey = null) }
            try {
                val renamed = notesRepository.renameFolder(id, trimmed)
                _state.update { current ->
                    current.copy(
                        folders = current.folders.mapFolder(id) { it.copy(name = renamed.name) },
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _state.update { it.copy(errorKey = "folderRenameFailed") }
            }
        }
        return true
    }

    fun deleteSelectedFolder() {
        val folder = _state.value.selectedFolder ?: return
        val parentId = folder.parentId
        viewModelScope.launch {
            _state.update { it.copy(errorKey = null) }
            try {
                notesRepository.deleteFolder(folder.id)
                _state.update { current ->
                    val folders = current.folders.removeFolderById(folder.id)
                    val fallback = folders.findFolderById(parentId) ?: folders.firstOrNull()
                    current.copy(
                        folders = folders,
                        selectedFolderId = fallback?.id,
                        selectedNoteId = fallback?.notes?.firstOrNull()?.id,
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _state.update { it.copy(errorKey = "folderDeleteFailed") }
            }
        }
    }

    fun clearError() {
        _state.update { it.copy(errorKey = null) }
    }
}
