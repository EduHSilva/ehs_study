package com.studyflow.app.feature.profile

import android.app.Activity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PrivacyTip
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.studyflow.app.core.i18n.LocalStrings
import com.studyflow.app.core.links.creditsUrl
import com.studyflow.app.core.links.openExternal
import com.studyflow.app.core.links.privacyPolicyUrl
import com.studyflow.app.core.ui.components.ContentCard
import com.studyflow.app.core.ui.components.ErrorBanner
import com.studyflow.app.core.ui.components.FieldLabel
import com.studyflow.app.core.ui.components.InitialAvatar
import com.studyflow.app.core.ui.components.RefreshableLazyColumn
import com.studyflow.app.core.ui.components.Subtitle
import com.studyflow.app.core.ui.theme.StudyFlowTheme
import com.studyflow.app.domain.auth.Cpf
import com.studyflow.app.feature.auth.GoogleSignIn
import com.studyflow.app.feature.credits.CreditsCard
import com.studyflow.app.feature.credits.CreditsViewModel
import com.studyflow.app.ui.LocalContainer
import com.studyflow.app.ui.appViewModel
import kotlinx.coroutines.launch

@Composable
fun ProfileScreen() {
    val vm: ProfileViewModel = appViewModel { ProfileViewModel(it.authRepository) }
    val state by vm.state.collectAsStateWithLifecycle()
    val creditsVm: CreditsViewModel = appViewModel { CreditsViewModel(it.creditsRepository) }
    val creditsState by creditsVm.state.collectAsStateWithLifecycle()
    val session by vm.session.collectAsStateWithLifecycle()
    val s = LocalStrings.current
    val context = LocalContext.current
    val container = LocalContainer.current
    val activity = context as? Activity
    val scope = rememberCoroutineScope()

    val user = session?.user
    var name by rememberSaveable(user?.name) { mutableStateOf(user?.name.orEmpty()) }
    var showUnlinkConfirm by rememberSaveable { mutableStateOf(false) }
    val cpfValue = user?.cpf?.takeIf { it.isNotBlank() }?.let { Cpf.mask(it) } ?: "—"
    val googleLinked = user?.googleLinked == true
    val googleEmail = user?.googleEmail
    val googleStatus = when {
        !googleLinked -> s["googleAccountNotLinked"]
        !googleEmail.isNullOrBlank() -> s.format("googleAccountLinkedEmail", "email" to googleEmail)
        else -> s["googleAccountLinked"]
    }
    val googleErrorMessage = state.googleErrorMessage
    val googleErrorKey = state.googleErrorKey
    val googleErrorAccount = state.googleErrorAccount
    val googleErrorGoogle = state.googleErrorGoogle
    val googleError = when {
        googleErrorMessage != null -> googleErrorMessage
        googleErrorKey == "googleLinkEmailMismatch" &&
            googleErrorAccount != null && googleErrorGoogle != null ->
            s.format(
                "googleLinkEmailMismatch",
                "account" to googleErrorAccount,
                "google" to googleErrorGoogle,
            )
        googleErrorKey != null -> s[googleErrorKey]
        else -> null
    }
    val googleSuccess = state.googleSuccessMessage ?: state.googleSuccessKey?.let { s[it] }

    RefreshableLazyColumn(
        isRefreshing = creditsState.refreshing,
        onRefresh = { creditsVm.refresh() },
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item { Subtitle(s["profileSubtitle"]) }

        item {
            CreditsCard(
                state = creditsState,
                onRetry = { creditsVm.load() },
                onRefresh = { creditsVm.refresh() },
                onBuy = { openExternal(context, creditsUrl) },
            )
        }

        item {
            ContentCard {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    InitialAvatar(name = user?.name.orEmpty(), size = 64.dp)
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            user?.name.orEmpty(),
                            style = MaterialTheme.typography.titleLarge,
                        )
                        Text(
                            user?.email.orEmpty(),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }

        item {
            ContentCard {
                FieldLabel(s["profileNameLabel"])
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(
                    shape = RoundedCornerShape(12.dp),
                    value = name,
                    onValueChange = { name = it },
                    placeholder = { Text(s["usernamePlaceholder"]) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                    modifier = Modifier.fillMaxWidth(),
                )

                Spacer(Modifier.height(14.dp))
                FieldLabel(s["profileEmailLabel"])
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(
                    shape = RoundedCornerShape(12.dp),
                    value = user?.email.orEmpty(),
                    onValueChange = {},
                    enabled = false,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )

                Spacer(Modifier.height(14.dp))
                FieldLabel(s["cpfLabel"])
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(
                    shape = RoundedCornerShape(12.dp),
                    value = cpfValue,
                    onValueChange = {},
                    enabled = false,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )

                Spacer(Modifier.height(14.dp))
                FieldLabel(s["profileIdLabel"])
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(
                    shape = RoundedCornerShape(12.dp),
                    value = user?.id.orEmpty(),
                    onValueChange = {},
                    enabled = false,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )

                if (state.errorKey != null) {
                    Spacer(Modifier.height(14.dp))
                    ErrorBanner(message = s[state.errorKey!!])
                }
                if (state.saved) {
                    Spacer(Modifier.height(14.dp))
                    Text(
                        text = s["profileSaveSuccess"],
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(StudyFlowTheme.colors.successSoft, RoundedCornerShape(12.dp))
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        style = MaterialTheme.typography.bodySmall,
                        color = StudyFlowTheme.colors.success,
                    )
                }

                Spacer(Modifier.height(18.dp))
                Button(
                    onClick = { vm.updateName(name) },
                    enabled = !state.pending,
                    modifier = Modifier.fillMaxWidth().height(44.dp),
                    shape = RoundedCornerShape(12.dp),
                ) {
                    if (state.pending) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp,
                            color = MaterialTheme.colorScheme.onPrimary,
                        )
                        Spacer(Modifier.width(8.dp))
                    }
                    Text(if (state.pending) s["profileSaving"] else s["profileSave"])
                }
            }
        }

        item {
            ContentCard {
                Text(s["googleAccountTitle"], style = MaterialTheme.typography.titleLarge)
                Spacer(Modifier.height(6.dp))
                Text(
                    googleStatus,
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = if (googleLinked) FontWeight.SemiBold else FontWeight.Normal,
                    color = if (googleLinked) StudyFlowTheme.colors.success else MaterialTheme.colorScheme.onSurfaceVariant,
                )

                if (googleError != null) {
                    Spacer(Modifier.height(12.dp))
                    ErrorBanner(message = googleError)
                }
                if (googleSuccess != null) {
                    Spacer(Modifier.height(12.dp))
                    Text(
                        text = googleSuccess,
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(StudyFlowTheme.colors.successSoft, RoundedCornerShape(12.dp))
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        style = MaterialTheme.typography.bodySmall,
                        color = StudyFlowTheme.colors.success,
                    )
                }

                Spacer(Modifier.height(12.dp))
                if (googleLinked) {
                    OutlinedButton(
                        onClick = { showUnlinkConfirm = true },
                        enabled = !state.googlePending,
                        modifier = Modifier.fillMaxWidth().height(44.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        if (state.googlePending) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.primary,
                            )
                            Spacer(Modifier.width(8.dp))
                        }
                        Text(if (state.googlePending) s["googleUnlinking"] else s["googleUnlinkAction"])
                    }
                } else {
                    Text(
                        s["googleLinkHint"],
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(12.dp))
                    if (container.googleLoginEnabled && activity != null) {
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    val token = runCatching {
                                        GoogleSignIn.requestIdToken(activity, container.googleWebClientId)
                                    }.getOrNull()
                                    if (token != null) vm.linkGoogle(token) else vm.reportGoogleLinkFailure()
                                }
                            },
                            enabled = !state.googlePending,
                            modifier = Modifier.fillMaxWidth().height(44.dp),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            if (state.googlePending) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                                Spacer(Modifier.width(8.dp))
                            } else {
                                Text("G", fontWeight = FontWeight.Bold)
                                Spacer(Modifier.width(8.dp))
                            }
                            Text(s["googleLinkAction"])
                        }
                    } else {
                        Text(
                            s["googleLinkUnavailable"],
                            style = MaterialTheme.typography.bodySmall,
                            color = StudyFlowTheme.colors.subtle,
                        )
                    }
                }
            }
        }

        item {
            ContentCard {
                TextButton(
                    onClick = { openExternal(context, privacyPolicyUrl) },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(
                        Icons.Filled.PrivacyTip,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(s["privacyPolicy"])
                }
            }
        }
    }

    if (showUnlinkConfirm) {
        AlertDialog(
            onDismissRequest = { showUnlinkConfirm = false },
            title = { Text(s["googleUnlinkAction"]) },
            text = { Text(s["googleUnlinkConfirm"]) },
            confirmButton = {
                TextButton(
                    onClick = {
                        showUnlinkConfirm = false
                        vm.unlinkGoogle()
                    },
                ) {
                    Text(s["confirmAction"])
                }
            },
            dismissButton = {
                TextButton(onClick = { showUnlinkConfirm = false }) {
                    Text(s["cancelAction"])
                }
            },
        )
    }
}
