package com.studyflow.app.data.repository

import com.studyflow.app.core.network.unwrap
import com.studyflow.app.data.mappers.Mappers
import com.studyflow.app.data.model.CreditsStatus
import com.studyflow.app.data.model.DashboardData
import com.studyflow.app.data.model.Flashcard
import com.studyflow.app.data.model.FlashcardDeck
import com.studyflow.app.data.model.FocusSession
import com.studyflow.app.data.model.Note
import com.studyflow.app.data.model.NoteFolder
import com.studyflow.app.data.model.ReviewReport
import com.studyflow.app.data.remote.CreateFocusRequest
import com.studyflow.app.data.remote.CreditsApi
import com.studyflow.app.data.remote.DashboardApi
import com.studyflow.app.data.remote.FlashcardsApi
import com.studyflow.app.data.remote.FlashcardReviewRequest
import com.studyflow.app.data.remote.FocusApi
import com.studyflow.app.data.remote.FolderRequest
import com.studyflow.app.data.remote.NotesApi
import com.studyflow.app.data.remote.ReviewApi
import com.studyflow.app.data.remote.SaveNoteRequest
import java.time.LocalDate

class DashboardRepository(private val api: DashboardApi) {
    suspend fun load(): DashboardData = Mappers.dashboard(api.get().unwrap())
}

class NotesRepository(private val api: NotesApi) {
    suspend fun getFolders(): List<NoteFolder> =
        api.folders(page = 0, size = LIST_PAGE_SIZE).unwrap().items.orEmpty().map(Mappers::folder)

    suspend fun saveNote(id: String, title: String, content: String, folderId: String? = null): Note =
        Mappers.note(api.saveNote(id, SaveNoteRequest(title, content, folderId)).unwrap(), folderId)

    suspend fun createFolder(name: String, parentId: String? = null): NoteFolder =
        Mappers.folder(api.createFolder(FolderRequest(name, parentId)).unwrap())

    suspend fun createNote(folderId: String, title: String, content: String): Note =
        Mappers.note(api.createNote(folderId, SaveNoteRequest(title, content)).unwrap(), folderId)

    suspend fun renameFolder(id: String, name: String): NoteFolder =
        Mappers.folder(api.renameFolder(id, FolderRequest(name)).unwrap())

    suspend fun deleteNote(id: String) {
        api.deleteNote(id)
    }

    suspend fun deleteFolder(id: String) {
        api.deleteFolder(id)
    }

    private companion object {
        const val LIST_PAGE_SIZE = 100
    }
}

class FocusRepository(private val api: FocusApi) {
    /** O back interpreta `date` no fuso local do servidor, então mandamos o dia do aparelho. */
    suspend fun getTodaySessions(): List<FocusSession> =
        api.sessions(
            page = 0,
            size = LIST_PAGE_SIZE,
            date = LocalDate.now().toString(),
        ).unwrap().items.orEmpty().map(Mappers::focus)

    suspend fun createSession(title: String, minutes: Int): FocusSession =
        Mappers.focus(api.create(CreateFocusRequest(title, minutes)).unwrap())

    private companion object {
        const val LIST_PAGE_SIZE = 100
    }
}

class FlashcardsRepository(private val api: FlashcardsApi) {
    suspend fun getDecks(): List<FlashcardDeck> =
        api.decks(page = 0, size = LIST_PAGE_SIZE).unwrap().items.orEmpty().map(Mappers::flashcardDeck)

    suspend fun getCards(deckId: String): List<Flashcard> =
        api.cards(deckId, page = 0, size = CARD_PAGE_SIZE).unwrap().items.orEmpty().map(Mappers::flashcard)

    suspend fun getDueCards(): List<Flashcard> =
        api.due(page = 0, size = CARD_PAGE_SIZE).unwrap().items.orEmpty().map(Mappers::flashcard)

    suspend fun reviewCard(id: String, quality: String): Flashcard =
        Mappers.flashcard(api.reviewCard(id, FlashcardReviewRequest(quality)).unwrap())

    private companion object {
        const val LIST_PAGE_SIZE = 100
        const val CARD_PAGE_SIZE = 500
    }
}

class ReviewRepository(private val api: ReviewApi) {
    suspend fun getReport(): ReviewReport = Mappers.review(api.report().unwrap())
}

class CreditsRepository(private val api: CreditsApi) {
    suspend fun getStatus(): CreditsStatus = Mappers.credits(api.get().unwrap())
}
