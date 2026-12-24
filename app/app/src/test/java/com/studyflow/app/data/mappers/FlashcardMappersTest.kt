package com.studyflow.app.data.mappers

import com.studyflow.app.data.remote.FlashcardAudioDto
import com.studyflow.app.data.remote.FlashcardDeckDto
import com.studyflow.app.data.remote.FlashcardDto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FlashcardMappersTest {

    @Test
    fun `card maps audio metadata and defaults`() {
        val card = Mappers.flashcard(
            FlashcardDto(
                id = "card-1",
                deckId = "deck-1",
                front = "Pergunta",
                back = "Resposta",
                dueDate = "2026-12-23T10:00:00.000+00:00",
                audio = FlashcardAudioDto(
                    provider = "GOOGLE_DRIVE",
                    fileId = "drive-1",
                    name = "aula.mp3",
                    mimeType = "audio/mpeg",
                    sizeBytes = 2048L,
                ),
            ),
        )

        assertEquals("card-1", card.id)
        assertEquals("deck-1", card.deckId)
        assertEquals("Pergunta", card.front)
        assertEquals("Resposta", card.back)
        assertEquals(0, card.intervalDays)
        assertEquals(2.5, card.easeFactor, 0.0)
        assertEquals("drive-1", card.audio?.fileId)
        assertEquals("aula.mp3", card.audio?.name)
        assertEquals(2048L, card.audio?.sizeBytes)
    }

    @Test
    fun `audio without provider or file id is ignored`() {
        val card = Mappers.flashcard(
            FlashcardDto(
                id = "card-2",
                front = "Frente",
                back = "Verso",
                audio = FlashcardAudioDto(provider = "GOOGLE_DRIVE", fileId = null),
            ),
        )

        assertNull(card.audio)
    }

    @Test
    fun `deck maps due count and optional description`() {
        val deck = Mappers.flashcardDeck(
            FlashcardDeckDto(id = "deck-1", name = "Biologia", description = "Capítulo 3", dueCount = 4L),
        )

        assertEquals("deck-1", deck.id)
        assertEquals("Biologia", deck.name)
        assertEquals("Capítulo 3", deck.description)
        assertEquals(4L, deck.dueCount)
    }
}
