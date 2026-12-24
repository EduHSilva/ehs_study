package com.studyflow.app.feature.credits

import com.studyflow.app.core.network.Envelope
import com.studyflow.app.core.network.PlanLimitExceededException
import com.studyflow.app.data.remote.CreditsApi
import com.studyflow.app.data.remote.CreditsFeatureDto
import com.studyflow.app.data.remote.CreditsFeaturesDto
import com.studyflow.app.data.remote.CreditsStatusDto
import com.studyflow.app.data.repository.CreditsRepository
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
class CreditsViewModelTest {

    private val dispatcher = StandardTestDispatcher()

    private class FakeCreditsApi : CreditsApi {
        var status = statusDto()
        var failure: Exception? = null
        var calls = 0

        override suspend fun get(): Envelope<CreditsStatusDto> {
            calls += 1
            failure?.let { throw it }
            return Envelope(data = status)
        }

        companion object {
            fun statusDto(balance: Int = 2, used: Int = 1) = CreditsStatusDto(
                month = "2026-12",
                timeZone = "America/Sao_Paulo",
                admin = false,
                features = CreditsFeaturesDto(
                    abntReview = CreditsFeatureDto(used = used, limit = 1),
                    simulation = CreditsFeatureDto(used = 0, limit = 1),
                ),
                creditsBalance = balance,
                creditPriceCents = 500,
            )
        }
    }

    @Before
    fun setUp() {
        Dispatchers.setMain(dispatcher)
        PlanLimitCenter.dismiss()
    }

    @After
    fun tearDown() {
        PlanLimitCenter.dismiss()
        Dispatchers.resetMain()
    }

    @Test
    fun `load fills quotas and balance`() = runTest(dispatcher) {
        val vm = CreditsViewModel(CreditsRepository(FakeCreditsApi()))
        advanceUntilIdle()

        val state = vm.state.value
        assertFalse(state.loading)
        assertNull(state.errorKey)
        assertEquals(1, state.abntReview.used)
        assertEquals(1, state.abntReview.limit)
        assertEquals(0, state.simulation.used)
        assertEquals(2, state.creditsBalance)
        assertEquals(500, state.creditPriceCents)
    }

    @Test
    fun `failed load shows friendly error and retry recovers`() = runTest(dispatcher) {
        val api = FakeCreditsApi().apply { failure = RuntimeException("falha") }
        val vm = CreditsViewModel(CreditsRepository(api))
        advanceUntilIdle()

        assertEquals("creditsLoadFailed", vm.state.value.errorKey)
        assertNull(vm.state.value.status)
        assertFalse(vm.state.value.loading)

        api.failure = null
        vm.load()
        advanceUntilIdle()

        assertNull(vm.state.value.errorKey)
        assertEquals(2, vm.state.value.creditsBalance)
    }

    @Test
    fun `refresh revalidates the balance`() = runTest(dispatcher) {
        val api = FakeCreditsApi()
        val vm = CreditsViewModel(CreditsRepository(api))
        advanceUntilIdle()

        api.status = FakeCreditsApi.statusDto(balance = 1)
        vm.refresh()
        advanceUntilIdle()

        assertEquals(1, vm.state.value.creditsBalance)
        assertEquals(2, api.calls)
    }

    @Test
    fun `plan limit error opens dialog and revalidates credits`() = runTest(dispatcher) {
        val api = FakeCreditsApi()
        val vm = CreditsViewModel(CreditsRepository(api))
        advanceUntilIdle()

        val error = PlanLimitExceededException(
            message = "Você já usou seu simulado gratuito do mês.",
            feature = "simulation",
            limit = 1,
            current = 1,
        )
        val handled = vm.handleActionError(error)
        advanceUntilIdle()

        assertTrue(handled)
        assertEquals(2, api.calls)
        val prompt = PlanLimitCenter.prompt.value
        assertEquals("simulation", prompt?.feature)
        assertEquals(1, prompt?.limit)
        assertEquals(1, prompt?.current)
        assertEquals("Você já usou seu simulado gratuito do mês.", prompt?.message)
    }

    @Test
    fun `non plan limit error is not swallowed`() = runTest(dispatcher) {
        val vm = CreditsViewModel(CreditsRepository(FakeCreditsApi()))
        advanceUntilIdle()

        val handled = vm.handleActionError(RuntimeException("outro erro"))

        assertFalse(handled)
        assertNull(PlanLimitCenter.prompt.value)
    }
}
