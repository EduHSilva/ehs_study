package com.studyflow.app.core.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/**
 * Cores fora do esquema Material: sucesso/alerta/erro "soft", sidebar escura e textos sutis.
 * Espelham os tokens `--color-*` do front web.
 */
@Immutable
data class StudyFlowColors(
    val success: Color,
    val successSoft: Color,
    val warning: Color,
    val warningSoft: Color,
    val danger: Color,
    val dangerSoft: Color,
    val sidebar: Color,
    val sidebarTop: Color,
    val sidebarText: Color,
    val sidebarAccent: Color,
    val sidebarOnAccent: Color,
    val subtle: Color,
    val primarySoft: Color,
    val border: Color,
    val borderStrong: Color,
)

private val LightExtended = StudyFlowColors(
    success = LightSuccess,
    successSoft = LightSuccessSoft,
    warning = LightWarning,
    warningSoft = LightWarningSoft,
    danger = LightDanger,
    dangerSoft = LightDangerSoft,
    sidebar = LightSidebar,
    sidebarTop = LightSidebarTop,
    sidebarText = LightSidebarText,
    sidebarAccent = LightSidebarAccent,
    sidebarOnAccent = Color(0xFF102017),
    subtle = LightSubtle,
    primarySoft = LightPrimarySoft,
    border = LightBorder,
    borderStrong = LightBorderStrong,
)

private val DarkExtended = StudyFlowColors(
    success = DarkSuccess,
    successSoft = DarkSuccessSoft,
    warning = DarkWarning,
    warningSoft = DarkWarningSoft,
    danger = DarkDanger,
    dangerSoft = DarkDangerSoft,
    sidebar = DarkSidebar,
    sidebarTop = DarkSidebarTop,
    sidebarText = DarkSidebarText,
    sidebarAccent = DarkSidebarAccent,
    sidebarOnAccent = Color(0xFF102017),
    subtle = DarkSubtle,
    primarySoft = DarkPrimarySoft,
    border = DarkBorder,
    borderStrong = DarkBorderStrong,
)

private val LightScheme = lightColorScheme(
    primary = LightPrimary,
    onPrimary = LightOnPrimary,
    primaryContainer = LightPrimarySoft,
    onPrimaryContainer = LightPrimaryStrong,
    inversePrimary = DarkPrimary,
    secondary = LightSuccess,
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = LightSuccessSoft,
    onSecondaryContainer = Color(0xFF1C4A35),
    tertiary = LightWarning,
    onTertiary = Color(0xFFFFFFFF),
    tertiaryContainer = LightWarningSoft,
    onTertiaryContainer = Color(0xFF5B420F),
    error = LightDanger,
    onError = Color(0xFFFFFFFF),
    errorContainer = LightDangerSoft,
    onErrorContainer = Color(0xFF7C2F1D),
    background = LightBackground,
    onBackground = LightText,
    surface = LightSurface,
    onSurface = LightText,
    surfaceVariant = LightSurfaceVariant,
    onSurfaceVariant = LightMuted,
    surfaceTint = LightPrimary,
    inverseSurface = LightSidebar,
    inverseOnSurface = Color(0xFFE9E5D9),
    outline = LightBorderStrong,
    outlineVariant = LightBorder,
    scrim = Color(0xFF000000),
    surfaceBright = Color(0xFFFFFDF8),
    surfaceDim = Color(0xFFE6E0D3),
    surfaceContainerLowest = Color(0xFFFFFEFB),
    surfaceContainerLow = Color(0xFFFBF8F1),
    surfaceContainer = Color(0xFFF7F3EA),
    surfaceContainerHigh = Color(0xFFF1ECE1),
    surfaceContainerHighest = Color(0xFFEAE4D7),
)

private val DarkScheme = darkColorScheme(
    primary = DarkPrimary,
    onPrimary = DarkOnPrimary,
    primaryContainer = DarkPrimarySoft,
    onPrimaryContainer = Color(0xFFCFE9DA),
    inversePrimary = LightPrimary,
    secondary = DarkSuccess,
    onSecondary = Color(0xFF10231B),
    secondaryContainer = DarkSuccessSoft,
    onSecondaryContainer = Color(0xFFCFE9DA),
    tertiary = DarkWarning,
    onTertiary = Color(0xFF2E2408),
    tertiaryContainer = DarkWarningSoft,
    onTertiaryContainer = Color(0xFFF3DFB6),
    error = DarkDanger,
    onError = Color(0xFF3B1207),
    errorContainer = DarkDangerSoft,
    onErrorContainer = Color(0xFFFFD9CE),
    background = DarkBackground,
    onBackground = DarkText,
    surface = DarkSurface,
    onSurface = DarkText,
    surfaceVariant = DarkSurfaceVariant,
    onSurfaceVariant = DarkMuted,
    surfaceTint = DarkPrimary,
    inverseSurface = DarkText,
    inverseOnSurface = DarkBackground,
    outline = DarkBorderStrong,
    outlineVariant = DarkBorder,
    scrim = Color(0xFF000000),
    surfaceBright = Color(0xFF35362D),
    surfaceDim = Color(0xFF16170F),
    surfaceContainerLowest = Color(0xFF11120C),
    surfaceContainerLow = Color(0xFF1A1B14),
    surfaceContainer = Color(0xFF1E1F18),
    surfaceContainerHigh = Color(0xFF25261E),
    surfaceContainerHighest = Color(0xFF2D2E25),
)

private val StudyFlowShapes = Shapes(
    extraSmall = RoundedCornerShape(10.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(26.dp),
)

val LocalStudyFlowColors = staticCompositionLocalOf { LightExtended }

@Composable
fun StudyFlowTheme(
    darkTheme: Boolean,
    content: @Composable () -> Unit,
) {
    val colors = if (darkTheme) DarkExtended else LightExtended
    CompositionLocalProvider(LocalStudyFlowColors provides colors) {
        MaterialTheme(
            colorScheme = if (darkTheme) DarkScheme else LightScheme,
            typography = StudyFlowTypography,
            shapes = StudyFlowShapes,
            content = content,
        )
    }
}

object StudyFlowTheme {
    val colors: StudyFlowColors
        @Composable get() = LocalStudyFlowColors.current
}
