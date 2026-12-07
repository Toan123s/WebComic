package com.comichub.service;

import com.comichub.dto.ai.ReaderAiChatRequest;
import com.comichub.dto.ai.ReaderAiChatResponse;
import com.comichub.dto.comic.ComicSummaryResponse;
import com.comichub.entity.ReaderAiChatMessage;
import com.comichub.entity.ReaderAiConversation;
import com.comichub.entity.User;
import com.comichub.mapper.ComicMapper;
import com.comichub.repository.ComicRepository;
import com.comichub.repository.ReaderAiChatMessageRepository;
import com.comichub.repository.ReaderAiConversationRepository;
import com.comichub.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReaderAiConversationServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private ReaderAiConversationRepository conversationRepository;
    @Mock
    private ReaderAiChatMessageRepository messageRepository;
    @Mock
    private ComicRepository comicRepository;
    @Mock
    private ComicMapper comicMapper;
    @Mock
    private ReaderAiService readerAiService;
    @Mock
    private CreatorAiService creatorAiService;

    private ReaderAiConversationService conversationService;
    private User user;
    private ReaderAiConversation conversation;

    @BeforeEach
    void setUp() {
        conversationService = new ReaderAiConversationService(
                userRepository,
                conversationRepository,
                messageRepository,
                comicRepository,
                comicMapper,
                readerAiService,
                creatorAiService);

        user = new User();
        user.setId(41L);
        user.setUsername("reader");

        conversation = new ReaderAiConversation();
        conversation.setId(12L);
        conversation.setUser(user);
        conversation.setTitle("Tìm truyện hài");
        conversation.setCreatedAt(LocalDateTime.now().minusMinutes(1));
        conversation.setUpdatedAt(LocalDateTime.now());
        when(userRepository.findByUsername("reader")).thenReturn(Optional.of(user));
    }

    @Test
    void chatPersistsBothMessagesAndReturnsConversationId() {
        when(conversationRepository.findByIdAndUser_Id(12L, 41L))
                .thenReturn(Optional.of(conversation));
        when(messageRepository.existsByConversation_Id(12L)).thenReturn(true);
        AtomicLong messageId = new AtomicLong(100);
        when(messageRepository.save(any(ReaderAiChatMessage.class))).thenAnswer(invocation -> {
            ReaderAiChatMessage message = invocation.getArgument(0);
            message.setId(messageId.incrementAndGet());
            return message;
        });
        ReaderAiChatMessage previousAssistant = message("ASSISTANT", "Chào bạn.", 9L);
        ReaderAiChatMessage previousUser = message("USER", "Xin chào", 8L);
        when(messageRepository.findTop9ByConversation_IdOrderByIdDesc(12L))
                .thenReturn(List.of(previousAssistant, previousUser));
        when(readerAiService.chat(any(ReaderAiChatRequest.class)))
                .thenReturn(new ReaderAiChatResponse(
                        "Đây là gợi ý.", List.of()));
        when(conversationRepository.save(any(ReaderAiConversation.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ReaderAiChatResponse response = conversationService.chat(
                "reader",
                new ReaderAiChatRequest("Có truyện hài không?", List.of(), 12L));

        assertEquals(12L, response.conversationId());
        ArgumentCaptor<ReaderAiChatMessage> savedMessages =
                ArgumentCaptor.forClass(ReaderAiChatMessage.class);
        verify(messageRepository, org.mockito.Mockito.times(2)).save(savedMessages.capture());
        assertEquals(List.of("USER", "ASSISTANT"),
                savedMessages.getAllValues().stream()
                        .map(ReaderAiChatMessage::getRole)
                        .toList());
        ArgumentCaptor<ReaderAiChatRequest> aiRequest =
                ArgumentCaptor.forClass(ReaderAiChatRequest.class);
        verify(readerAiService).chat(aiRequest.capture());
        assertEquals(List.of("Xin chào", "Chào bạn."),
                aiRequest.getValue().history().stream()
                        .map(message -> message.content())
                        .toList());
    }

    @Test
    void cannotReadOrDeleteAnotherUsersConversation() {
        when(conversationRepository.findByIdAndUser_Id(12L, 41L))
                .thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> conversationService.getMessages("reader", 12L));

        assertEquals(404, exception.getStatusCode().value());
        assertThrows(
                ResponseStatusException.class,
                () -> conversationService.deleteConversation("reader", 12L));
        verify(conversationRepository, never()).delete(any(ReaderAiConversation.class));
    }

    @Test
    void loadsPersistedMessagesInConversationOrder() {
        when(conversationRepository.findByIdAndUser_Id(12L, 41L))
                .thenReturn(Optional.of(conversation));
        ReaderAiChatMessage userMessage = new ReaderAiChatMessage();
        userMessage.setId(1L);
        userMessage.setConversation(conversation);
        userMessage.setRole("USER");
        userMessage.setContent("Tìm truyện hài");
        userMessage.setCreatedAt(LocalDateTime.now());
        ReaderAiChatMessage assistantMessage = new ReaderAiChatMessage();
        assistantMessage.setId(2L);
        assistantMessage.setConversation(conversation);
        assistantMessage.setRole("ASSISTANT");
        assistantMessage.setContent("Được nhé.");
        assistantMessage.setCreatedAt(LocalDateTime.now());
        when(messageRepository.findAllByConversation_IdOrderByIdAsc(12L))
                .thenReturn(List.of(userMessage, assistantMessage));

        var messages = conversationService.getMessages("reader", 12L);

        assertEquals(List.of("Tìm truyện hài", "Được nhé."),
                messages.stream().map(message -> message.content()).toList());
    }

    private ReaderAiChatMessage message(String role, String content, Long id) {
        ReaderAiChatMessage message = new ReaderAiChatMessage();
        message.setId(id);
        message.setConversation(conversation);
        message.setRole(role);
        message.setContent(content);
        message.setCreatedAt(LocalDateTime.now());
        return message;
    }
}
