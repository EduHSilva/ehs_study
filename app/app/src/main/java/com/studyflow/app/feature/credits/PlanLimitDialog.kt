package com.studyflow.app.feature.credits

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.studyflow.app.core.i18n.LocalStrings
import com.studyflow.app.core.links.creditsUrl
import com.studyflow.app.core.links.openExternal

/**
 * Diálogo global do 402 `PLAN_LIMIT_EXCEEDED`: mostra a mensagem do backend (ou fallback) e
 * leva ao site para comprar o crédito avulso, já que a compra não acontece dentro do app.
 */
@Composable
fun PlanLimitDialog() {
    val prompt by PlanLimitCenter.prompt.collectAsStateWithLifecycle()
    val s = LocalStrings.current
    val context = LocalContext.current
    val current = prompt ?: return

    val featureLabel = when (current.feature) {
        "abntReview" -> s["creditsAbntLabel"]
        "simulation" -> s["creditsSimulationLabel"]
        else -> null
    }
    val message = current.message?.takeIf { it.isNotBlank() && !it.startsWith("Falha na API") }
        ?: s["planLimitFallback"]

    AlertDialog(
        onDismissRequest = { PlanLimitCenter.dismiss() },
        title = { Text(s["planLimitTitle"]) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (featureLabel != null) {
                    Text(
                        featureLabel,
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
                Text(message, style = MaterialTheme.typography.bodyMedium)
                Text(
                    s["creditsSiteHint"],
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    PlanLimitCenter.dismiss()
                    openExternal(context, creditsUrl)
                },
            ) {
                Text(s["creditsBuyOnSite"])
            }
        },
        dismissButton = {
            TextButton(onClick = { PlanLimitCenter.dismiss() }) {
                Text(s["planLimitClose"])
            }
        },
    )
}
