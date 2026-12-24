package com.studyflow.app.domain.credits

/** Formatação determinística de preço em reais (mesmo formato `R$ 5,00` do web). */
object CreditsFormat {
    fun price(cents: Int): String {
        val safe = if (cents > 0) cents else 0
        val reais = safe / 100
        val centavos = safe % 100
        return "R$ ${groupThousands(reais)},${centavos.toString().padStart(2, '0')}"
    }

    private fun groupThousands(value: Int): String =
        value.toString().reversed().chunked(3).joinToString(".").reversed()
}
