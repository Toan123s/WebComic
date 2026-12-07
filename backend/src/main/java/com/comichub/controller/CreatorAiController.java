package com.comichub.controller;

import com.comichub.dto.ai.CreatorAiChatRequest;
import com.comichub.dto.ai.ReaderAiChatResponse;
import com.comichub.service.ReaderAiConversationService;
import com.comichub.service.SubscriptionAccessService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/creator/ai")
public class CreatorAiController {

    private final ReaderAiConversationService conversationService;
    private final SubscriptionAccessService subscriptionAccessService;

    public CreatorAiController(
            ReaderAiConversationService conversationService,
            SubscriptionAccessService subscriptionAccessService) {
        this.conversationService = conversationService;
        this.subscriptionAccessService = subscriptionAccessService;
    }

    @PostMapping("/chat")
    @PreAuthorize("hasRole('AUTHOR')")
    public ResponseEntity<ReaderAiChatResponse> chat(
            @Valid @RequestBody CreatorAiChatRequest request,
            Authentication authentication) {
        if (!subscriptionAccessService.hasActiveCreatorPlan(authentication.getName())) {
            throw new ResponseStatusException(
                    HttpStatus.PAYMENT_REQUIRED,
                    "Cần gói Creator đang hoạt động để review truyện.");
        }
        return ResponseEntity.ok(
                conversationService.chatCreator(authentication.getName(), request));
    }
}
