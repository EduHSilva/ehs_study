package com.studyflow.app.feature.flashcards

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.studyflow.app.data.model.Flashcard
import com.studyflow.app.data.model.FlashcardDeck
import com.studyflow.app.data.repository.FlashcardsRepository
import com.studyflow.app.domain.flashcards.FlashcardStudy
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class FlashcardsUiState(
    val decks: List<FlashcardDeck> = emptyList(),
    val selectedDeckId: String? = null,
    val cards: List<Flashcard> = emptyList(),
    val studyQueue: List<Flashcard> = emptyList(),
    val revealed: Boolean = false,
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val cardsLoading: Boolean = false,
    val reviewing: Boolean = false,
    val errorKey: String? = null,
) {
    val selectedDeck: FlashcardDeck? get() = decks.firstOrNull { it.id == selectedDeckId }
    val dueTotal: Long get() = decks.sumOf { it.dueCount }
    val studying: Boolean get() = studyQueue.isNotEmpty()
    val currentCard: Flashcard? get() = studyQueue.firstOrNull()
}

class FlashcardsViewModel(
    private val flashcardsRepository: FlashcardsRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(FlashcardsUiState())
    val state: StateFlow<FlashcardsUiState> = _state.asStateFlow()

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
                val decks = flashcardsRepository.getDecks()
                val selectedId = _state.value.selectedDeckId
                    ?.takeIf { id -> decks.any { it.id == id } }
                    ?: decks.firstOrNull()?.id
                val cards = if (selectedId != null) flashcardsRepository.getCards(selectedId) else emptyList()
                _state.update {
                    it.copy(
                        decks = decks,
                        selectedDeckId = selectedId,
                        cards = cards,
                        loading = false,
                        refreshing = false,
                        errorKey = null,
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _state.update {
                    it.copy(loading = false, refreshing = false, errorKey = "flashcardsLoadFailed")
                }
            }
        }
    }

    fun selectDeck(id: String) {
        if (_state.value.selectedDeckId == id) return
        _state.update { it.copy(selectedDeckId = id, cards = emptyList(), cardsLoading = true, errorKey = null) }
        viewModelScope.launch {
            try {
                val cards = flashcardsRepository.getCards(id)
                if (_state.value.selectedDeckId != id) return@launch
                _state.update { it.copy(cards = cards, cardsLoading = false) }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                if (_state.value.selectedDeckId == id) {
                    _state.update { it.copy(cardsLoading = false, errorKey = "flashcardsLoadFailed") }
                }
            }
        }
    }

    fun startStudy() {
        if (_state.value.studying) return
        _state.update { it.copy(errorKey = null) }
        viewModelScope.launch {
            try {
                val due = flashcardsRepository.getDueCards()
                if (due.isEmpty()) {
                    _state.update { it.copy(studyQueue = emptyList(), revealed = false, errorKey = "flashcardsNoneDue") }
                } else {
                    _state.update { it.copy(studyQueue = due, revealed = false, errorKey = null) }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _state.update { it.copy(errorKey = "flashcardsLoadFailed") }
            }
        }
    }

    fun reveal() {
        if (!_state.value.studying) return
        _state.update { it.copy(revealed = true) }
    }

    fun answer(quality: String) {
        val card = _state.value.currentCard ?: return
        if (_state.value.reviewing) return
        _state.update { it.copy(reviewing = true, errorKey = null) }
        viewModelScope.launch {
            try {
                val updated = flashcardsRepository.reviewCard(card.id, quality)
                val refreshedDecks = try {
                    flashcardsRepository.getDecks()
                } catch (e: CancellationException) {
                    throw e
                } catch (_: Exception) {
                    null
                }
                _state.update { current ->
                    current.copy(
                        studyQueue = FlashcardStudy.removeCard(current.studyQueue, updated.id),
                        revealed = false,
                        reviewing = false,
                        cards = current.cards.map { if (it.id == updated.id) updated else it },
                        decks = refreshedDecks ?: current.decks.map { deck ->
                            if (deck.id == updated.deckId) {
                                deck.copy(dueCount = (deck.dueCount - 1).coerceAtLeast(0L))
                            } else {
                                deck
                            }
                        },
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _state.update { it.copy(reviewing = false, errorKey = "flashcardReviewFailed") }
            }
        }
    }

    fun stopStudy() {
        _state.update { it.copy(studyQueue = emptyList(), revealed = false) }
    }
}
