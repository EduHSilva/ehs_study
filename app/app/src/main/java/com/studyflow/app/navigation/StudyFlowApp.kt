package com.studyflow.app.navigation

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalOnBackPressedDispatcherOwner
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.outlined.Checklist
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.navArgument
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.studyflow.app.core.i18n.LocalStrings
import com.studyflow.app.core.session.AuthUser
import com.studyflow.app.core.ui.components.InitialAvatar
import com.studyflow.app.core.ui.theme.StudyFlowTheme
import com.studyflow.app.feature.auth.AuthScreen
import com.studyflow.app.feature.auth.SessionViewModel
import com.studyflow.app.feature.credits.PlanLimitDialog
import com.studyflow.app.feature.dashboard.DashboardScreen
import com.studyflow.app.feature.flashcards.FlashcardsScreen
import com.studyflow.app.feature.kanban.KanbanScreen
import com.studyflow.app.feature.more.MoreScreen
import com.studyflow.app.feature.notes.NotesLeaveGuard
import com.studyflow.app.feature.notes.NotesNavigation
import com.studyflow.app.feature.notes.NotesScreen
import com.studyflow.app.feature.pomodoro.PomodoroScreen
import com.studyflow.app.feature.pomodoro.PomodoroWidget
import com.studyflow.app.feature.profile.ProfileScreen
import com.studyflow.app.feature.projects.ProjectDetailScreen
import com.studyflow.app.feature.projects.ProjectsScreen
import com.studyflow.app.feature.tasks.TasksScreen
import com.studyflow.app.ui.appViewModel
import kotlinx.coroutines.launch

private data class TabDestination(
    val route: String,
    val icon: ImageVector,
    val selectedIcon: ImageVector,
    val labelKey: String,
)

private val tabs = listOf(
    TabDestination(Routes.DASHBOARD, Icons.Outlined.Home, Icons.Filled.Home, "dashboard"),
    TabDestination(Routes.TASKS, Icons.Outlined.Checklist, Icons.Filled.Checklist, "tasks"),
    TabDestination(Routes.NOTES, Icons.Outlined.Description, Icons.Filled.Description, "notes"),
    TabDestination(Routes.POMODORO, Icons.Outlined.Timer, Icons.Filled.Timer, "pomodoro"),
    TabDestination(Routes.MORE, Icons.Outlined.GridView, Icons.Filled.GridView, "more"),
)

private val tabRoutes = tabs.map { it.route }.toSet()

@Composable
fun StudyFlowApp() {
    val sessionVm: SessionViewModel = appViewModel { SessionViewModel(it.authRepository) }
    val session by sessionVm.session.collectAsStateWithLifecycle()
    val user = session?.user

    if (user == null) {
        AuthScreen()
    } else {
        MainScaffold(user = user, onLogout = sessionVm::logout)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MainScaffold(user: AuthUser, onLogout: () -> Unit) {
    val s = LocalStrings.current
    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val route = backStackEntry?.destination?.route
    val scope = rememberCoroutineScope()
    val isSecondary = route != null && route !in tabRoutes
    val selectedTab = if (isSecondary) Routes.MORE else route

    val navigateTo: (String) -> Unit = navigateTo@ { destination ->
        if (destination == route) return@navigateTo
        scope.launch {
            if (route == Routes.NOTES && !NotesLeaveGuard.canLeave()) return@launch
            if (destination in tabRoutes) {
                navController.navigate(destination) {
                    popUpTo(navController.graph.findStartDestination().id) { saveState = true }
                    launchSingleTop = true
                    restoreState = true
                }
            } else {
                navController.navigate(destination) { launchSingleTop = true }
            }
        }
    }

    val backDispatcher = LocalOnBackPressedDispatcherOwner.current?.onBackPressedDispatcher
    val goBack: () -> Unit = {
        when {
            backDispatcher != null -> backDispatcher.onBackPressed()
            else -> if (!navController.popBackStack()) navigateTo(Routes.MORE)
        }
    }

    // Voltar com alterações não salvas na nota passa pelo mesmo diálogo antes de sair da tela.
    BackHandler(enabled = route == Routes.NOTES) {
        scope.launch {
            if (NotesLeaveGuard.canLeave()) navController.popBackStack()
        }
    }

    val title = when (route) {
        Routes.TASKS -> s["tasks"]
        Routes.NOTES -> s["notesTitle"]
        Routes.POMODORO -> s["pomodoro"]
        Routes.MORE -> s["more"]
        Routes.KANBAN -> s["kanban"]
        Routes.FLASHCARDS -> s["flashcardsTitle"]
        Routes.PROJECTS, Routes.PROJECT_DETAIL -> s["projectsTitle"]
        Routes.PROFILE -> s["profileTitle"]
        else -> s["dashboard"]
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        title,
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.SemiBold,
                    )
                },
                navigationIcon = {
                    if (isSecondary) {
                        IconButton(onClick = goBack) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = s["goBack"])
                        }
                    }
                },
                actions = {
                    if (!isSecondary) {
                        IconButton(onClick = { navigateTo(Routes.PROFILE) }) {
                            InitialAvatar(
                                name = user.name,
                                size = 30.dp,
                                contentDescription = s["profileTitle"],
                            )
                        }
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                    titleContentColor = MaterialTheme.colorScheme.onBackground,
                    navigationIconContentColor = MaterialTheme.colorScheme.onBackground,
                    actionIconContentColor = MaterialTheme.colorScheme.onBackground,
                ),
            )
        },
        bottomBar = {
            AppBottomBar(
                selectedRoute = selectedTab,
                onSelect = navigateTo,
            )
        },
    ) { innerPadding ->
        Column(
            Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            Box(Modifier.fillMaxWidth().weight(1f)) {
                NavHost(
                    navController = navController,
                    startDestination = Routes.DASHBOARD,
                    modifier = Modifier.fillMaxSize(),
                ) {
                    composable(Routes.DASHBOARD) {
                        DashboardScreen(
                            onNavigate = navigateTo,
                            onOpenNote = { id ->
                                NotesNavigation.request(id)
                                navigateTo(Routes.NOTES)
                            },
                        )
                    }
                    composable(Routes.TASKS) { TasksScreen() }
                    composable(Routes.NOTES) { NotesScreen() }
                    composable(Routes.POMODORO) { PomodoroScreen() }
                    composable(Routes.MORE) {
                        MoreScreen(
                            user = user,
                            onOpen = navigateTo,
                            onLogout = onLogout,
                        )
                    }
                    composable(Routes.KANBAN) { KanbanScreen() }
                    composable(Routes.FLASHCARDS) { FlashcardsScreen() }
                    composable(Routes.PROJECTS) {
                        ProjectsScreen(onOpenProject = { id -> navController.navigate(Routes.projectDetail(id)) })
                    }
                    composable(
                        route = Routes.PROJECT_DETAIL,
                        arguments = listOf(navArgument("projectId") { type = NavType.StringType }),
                    ) { entry ->
                        ProjectDetailScreen(
                            projectId = entry.arguments?.getString("projectId").orEmpty(),
                            onBack = goBack,
                            onManageTasks = { navigateTo(Routes.TASKS) },
                        )
                    }
                    composable(Routes.PROFILE) { ProfileScreen() }

                }
            }
            if (route != Routes.POMODORO) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 10.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    PomodoroWidget(
                        onOpen = { navigateTo(Routes.POMODORO) },
                        modifier = Modifier
                            .widthIn(max = 440.dp)
                            .fillMaxWidth(),
                    )
                }
            }
        }
    }
    PlanLimitDialog()
}

@Composable
private fun AppBottomBar(
    selectedRoute: String?,
    onSelect: (String) -> Unit,
) {
    val s = LocalStrings.current
    val colors = StudyFlowTheme.colors

    Column {
        HorizontalDivider(color = colors.border)
        NavigationBar(
            containerColor = MaterialTheme.colorScheme.surface,
            tonalElevation = 0.dp,
        ) {
            tabs.forEach { destination ->
                val selected = selectedRoute == destination.route
                NavigationBarItem(
                    selected = selected,
                    onClick = { onSelect(destination.route) },
                    icon = {
                        Icon(
                            imageVector = if (selected) destination.selectedIcon else destination.icon,
                            contentDescription = null,
                        )
                    },
                    label = {
                        Text(
                            s[destination.labelKey],
                            style = MaterialTheme.typography.labelSmall,
                            maxLines = 1,
                        )
                    },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = MaterialTheme.colorScheme.primary,
                        selectedTextColor = MaterialTheme.colorScheme.primary,
                        unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                        unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant,
                        indicatorColor = colors.primarySoft,
                    ),
                )
            }
        }
    }
}
