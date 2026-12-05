package com.comichub.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ComicModerationServiceTest {

    @Mock
    private ObjectProvider<ChatClient.Builder> chatClientBuilderProvider;

    @Test
    void disabledAiKeepsComicForHumanReviewWithoutCallingProvider() {
        ComicModerationService service =
                new ComicModerationService(chatClientBuilderProvider, false);

        ComicModerationService.Assessment assessment =
                service.assess("A comic", "A synopsis");

        assertEquals(ComicModerationService.Action.REVIEW, assessment.action());
        verifyNoInteractions(chatClientBuilderProvider);
    }

    @Test
    void missingProviderKeepsComicForHumanReview() {
        when(chatClientBuilderProvider.getIfAvailable()).thenReturn(null);
        ComicModerationService service =
                new ComicModerationService(chatClientBuilderProvider, true);

        ComicModerationService.Assessment assessment =
                service.assess("A comic", "A synopsis");

        assertEquals(ComicModerationService.Action.REVIEW, assessment.action());
    }

    @Test
    void onlyHighConfidenceDecisionsForKnownCategoriesAreAutomatic() {
        var safe = new ComicModerationService.Assessment(
                ComicModerationService.Action.APPROVE, "NONE", 0.90, "");
        var borderline = new ComicModerationService.Assessment(
                ComicModerationService.Action.APPROVE, "NONE", 0.89, "");
        var knownViolation = new ComicModerationService.Assessment(
                ComicModerationService.Action.REJECT, "HATE", 0.95, "Reason");
        var unclearCategory = new ComicModerationService.Assessment(
                ComicModerationService.Action.REJECT, "OTHER", 0.99, "Reason");

        assertTrue(safe.shouldAutoApprove());
        assertFalse(borderline.shouldAutoApprove());
        assertTrue(knownViolation.shouldAutoReject());
        assertFalse(unclearCategory.shouldAutoReject());
    }
}
