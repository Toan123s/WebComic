package com.comichub.service;

import com.comichub.dto.ai.ReaderAiChatRequest;
import com.comichub.dto.comic.ComicSummaryResponse;
import com.comichub.entity.Comic;
import com.comichub.mapper.ComicMapper;
import com.comichub.repository.ComicRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.ai.chat.client.ChatClient;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReaderAiServiceTest {

    @Mock
    private ComicRepository comicRepository;
    @Mock
    private ComicMapper comicMapper;
    @Mock
    private ObjectProvider<ChatClient.Builder> chatClientBuilderProvider;
    private ReaderAiService readerAiService;

    @BeforeEach
    void setUp() {
        readerAiService = new ReaderAiService(
                comicRepository,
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
                comicMapper,
                chatClientBuilderProvider,
                false);

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> disabledService.chat(new ReaderAiChatRequest("Gợi ý truyện", List.of())));

        assertEquals(503, exception.getStatusCode().value());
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

    private Comic comic(Long id) {
        Comic comic = new Comic();
        comic.setId(id);
        return comic;
    }

    private ComicSummaryResponse summary(Long id) {
        return new ComicSummaryResponse(id, "Comic " + id, "comic-" + id, null,
                null, "ONGOING", null, 0, 0L);
    }
}
