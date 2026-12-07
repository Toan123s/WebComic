package com.comichub.service;

import com.comichub.dto.ai.ReaderAiChatRequest;
import com.comichub.dto.ai.ReaderAiChatResponse;
import com.comichub.dto.ai.CreatorAiChatRequest;
import com.comichub.dto.ai.ReaderAiConversationMessageResponse;
import com.comichub.dto.ai.ReaderAiConversationResponse;
import com.comichub.dto.ai.ReaderAiMessage;
import com.comichub.dto.anilist.AniListMediaResponse;
import com.comichub.dto.comic.ComicSummaryResponse;
import com.comichub.entity.Comic;
import com.comichub.entity.ReaderAiChatMessage;
import com.comichub.entity.ReaderAiConversation;
import com.comichub.entity.User;
import com.comichub.mapper.ComicMapper;
import com.comichub.repository.ComicRepository;
import com.comichub.repository.ReaderAiChatMessageRepository;
import com.comichub.repository.ReaderAiConversationRepository;
import com.comichub.repository.UserRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class ReaderAiConversationService {

    private static final String USER_ROLE = "USER";
    private static final String ASSISTANT_ROLE = "ASSISTANT";
    private static final String ANILIST_ID_PREFIX = "a:";
    private static final int MEMORY_WINDOW_SIZE = 8;
    private static final int TITLE_MAX_LENGTH = 120;

    private final UserRepository userRepository;
    private final ReaderAiConversationRepository conversationRepository;
    private final ReaderAiChatMessageRepository messageRepository;
    private final ComicRepository comicRepository;
    private final ComicMapper comicMapper;
    private final ReaderAiService readerAiService;
    private final CreatorAiService creatorAiService;
    private final ObjectProvider<AniListService> aniListServiceProvider;

    public ReaderAiConversationService(
            UserRepository userRepository,
            ReaderAiConversationRepository conversationRepository,
            ReaderAiChatMessageRepository messageRepository,
            ComicRepository comicRepository,
            ComicMapper comicMapper,
            ReaderAiService readerAiService,
            CreatorAiService creatorAiService) {
        this(
                userRepository,
                conversationRepository,
                messageRepository,
                comicRepository,
                comicMapper,
                readerAiService,
                creatorAiService,
                null);
    }

    @Autowired
    public ReaderAiConversationService(
            UserRepository userRepository,
            ReaderAiConversationRepository conversationRepository,
            ReaderAiChatMessageRepository messageRepository,
            ComicRepository comicRepository,
            ComicMapper comicMapper,
            ReaderAiService readerAiService,
            CreatorAiService creatorAiService,
            ObjectProvider<AniListService> aniListServiceProvider) {
        this.userRepository = userRepository;
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.comicRepository = comicRepository;
        this.comicMapper = comicMapper;
        this.readerAiService = readerAiService;
        this.creatorAiService = creatorAiService;
        this.aniListServiceProvider = aniListServiceProvider;
    }

    @Transactional(readOnly = true)
    public List<ReaderAiConversationResponse> listConversations(String username) {
        User user = requireUser(username);
        return conversationRepository.findAllByUser_IdOrderByUpdatedAtDesc(user.getId())
                .stream()
                .map(this::toConversationResponse)
                .toList();
    }

    @Transactional
    public ReaderAiConversationResponse createConversation(String username) {
        User user = requireUser(username);
        LocalDateTime now = LocalDateTime.now();
        ReaderAiConversation conversation = new ReaderAiConversation();
        conversation.setUser(user);
        conversation.setTitle("Cuộc trò chuyện mới");
        conversation.setCreatedAt(now);
        conversation.setUpdatedAt(now);
        return toConversationResponse(conversationRepository.save(conversation));
    }

    @Transactional(readOnly = true)
    public List<ReaderAiConversationMessageResponse> getMessages(
            String username, Long conversationId) {
        ReaderAiConversation conversation = requireConversation(username, conversationId);
        return messageRepository.findAllByConversation_IdOrderByIdAsc(conversation.getId())
                .stream()
                .map(this::toMessageResponse)
                .toList();
    }

    @Transactional
    public void deleteConversation(String username, Long conversationId) {
        ReaderAiConversation conversation = requireConversation(username, conversationId);
        messageRepository.deleteAllByConversation_Id(conversation.getId());
        conversationRepository.delete(conversation);
    }

    public ReaderAiChatResponse chat(String username, ReaderAiChatRequest request) {
        return chat(
                username,
                request.message(),
                request.conversationId(),
                history -> readerAiService.chat(new ReaderAiChatRequest(
                        request.message(), history, request.conversationId())));
    }

    public ReaderAiChatResponse chatCreator(
            String username, CreatorAiChatRequest request) {
        return chat(
                username,
                request.message(),
                request.conversationId(),
                history -> creatorAiService.chat(username, request, history));
    }

    private ReaderAiChatResponse chat(
            String username,
            String message,
            Long requestedConversationId,
            Function<List<ReaderAiMessage>, ReaderAiChatResponse> generateResponse) {
        User user = requireUser(username);
        boolean createdForRequest = requestedConversationId == null;
        ReaderAiConversation conversation = createdForRequest
                ? createConversation(user)
                : findConversation(user.getId(), requestedConversationId);

        boolean hadMessages = messageRepository.existsByConversation_Id(conversation.getId());
        LocalDateTime now = LocalDateTime.now();
        if (!hadMessages) {
            conversation.setTitle(limitTitle(message));
        }
        conversation.setUpdatedAt(now);
        conversationRepository.save(conversation);

        ReaderAiChatMessage userMessage = new ReaderAiChatMessage();
        userMessage.setConversation(conversation);
        userMessage.setRole(USER_ROLE);
        userMessage.setContent(message);
        userMessage.setCreatedAt(now);
        userMessage = messageRepository.save(userMessage);

        try {
            List<ReaderAiMessage> history = loadMemoryWindow(conversation.getId(), userMessage.getId());
            ReaderAiChatResponse response = generateResponse.apply(history);

            LocalDateTime responseTime = LocalDateTime.now();
            ReaderAiChatMessage assistantMessage = new ReaderAiChatMessage();
            assistantMessage.setConversation(conversation);
            assistantMessage.setRole(ASSISTANT_ROLE);
            assistantMessage.setContent(response.reply());
            assistantMessage.setRecommendedComicIds(encodeRecommendedIds(response));
            assistantMessage.setCreatedAt(responseTime);
            messageRepository.save(assistantMessage);

            conversation.setUpdatedAt(responseTime);
            conversationRepository.save(conversation);
            return new ReaderAiChatResponse(
                    conversation.getId(),
                    response.reply(),
                    response.recommendations(),
                    response.aniListRecommendations());
        } catch (RuntimeException exception) {
            messageRepository.deleteById(userMessage.getId());
            if (createdForRequest) {
                conversationRepository.delete(conversation);
            }
            throw exception;
        }
    }

    private List<ReaderAiMessage> loadMemoryWindow(Long conversationId, Long currentMessageId) {
        List<ReaderAiChatMessage> recent = messageRepository
                .findTop9ByConversation_IdOrderByIdDesc(conversationId);
        List<ReaderAiMessage> history = new ArrayList<>();
        for (ReaderAiChatMessage message : recent) {
            if (!message.getId().equals(currentMessageId)) {
                history.add(new ReaderAiMessage(message.getRole(), message.getContent()));
            }
            if (history.size() == MEMORY_WINDOW_SIZE) break;
        }
        java.util.Collections.reverse(history);
        return history;
    }

    private String encodeRecommendedIds(ReaderAiChatResponse response) {
        List<String> encoded = new ArrayList<>();
        if (response.recommendations() != null) {
            response.recommendations().stream()
                    .map(ComicSummaryResponse::id)
                    .filter(Objects::nonNull)
                    .map(String::valueOf)
                    .forEach(encoded::add);
        }
        if (response.aniListRecommendations() != null) {
            response.aniListRecommendations().stream()
                    .map(AniListMediaResponse::id)
                    .filter(Objects::nonNull)
                    .map(id -> ANILIST_ID_PREFIX + id)
                    .forEach(encoded::add);
        }
        return String.join(",", encoded);
    }

    private ReaderAiConversationMessageResponse toMessageResponse(ReaderAiChatMessage message) {
        String storedIds = message.getRecommendedComicIds();
        return new ReaderAiConversationMessageResponse(
                message.getId(),
                message.getRole(),
                message.getContent(),
                message.getCreatedAt(),
                resolveRecommendations(storedIds),
                resolveAniListRecommendations(storedIds));
    }

    private List<ComicSummaryResponse> resolveRecommendations(String storedIds) {
        if (storedIds == null || storedIds.isBlank()) return List.of();
        List<Long> ids = new ArrayList<>();
        for (String rawToken : storedIds.split(",")) {
            String token = rawToken.trim();
            if (token.isEmpty() || token.startsWith(ANILIST_ID_PREFIX)) {
                continue;
            }
            try {
                ids.add(Long.parseLong(token));
            } catch (NumberFormatException ignored) {
                // Ignore malformed stored recommendation IDs.
            }
        }
        if (ids.isEmpty()) return List.of();

        Map<Long, Comic> comicsById =
                comicRepository.findAllById(ids).stream()
                        .filter(comic -> "PUBLISHED".equals(comic.getModerationStatus()))
                        .filter(comic -> !Boolean.TRUE.equals(comic.getIsDeleted()))
                        .collect(Collectors.toMap(
                                Comic::getId,
                                comic -> comic,
                                (first, ignored) -> first));
        return ids.stream()
                .map(comicsById::get)
                .filter(Objects::nonNull)
                .map(comicMapper::toSummaryResponse)
                .toList();
    }

    private List<AniListMediaResponse> resolveAniListRecommendations(String storedIds) {
        if (storedIds == null || storedIds.isBlank() || aniListServiceProvider == null) {
            return List.of();
        }
        AniListService aniListService = aniListServiceProvider.getIfAvailable();
        if (aniListService == null) {
            return List.of();
        }
        List<AniListMediaResponse> items = new ArrayList<>();
        for (String rawToken : storedIds.split(",")) {
            String token = rawToken.trim();
            if (!token.startsWith(ANILIST_ID_PREFIX)) {
                continue;
            }
            try {
                long mediaId = Long.parseLong(token.substring(ANILIST_ID_PREFIX.length()));
                AniListMediaResponse media = aniListService.getById(mediaId);
                if (media != null) {
                    items.add(media);
                }
            } catch (RuntimeException ignored) {
                // Ignore unavailable or malformed stored AniList recommendation IDs.
            }
        }
        return items;
    }

    private ReaderAiConversationResponse toConversationResponse(
            ReaderAiConversation conversation) {
        return new ReaderAiConversationResponse(
                conversation.getId(),
                conversation.getTitle(),
                conversation.getCreatedAt(),
                conversation.getUpdatedAt());
    }

    private ReaderAiConversation createConversation(User user) {
        LocalDateTime now = LocalDateTime.now();
        ReaderAiConversation conversation = new ReaderAiConversation();
        conversation.setUser(user);
        conversation.setTitle("Cuộc trò chuyện mới");
        conversation.setCreatedAt(now);
        conversation.setUpdatedAt(now);
        return conversationRepository.save(conversation);
    }

    private ReaderAiConversation requireConversation(String username, Long conversationId) {
        User user = requireUser(username);
        return findConversation(user.getId(), conversationId);
    }

    private ReaderAiConversation findConversation(Long userId, Long conversationId) {
        if (conversationId == null) {
            throw new ResponseStatusException(NOT_FOUND, "Không tìm thấy cuộc trò chuyện.");
        }
        return conversationRepository.findByIdAndUser_Id(conversationId, userId)
                .orElseThrow(() -> new ResponseStatusException(
                        NOT_FOUND, "Không tìm thấy cuộc trò chuyện."));
    }

    private User requireUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new ResponseStatusException(
                        NOT_FOUND, "Không tìm thấy tài khoản."));
    }

    private String limitTitle(String message) {
        String title = message.trim().replaceAll("\\s+", " ");
        return title.length() <= TITLE_MAX_LENGTH
                ? title
                : title.substring(0, TITLE_MAX_LENGTH);
    }
}
