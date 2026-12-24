package com.studyflow.app.feature.flashcards

import com.studyflow.app.core.network.Envelope
import com.studyflow.app.data.remote.FlashcardDeckDto
import com.studyflow.app.data.remote.FlashcardDeckPageDto
import com.studyflow.app.data.remote.FlashcardDto
import com.studyflow.app.data.remote.FlashcardPageDto
import com.studyflow.app.data.remote.FlashcardReviewRequest
import com.studyflow.app.data.remote.FlashcardsApi
import com.studyflow.app.data.repository.FlashcardsRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class FlashcardsViewModelTest {

    private val dispatcher = StandardTestDispatcher()

    private class FakeFlashcardsApi : FlashcardsApi {
        var decks = listOf(
            FlashcardDeckDto(id = "deck-1", name = "Biologia", dueCount = 1L),
        )
        var cards = listOf(cardDto("card-1"))
        var due = listOf(cardDto("card-1"))
        var reviewQuality: String? = null
        var failReview = false

        override suspend fun decks(page: Int, size: Int): Envelope<FlashcardDeckPageDto> =
            Envelope(data = FlashcardDeckPageDto(decks))

        override suspend fun cards(deckId: String, page: Int, size: Int): Envelope<FlashcardPageDto> =
            Envelope(data = FlashcardPageDto(cards))

        override suspend fun due(page: Int, size: Int): Envelope<FlashcardPageDto> =
            Envelope(data = FlashcardPageDto(due))

        override suspend fun reviewCard(id: String, body: FlashcardReviewRequest): Envelope<FlashcardDto> {
            if (failReview) throw RuntimeException("falha")
            reviewQuality = body.quality
            decks = decks.map { it.copy(dueCount = 0L) }
            due = emptyList()
            return Envelope(data = cardDto(id))
        }

        private companion object {
            fun cardDto(id: String) = FlashcardDto(
                id = id,
                deckId = "deck-1",
                front = "Frente",
                back = "Verso",
            )
        }
    }

    @Before
    fun setUp() {
        Dispatchers.setMain(dispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    @Test
    fun `load selects first deck and loads its cards`() = runTest(dispatcher) {
        val vm = FlashcardsViewModel(FlashcardsRepository(FakeFlashcardsApi()))
        advanceUntilIdle()

        val state = vm.state.value
        assertFalse(state.loading)
        assertEquals("deck-1", state.selectedDeckId)
        assertEquals(1, state.cards.size)
        assertEquals(1L, state.dueTotal)
    }

    @Test
    fun `study reveals and records review quality`() = runTest(dispatcher) {
        val api = FakeFlashcardsApi()
        val vm = FlashcardsViewModel(FlashcardsRepository(api))
        advanceUntilIdle()

        vm.startStudy()
        advanceUntilIdle()
        assertTrue(vm.state.value.studying)
        assertFalse(vm.state.value.revealed)

        vm.reveal()
        assertTrue(vm.state.value.revealed)

        vm.answer("good")
        advanceUntilIdle()

        assertEquals("good", api.reviewQuality)
        assertFalse(vm.state.value.studying)
        assertNull(vm.state.value.errorKey)
        assertEquals(0L, vm.state.value.dueTotal)
    }

    @Test
    fun `failed review keeps the card in the study queue`() = runTest(dispatcher) {
        val api = FakeFlashcardsApi().apply { failReview = true }
        val vm = FlashcardsViewModel(FlashcardsRepository(api))
        advanceUntilIdle()

        vm.startStudy()
        advanceUntilIdle()
        vm.reveal()
        vm.answer("again")
        advanceUntilIdle()

        val state = vm.state.value
        assertEquals("flashcardReviewFailed", state.errorKey)
        assertTrue(state.studying)
        assertTrue(state.revealed)
        assertFalse(state.reviewing)
    }
}
