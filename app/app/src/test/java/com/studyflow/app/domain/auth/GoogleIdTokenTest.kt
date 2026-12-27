package com.studyflow.app.domain.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Base64

class GoogleIdTokenTest {

    private fun token(payloadJson: String): String {
        val header = Base64.getUrlEncoder().withoutPadding()
            .encodeToString("""{"alg":"none","typ":"JWT"}""".toByteArray())
        val payload = Base64.getUrlEncoder().withoutPadding().encodeToString(payloadJson.toByteArray())
        return "$header.$payload.signature"
    }

    @Test
    fun `decodes email and name from payload`() {
        val profile = GoogleIdToken.decode(token("""{"email":"Ana@Uni.BR","name":"Ana Souza"}"""))
        assertEquals("ana@uni.br", profile.email)
        assertEquals("Ana Souza", profile.name)
    }

    @Test
    fun `falls back to given and family name`() {
        val profile = GoogleIdToken.decode(
            token("""{"email":"ana@uni.br","given_name":"Ana","family_name":"Souza"}"""),
        )
        assertEquals("ana@uni.br", profile.email)
        assertEquals("Ana Souza", profile.name)
    }

    @Test
    fun `falls back to email prefix when name is missing`() {
        val profile = GoogleIdToken.decode(token("""{"email":"ana.souza@uni.br"}"""))
        assertEquals("ana.souza", profile.name)
    }

    @Test
    fun `invalid tokens return empty profile instead of throwing`() {
        val empty = token("""{"email":"ana@uni.br"}""")
        assertNull(GoogleIdToken.decode(null).email)
        assertNull(GoogleIdToken.decode("").email)
        assertNull(GoogleIdToken.decode("sem-pontos").email)
        assertNull(GoogleIdToken.decode("a.%%%").email)
        assertEquals("ana@uni.br", GoogleIdToken.decode(empty).email)
    }

    @Test
    fun `emails match ignores case and spaces`() {
        assertTrue(GoogleIdToken.emailsMatch("Ana@Uni.BR ", " ana@uni.br"))
        assertFalse(GoogleIdToken.emailsMatch("ana@uni.br", "outra@uni.br"))
        assertFalse(GoogleIdToken.emailsMatch(null, "ana@uni.br"))
        assertFalse(GoogleIdToken.emailsMatch("", "ana@uni.br"))
    }
}
