package com.studyflow.app.domain.flashcards

import com.studyflow.app.data.model.Flashcard
import com.studyflow.app.domain.ApiDates
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt

/** Regras de apresentação e da fila de revisão portadas de `useFlashcards.ts`. */
object FlashcardStudy {
    fun removeCard(queue: List<Flashcard>, cardId: String): List<Flashcard> =
        queue.filterNot { it.id == cardId }

    fun driveUrl(fileId: String): String = "https://drive.google.com/file/d/$fileId/view"

    fun formatDue(value: String?, locale: Locale): String {
        val date = ApiDates.instantOrNull(value)?.atZone(ZoneId.systemDefault())?.toLocalDate()
            ?: return value.orEmpty()
        return DateTimeFormatter.ofPattern("dd/MM/yyyy", locale).format(date)
    }

    fun formatSize(bytes: Long): String {
        if (bytes <= 0) return "0 B"
        if (bytes < 1024) return "$bytes B"
        val kb = bytes / 1024.0
        if (kb < 1024) return "${oneDecimal(kb)} KB"
        return "${oneDecimal(kb / 1024.0)} MB"
    }

    private fun oneDecimal(value: Double): String {
        val rounded = (value * 10).roundToInt() / 10.0
        return if (rounded % 1.0 == 0.0) rounded.toLong().toString() else rounded.toString()
    }
}
