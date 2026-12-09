package com.comichub.service;

import com.comichub.dto.ai.ReaderAiChatRequest;
import com.comichub.dto.ai.ReaderAiChatResponse;
import com.comichub.dto.ai.ReaderAiModelResponse;
import com.comichub.dto.anilist.AniListMediaResponse;
import com.comichub.dto.anilist.AniListSearchResponse;
import com.comichub.dto.comic.ComicSummaryResponse;
import com.comichub.entity.Category;
import com.comichub.entity.Comic;
import com.comichub.entity.User;
import com.comichub.mapper.ComicMapper;
import com.comichub.repository.CategoryRepository;
import com.comichub.repository.ComicCategoryRepository;
import com.comichub.repository.ComicRepository;
import org.springframework.ai.retry.NonTransientAiException;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.client.HttpClientErrorException;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReaderAiServiceTest {

    @Mock
    private ComicRepository comicRepository;
    @Mock
    private CategoryRepository categoryRepository;
    @Mock
    private ComicCategoryRepository comicCategoryRepository;
    @Mock
    private ComicMapper comicMapper;
    @Mock
    private ObjectProvider<ChatClient.Builder> chatClientBuilderProvider;
    private ReaderAiService readerAiService;

    @BeforeEach
    void setUp() {
        readerAiService = new ReaderAiService(
                comicRepository,
                categoryRepository,
                comicCategoryRepository,
                comicMapper,
                chatClientBuilderProvider,
                true);
    }

    @Test
    void recommendationsOnlyContainDistinctCatalogComicsAndAreCapped() {
        List<Comic> catalog = List.of(comic(1L), comic(2L), comic(3L), comic(4L));
        when(comicMapper.toSummaryResponse(catalog.get(0))).thenReturn(summary(1L));
        when(comicMapper.toSummaryResponse(catalog.get(1))).thenReturn(summary(2L));
        when(comicMapper.toSummaryResponse(catalog.get(2))).thenReturn(summary(3L));

        List<ComicSummaryResponse> recommendations = readerAiService.resolveRecommendations(
                catalog,
                List.of(2L, 999L, 1L, 2L, 3L, 4L));

        assertEquals(List.of(2L, 1L, 3L),
                recommendations.stream().map(ComicSummaryResponse::id).toList());
    }

    @Test
    void chatFailsClearlyWhenAiIsDisabled() {
        ReaderAiService disabledService = new ReaderAiService(
                comicRepository,
                categoryRepository,
                comicCategoryRepository,
                comicMapper,
                chatClientBuilderProvider,
                false);

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> disabledService.chat(new ReaderAiChatRequest("Gợi ý truyện", List.of())));

        assertEquals(503, exception.getStatusCode().value());
    }

    @Test
    void explicitCategoryRequestRecommendsPublishedComicsFromThatCategory() {
        Category humor = new Category();
        humor.setId(7);
        humor.setName("Hài hước");
        Comic funnyComic = comic(12L);
        when(categoryRepository.findAllByOrderByNameAsc()).thenReturn(List.of(humor));
        when(comicRepository.searchPublished(
                eq("PUBLISHED"), eq(null), eq(7), eq(null), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(funnyComic)));
        when(comicMapper.toSummaryResponse(funnyComic)).thenReturn(summary(12L));

        ReaderAiChatResponse response = readerAiService.chat(
                new ReaderAiChatRequest(
                        "tìm cho tui truyện nào hài hước tí đi", List.of()));

        assertTrue(response.reply().contains("Hài hước"));
        assertEquals(List.of(12L),
                response.recommendations().stream()
                        .map(ComicSummaryResponse::id)
                        .toList());
        verifyNoInteractions(chatClientBuilderProvider);
    }

    @Test
    void categorySynonymRequestMatchesCatalogDirectlyWithoutCallingAi() {
        Category romance = new Category();
        romance.setId(9);
        romance.setName("Lãng mạn");
        Comic romanceComic = comic(21L);
        when(categoryRepository.findAllByOrderByNameAsc()).thenReturn(List.of(romance));
        when(comicRepository.searchPublished(
                eq("PUBLISHED"), eq(null), eq(9), eq(null), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(romanceComic)));
        when(comicMapper.toSummaryResponse(romanceComic)).thenReturn(summary(21L));

        ReaderAiChatResponse response = readerAiService.chat(
                new ReaderAiChatRequest(
                        "tim cho toi truyen tinh cam hay nhat", List.of()));

        assertTrue(response.reply().contains("Lãng mạn"));
        assertEquals(List.of(21L),
                response.recommendations().stream()
                        .map(ComicSummaryResponse::id)
                        .toList());
        verifyNoInteractions(chatClientBuilderProvider);
    }

    @Test
    @SuppressWarnings("unchecked")
    void categoryRecommendationsIncludeAniListWhenComicHubHasMatches() {
        ObjectProvider<AniListService> aniListProvider = mock(ObjectProvider.class);
        AniListService aniListService = mock(AniListService.class);
        when(aniListProvider.getIfAvailable()).thenReturn(aniListService);

        Category fantasy = new Category();
        fantasy.setId(11);
        fantasy.setName("Fantasy");
        Comic localFantasy = comic(31L);
        when(categoryRepository.findAllByOrderByNameAsc()).thenReturn(List.of(fantasy));
        when(comicRepository.searchPublished(
                eq("PUBLISHED"), eq(null), eq(11), eq(null), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(localFantasy)));
        when(comicMapper.toSummaryResponse(localFantasy)).thenReturn(summary(31L));

        AniListMediaResponse externalFantasy = aniListMedia(30003L, "Made in Abyss", "Fantasy");
        when(aniListService.search(null, "Fantasy", null, "TRENDING_DESC", 1, 5))
                .thenReturn(new AniListSearchResponse(List.of(externalFantasy), 1, false, 1));

        ReaderAiService serviceWithAniList = new ReaderAiService(
                comicRepository,
                categoryRepository,
                comicCategoryRepository,
                comicMapper,
                chatClientBuilderProvider,
                aniListProvider,
                true,
                15);

        ReaderAiChatResponse response = serviceWithAniList.chat(
                new ReaderAiChatRequest("Tìm truyện fantasy", List.of()));

        assertEquals(List.of(31L),
                response.recommendations().stream()
                        .map(ComicSummaryResponse::id)
                        .toList());
        assertEquals(List.of(30003L),
                response.aniListRecommendations().stream()
                        .map(AniListMediaResponse::id)
                        .toList());
        assertTrue(response.reply().contains("ComicHub và thư viện AniList"));
        verifyNoInteractions(chatClientBuilderProvider);
    }

    @Test
    void categoryRequestWithoutPublishedMatchesExplainsTheCatalogIsEmptyForThatCategory() {
        Category humor = new Category();
        humor.setId(7);
        humor.setName("Hài hước");
        when(categoryRepository.findAllByOrderByNameAsc()).thenReturn(List.of(humor));
        when(comicRepository.searchPublished(
                eq("PUBLISHED"), eq(null), eq(7), eq(null), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        ReaderAiChatResponse response = readerAiService.chat(
                new ReaderAiChatRequest("tìm truyện hài hước", List.of()));

        assertTrue(response.reply().contains("chưa tìm thấy"));
        assertEquals(List.of(), response.recommendations());
        verifyNoInteractions(chatClientBuilderProvider);
    }

    @Test
    void simpleGreetingsReturnImmediatelyWithoutCallingTheAiProvider() {
        var vietnameseGreeting = readerAiService.chat(
                new ReaderAiChatRequest("Xin chào!", List.of()));
        var englishGreeting = readerAiService.chat(
                new ReaderAiChatRequest("HI", List.of()));

        assertEquals(vietnameseGreeting.reply(), englishGreeting.reply());
        assertEquals(List.of(), vietnameseGreeting.recommendations());
        verifyNoInteractions(comicRepository, chatClientBuilderProvider);
    }

    @Test
    void externalCatalogQuestionReturnsQuickScopeExplanation() {
        ReaderAiChatResponse response = readerAiService.chat(
                new ReaderAiChatRequest("Truyện bên ngoài hệ thống được không?", List.of()));

        assertTrue(response.reply().contains("chưa thể mở link"));
        assertEquals(List.of(), response.recommendations());
        verifyNoInteractions(comicRepository, chatClientBuilderProvider);
    }

    @Test
    void providerUnauthorizedIsReportedAsAiFailureNotExpiredLogin() {
        ChatClient.Builder builder = mock(ChatClient.Builder.class);
        ChatClient chatClient = mock(ChatClient.class);
        ChatClient.ChatClientRequestSpec requestSpec =
                mock(ChatClient.ChatClientRequestSpec.class);
        ChatClient.CallResponseSpec callResponseSpec =
                mock(ChatClient.CallResponseSpec.class);
        when(chatClientBuilderProvider.getIfAvailable()).thenReturn(builder);
        when(builder.build()).thenReturn(chatClient);
        when(chatClient.prompt()).thenReturn(requestSpec);
        when(requestSpec.system(anyString())).thenReturn(requestSpec);
        when(requestSpec.user(anyString())).thenReturn(requestSpec);
        when(requestSpec.call()).thenReturn(callResponseSpec);
        when(callResponseSpec.entity(ReaderAiModelResponse.class))
                .thenThrow(HttpClientErrorException.create(
                        HttpStatus.UNAUTHORIZED,
                        "Unauthorized",
                        HttpHeaders.EMPTY,
                        new byte[0],
                        StandardCharsets.UTF_8));
        when(categoryRepository.findAllByOrderByNameAsc()).thenReturn(List.of());
        when(comicRepository.findByModerationStatusAndIsDeletedFalse(
                eq("PUBLISHED"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(comic(1L))));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> readerAiService.chat(
                        new ReaderAiChatRequest("Gợi ý truyện", List.of())));

        assertEquals(502, exception.getStatusCode().value());
        assertTrue(exception.getReason().contains("không liên quan phiên đăng nhập"));
    }

    @Test
    void aiProviderFailureIsReportedAsBadGateway() {
        ChatClient.Builder builder = mock(ChatClient.Builder.class);
        ChatClient chatClient = mock(ChatClient.class);
        ChatClient.ChatClientRequestSpec requestSpec =
                mock(ChatClient.ChatClientRequestSpec.class);
        ChatClient.CallResponseSpec callResponseSpec =
                mock(ChatClient.CallResponseSpec.class);
        when(chatClientBuilderProvider.getIfAvailable()).thenReturn(builder);
        when(builder.build()).thenReturn(chatClient);
        when(chatClient.prompt()).thenReturn(requestSpec);
        when(requestSpec.system(anyString())).thenReturn(requestSpec);
        when(requestSpec.user(anyString())).thenReturn(requestSpec);
        when(requestSpec.call()).thenReturn(callResponseSpec);
        when(callResponseSpec.entity(ReaderAiModelResponse.class))
                .thenThrow(new NonTransientAiException("Provider request failed"));
        when(categoryRepository.findAllByOrderByNameAsc()).thenReturn(List.of());
        when(comicRepository.findByModerationStatusAndIsDeletedFalse(
                eq("PUBLISHED"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(comic(1L))));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> readerAiService.chat(
                        new ReaderAiChatRequest("Gợi ý truyện", List.of())));

        assertEquals(502, exception.getStatusCode().value());
    }

    @Test
    void malformedProviderResponseIsReportedAsBadGatewayInsteadOfServerError() {
        ChatClient.Builder builder = mock(ChatClient.Builder.class);
        ChatClient chatClient = mock(ChatClient.class);
        ChatClient.ChatClientRequestSpec requestSpec =
                mock(ChatClient.ChatClientRequestSpec.class);
        ChatClient.CallResponseSpec callResponseSpec =
                mock(ChatClient.CallResponseSpec.class);
        when(chatClientBuilderProvider.getIfAvailable()).thenReturn(builder);
        when(builder.build()).thenReturn(chatClient);
        when(chatClient.prompt()).thenReturn(requestSpec);
        when(requestSpec.system(anyString())).thenReturn(requestSpec);
        when(requestSpec.user(anyString())).thenReturn(requestSpec);
        when(requestSpec.call()).thenReturn(callResponseSpec);
        when(callResponseSpec.entity(ReaderAiModelResponse.class))
                .thenThrow(new IllegalStateException("Could not parse model response"));
        when(categoryRepository.findAllByOrderByNameAsc()).thenReturn(List.of());
        when(comicRepository.findByModerationStatusAndIsDeletedFalse(
                eq("PUBLISHED"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(comic(1L))));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> readerAiService.chat(
                        new ReaderAiChatRequest("Gợi ý truyện", List.of())));

        assertEquals(502, exception.getStatusCode().value());
        assertTrue(exception.getReason().contains("Nhà cung cấp ComicHub AI"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void genreQueryUsesAniListWhenLocalCategoriesAreEmpty() {
        ObjectProvider<AniListService> aniListProvider = mock(ObjectProvider.class);
        AniListService aniListService = mock(AniListService.class);
        when(aniListProvider.getIfAvailable()).thenReturn(aniListService);
        when(categoryRepository.findAllByOrderByNameAsc()).thenReturn(List.of());

        AniListMediaResponse romancePick = aniListMedia(30002L, "Kimi ni Todoke", "Romance");
        when(aniListService.search(null, "Romance", null, "SCORE_DESC", 1, 5))
                .thenReturn(new AniListSearchResponse(List.of(romancePick), 1, false, 1));

        ReaderAiService serviceWithAniList = new ReaderAiService(
                comicRepository,
                categoryRepository,
                comicCategoryRepository,
                comicMapper,
                chatClientBuilderProvider,
                aniListProvider,
                true,
                15);

        ReaderAiChatResponse response = serviceWithAniList.chat(
                new ReaderAiChatRequest("tim cho toi truyen tinh cam hay nhat", List.of()));

        assertEquals(List.of(), response.recommendations());
        assertEquals(1, response.aniListRecommendations().size());
        assertEquals(30002L, response.aniListRecommendations().get(0).id());
        assertTrue(response.reply().contains("Ngôn tình / Lãng mạn"));
        assertTrue(response.reply().contains("đánh giá cao nhất"));
        verifyNoInteractions(comicRepository, chatClientBuilderProvider);
    }

    @Test
    @SuppressWarnings("unchecked")
    void discoveryRequestUsesAniListWhenLocalCatalogIsEmpty() {
        ObjectProvider<AniListService> aniListProvider = mock(ObjectProvider.class);
        AniListService aniListService = mock(AniListService.class);
        when(aniListProvider.getIfAvailable()).thenReturn(aniListService);
        when(categoryRepository.findAllByOrderByNameAsc()).thenReturn(List.of());
        when(comicRepository.findByModerationStatusAndIsDeletedFalse(
                eq("PUBLISHED"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        AniListMediaResponse trendingPick = aniListMedia(105398L, "Solo Leveling", "Action");
        when(aniListService.search(isNull(), isNull(), isNull(), eq("TRENDING_DESC"), eq(1), eq(5)))
                .thenReturn(new AniListSearchResponse(List.of(trendingPick), 1, false, 1));

        ReaderAiService serviceWithAniList = new ReaderAiService(
                comicRepository,
                categoryRepository,
                comicCategoryRepository,
                comicMapper,
                chatClientBuilderProvider,
                aniListProvider,
                true,
                15);

        ReaderAiChatResponse response = serviceWithAniList.chat(
                new ReaderAiChatRequest("Gợi ý truyện nổi bật", List.of()));

        assertEquals(List.of(), response.recommendations());
        assertEquals(1, response.aniListRecommendations().size());
        assertEquals(105398L, response.aniListRecommendations().get(0).id());
        verifyNoInteractions(chatClientBuilderProvider);
    }

    @Test
    @SuppressWarnings("unchecked")
    void reviewRequestTargetsSpecificAniListTitleInsteadOfTrendingFallback() {
        ObjectProvider<AniListService> aniListProvider = mock(ObjectProvider.class);
        AniListService aniListService = mock(AniListService.class);
        when(aniListProvider.getIfAvailable()).thenReturn(aniListService);
        when(categoryRepository.findAllByOrderByNameAsc()).thenReturn(List.of());
        when(comicRepository.searchPublished(
                eq("PUBLISHED"), eq("shinreijutsu"), isNull(), isNull(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        AniListMediaResponse shinreijutsu = aniListMedia(199249L, "Shinreijutsu", "Romance");
        when(aniListService.search("shinreijutsu", null, null, "SEARCH_MATCH", 1, 3))
                .thenReturn(new AniListSearchResponse(List.of(shinreijutsu), 1, false, 1));

        ReaderAiService serviceWithAniList = new ReaderAiService(
                comicRepository,
                categoryRepository,
                comicCategoryRepository,
                comicMapper,
                chatClientBuilderProvider,
                aniListProvider,
                true,
                15);

        ReaderAiChatResponse response = serviceWithAniList.chat(
                new ReaderAiChatRequest("Review bo Shinreijutsu", List.of()));

        assertEquals(List.of(), response.recommendations());
        assertEquals(1, response.aniListRecommendations().size());
        assertEquals(199249L, response.aniListRecommendations().get(0).id());
        assertTrue(response.reply().contains("Shinreijutsu"));
        assertTrue(response.reply().contains("Ngôn tình / Lãng mạn"));
    }

    private Comic comic(Long id) {
        Comic comic = new Comic();
        comic.setId(id);
        User author = new User();
        author.setDisplayName("Author");
        comic.setAuthor(author);
        return comic;
    }

    private AniListMediaResponse aniListMedia(Long id, String title, String genre) {
        return new AniListMediaResponse(
                id,
                title,
                null,
                "https://example.com/cover.jpg",
                "Description",
                List.of("Author"),
                List.of(genre),
                "RELEASING",
                2024,
                "https://anilist.co/manga/" + id,
                88,
                50000,
                1700000000L,
                List.of());
    }

    private ComicSummaryResponse summary(Long id) {
        return new ComicSummaryResponse(id, "Comic " + id, "comic-" + id, null,
                null, "ONGOING", null, 0, 0L);
    }
}
