package com.studyflow.app.feature.more

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.Style
import androidx.compose.material.icons.outlined.ViewKanban
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.studyflow.app.core.i18n.AppLanguage
import com.studyflow.app.core.i18n.LocalStrings
import com.studyflow.app.core.session.AuthUser
import com.studyflow.app.core.settings.AppTheme
import com.studyflow.app.core.settings.LocalAppSettings
import com.studyflow.app.core.ui.components.ContentCard
import com.studyflow.app.core.ui.components.InitialAvatar
import com.studyflow.app.core.ui.components.SegmentedToggle
import com.studyflow.app.core.ui.components.SectionLabel
import com.studyflow.app.core.ui.theme.StudyFlowTheme
import com.studyflow.app.navigation.Routes

@Composable
fun MoreScreen(
    user: AuthUser,
    onOpen: (String) -> Unit,
    onLogout: () -> Unit,
) {
    val s = LocalStrings.current
    val settings = LocalAppSettings.current
    val language by settings.language.collectAsStateWithLifecycle()
    val theme by settings.theme.collectAsStateWithLifecycle()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        Text(
            s["moreSubtitle"],
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        ProfileCard(user = user, onClick = { onOpen(Routes.PROFILE) })

        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            SectionLabel(s["moreStudiesSection"])
            FeatureCard(
                icon = Icons.Outlined.School,
                title = s["projectsTitle"],
                subtitle = s["moreProjectsHint"],
                onClick = { onOpen(Routes.PROJECTS) },
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(IntrinsicSize.Min),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                FeatureTile(
                    icon = Icons.Outlined.ViewKanban,
                    title = s["kanban"],
                    subtitle = s["moreKanbanHint"],
                    onClick = { onOpen(Routes.KANBAN) },
                    modifier = Modifier.weight(1f).fillMaxHeight(),
                )
                FeatureTile(
                    icon = Icons.Outlined.Style,
                    title = s["flashcardsTitle"],
                    subtitle = s["moreFlashcardsHint"],
                    onClick = { onOpen(Routes.FLASHCARDS) },
                    modifier = Modifier.weight(1f).fillMaxHeight(),
                )
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            SectionLabel(s["moreSettingsSection"])
            ContentCard {
                PreferenceBlock(label = s["languageLabel"]) {
                    SegmentedToggle(
                        options = listOf(s["portugueseLabel"], s["englishLabel"]),
                        selectedIndex = if (language == AppLanguage.EN) 1 else 0,
                        onSelect = { index ->
                            if ((index == 1) != (language == AppLanguage.EN)) settings.toggleLanguage()
                        },
                    )
                }
                Spacer(Modifier.height(16.dp))
                HorizontalDivider(color = StudyFlowTheme.colors.border)
                Spacer(Modifier.height(16.dp))
                PreferenceBlock(label = s["themeLabel"]) {
                    SegmentedToggle(
                        options = listOf(s["themeLightLabel"], s["themeDarkLabel"]),
                        selectedIndex = if (theme == AppTheme.DARK) 1 else 0,
                        onSelect = { index ->
                            if ((index == 1) != (theme == AppTheme.DARK)) settings.toggleTheme()
                        },
                    )
                }
            }
            OutlinedButton(
                onClick = onLogout,
                modifier = Modifier.fillMaxWidth().height(46.dp),
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, StudyFlowTheme.colors.danger.copy(alpha = 0.45f)),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = StudyFlowTheme.colors.danger),
            ) {
                Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(s["logoutAction"], style = MaterialTheme.typography.labelLarge)
            }
        }

        Text(
            s["footerCredit"],
            style = MaterialTheme.typography.labelSmall,
            color = StudyFlowTheme.colors.subtle,
            modifier = Modifier.fillMaxWidth(),
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun ProfileCard(user: AuthUser, onClick: () -> Unit) {
    val s = LocalStrings.current
    Surface(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, StudyFlowTheme.colors.border),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            InitialAvatar(name = user.name, size = 52.dp)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    user.name.ifBlank { s["studentFallback"] },
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    user.email.ifBlank { user.course ?: "—" },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Icon(
                Icons.AutoMirrored.Filled.KeyboardArrowRight,
                contentDescription = s["profileTitle"],
                tint = StudyFlowTheme.colors.subtle,
            )
        }
    }
}

@Composable
private fun FeatureCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, StudyFlowTheme.colors.border),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            IconBadge(icon)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text(
                    subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Icon(
                Icons.AutoMirrored.Filled.KeyboardArrowRight,
                contentDescription = null,
                tint = StudyFlowTheme.colors.subtle,
            )
        }
    }
}

@Composable
private fun FeatureTile(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, StudyFlowTheme.colors.border),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            IconBadge(icon)
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text(
                    subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
private fun IconBadge(icon: ImageVector) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = StudyFlowTheme.colors.primarySoft,
        modifier = Modifier.size(40.dp),
    ) {
        androidx.compose.foundation.layout.Box(contentAlignment = Alignment.Center) {
            Icon(
                icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(22.dp),
            )
        }
    }
}

@Composable
private fun PreferenceBlock(label: String, content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            label,
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.onSurface,
        )
        content()
    }
}

