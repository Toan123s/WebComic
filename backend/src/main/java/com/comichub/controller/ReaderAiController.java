package com.comichub.controller;

import com.comichub.dto.ai.ReaderAiChatRequest;
import com.comichub.dto.ai.ReaderAiChatResponse;
import com.comichub.service.ReaderAiService;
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
@RequestMapping("/api/reader/ai")
public class ReaderAiController {

    private final ReaderAiService readerAiService;
    private final SubscriptionAccessService subscriptionAccessService;

    public ReaderAiController(
            ReaderAiService readerAiService,
            SubscriptionAccessService subscriptionAccessService) {
        this.readerAiService = readerAiService;
        this.subscriptionAccessService = subscriptionAccessService;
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
        return ResponseEntity.ok(readerAiService.chat(request));
    }
}
