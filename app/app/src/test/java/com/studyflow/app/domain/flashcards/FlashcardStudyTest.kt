package com.studyflow.app.domain.flashcards

import com.studyflow.app.data.model.Flashcard
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.Locale

class FlashcardStudyTest {

    private fun card(id: String) = Flashcard(
        id = id,
        deckId = "deck",
        front = id,
        back = id,
        dueDate = null,
        intervalDays = 0,
        easeFactor = 2.5,
        repetitions = 0,
        lastReviewedAt = null,
        audio = null,
    )

    @Test
    fun `removeCard drops only the reviewed card and keeps order`() {
        val queue = listOf(card("a"), card("b"), card("c"))

        assertEquals(listOf("a", "c"), FlashcardStudy.removeCard(queue, "b").map { it.id })
    }

    @Test
    fun `drive url points to the file view`() {
        assertEquals("https://drive.google.com/file/d/abc123/view", FlashcardStudy.driveUrl("abc123"))
    }

    @Test
    fun `formatSize mirrors web units`() {
        assertEquals("0 B", FlashcardStudy.formatSize(0))
        assertEquals("512 B", FlashcardStudy.formatSize(512))
        assertEquals("7.3 KB", FlashcardStudy.formatSize(7500))
        assertEquals("2 KB", FlashcardStudy.formatSize(2048))
        assertEquals("1.5 MB", FlashcardStudy.formatSize(1572864))
    }

    @Test
    fun `formatDue uses brazilian short date`() {
        val formatted = FlashcardStudy.formatDue("2026-12-23T12:00:00.000+00:00", Locale.forLanguageTag("pt-BR"))

        assertEquals("23/12/2026", formatted)
    }
}
