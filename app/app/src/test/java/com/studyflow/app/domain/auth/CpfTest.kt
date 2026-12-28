package com.studyflow.app.domain.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CpfTest {

    @Test
    fun `format applies progressive pt-BR mask`() {
        assertEquals("", Cpf.format(""))
        assertEquals("529", Cpf.format("529"))
        assertEquals("529.982", Cpf.format("529982"))
        assertEquals("529.982.247-25", Cpf.format("52998224725"))
        assertEquals("529.982.247-25", Cpf.format("529.982.247-25"))
    }

    @Test
    fun `mask hides the first six digits`() {
        assertEquals("xxx.xxx.247-25", Cpf.mask("52998224725"))
        assertEquals("xxx.xxx.247-25", Cpf.mask("529.982.247-25"))
        assertEquals("—", Cpf.mask("123"))
    }

    @Test
    fun `digits keep only up to eleven numeric characters`() {
        assertEquals("52998224725", Cpf.digits("529.982.247-25"))
        assertEquals("52998224725", Cpf.digits("52998224725999"))
    }

    @Test
    fun `valid cpf passes check digits`() {
        assertTrue(Cpf.isValid("52998224725"))
        assertTrue(Cpf.isValid("529.982.247-25"))
    }

    @Test
    fun `invalid cpf is rejected`() {
        assertFalse(Cpf.isValid(""))
        assertFalse(Cpf.isValid("5299822472"))
        assertFalse(Cpf.isValid("52998224724"))
        assertFalse(Cpf.isValid("11111111111"))
        assertFalse(Cpf.isValid("00000000000"))
        assertFalse(Cpf.isValid("5299822472a"))
    }
}
