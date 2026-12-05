package com.comichub.backend;

import com.comichub.dto.comic.ComicCreateRequest;
import com.comichub.dto.comic.ComicSummaryResponse;
import com.comichub.dto.comic.ComicUpdateRequest;
import com.comichub.entity.Comic;
import com.comichub.entity.ComicRevision;
import com.comichub.entity.User;
import com.comichub.exception.DuplicateResourceException;
import com.comichub.exception.ResourceNotFoundException;
import com.comichub.mapper.ComicMapper;
import com.comichub.mapper.ComicRevisionMapper;
import com.comichub.repository.ComicRepository;
import com.comichub.repository.ComicRevisionRepository;
import com.comichub.repository.ModerationLogRepository;
import com.comichub.repository.UserRepository;
import com.comichub.service.ComicService;
import com.comichub.service.ChapterImageStorageService;
import com.comichub.service.ComicModerationService;
import com.comichub.service.FileStorageService;
import com.comichub.service.S3StorageService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.Optional;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ComicServiceTest {

    @Mock
    private ComicRepository comicRepository;
    @Mock
    private ComicRevisionRepository comicRevisionRepository;
    @Mock
    private ModerationLogRepository moderationLogRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private ComicMapper comicMapper;
    @Mock
    private ComicRevisionMapper comicRevisionMapper;
    @Mock
    private FileStorageService fileStorageService;
    @Mock
    private S3StorageService s3StorageService;
    @Mock
    private ChapterImageStorageService chapterImageStorageService;
    @Mock
    private ComicModerationService comicModerationService;

    @InjectMocks
    private ComicService comicService;

    private User author;

    @BeforeEach
    void setUp() {
        author = new User();
        author.setId(7L);
        author.setUsername("author");
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "author",
                        "token",
                        java.util.List.of(new SimpleGrantedAuthority("ROLE_AUTHOR"))));
        lenient().when(userRepository.findByUsername("author")).thenReturn(Optional.of(author));
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void createComicStartsAsDraftAndGeneratesStableSlug() {
        when(comicRepository.existsBySlug(anyString())).thenReturn(false);
        when(comicRepository.save(any(Comic.class))).thenAnswer(invocation -> invocation.getArgument(0));

        comicService.createComic(new ComicCreateRequest("Truyện đầu tiên", null, null, null));

        ArgumentCaptor<Comic> savedComic = ArgumentCaptor.forClass(Comic.class);
        verify(comicRepository).save(savedComic.capture());
        assertEquals("DRAFT", savedComic.getValue().getModerationStatus());
        assertEquals("truyen-dau-tien", savedComic.getValue().getSlug());
        assertEquals("ONGOING", savedComic.getValue().getPublicationStatus());
    }

    @Test
    void submitAutoApprovesMetadataWhenAiConfidenceIsHigh() {
        Comic comic = draftComic(12L, "Comic title", "Safe synopsis");
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(comicModerationService.assess("Comic title", "Safe synopsis"))
                .thenReturn(new ComicModerationService.Assessment(
                        ComicModerationService.Action.APPROVE,
                        "NONE",
                        0.96,
                        "Metadata không có dấu hiệu vi phạm."));
        when(comicRepository.save(any(Comic.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        comicService.submitForReview(12L);

        assertEquals("APPROVED", comic.getModerationStatus());
        assertNull(comic.getReviewer());
        assertNull(comic.getRejectReason());
        assertNotNull(comic.getSubmittedAt());
        assertNotNull(comic.getReviewedAt());
    }

    @Test
    void submitAutoRejectsMetadataOnlyForHighConfidencePolicyViolation() {
        Comic comic = draftComic(12L, "Comic title", "Unsafe targeted abuse");
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(comicModerationService.assess("Comic title", "Unsafe targeted abuse"))
                .thenReturn(new ComicModerationService.Assessment(
                        ComicModerationService.Action.REJECT,
                        "HATE",
                        0.97,
                        "Mô tả công kích một nhóm người."));
        when(comicRepository.save(any(Comic.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        comicService.submitForReview(12L);

        assertEquals("REJECTED", comic.getModerationStatus());
        assertNull(comic.getReviewer());
        assertNotNull(comic.getReviewedAt());
        org.junit.jupiter.api.Assertions.assertTrue(
                comic.getRejectReason().contains("Mô tả công kích"));
    }

    @Test
    void lowConfidenceAiDecisionRemainsInModeratorQueue() {
        Comic comic = draftComic(12L, "Comic title", "Ambiguous synopsis");
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(comicModerationService.assess("Comic title", "Ambiguous synopsis"))
                .thenReturn(new ComicModerationService.Assessment(
                        ComicModerationService.Action.APPROVE,
                        "NONE",
                        0.72,
                        "Thiếu ngữ cảnh."));
        when(comicRepository.save(any(Comic.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        comicService.submitForReview(12L);

        assertEquals("PENDING", comic.getModerationStatus());
        assertNull(comic.getReviewer());
        assertNull(comic.getReviewedAt());
        assertNotNull(comic.getSubmittedAt());
    }

    private Comic draftComic(Long id, String title, String description) {
        Comic comic = new Comic();
        comic.setId(id);
        comic.setAuthor(author);
        comic.setTitle(title);
        comic.setDescription(description);
        comic.setModerationStatus("DRAFT");
        comic.setPublicationStatus("ONGOING");
        comic.setIsDeleted(false);
        return comic;
    }

    @Test
    void uploadingCoverOnDraftReplacesStoredCoverAfterCommit() {
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setTitle("Draft title");
        comic.setModerationStatus("DRAFT");
        comic.setPublicationStatus("ONGOING");
        comic.setCoverUrl("/api/comics/12/cover/11111111-1111-1111-1111-111111111111.jpg");
        comic.setIsDeleted(false);
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(fileStorageService.validate(any())).thenReturn(
                new FileStorageService.ValidatedImage(
                        new byte[] {1}, "image/png", ".png", 1, 1, 1));
        when(chapterImageStorageService.createCoverKey(12L, ".png"))
                .thenReturn("covers/12/22222222-2222-2222-2222-222222222222.png");
        when(chapterImageStorageService.coverObjectKey(
                12L, "11111111-1111-1111-1111-111111111111.jpg"))
                .thenReturn("covers/12/11111111-1111-1111-1111-111111111111.jpg");
        when(comicRepository.save(any(Comic.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        TransactionSynchronizationManager.initSynchronization();

        comicService.uploadCover(
                12L,
                new MockMultipartFile("file", "cover.png", "image/png", new byte[] {1}),
                null);

        assertEquals(
                "/api/comics/12/cover/22222222-2222-2222-2222-222222222222.png",
                comic.getCoverUrl());
        verify(chapterImageStorageService).upload(
                eq("covers/12/22222222-2222-2222-2222-222222222222.png"), any());
        completeTransaction(TransactionSynchronization.STATUS_COMMITTED);
        verify(chapterImageStorageService).delete(
                "covers/12/11111111-1111-1111-1111-111111111111.jpg");
    }

    @Test
    void uploadingCoverOnPublishedComicCreatesRevisionWithoutReplacingPublicCover() {
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setTitle("Published title");
        comic.setModerationStatus("PUBLISHED");
        comic.setPublicationStatus("ONGOING");
        comic.setCoverUrl("https://example.test/old-cover.jpg");
        comic.setIsDeleted(false);
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(comicRevisionRepository.existsByComic_IdAndStatus(12L, "PENDING"))
                .thenReturn(false);
        when(fileStorageService.validate(any())).thenReturn(
                new FileStorageService.ValidatedImage(
                        new byte[] {1}, "image/png", ".png", 1, 1, 1));
        when(chapterImageStorageService.createCoverKey(12L, ".png"))
                .thenReturn("covers/12/33333333-3333-3333-3333-333333333333.png");
        when(comicRevisionRepository.save(any(ComicRevision.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        TransactionSynchronizationManager.initSynchronization();

        comicService.uploadCover(
                12L,
                new MockMultipartFile("file", "cover.png", "image/png", new byte[] {1}),
                null);

        assertEquals("https://example.test/old-cover.jpg", comic.getCoverUrl());
        ArgumentCaptor<ComicRevision> revision = ArgumentCaptor.forClass(ComicRevision.class);
        verify(comicRevisionRepository).save(revision.capture());
        assertEquals(
                "/api/comics/12/cover/33333333-3333-3333-3333-333333333333.png",
                revision.getValue().getCoverUrl());
        completeTransaction(TransactionSynchronization.STATUS_ROLLED_BACK);
        verify(chapterImageStorageService).delete(
                "covers/12/33333333-3333-3333-3333-333333333333.png");
    }

    @Test
    void editingPublishedComicCreatesPendingRevisionWithoutChangingPublicVersion() {
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setTitle("Public title");
        comic.setSlug("public-title");
        comic.setModerationStatus("PUBLISHED");
        comic.setPublicationStatus("ONGOING");
        comic.setIsDeleted(false);
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(comicRevisionRepository.existsByComic_IdAndStatus(12L, "PENDING")).thenReturn(false);
        when(comicRevisionRepository.save(any(ComicRevision.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        comicService.updateComic(12L, new ComicUpdateRequest("Revised title", null, null, null));

        ArgumentCaptor<ComicRevision> revision = ArgumentCaptor.forClass(ComicRevision.class);
        verify(comicRevisionRepository).save(revision.capture());
        assertEquals("Revised title", revision.getValue().getTitle());
        assertEquals("PENDING", revision.getValue().getStatus());
        assertEquals("Public title", comic.getTitle());
        assertEquals("public-title", comic.getSlug());
    }

    @Test
    void authorCannotEditAnotherAuthorsComic() {
        User otherAuthor = new User();
        otherAuthor.setId(8L);
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(otherAuthor);
        comic.setModerationStatus("DRAFT");
        comic.setIsDeleted(false);
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));

        assertThrows(AccessDeniedException.class,
                () -> comicService.updateComic(
                        12L, new ComicUpdateRequest("Not mine", null, null, null)));
        verify(comicRepository, never()).save(any(Comic.class));
    }

    @Test
    void recommendationsFetchAPageOfOtherPublishedComics() {
        List<Comic> recommendations = java.util.stream.IntStream.range(0, 6)
                .mapToObj(index -> new Comic())
                .toList();
        when(comicRepository.findByModerationStatusAndIsDeletedFalseAndIdNot(
                eq("PUBLISHED"), eq(12L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(
                        recommendations,
                        PageRequest.of(0, 6, Sort.by(Sort.Direction.DESC, "publishedAt")),
                        7));

        var result = comicService.getRecommendations(12L, 0, 6);

        assertEquals(6, result.content().size());
        assertEquals(7, result.totalElements());
        assertEquals(2, result.totalPages());
        verify(comicRepository).findByModerationStatusAndIsDeletedFalseAndIdNot(
                eq("PUBLISHED"), eq(12L), any(Pageable.class));
        verify(comicMapper, times(6)).toSummaryResponse(any(Comic.class));
    }

    @Test
    void editingPublishedComicIsRejectedWhileRevisionIsPending() {
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setModerationStatus("PUBLISHED");
        comic.setIsDeleted(false);
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(comicRevisionRepository.existsByComic_IdAndStatus(12L, "PENDING")).thenReturn(true);

        assertThrows(DuplicateResourceException.class,
                () -> comicService.updateComic(
                        12L, new ComicUpdateRequest("Another title", null, null, null)));

        verify(comicRevisionRepository, never()).save(any(ComicRevision.class));
    }

    @Test
    void approvingPublishedRevisionAppliesSnapshotAndKeepsSlug() {
        User moderator = new User();
        moderator.setId(9L);
        moderator.setUsername("moderator");
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "moderator",
                        "token",
                        java.util.List.of(new SimpleGrantedAuthority("ROLE_MODERATOR"))));
        when(userRepository.findByUsername("moderator")).thenReturn(Optional.of(moderator));

        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setTitle("Old title");
        comic.setSlug("old-title");
        comic.setModerationStatus("PUBLISHED");
        comic.setPublicationStatus("ONGOING");
        comic.setIsDeleted(false);

        ComicRevision revision = new ComicRevision();
        revision.setId(31L);
        revision.setComic(comic);
        revision.setSubmittedBy(author);
        revision.setTitle("New title");
        revision.setDescription("Revised description");
        revision.setCoverUrl("new-cover.png");
        revision.setPublicationStatus("COMPLETED");
        revision.setStatus("PENDING");
        when(comicRevisionRepository.findWithDetailsById(31L)).thenReturn(Optional.of(revision));
        when(comicRepository.save(any(Comic.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(comicRevisionRepository.save(any(ComicRevision.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        comicService.approveRevision(31L);

        assertEquals("New title", comic.getTitle());
        assertEquals("old-title", comic.getSlug());
        assertEquals("Revised description", comic.getDescription());
        assertEquals("COMPLETED", comic.getPublicationStatus());
        assertEquals("APPROVED", revision.getStatus());
        verify(moderationLogRepository).save(any());
    }

    @Test
    void authorWithModeratorRoleCannotApproveOwnComic() {
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setModerationStatus("PENDING");
        comic.setIsDeleted(false);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "author",
                        "token",
                        List.of(
                                new SimpleGrantedAuthority("ROLE_AUTHOR"),
                                new SimpleGrantedAuthority("ROLE_MODERATOR"))));
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(userRepository.findByUsername("author")).thenReturn(Optional.of(author));

        assertThrows(AccessDeniedException.class, () -> comicService.approveComic(12L));
        verify(comicRepository, never()).save(any(Comic.class));
    }

    @Test
    void authorWithModeratorRoleCannotRejectOwnComic() {
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setModerationStatus("PENDING");
        comic.setIsDeleted(false);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "author",
                        "token",
                        List.of(
                                new SimpleGrantedAuthority("ROLE_AUTHOR"),
                                new SimpleGrantedAuthority("ROLE_MODERATOR"))));
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(userRepository.findByUsername("author")).thenReturn(Optional.of(author));

        assertThrows(AccessDeniedException.class,
                () -> comicService.rejectComic(12L, "rejected"));
        verify(comicRepository, never()).save(any(Comic.class));
    }

    @Test
    void authorWithModeratorRoleCannotApproveOrRejectOwnRevision() {
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setModerationStatus("PUBLISHED");
        comic.setIsDeleted(false);
        ComicRevision revision = new ComicRevision();
        revision.setId(31L);
        revision.setComic(comic);
        revision.setSubmittedBy(author);
        revision.setStatus("PENDING");
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "author",
                        "token",
                        List.of(
                                new SimpleGrantedAuthority("ROLE_AUTHOR"),
                                new SimpleGrantedAuthority("ROLE_MODERATOR"))));
        when(comicRevisionRepository.findWithDetailsById(31L))
                .thenReturn(Optional.of(revision));
        when(userRepository.findByUsername("author")).thenReturn(Optional.of(author));

        assertThrows(AccessDeniedException.class,
                () -> comicService.approveRevision(31L));
        assertThrows(AccessDeniedException.class,
                () -> comicService.rejectRevision(31L, "rejected"));
        verify(comicRepository, never()).save(any(Comic.class));
        verify(comicRevisionRepository, never()).save(any(ComicRevision.class));
    }

    @Test
    void moderatorApprovalRequiresAdminPublish() {
        User moderator = new User();
        moderator.setId(9L);
        moderator.setUsername("moderator");
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setModerationStatus("PENDING");
        comic.setIsDeleted(false);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "moderator",
                        "token",
                        List.of(new SimpleGrantedAuthority("ROLE_MODERATOR"))));
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(userRepository.findByUsername("moderator")).thenReturn(Optional.of(moderator));
        when(comicRepository.save(any(Comic.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        comicService.approveComic(12L);

        assertEquals("APPROVED", comic.getModerationStatus());
        assertNull(comic.getPublishedAt());
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "admin",
                        "token",
                        List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
        User admin = new User();
        admin.setId(1L);
        admin.setUsername("admin");
        when(userRepository.findByUsername("admin")).thenReturn(Optional.of(admin));
        comicService.publishComic(12L);

        assertEquals("PUBLISHED", comic.getModerationStatus());
        assertNotNull(comic.getPublishedAt());
        verify(moderationLogRepository, times(2)).save(any());
    }

    @Test
    void authorCannotPublishApprovedComic() {
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setModerationStatus("APPROVED");
        comic.setIsDeleted(false);

        assertThrows(AccessDeniedException.class, () -> comicService.publishComic(12L));
        verify(comicRepository, never()).save(any(Comic.class));
    }

    @Test
    void adminCannotSkipComicApproval() {
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setModerationStatus("PENDING");
        comic.setIsDeleted(false);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "admin",
                        "token",
                        List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));

        assertThrows(DuplicateResourceException.class,
                () -> comicService.publishComic(12L));
        verify(comicRepository, never()).save(any(Comic.class));
    }

    @Test
    void publicReaderCannotRetrieveSoftDeletedComic() {
        Comic comic = new Comic();
        comic.setId(12L);
        comic.setAuthor(author);
        comic.setModerationStatus("PUBLISHED");
        comic.setIsDeleted(true);
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        SecurityContextHolder.clearContext();

        assertThrows(ResourceNotFoundException.class, () -> comicService.getComicById(12L));
    }

    @Test
    void publicComicSearchNormalizesFiltersAndReturnsPagination() {
        Comic comic = new Comic();
        ComicSummaryResponse summary = new ComicSummaryResponse(
                12L, "Dragon", "dragon", null, "Author", "ONGOING",
                java.math.BigDecimal.ZERO, 0, 0L);
        when(comicRepository.searchPublished(
                eq("PUBLISHED"),
                eq("%dragon%"),
                eq(4),
                eq("ONGOING"),
                any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(comic), PageRequest.of(0, 10), 1));
        when(comicMapper.toSummaryResponse(comic)).thenReturn(summary);

        var result = comicService.searchPublicComics(" Dragon ", 4, "ongoing", "ratingAvg", 0, 10);

        assertEquals(List.of(summary), result.content());
        assertEquals(0, result.page());
        assertEquals(10, result.size());
        assertEquals(1, result.totalElements());
        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(comicRepository).searchPublished(
                eq("PUBLISHED"), eq("%dragon%"), eq(4), eq("ONGOING"), pageable.capture());
        assertEquals("ratingAvg", pageable.getValue().getSort().getOrderFor("ratingAvg").getProperty());
        assertEquals("publishedAt", pageable.getValue().getSort().getOrderFor("publishedAt").getProperty());
    }

    @Test
    void publicComicSearchRejectsInvalidPageSize() {
        assertThrows(IllegalArgumentException.class,
                () -> comicService.searchPublicComics(null, null, null, "publishedAt", 0, 101));
        verify(comicRepository, never()).searchPublished(
                anyString(), isNull(), isNull(), isNull(), any(Pageable.class));
    }

    @Test
    void publicComicSearchRejectsUnsupportedSort() {
        assertThrows(IllegalArgumentException.class,
                () -> comicService.searchPublicComics(null, null, null, "title", 0, 10));
        verify(comicRepository, never()).searchPublished(
                anyString(), isNull(), isNull(), isNull(), any(Pageable.class));
    }

    @Test
    void recommendationsReturnRequestedPage() {
        Comic comic = new Comic();
        ComicSummaryResponse summary = new ComicSummaryResponse(
                13L, "Rain Map", "rain-map", null, "Author", "ONGOING",
                java.math.BigDecimal.ZERO, 0, 0L);
        when(comicRepository.findByModerationStatusAndIsDeletedFalseAndIdNot(
                eq("PUBLISHED"), eq(12L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(
                        List.of(comic),
                        PageRequest.of(1, 6, Sort.by(Sort.Direction.DESC, "publishedAt")),
                        7));
        when(comicMapper.toSummaryResponse(comic)).thenReturn(summary);

        var result = comicService.getRecommendations(12L, 1, 6);

        assertEquals(List.of(summary), result.content());
        assertEquals(1, result.page());
        assertEquals(6, result.size());
        assertEquals(7, result.totalElements());
        verify(comicRepository).findByModerationStatusAndIsDeletedFalseAndIdNot(
                eq("PUBLISHED"), eq(12L), any(Pageable.class));
    }

    private void completeTransaction(int status) {
        for (TransactionSynchronization synchronization
                : TransactionSynchronizationManager.getSynchronizations()) {
            synchronization.afterCompletion(status);
        }
    }
}
