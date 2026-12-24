package com.studyflow.app.core.links

import android.content.Context
import android.content.Intent
import android.net.Uri
import com.studyflow.app.BuildConfig

// As páginas de conta são servidas pelo mesmo host da API (nginx), por isso derivam do baseUrl
// quando `studyflow.siteBaseUrl` não é configurado.
private val siteBase: String
    get() = BuildConfig.SITE_BASE_URL.trim().ifBlank { BuildConfig.API_BASE_URL.trim() }

fun siteUrl(path: String): String =
    siteBase.trimEnd('/') + "/" + path.trimStart('/')

val resetPasswordUrl: String get() = siteUrl("user/reset-password")
val privacyPolicyUrl: String get() = siteUrl("app/privacidade/")

/** Base do front web do Estudos (SPA com hash navigation). */
val studyAppUrl: String get() = siteUrl("app/study/")

/** Página de perfil/créditos onde a compra do crédito avulso é iniciada. */
val creditsUrl: String get() = studyAppUrl.trimEnd('/') + "/#/profile"

fun openExternal(context: Context, url: String) {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    runCatching { context.startActivity(intent) }
}
