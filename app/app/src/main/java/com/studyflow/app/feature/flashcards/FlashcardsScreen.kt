package com.studyflow.app.feature.flashcards

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.studyflow.app.core.i18n.LocalStrings
import com.studyflow.app.core.i18n.Strings
import com.studyflow.app.core.links.openExternal
import com.studyflow.app.core.ui.components.CardTitle
import com.studyflow.app.core.ui.components.ContentCard
import com.studyflow.app.core.ui.components.EmptyNote
import com.studyflow.app.core.ui.components.ErrorBanner
import com.studyflow.app.core.ui.components.LinkButton
import com.studyflow.app.core.ui.components.LoadingScreen
import com.studyflow.app.core.ui.components.RefreshableLazyColumn
import com.studyflow.app.core.ui.components.Subtitle
import com.studyflow.app.core.ui.components.Tag
import com.studyflow.app.core.ui.theme.StudyFlowTheme
import com.studyflow.app.data.model.Flashcard
import com.studyflow.app.data.model.FlashcardAudio
import com.studyflow.app.data.model.FlashcardDeck
import com.studyflow.app.domain.flashcards.FlashcardStudy
import com.studyflow.app.ui.appViewModel

@Composable
fun FlashcardsScreen() {
    val vm: FlashcardsViewModel = appViewModel { FlashcardsViewModel(it.flashcardsRepository) }
    val state by vm.state.collectAsStateWithLifecycle()
    val s = LocalStrings.current

    BackHandler(enabled = state.studying) { vm.stopStudy() }

    if (state.loading) {
        LoadingScreen(s["flashcardsLoading"])
        return
    }

    if (state.studying && state.currentCard != null) {
        StudyView(state = state, strings = s, onReveal = vm::reveal, onAnswer = vm::answer, onStop = vm::stopStudy)
        return
    }

    RefreshableLazyColumn(
        isRefreshing = state.refreshing,
        onRefresh = { vm.load(silent = true) },
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item { Subtitle(s["flashcardsAppSubtitle"]) }
        item {
            Text(
                s["flashcardsReadOnlyHint"],
                style = MaterialTheme.typography.bodySmall,
                color = StudyFlowTheme.colors.subtle,
            )
        }

        if (state.errorKey != null) {
            item {
                ErrorBanner(
                    message = s[state.errorKey!!],
                    onRetry = { vm.load() },
                    retryLabel = s["retry"],
                )
            }
        }

        item {
            ContentCard {
                CardTitle(
                    title = s["flashcardsDueTitle"],
                    action = {
                        if (state.dueTotal > 0) {
                            Tag(
                                text = state.dueTotal.toString(),
                                color = MaterialTheme.colorScheme.onPrimary,
                                background = MaterialTheme.colorScheme.primary,
                            )
                        }
                    },
                )
                Spacer(Modifier.height(10.dp))
                if (state.dueTotal > 0) {
                    Button(
                        onClick = vm::startStudy,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Text(s.format("flashcardsStudyCount", "count" to state.dueTotal))
                    }
                } else {
                    EmptyNote(s["flashcardsNoneDue"])
                }
            }
        }

        item {
            ContentCard {
                CardTitle(
                    title = s["flashcardDecks"],
                    action = {
                        if (state.decks.isNotEmpty()) {
                            Tag(
                                text = state.decks.size.toString(),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                background = MaterialTheme.colorScheme.background,
                            )
                        }
                    },
                )
                Spacer(Modifier.height(10.dp))
                if (state.decks.isEmpty()) {
                    EmptyNote(s["flashcardsNoDecks"])
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        state.decks.forEach { deck ->
                            DeckRow(
                                deck = deck,
                                selected = deck.id == state.selectedDeckId,
                                onClick = { vm.selectDeck(deck.id) },
                            )
                        }
                    }
                }
            }
        }

        item {
            ContentCard {
                val deck = state.selectedDeck
                if (deck == null) {
                    EmptyNote(s["flashcardsSelectDeck"])
                } else {
                    DeckCards(
                        deck = deck,
                        cards = state.cards,
                        loading = state.cardsLoading,
                        strings = s,
                    )
                }
            }
        }
    }
}

@Composable
private fun DeckRow(deck: FlashcardDeck, selected: Boolean, onClick: () -> Unit) {
    val background = if (selected) StudyFlowTheme.colors.primarySoft else MaterialTheme.colorScheme.background
    val titleColor = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(background, RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                deck.name,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = titleColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (!deck.description.isNullOrBlank()) {
                Text(
                    deck.description,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        if (deck.dueCount > 0) {
            Tag(
                text = deck.dueCount.toString(),
                color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                background = if (selected) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.background,
            )
        }
    }
}

@Composable
private fun DeckCards(deck: FlashcardDeck, cards: List<Flashcard>, loading: Boolean, strings: Strings) {
    val context = LocalContext.current
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(deck.name, style = MaterialTheme.typography.titleMedium)
        if (!deck.description.isNullOrBlank()) {
            Text(
                deck.description,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 4.dp),
            )
        }
        if (loading) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(vertical = 14.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(8.dp))
                Text(
                    strings["flashcardsLoadingCards"],
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            return@Column
        }
        Text(
            strings.format("flashcardCardCount", "count" to cards.size),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 2.dp, bottom = 8.dp),
        )
        if (cards.isEmpty()) {
            EmptyNote(strings["flashcardsNoCards"])
        } else {
            cards.forEachIndexed { index, card ->
                if (index > 0) HorizontalDivider(color = StudyFlowTheme.colors.border)
                CardRow(card = card, strings = strings, onOpenAudio = { audio ->
                    runCatching { openExternal(context, FlashcardStudy.driveUrl(audio.fileId)) }
                })
            }
        }
    }
}

@Composable
private fun CardRow(card: Flashcard, strings: Strings, onOpenAudio: (FlashcardAudio) -> Unit) {
    val s = strings
    Column(
        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(card.front, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
        Text(card.back, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            "${s["flashcardDueLabel"]}: ${FlashcardStudy.formatDue(card.dueDate, s.locale)} · " +
                s.format("flashcardInterval", "days" to card.intervalDays),
            style = MaterialTheme.typography.labelSmall,
            color = StudyFlowTheme.colors.subtle,
        )
        card.audio?.let { audio ->
            AudioLink(audio = audio, strings = s, onOpen = { onOpenAudio(audio) })
        }
    }
}

@Composable
private fun AudioLink(audio: FlashcardAudio, strings: Strings, onOpen: () -> Unit) {
    val s = strings
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(
            s.format(
                "flashcardAudioAttached",
                "name" to audio.name,
                "size" to FlashcardStudy.formatSize(audio.sizeBytes),
            ),
            style = MaterialTheme.typography.labelSmall,
            color = StudyFlowTheme.colors.subtle,
        )
        LinkButton(text = s["flashcardAudioOpenDrive"], onClick = onOpen)
        Text(
            s["flashcardAudioOpenHint"],
            style = MaterialTheme.typography.labelSmall,
            color = StudyFlowTheme.colors.subtle,
        )
    }
}

@Composable
private fun StudyView(
    state: FlashcardsUiState,
    strings: Strings,
    onReveal: () -> Unit,
    onAnswer: (String) -> Unit,
    onStop: () -> Unit,
) {
    val s = strings
    val card = state.currentCard ?: return
    val context = LocalContext.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(s["flashcardsStudyMode"], style = MaterialTheme.typography.titleMedium)
            Tag(
                text = s.format("flashcardsRemaining", "count" to state.studyQueue.size),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                background = MaterialTheme.colorScheme.surface,
            )
        }

        if (state.errorKey != null) {
            ErrorBanner(message = s[state.errorKey])
        }

        ContentCard {
            Text(
                s["flashcardFront"],
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                fontWeight = FontWeight.SemiBold,
            )
            Spacer(Modifier.height(8.dp))
            Text(card.front, style = MaterialTheme.typography.titleMedium)
            card.audio?.let { audio ->
                Spacer(Modifier.height(12.dp))
                AudioLink(
                    audio = audio,
                    strings = s,
                    onOpen = { runCatching { openExternal(context, FlashcardStudy.driveUrl(audio.fileId)) } },
                )
            }
            if (state.revealed) {
                Spacer(Modifier.height(18.dp))
                HorizontalDivider(color = StudyFlowTheme.colors.border)
                Spacer(Modifier.height(18.dp))
                Text(
                    s["flashcardBack"],
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontWeight = FontWeight.SemiBold,
                )
                Spacer(Modifier.height(8.dp))
                Text(card.back, style = MaterialTheme.typography.titleMedium)
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            LinkButton(
                text = s["cancelAction"],
                onClick = onStop,
                enabled = !state.reviewing,
            )
            Spacer(Modifier.weight(1f))
            if (state.reviewing) {
                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
            }
            if (!state.revealed) {
                Button(onClick = onReveal, shape = RoundedCornerShape(12.dp)) {
                    Text(s["flashcardReveal"])
                }
            } else {
                OutlinedButton(
                    onClick = { onAnswer("again") },
                    enabled = !state.reviewing,
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text(s["flashcardAgain"])
                }
                Button(
                    onClick = { onAnswer("good") },
                    enabled = !state.reviewing,
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text(s["flashcardGood"])
                }
            }
        }
    }
}
