package com.studyflow.app.domain.credits

import org.junit.Assert.assertEquals
import org.junit.Test

class CreditsFormatTest {

    @Test
    fun `formats the default credit price`() {
        assertEquals("R$ 5,00", CreditsFormat.price(500))
    }

    @Test
    fun `formats zero and cents`() {
        assertEquals("R$ 0,00", CreditsFormat.price(0))
        assertEquals("R$ 0,05", CreditsFormat.price(5))
        assertEquals("R$ 5,50", CreditsFormat.price(550))
    }

    @Test
    fun `formats thousands with brazilian separator and clamps negatives`() {
        assertEquals("R$ 1.234,56", CreditsFormat.price(123456))
        assertEquals("R$ 0,00", CreditsFormat.price(-100))
    }
}
