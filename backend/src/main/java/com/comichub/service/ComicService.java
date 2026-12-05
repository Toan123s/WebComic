package com.comichub.service;

import com.comichub.dto.comic.ComicCreateRequest;
import com.comichub.dto.comic.ComicEditResponse;
import com.comichub.dto.comic.ComicPageResponse;
import com.comichub.dto.comic.ComicResponse;
import com.comichub.dto.comic.ComicRevisionResponse;
import com.comichub.dto.comic.ComicSummaryResponse;
import com.comichub.dto.comic.ComicUpdateRequest;
import com.comichub.entity.Comic;
import com.comichub.entity.ComicRevision;
import com.comichub.entity.ModerationLog;
import com.comichub.entity.User;
import com.comichub.exception.DuplicateResourceException;
import com.comichub.exception.ResourceNotFoundException;
import com.comichub.mapper.ComicMapper;
import com.comichub.mapper.ComicRevisionMapper;
import com.comichub.repository.ComicRepository;
import com.comichub.repository.ComicRevisionRepository;
import com.comichub.repository.ModerationLogRepository;
import com.comichub.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.text.Normalizer;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

@Service
@Transactional(readOnly = true)
public class ComicService {

    private static final Logger LOGGER = LoggerFactory.getLogger(ComicService.class);
    private static final String DRAFT = "DRAFT";
    private static final String PENDING = "PENDING";
    private static final String APPROVED = "APPROVED";
    private static final String REJECTED = "REJECTED";
    private static final String PUBLISHED = "PUBLISHED";

    private final ComicRepository comicRepository;
    private final ComicRevisionRepository comicRevisionRepository;
    private final ModerationLogRepository moderationLogRepository;
    private final UserRepository userRepository;
    private final ComicMapper comicMapper;
    private final ComicRevisionMapper comicRevisionMapper;
    private final FileStorageService fileStorageService;
    private final ChapterImageStorageService chapterImageStorageService;
    private final ComicModerationService comicModerationService;

    public ComicService(
            ComicRepository comicRepository,
            ComicRevisionRepository comicRevisionRepository,
            ModerationLogRepository moderationLogRepository,
            UserRepository userRepository,
            ComicMapper comicMapper,
            ComicRevisionMapper comicRevisionMapper,
            FileStorageService fileStorageService,
            ChapterImageStorageService chapterImageStorageService,
            ComicModerationService comicModerationService) {
        this.comicRepository = comicRepository;
        this.comicRevisionRepository = comicRevisionRepository;
        this.moderationLogRepository = moderationLogRepository;
        this.userRepository = userRepository;
        this.comicMapper = comicMapper;
        this.comicRevisionMapper = comicRevisionMapper;
        this.fileStorageService = fileStorageService;
        this.chapterImageStorageService = chapterImageStorageService;
        this.comicModerationService = comicModerationService;
    }

    public List<ComicSummaryResponse> getPublicComics() {
        return comicRepository
                .findByModerationStatusAndIsDeletedFalseOrderByPublishedAtDesc(PUBLISHED)
                .stream()
                .map(comicMapper::toSummaryResponse)
                .toList();
    }

    public ComicPageResponse<ComicSummaryResponse> getRecommendations(
            Long comicId, int page, int size) {
        validateId(comicId);
        validatePage(page, size);
        Page<Comic> result = comicRepository
                .findByModerationStatusAndIsDeletedFalseAndIdNot(
                        PUBLISHED,
                        comicId,
                        PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "publishedAt")
                                .and(Sort.by(Sort.Direction.DESC, "id"))));
        return toComicPageResponse(result);
    }

    public ComicPageResponse<ComicSummaryResponse> searchPublicComics(
            String keyword,
            Integer categoryId,
            String publicationStatus,
            String sortBy,
            int page,
            int size) {
        validatePage(page, size);
        if (categoryId != null && categoryId <= 0) {
            throw new IllegalArgumentException("categoryId phải là số nguyên dương");
        }
        if (keyword != null && keyword.length() > 100) {
            throw new IllegalArgumentException("keyword tối đa 100 ký tự");
        }

        String keywordPattern = keyword == null || keyword.isBlank()
                ? null
                : "%" + keyword.trim().toLowerCase(Locale.ROOT) + "%";
        String normalizedPublicationStatus = publicationStatus == null
                || publicationStatus.isBlank()
                ? null
                : publicationStatus.trim().toUpperCase(Locale.ROOT);
        if (normalizedPublicationStatus != null
                && !List.of("ONGOING", "COMPLETED", "HIATUS")
                        .contains(normalizedPublicationStatus)) {
            throw new IllegalArgumentException("publicationStatus không hợp lệ");
        }

        String normalizedSortBy = sortBy == null || sortBy.isBlank()
                ? "publishedAt"
                : sortBy.trim();
        if (!List.of("publishedAt", "ratingAvg", "viewCount").contains(normalizedSortBy)) {
            throw new IllegalArgumentException("sortBy không hợp lệ");
        }
        Sort sort = Sort.by(Sort.Direction.DESC, normalizedSortBy);
        if (!"publishedAt".equals(normalizedSortBy)) {
            sort = sort.and(Sort.by(Sort.Direction.DESC, "publishedAt"));
        }
        sort = sort.and(Sort.by(Sort.Direction.DESC, "id"));

        Page<Comic> result = comicRepository.searchPublished(
                PUBLISHED,
                keywordPattern,
                categoryId,
                normalizedPublicationStatus,
                PageRequest.of(page, size, sort));
        return toComicPageResponse(result);
    }

    private void validatePage(int page, int size) {
        if (page < 0) {
            throw new IllegalArgumentException("page không được nhỏ hơn 0");
        }
        if (size < 1 || size > 100) {
            throw new IllegalArgumentException("size phải nằm trong khoảng 1 đến 100");
        }
    }

    private ComicPageResponse<ComicSummaryResponse> toComicPageResponse(Page<Comic> result) {
        return new ComicPageResponse<>(
                result.getContent().stream().map(comicMapper::toSummaryResponse).toList(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages());
    }

    public List<ComicSummaryResponse> getMyComics() {
        requireRole("AUTHOR");
        User author = getCurrentUser();
        return comicRepository.findByAuthor_IdAndIsDeletedFalseOrderByCreatedAtDesc(author.getId())
                .stream()
                .map(comicMapper::toSummaryResponse)
                .toList();
    }

    public ComicResponse getComicById(Long id) {
        validateId(id);
        Comic comic = findComicById(id);
        validateNotDeleted(comic);
        if (PUBLISHED.equals(comic.getModerationStatus())) {
            return comicMapper.toResponse(comic);
        }

        Authentication authentication = currentAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new ResourceNotFoundException("Không tìm thấy truyện");
        }

        User user = getCurrentUser();
        boolean owner = comic.getAuthor().getId().equals(user.getId());
        if (!owner && !hasRole(authentication, "MODERATOR") && !hasRole(authentication, "ADMIN")) {
            throw new ResourceNotFoundException("Không tìm thấy truyện");
        }
        return comicMapper.toResponse(comic);
    }

    @Transactional
    public ComicResponse createComic(ComicCreateRequest request) {
        requireRole("AUTHOR");
        User author = getCurrentUser();

        Comic comic = new Comic();
        comic.setAuthor(author);
        comic.setTitle(request.title().trim());
        comic.setSlug(generateUniqueSlug(request.title()));
        comic.setDescription(request.description());
        comic.setCoverUrl(request.coverUrl());
        comic.setModerationStatus(DRAFT);
        comic.setPublicationStatus(
                request.publicationStatus() == null ? "ONGOING" : request.publicationStatus());
        comic.setViewCount(0L);
        comic.setIsDeleted(false);

        return comicMapper.toResponse(comicRepository.save(comic));
    }

    @Transactional
    public ComicEditResponse uploadCover(
            Long id, MultipartFile file, ComicUpdateRequest request) {
        validateId(id);
        Comic comic = findComicById(id);
        validateOwnership(comic);
        validateNotDeleted(comic);
        if (request != null) {
            validateUpdateTitle(request.title());
        }

        boolean published = PUBLISHED.equals(comic.getModerationStatus());
        if (published) {
            if (comicRevisionRepository.existsByComic_IdAndStatus(id, PENDING)) {
                throw new DuplicateResourceException(
                        "Truyện đã có bản sửa đang chờ kiểm duyệt");
            }
        } else if (!DRAFT.equals(comic.getModerationStatus())
                && !REJECTED.equals(comic.getModerationStatus())) {
            throw new DuplicateResourceException("Truyện hiện không thể chỉnh sửa");
        }

        FileStorageService.ValidatedImage image = fileStorageService.validate(file);
        String objectKey = chapterImageStorageService.createCoverKey(id, image.extension());
        String fileName = objectKey.substring(objectKey.lastIndexOf('/') + 1);
        String coverUrl = "/api/comics/" + id + "/cover/" + fileName;
        List<String> uploadedKeys = new ArrayList<>();
        deleteUploadsOnRollback(uploadedKeys);
        uploadedKeys.add(objectKey);
        chapterImageStorageService.upload(objectKey, image);

        if (published) {
            ComicUpdateRequest revisionRequest = new ComicUpdateRequest(
                    request == null ? null : request.title(),
                    request == null ? null : request.description(),
                    coverUrl,
                    request == null ? null : request.publicationStatus());
            ComicRevision revision = createRevision(
                    comic, revisionRequest, getCurrentUser());
            ComicRevision savedRevision = comicRevisionRepository.save(revision);
            return new ComicEditResponse(
                    comicMapper.toResponse(comic),
                    comicRevisionMapper.toResponse(savedRevision));
        }

        String oldCoverUrl = comic.getCoverUrl();
        if (request != null) {
            applyChanges(comic, request);
        }
        comic.setCoverUrl(coverUrl);
        Comic savedComic = comicRepository.save(comic);
        deleteReplacedCoverAfterCommit(id, oldCoverUrl, coverUrl);
        return new ComicEditResponse(comicMapper.toResponse(savedComic), null);
    }

    public ChapterImageDelivery getCoverImageDelivery(Long id, String fileName) {
        validateId(id);
        String objectKey;
        try {
            objectKey = chapterImageStorageService.coverObjectKey(id, fileName);
        } catch (IllegalArgumentException exception) {
            throw new ResourceNotFoundException("Không tìm thấy ảnh bìa");
        }

        Comic comic = findComicById(id);
        validateNotDeleted(comic);
        String coverUrl = "/api/comics/" + id + "/cover/" + fileName;
        boolean attachedToComic = Objects.equals(comic.getCoverUrl(), coverUrl)
                || comicRevisionRepository.findByComic_IdOrderBySubmittedAtDesc(id)
                        .stream()
                        .anyMatch(revision -> Objects.equals(revision.getCoverUrl(), coverUrl));
        if (!attachedToComic) {
            throw new ResourceNotFoundException("Không tìm thấy ảnh bìa");
        }
        return chapterImageStorageService.getImage(objectKey);
    }

    @Transactional
    public ComicEditResponse updateComic(Long id, ComicUpdateRequest request) {
        validateId(id);
        validateHasChanges(request);

        Comic comic = findComicById(id);
        validateOwnership(comic);
        validateNotDeleted(comic);
        validateUpdateTitle(request.title());

        if (PUBLISHED.equals(comic.getModerationStatus())) {
            if (comicRevisionRepository.existsByComic_IdAndStatus(id, PENDING)) {
                throw new DuplicateResourceException(
                        "Truyện đã có bản sửa đang chờ kiểm duyệt");
            }
            ComicRevision revision = createRevision(comic, request, getCurrentUser());
            ComicRevision savedRevision = comicRevisionRepository.save(revision);
            return new ComicEditResponse(
                    comicMapper.toResponse(comic),
                    comicRevisionMapper.toResponse(savedRevision));
        }

        if (!DRAFT.equals(comic.getModerationStatus())
                && !REJECTED.equals(comic.getModerationStatus())) {
            throw new DuplicateResourceException("Truyện hiện không thể chỉnh sửa");
        }

        applyChanges(comic, request);
        return new ComicEditResponse(comicMapper.toResponse(comic), null);
    }

    @Transactional
    public ComicResponse submitForReview(Long id) {
        validateId(id);
        Comic comic = findComicById(id);
        validateOwnership(comic);
        validateNotDeleted(comic);
        if (!DRAFT.equals(comic.getModerationStatus())
                && !REJECTED.equals(comic.getModerationStatus())) {
            throw new DuplicateResourceException("Truyện không ở trạng thái có thể gửi duyệt");
        }

        LocalDateTime now = LocalDateTime.now();
        ComicModerationService.Assessment assessment =
                comicModerationService.assess(comic.getTitle(), comic.getDescription());
        comic.setModerationStatus(PENDING);
        comic.setRejectReason(null);
        comic.setReviewer(null);
        comic.setReviewedAt(null);
        comic.setSubmittedAt(now);
        if (assessment.shouldAutoApprove()) {
            comic.setModerationStatus(APPROVED);
            comic.setReviewedAt(now);
        } else if (assessment.shouldAutoReject()) {
            comic.setModerationStatus(REJECTED);
            comic.setReviewedAt(now);
            comic.setRejectReason(comicAiRejectionReason(assessment));
        } else {
            LOGGER.info(
                    "Comic metadata requires human review: comicId={}, category={}, confidence={}",
                    comic.getId(), assessment.category(), assessment.confidence());
        }
        return comicMapper.toResponse(comicRepository.save(comic));
    }

    public List<ComicResponse> getPendingComics() {
        requireModeratorOrAdmin();
        return comicRepository
                .findByModerationStatusAndIsDeletedFalseOrderBySubmittedAtAsc(PENDING)
                .stream()
                .map(comicMapper::toResponse)
                .toList();
    }

    public List<ComicResponse> getApprovedComics() {
        requireRole("ADMIN");
        return comicRepository
                .findByModerationStatusAndIsDeletedFalseOrderBySubmittedAtAsc(APPROVED)
                .stream()
                .map(comicMapper::toResponse)
                .toList();
    }

    @Transactional
    public ComicResponse approveComic(Long id) {
        requireModeratorOrAdmin();
        Comic comic = findComicById(id);
        validateNotDeleted(comic);
        if (!PENDING.equals(comic.getModerationStatus())) {
            throw new DuplicateResourceException("Truyện không ở trạng thái chờ kiểm duyệt");
        }

        User moderator = getCurrentUser();
        rejectSelfModeration(comic, moderator);
        LocalDateTime now = LocalDateTime.now();
        comic.setModerationStatus(APPROVED);
        comic.setReviewer(moderator);
        comic.setReviewedAt(now);
        comic.setRejectReason(null);
        comicRepository.save(comic);
        recordModeration(comic, moderator, "APPROVE", null, now);
        return comicMapper.toResponse(comic);
    }

    @Transactional
    public ComicResponse publishComic(Long id) {
        requireRole("ADMIN");
        validateId(id);
        Comic comic = findComicById(id);
        validateNotDeleted(comic);
        if (!APPROVED.equals(comic.getModerationStatus())) {
            throw new DuplicateResourceException(
                    "Chỉ có thể xuất bản truyện đã được kiểm duyệt");
        }

        comic.setModerationStatus(PUBLISHED);
        LocalDateTime now = LocalDateTime.now();
        comic.setPublishedAt(now);
        Comic savedComic = comicRepository.save(comic);
        recordModeration(savedComic, getCurrentUser(), "PUBLISH", null, now);
        return comicMapper.toResponse(savedComic);
    }

    @Transactional
    public ComicResponse rejectComic(Long id, String note) {
        requireModeratorOrAdmin();
        validateRejectNote(note);
        Comic comic = findComicById(id);
        validateNotDeleted(comic);
        if (!PENDING.equals(comic.getModerationStatus())) {
            throw new DuplicateResourceException("Truyện không ở trạng thái chờ kiểm duyệt");
        }

        User moderator = getCurrentUser();
        rejectSelfModeration(comic, moderator);
        LocalDateTime now = LocalDateTime.now();
        comic.setModerationStatus(REJECTED);
        comic.setReviewer(moderator);
        comic.setReviewedAt(now);
        comic.setRejectReason(note.trim());
        comicRepository.save(comic);
        recordModeration(comic, moderator, "REJECT", note.trim(), now);
        return comicMapper.toResponse(comic);
    }

    public List<ComicRevisionResponse> getPendingRevisions() {
        requireModeratorOrAdmin();
        return comicRevisionRepository.findByStatusOrderBySubmittedAtAsc(PENDING)
                .stream()
                .filter(revision -> !Boolean.TRUE.equals(revision.getComic().getIsDeleted()))
                .map(comicRevisionMapper::toResponse)
                .toList();
    }

    public List<ComicRevisionResponse> getComicRevisions(Long comicId) {
        validateId(comicId);
        Comic comic = findComicById(comicId);
        validateNotDeleted(comic);

        Authentication authentication = currentAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new AccessDeniedException("Bạn cần đăng nhập để xem lịch sử bản sửa");
        }

        User currentUser = getCurrentUser();
        boolean owner = comic.getAuthor().getId().equals(currentUser.getId());
        if (!owner && !hasRole(authentication, "MODERATOR") && !hasRole(authentication, "ADMIN")) {
            throw new AccessDeniedException("Bạn không có quyền xem lịch sử bản sửa này");
        }

        return comicRevisionRepository.findByComic_IdOrderBySubmittedAtDesc(comicId)
                .stream()
                .map(comicRevisionMapper::toResponse)
                .toList();
    }

    @Transactional
    public ComicRevisionResponse approveRevision(Long revisionId) {
        requireModeratorOrAdmin();
        ComicRevision revision = findPendingRevision(revisionId);
        Comic comic = revision.getComic();
        validateNotDeleted(comic);
        String oldCoverUrl = comic.getCoverUrl();

        User moderator = getCurrentUser();
        rejectSelfModeration(comic, moderator);
        if (revision.getSubmittedBy() != null
                && Objects.equals(revision.getSubmittedBy().getId(), moderator.getId())) {
            throw new AccessDeniedException("Không thể tự duyệt bản sửa của mình");
        }

        comic.setTitle(revision.getTitle());
        comic.setDescription(revision.getDescription());
        comic.setCoverUrl(revision.getCoverUrl());
        comic.setPublicationStatus(revision.getPublicationStatus());

        LocalDateTime now = LocalDateTime.now();
        revision.setStatus("APPROVED");
        revision.setReviewer(moderator);
        revision.setReviewedAt(now);
        comicRepository.save(comic);
        ComicRevision savedRevision = comicRevisionRepository.save(revision);
        deleteReplacedCoverAfterCommit(
                comic.getId(), oldCoverUrl, revision.getCoverUrl());
        recordModeration(comic, moderator, "APPROVE", "Duyệt bản cập nhật", now);
        return comicRevisionMapper.toResponse(savedRevision);
    }

    @Transactional
    public ComicRevisionResponse rejectRevision(Long revisionId, String note) {
        requireModeratorOrAdmin();
        validateRejectNote(note);
        ComicRevision revision = findPendingRevision(revisionId);
        validateNotDeleted(revision.getComic());

        User moderator = getCurrentUser();
        rejectSelfModeration(revision.getComic(), moderator);
        if (revision.getSubmittedBy() != null
                && Objects.equals(revision.getSubmittedBy().getId(), moderator.getId())) {
            throw new AccessDeniedException("Không thể tự từ chối bản sửa của mình");
        }
        LocalDateTime now = LocalDateTime.now();
        revision.setStatus(REJECTED);
        revision.setRejectReason(note.trim());
        revision.setReviewer(moderator);
        revision.setReviewedAt(now);
        ComicRevision savedRevision = comicRevisionRepository.save(revision);
        recordModeration(revision.getComic(), moderator, "REJECT", note.trim(), now);
        return comicRevisionMapper.toResponse(savedRevision);
    }

    @Transactional
    public void deleteComic(Long id) {
        validateId(id);
        Authentication authentication = currentAuthentication();
        if (!hasRole(authentication, "AUTHOR") && !hasRole(authentication, "ADMIN")) {
            throw new AccessDeniedException("Bạn không có quyền thực hiện thao tác này");
        }
        Comic comic = findComicById(id);
        validateNotDeleted(comic);

        User currentUser = getCurrentUser();
        boolean owner = comic.getAuthor().getId().equals(currentUser.getId());
        if (!owner && !hasRole(authentication, "ADMIN")) {
            throw new AccessDeniedException("Bạn không có quyền xóa truyện này");
        }
        comic.setIsDeleted(true);
    }

    private ComicRevision createRevision(
            Comic comic,
            ComicUpdateRequest request,
            User author) {
        ComicRevision revision = new ComicRevision();
        revision.setComic(comic);
        revision.setSubmittedBy(author);
        revision.setTitle(request.title() == null ? comic.getTitle() : request.title().trim());
        revision.setDescription(
                request.description() == null ? comic.getDescription() : request.description());
        revision.setCoverUrl(request.coverUrl() == null ? comic.getCoverUrl() : request.coverUrl());
        revision.setPublicationStatus(
                request.publicationStatus() == null
                        ? comic.getPublicationStatus()
                        : request.publicationStatus());
        revision.setStatus(PENDING);
        revision.setSubmittedAt(LocalDateTime.now());
        return revision;
    }

    private void applyChanges(Comic comic, ComicUpdateRequest request) {
        if (request.title() != null) {
            comic.setTitle(request.title().trim());
        }
        if (request.description() != null) {
            comic.setDescription(request.description());
        }
        if (request.coverUrl() != null) {
            comic.setCoverUrl(request.coverUrl());
        }
        if (request.publicationStatus() != null) {
            comic.setPublicationStatus(request.publicationStatus());
        }
    }

    private void deleteUploadsOnRollback(List<String> objectKeys) {
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCompletion(int status) {
                        if (status != STATUS_COMMITTED) {
                            objectKeys.forEach(ComicService.this::deleteFileAndLogFailure);
                        }
                    }
                });
    }

    private void deleteReplacedCoverAfterCommit(
            Long comicId, String oldCoverUrl, String newCoverUrl) {
        if (Objects.equals(oldCoverUrl, newCoverUrl)) {
            return;
        }
        String oldObjectKey = comicCoverObjectKeyFromUrl(comicId, oldCoverUrl);
        if (oldObjectKey == null) {
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCompletion(int status) {
                        if (status == STATUS_COMMITTED) {
                            deleteFileAndLogFailure(oldObjectKey);
                        }
                    }
                });
    }

    private String comicCoverObjectKeyFromUrl(Long comicId, String coverUrl) {
        if (coverUrl == null) {
            return null;
        }
        String prefix = "/api/comics/" + comicId + "/cover/";
        if (!coverUrl.startsWith(prefix)) {
            return null;
        }
        String fileName = coverUrl.substring(prefix.length());
        try {
            return chapterImageStorageService.coverObjectKey(comicId, fileName);
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }

    private void deleteFileAndLogFailure(String objectKey) {
        try {
            chapterImageStorageService.delete(objectKey);
        } catch (RuntimeException exception) {
            LOGGER.error(
                    "Xóa cover thất bại; dùng Object Key này để retry thủ công: {}",
                    objectKey,
                    exception);
        }
    }

    private Comic findComicById(Long id) {
        return comicRepository.findWithAuthorById(id)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Không tìm thấy truyện có ID: " + id));
    }

    private ComicRevision findPendingRevision(Long revisionId) {
        if (revisionId == null || revisionId <= 0) {
            throw new IllegalArgumentException("ID bản sửa phải là số nguyên dương");
        }
        ComicRevision revision = comicRevisionRepository.findWithDetailsById(revisionId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Không tìm thấy bản sửa có ID: " + revisionId));
        if (!PENDING.equals(revision.getStatus())) {
            throw new DuplicateResourceException("Bản sửa không ở trạng thái chờ kiểm duyệt");
        }
        return revision;
    }

    private User getCurrentUser() {
        Authentication authentication = currentAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new AccessDeniedException("Bạn chưa đăng nhập");
        }
        return userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Không tìm thấy tài khoản: " + authentication.getName()));
    }

    private void validateOwnership(Comic comic) {
        User currentUser = getCurrentUser();
        if (!comic.getAuthor().getId().equals(currentUser.getId())) {
            throw new AccessDeniedException("Bạn không có quyền chỉnh sửa truyện này");
        }
        requireRole("AUTHOR");
    }

    private void requireRole(String role) {
        if (!hasRole(currentAuthentication(), role)) {
            throw new AccessDeniedException("Bạn không có quyền thực hiện thao tác này");
        }
    }

    private void requireModeratorOrAdmin() {
        Authentication authentication = currentAuthentication();
        if (!hasRole(authentication, "MODERATOR") && !hasRole(authentication, "ADMIN")) {
            throw new AccessDeniedException("Bạn không có quyền thực hiện thao tác này");
        }
    }

    private void rejectSelfModeration(Comic comic, User moderator) {
        if (Objects.equals(comic.getAuthor().getId(), moderator.getId())) {
            throw new AccessDeniedException("Không thể tự kiểm duyệt truyện của mình");
        }
    }

    private boolean hasRole(Authentication authentication, String role) {
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> Objects.equals(
                        authority.getAuthority(), "ROLE_" + role));
    }

    private Authentication currentAuthentication() {
        return SecurityContextHolder.getContext().getAuthentication();
    }

    private void validateNotDeleted(Comic comic) {
        if (Boolean.TRUE.equals(comic.getIsDeleted())) {
            throw new ResourceNotFoundException("Truyện không tồn tại");
        }
    }

    private void validateId(Long id) {
        if (id == null || id <= 0) {
            throw new IllegalArgumentException("ID truyện phải là số nguyên dương");
        }
    }

    private void validateHasChanges(ComicUpdateRequest request) {
        if (request.title() == null && request.description() == null
                && request.coverUrl() == null && request.publicationStatus() == null) {
            throw new IllegalArgumentException("Cần cung cấp ít nhất một trường để cập nhật");
        }
    }

    private void validateUpdateTitle(String title) {
        if (title != null && title.isBlank()) {
            throw new IllegalArgumentException("Tên truyện không được để trống");
        }
    }

    private void validateRejectNote(String note) {
        if (note == null || note.isBlank()) {
            throw new IllegalArgumentException("MODERATOR phải ghi lý do từ chối");
        }
        if (note.length() > 500) {
            throw new IllegalArgumentException("Lý do từ chối tối đa 500 ký tự");
        }
    }

    private void recordModeration(
            Comic comic,
            User moderator,
            String action,
            String note,
            LocalDateTime createdAt) {
        ModerationLog log = new ModerationLog();
        log.setComic(comic);
        log.setModerator(moderator);
        log.setAction(action);
        log.setNote(note);
        log.setCreatedAt(createdAt);
        moderationLogRepository.save(log);
    }

    private String comicAiRejectionReason(ComicModerationService.Assessment assessment) {
        String detail = assessment.reason().isBlank()
                ? assessment.category()
                : assessment.reason();
        String reason = "ComicHub AI (" + assessment.category() + "): " + detail;
        return reason.length() <= 500 ? reason : reason.substring(0, 500);
    }

    private String generateUniqueSlug(String title) {
        String baseSlug = generateSlug(title);
        String slug = baseSlug;
        int suffix = 2;
        while (comicRepository.existsBySlug(slug)) {
            slug = baseSlug + "-" + suffix++;
        }
        return slug;
    }

    private String generateSlug(String title) {
        String normalized = Normalizer.normalize(
                title.toLowerCase(Locale.ROOT), Normalizer.Form.NFD);
        String slug = normalized.replaceAll("\\p{M}", "")
                .replace("đ", "d")
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("(^-|-$)", "");
        return slug.isBlank() ? "comic" : slug;
    }
}
