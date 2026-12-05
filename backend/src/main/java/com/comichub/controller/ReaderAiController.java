package com.comichub.controller;

import com.comichub.dto.ai.ReaderAiChatRequest;
import com.comichub.dto.ai.ReaderAiChatResponse;
import com.comichub.dto.ai.ReaderAiConversationMessageResponse;
import com.comichub.dto.ai.ReaderAiConversationResponse;
import com.comichub.service.ReaderAiConversationService;
import com.comichub.service.SubscriptionAccessService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/reader/ai")
public class ReaderAiController {

    private final ReaderAiConversationService conversationService;
    private final SubscriptionAccessService subscriptionAccessService;

    public ReaderAiController(
            ReaderAiConversationService conversationService,
            SubscriptionAccessService subscriptionAccessService) {
        this.conversationService = conversationService;
        this.subscriptionAccessService = subscriptionAccessService;
    }

    @GetMapping("/conversations")
    @PreAuthorize("isAuthenticated()")
    public List<ReaderAiConversationResponse> getConversations(Authentication authentication) {
        return conversationService.listConversations(authentication.getName());
    }

    @PostMapping("/conversations")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ReaderAiConversationResponse> createConversation(
            Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(conversationService.createConversation(authentication.getName()));
    }

    @GetMapping("/conversations/{conversationId}/messages")
    @PreAuthorize("isAuthenticated()")
    public List<ReaderAiConversationMessageResponse> getMessages(
            @PathVariable Long conversationId,
            Authentication authentication) {
        return conversationService.getMessages(authentication.getName(), conversationId);
    }

    @DeleteMapping("/conversations/{conversationId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> deleteConversation(
            @PathVariable Long conversationId,
            Authentication authentication) {
        conversationService.deleteConversation(authentication.getName(), conversationId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/chat")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ReaderAiChatResponse> chat(
            @Valid @RequestBody ReaderAiChatRequest request,
            Authentication authentication) {
        if (!subscriptionAccessService.canUseReaderAi(authentication.getName())) {
            throw new ResponseStatusException(
                    HttpStatus.PAYMENT_REQUIRED,
                    "Cần đăng ký gói ComicHub AI hoặc Creator để sử dụng trợ lý AI.");
        }
        return ResponseEntity.ok(conversationService.chat(authentication.getName(), request));
    }
}
