package com.studyflow.app.domain.auth

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.util.Base64

/**
 * Dados do ID token do Google usados só para pré-preencher o cadastro, mostrar o e-mail
 * no fluxo de vínculo e comparar com o e-mail da conta antes de chamar a API. A assinatura
 * é validada pelo backend; aqui o payload é lido sem verificação. Token inválido devolve
 * campos nulos em vez de lançar, espelhando `googleToken.ts` no web.
 */
data class GoogleTokenProfile(
    val email: String? = null,
    val name: String? = null,
)

object GoogleIdToken {
    @Serializable
    private data class Payload(
        val email: String? = null,
        val name: String? = null,
        @SerialName("given_name") val givenName: String? = null,
        @SerialName("family_name") val familyName: String? = null,
    )

    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
        explicitNulls = false
    }

    private fun textValue(value: String?): String? =
        value?.trim()?.takeIf { it.isNotEmpty() }

    fun decode(idToken: String?): GoogleTokenProfile {
        if (idToken.isNullOrBlank()) return GoogleTokenProfile()
        val parts = idToken.split('.')
        if (parts.size < 2) return GoogleTokenProfile()
        return runCatching {
            val base64 = parts[1].replace('-', '+').replace('_', '/')
            val padded = base64.padEnd((base64.length + 3) / 4 * 4, '=')
            val payloadJson = String(Base64.getDecoder().decode(padded), Charsets.UTF_8)
            val payload = json.decodeFromString(Payload.serializer(), payloadJson)
            val email = textValue(payload.email)
            val fullName = textValue(payload.name)
            val givenFamily = listOfNotNull(textValue(payload.givenName), textValue(payload.familyName))
                .joinToString(" ")
                .takeIf { it.isNotBlank() }
            val emailPrefix = email?.substringBefore('@')
            val name = fullName ?: givenFamily ?: emailPrefix
            GoogleTokenProfile(
                email = email?.lowercase(),
                name = name,
            )
        }.getOrElse { GoogleTokenProfile() }
    }

    fun emailsMatch(first: String?, second: String?): Boolean {
        if (first.isNullOrBlank() || second.isNullOrBlank()) return false
        return first.trim().equals(second.trim(), ignoreCase = true)
    }
}
