package com.studyflow.app.feature.credits

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.studyflow.app.core.i18n.LocalStrings
import com.studyflow.app.core.ui.components.CardTitle
import com.studyflow.app.core.ui.components.ContentCard
import com.studyflow.app.core.ui.components.ErrorBanner
import com.studyflow.app.core.ui.theme.StudyFlowTheme
import com.studyflow.app.domain.credits.CreditsFormat

@Composable
fun CreditsCard(
    state: CreditsUiState,
    onRetry: () -> Unit,
    onRefresh: () -> Unit,
    onBuy: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val s = LocalStrings.current
    ContentCard(modifier = modifier) {
        CardTitle(
            title = s["creditsTitle"],
            action = {
                TextButton(
                    onClick = onRefresh,
                    enabled = !state.loading && !state.refreshing,
                ) {
                    Text(s["creditsRefresh"])
                }
            },
        )
        Spacer(Modifier.height(8.dp))

        val status = state.status
        when {
            state.loading && status == null -> {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                    Text(
                        s["creditsLoading"],
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            state.errorKey != null && status == null -> {
                ErrorBanner(
                    message = s[state.errorKey ?: "creditsLoadFailed"],
                    onRetry = onRetry,
                    retryLabel = s["retry"],
                )
            }

            status != null -> {
                if (status.admin) {
                    Text(
                        text = s["creditsAdminUnlimited"],
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(StudyFlowTheme.colors.primarySoft, RoundedCornerShape(12.dp))
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                    )
                } else {
                    Text(
                        s["creditsFreeLimitHint"],
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(12.dp))
                    CreditsStatRow(
                        label = s["creditsAbntLabel"],
                        value = s.format("creditsUsage", "used" to state.abntReview.used, "limit" to state.abntReview.limit),
                    )
                    Spacer(Modifier.height(8.dp))
                    CreditsStatRow(
                        label = s["creditsSimulationLabel"],
                        value = s.format("creditsUsage", "used" to state.simulation.used, "limit" to state.simulation.limit),
                    )
                    Spacer(Modifier.height(8.dp))
                    CreditsStatRow(
                        label = s["creditsBalanceLabel"],
                        value = s.format("creditsBalanceCount", "count" to state.creditsBalance),
                        highlight = state.creditsBalance == 0,
                    )
                    Spacer(Modifier.height(12.dp))
                    Text(
                        s["creditsSharedHint"],
                        style = MaterialTheme.typography.bodySmall,
                        color = StudyFlowTheme.colors.subtle,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        s.format("creditsPriceHint", "price" to CreditsFormat.price(state.creditPriceCents)),
                        style = MaterialTheme.typography.bodySmall,
                        color = StudyFlowTheme.colors.subtle,
                    )
                    Spacer(Modifier.height(14.dp))
                    Text(
                        s["creditsSiteHint"],
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = onBuy,
                        modifier = Modifier.fillMaxWidth().height(44.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Text(s["creditsBuyOnSite"])
                    }
                }

                if (state.errorKey != null) {
                    Spacer(Modifier.height(12.dp))
                    ErrorBanner(
                        message = s[state.errorKey ?: "creditsLoadFailed"],
                        onRetry = onRetry,
                        retryLabel = s["retry"],
                    )
                }
            }
        }
    }
}

@Composable
private fun CreditsStatRow(
    label: String,
    value: String,
    highlight: Boolean = false,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            label,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.weight(1f),
        )
        Spacer(Modifier.width(12.dp))
        Text(
            value,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.SemiBold,
            color = if (highlight) StudyFlowTheme.colors.warning else MaterialTheme.colorScheme.onSurface,
        )
    }
}
