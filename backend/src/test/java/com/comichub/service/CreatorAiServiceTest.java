package com.comichub.service;

import com.comichub.dto.ai.CreatorAiChatRequest;
import com.comichub.entity.Chapter;
import com.comichub.entity.ChapterPage;
import com.comichub.entity.Comic;
import com.comichub.entity.User;
import com.comichub.repository.ChapterPageRepository;
import com.comichub.repository.ChapterRepository;
import com.comichub.repository.ComicRepository;
import com.comichub.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.io.Resource;
import org.springframework.util.MimeType;
import org.springframework.web.server.ResponseStatusException;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CreatorAiServiceTest {

    @Mock
    private ComicRepository comicRepository;
    @Mock
    private ChapterRepository chapterRepository;
    @Mock
    private ChapterPageRepository chapterPageRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private ChapterImageStorageService chapterImageStorageService;
    @Mock
    private ObjectProvider<ChatClient.Builder> chatClientBuilderProvider;

    private CreatorAiService creatorAiService;

    @BeforeEach
    void setUp() {
        creatorAiService = new CreatorAiService(
                comicRepository,
                chapterRepository,
                chapterPageRepository,
                userRepository,
                chapterImageStorageService,
                chatClientBuilderProvider,
                true);
    }

    @Test
    void doesNotAllowReviewingAnotherCreatorsComic() {
        User requestingUser = new User();
        requestingUser.setId(8L);
        Comic comic = comic(12L, 9L);
        when(userRepository.findByUsername("creator"))
                .thenReturn(Optional.of(requestingUser));
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> creatorAiService.chat(
                        "creator",
                        new CreatorAiChatRequest("Review giúp mình", 12L, null, null),
                        List.of()));

        assertEquals(404, exception.getStatusCode().value());
        verifyNoInteractions(
                chapterRepository,
                chapterPageRepository,
                chapterImageStorageService,
                chatClientBuilderProvider);
    }

    @Test
    void samplesPagesEvenlyAcrossLongChapters() {
        List<ChapterPage> pages = new ArrayList<>();
        for (int pageNumber = 1; pageNumber <= 30; pageNumber++) {
            ChapterPage page = new ChapterPage();
            page.setPageNumber(pageNumber);
            pages.add(page);
        }

        List<Integer> selectedPageNumbers = CreatorAiService
                .selectRepresentativePages(pages)
                .stream()
                .map(ChapterPage::getPageNumber)
                .toList();

        assertEquals(List.of(1, 5, 9, 13, 18, 22, 26, 30), selectedPageNumbers);
    }

    @Test
    void chapterReviewSendsPageImagesToTheAiProvider() {
        User owner = new User();
        owner.setId(9L);
        Comic comic = comic(12L, 9L);
        Chapter chapter = new Chapter();
        chapter.setId(28L);
        chapter.setComic(comic);
        chapter.setChapterNumber(BigDecimal.ONE);
        chapter.setTitle("The Beginning");
        ChapterPage firstPage = page(chapter, 1, "page-1", 2L);
        ChapterPage secondPage = page(chapter, 2, "page-2", 2L);
        when(userRepository.findByUsername("creator")).thenReturn(Optional.of(owner));
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(chapterRepository.findWithDetailsById(28L)).thenReturn(Optional.of(chapter));
        when(chapterPageRepository.findByChapter_IdOrderByPageNumberAsc(28L))
                .thenReturn(List.of(firstPage, secondPage));
        when(chapterImageStorageService.readImageForAi("page-1"))
                .thenReturn(ChapterImageDelivery.inline(new byte[] {1, 2}, "image/png"));
        when(chapterImageStorageService.readImageForAi("page-2"))
                .thenReturn(ChapterImageDelivery.inline(new byte[] {3, 4}, "image/png"));

        ChatClient.Builder builder = mock(ChatClient.Builder.class);
        ChatClient chatClient = mock(ChatClient.class);
        ChatClient.ChatClientRequestSpec requestSpec =
                mock(ChatClient.ChatClientRequestSpec.class);
        ChatClient.PromptUserSpec userSpec = mock(ChatClient.PromptUserSpec.class);
        ChatClient.CallResponseSpec responseSpec = mock(ChatClient.CallResponseSpec.class);
        when(chatClientBuilderProvider.getIfAvailable()).thenReturn(builder);
        when(builder.build()).thenReturn(chatClient);
        when(chatClient.prompt()).thenReturn(requestSpec);
        when(requestSpec.system(anyString())).thenReturn(requestSpec);
        when(requestSpec.call()).thenReturn(responseSpec);
        when(responseSpec.content()).thenReturn("Nhận xét nội dung chương.");
        when(userSpec.text(anyString())).thenReturn(userSpec);
        when(userSpec.media(any(MimeType.class), any(Resource.class))).thenReturn(userSpec);
        doAnswer(invocation -> {
            Consumer<ChatClient.PromptUserSpec> consumer = invocation.getArgument(0);
            consumer.accept(userSpec);
            return requestSpec;
        }).when(requestSpec).user(
                org.mockito.ArgumentMatchers.<Consumer<ChatClient.PromptUserSpec>>any());

        var response = creatorAiService.chat(
                "creator",
                new CreatorAiChatRequest("Review giúp mình", 12L, 28L, null),
                List.of());

        assertTrue(response.reply().contains("Đã phân tích 2/2 trang"));
        assertTrue(response.reply().contains("Nhận xét nội dung chương."));
        ArgumentCaptor<String> prompt = ArgumentCaptor.forClass(String.class);
        verify(userSpec).text(prompt.capture());
        assertTrue(prompt.getValue().contains("The Beginning"));
        verify(userSpec, times(2)).media(any(MimeType.class), any(Resource.class));
    }

    private Comic comic(Long comicId, Long authorId) {
        User author = new User();
        author.setId(authorId);
        Comic comic = new Comic();
        comic.setId(comicId);
        comic.setAuthor(author);
        comic.setTitle("Creator's comic");
        comic.setIsDeleted(false);
        comic.setDescription("A story description");
        return comic;
    }

    private ChapterPage page(
            Chapter chapter, int pageNumber, String imageKey, long fileSize) {
        ChapterPage page = new ChapterPage();
        page.setChapter(chapter);
        page.setPageNumber(pageNumber);
        page.setImageUrl(imageKey);
        page.setFileSize(fileSize);
        return page;
    }
}
