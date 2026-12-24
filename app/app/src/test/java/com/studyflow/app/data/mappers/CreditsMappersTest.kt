package com.studyflow.app.data.mappers

import com.studyflow.app.data.remote.CreditsFeatureDto
import com.studyflow.app.data.remote.CreditsFeaturesDto
import com.studyflow.app.data.remote.CreditsStatusDto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CreditsMappersTest {

    @Test
    fun `credits maps quotas, balance and price`() {
        val status = Mappers.credits(
            CreditsStatusDto(
                month = "2026-12",
                timeZone = "America/Sao_Paulo",
                admin = false,
                features = CreditsFeaturesDto(
                    abntReview = CreditsFeatureDto(used = 1, limit = 1),
                    simulation = CreditsFeatureDto(used = 0, limit = 1),
                ),
                creditsBalance = 2,
                creditPriceCents = 500,
            ),
        )

        assertEquals("2026-12", status.month)
        assertEquals("America/Sao_Paulo", status.timeZone)
        assertFalse(status.admin)
        assertEquals(1, status.features.abntReview.used)
        assertEquals(1, status.features.abntReview.limit)
        assertEquals(0, status.features.simulation.used)
        assertEquals(1, status.features.simulation.limit)
        assertEquals(2, status.creditsBalance)
        assertEquals(500, status.creditPriceCents)
    }

    @Test
    fun `credits fills defaults when backend omits fields`() {
        val status = Mappers.credits(CreditsStatusDto())

        assertFalse(status.admin)
        assertTrue(status.month.isEmpty())
        assertEquals(0, status.features.abntReview.used)
        assertEquals(1, status.features.abntReview.limit)
        assertEquals(0, status.features.simulation.used)
        assertEquals(1, status.features.simulation.limit)
        assertEquals(0, status.creditsBalance)
        assertEquals(500, status.creditPriceCents)
    }

    @Test
    fun `credits keeps admin flag`() {
        val status = Mappers.credits(CreditsStatusDto(admin = true, creditsBalance = 0))

        assertTrue(status.admin)
    }
}
