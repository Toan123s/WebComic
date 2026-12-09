package com.comichub.backend;

import com.comichub.dto.comment.CommentCreateRequest;
import com.comichub.dto.comment.CommentUpdateRequest;
import com.comichub.entity.Comment;
import com.comichub.entity.Comic;
import com.comichub.entity.User;
import com.comichub.repository.ChapterRepository;
import com.comichub.repository.CommentRepository;
import com.comichub.repository.ComicRepository;
import com.comichub.repository.UserRepository;
import com.comichub.service.CommentModerationRequestedEvent;
import com.comichub.service.CommentService;
import com.comichub.service.CommentModerationService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CommentServiceTest {

    @Mock
    private CommentRepository commentRepository;
    @Mock
    private ComicRepository comicRepository;
    @Mock
    private ChapterRepository chapterRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private CommentService commentService;

    @BeforeEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void newCommentReturnsPendingAndQueuesModeration() {
        User reader = user(2L, "reader");
        Comic comic = comic(12L);
        authenticate("reader", "ROLE_USER");
        when(userRepository.findByUsername("reader")).thenReturn(Optional.of(reader));
        when(comicRepository.findWithAuthorById(12L)).thenReturn(Optional.of(comic));
        when(commentRepository.save(any(Comment.class)))
                .thenAnswer(invocation -> {
                    Comment saved = invocation.getArgument(0);
                    saved.setId(41L);
                    return saved;
                });

        var response = commentService.createComment(
                12L, new CommentCreateRequest("  Hay quá  ", null, null));

        assertEquals("PENDING", response.status());
        assertEquals("Hay quá", response.content());
        verify(commentRepository).save(any(Comment.class));
        ArgumentCaptor<Object> eventCaptor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        CommentModerationRequestedEvent event = assertInstanceOf(
                CommentModerationRequestedEvent.class, eventCaptor.getValue());
        assertEquals(41L, event.commentId());
        assertEquals("Hay quá", event.content());
    }

    @Test
    void highConfidenceSafeAssessmentMakesPendingCommentVisible() {
        Comment comment = comment(41L, user(2L, "reader"), comic(12L), "PENDING");
        comment.setContent("Hay quá");
        when(commentRepository.findWithDetailsById(41L)).thenReturn(Optional.of(comment));
        when(commentRepository.save(comment)).thenReturn(comment);

        commentService.applyAiAssessment(
                41L,
                "Hay quá",
                new CommentModerationService.Assessment(
                        CommentModerationService.Action.APPROVE, "NONE", 0.96));

        assertEquals("VISIBLE", comment.getStatus());
    }

    @Test
    void highConfidenceViolationAssessmentRejectsPendingComment() {
        Comment comment = comment(41L, user(2L, "reader"), comic(12L), "PENDING");
        comment.setContent("Spam");
        when(commentRepository.findWithDetailsById(41L)).thenReturn(Optional.of(comment));
        when(commentRepository.save(comment)).thenReturn(comment);

        commentService.applyAiAssessment(
                41L,
                "Spam",
                new CommentModerationService.Assessment(
                        CommentModerationService.Action.REJECT, "SPAM", 0.97));

        assertEquals("REJECTED", comment.getStatus());
        assertEquals(
                "AI tự động từ chối: spam hoặc quảng cáo không phù hợp.",
                comment.getHiddenReason());
    }

    @Test
    void reviewAssessmentWithNegativeConfidenceAbove70PercentRejectsComment() {
        Comment comment = comment(41L, user(2L, "reader"), comic(12L), "PENDING");
        comment.setContent("Spam");
        when(commentRepository.findWithDetailsById(41L)).thenReturn(Optional.of(comment));
        when(commentRepository.save(comment)).thenReturn(comment);

        commentService.applyAiAssessment(
                41L,
                "Spam",
                new CommentModerationService.Assessment(
                        CommentModerationService.Action.REVIEW, "SPAM", 0.71));

        assertEquals("REJECTED", comment.getStatus());
        assertEquals(
                "AI tự động từ chối: spam hoặc quảng cáo không phù hợp.",
                comment.getHiddenReason());
    }

    @Test
    void negativeConfidenceAt70PercentIsRejectedAsUncertain() {
        Comment comment = comment(41L, user(2L, "reader"), comic(12L), "PENDING");
        comment.setContent("Có thể là spam");
        when(commentRepository.findWithDetailsById(41L)).thenReturn(Optional.of(comment));

        commentService.applyAiAssessment(
                41L,
                "Có thể là spam",
                new CommentModerationService.Assessment(
                        CommentModerationService.Action.REVIEW, "SPAM", 0.70));

        assertEquals("REJECTED", comment.getStatus());
        assertEquals(
                "AI tự động từ chối: không thể xác nhận bình luận phù hợp với quy tắc cộng đồng.",
                comment.getHiddenReason());
        verify(commentRepository).save(comment);
    }

    @Test
    void uncertainOtherCategoryIsRejected() {
        Comment comment = comment(41L, user(2L, "reader"), comic(12L), "PENDING");
        comment.setContent("Cần xem xét");
        when(commentRepository.findWithDetailsById(41L)).thenReturn(Optional.of(comment));

        commentService.applyAiAssessment(
                41L,
                "Cần xem xét",
                new CommentModerationService.Assessment(
                        CommentModerationService.Action.REVIEW, "OTHER", 0.0));

        assertEquals("REJECTED", comment.getStatus());
        assertEquals(
                "AI tự động từ chối: không thể xác nhận bình luận phù hợp với quy tắc cộng đồng.",
                comment.getHiddenReason());
        verify(commentRepository).save(comment);
    }

    @Test
    void lowConfidenceSafeAssessmentIsRejectedAsUncertain() {
        Comment comment = comment(41L, user(2L, "reader"), comic(12L), "PENDING");
        comment.setContent("Không rõ");
        when(commentRepository.findWithDetailsById(41L)).thenReturn(Optional.of(comment));

        commentService.applyAiAssessment(
                41L,
                "Không rõ",
                new CommentModerationService.Assessment(
                        CommentModerationService.Action.APPROVE, "NONE", 0.70));

        assertEquals("REJECTED", comment.getStatus());
        assertEquals(
                "AI tự động từ chối: không thể xác nhận bình luận phù hợp với quy tắc cộng đồng.",
                comment.getHiddenReason());
        verify(commentRepository).save(comment);
    }

    @Test
    void staleAssessmentCannotOverrideEditOrModeratorDecision() {
        Comment comment = comment(41L, user(2L, "reader"), comic(12L), "PENDING");
        comment.setContent("Nội dung mới");
        when(commentRepository.findWithDetailsById(41L)).thenReturn(Optional.of(comment));

        commentService.applyAiAssessment(
                41L,
                "Nội dung cũ",
                new CommentModerationService.Assessment(
                        CommentModerationService.Action.APPROVE, "NONE", 0.99));

        assertEquals("PENDING", comment.getStatus());
        verify(commentRepository, never()).save(comment);

        comment.setStatus("VISIBLE");
        commentService.applyAiAssessment(
                41L,
                "Nội dung mới",
                new CommentModerationService.Assessment(
                        CommentModerationService.Action.REJECT, "SPAM", 0.99));

        assertEquals("VISIBLE", comment.getStatus());
        verify(commentRepository, never()).save(comment);
    }

    @Test
    void editingVisibleCommentReturnsItToModerationQueue() {
        User reader = user(2L, "reader");
        Comment comment = comment(40L, reader, comic(12L), "VISIBLE");
        authenticate("reader", "ROLE_USER");
        when(userRepository.findByUsername("reader")).thenReturn(Optional.of(reader));
        when(commentRepository.findWithDetailsById(40L)).thenReturn(Optional.of(comment));
        when(commentRepository.save(comment)).thenReturn(comment);

        var response = commentService.updateComment(
                40L, new CommentUpdateRequest("Nội dung đã sửa"));

        assertEquals("PENDING", response.status());
        assertEquals("Nội dung đã sửa", response.content());
        ArgumentCaptor<Object> eventCaptor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        CommentModerationRequestedEvent event = assertInstanceOf(
                CommentModerationRequestedEvent.class, eventCaptor.getValue());
        assertEquals(40L, event.commentId());
        assertEquals("Nội dung đã sửa", event.content());
    }

    @Test
    void anotherUserCannotEditComment() {
        User owner = user(2L, "owner");
        User reader = user(3L, "reader");
        Comment comment = comment(40L, owner, comic(12L), "PENDING");
        authenticate("reader", "ROLE_USER");
        when(userRepository.findByUsername("reader")).thenReturn(Optional.of(reader));
        when(commentRepository.findWithDetailsById(40L)).thenReturn(Optional.of(comment));

        assertThrows(AccessDeniedException.class,
                () -> commentService.updateComment(
                        40L, new CommentUpdateRequest("Nội dung khác")));
        verify(commentRepository, never()).save(any(Comment.class));
    }

    @Test
    void moderatorCannotApproveTheirOwnComment() {
        User moderator = user(2L, "moderator");
        Comment comment = comment(40L, moderator, comic(12L), "PENDING");
        authenticate("moderator", "ROLE_MODERATOR");
        when(userRepository.findByUsername("moderator"))
                .thenReturn(Optional.of(moderator));
        when(commentRepository.findWithDetailsById(40L)).thenReturn(Optional.of(comment));

        assertThrows(AccessDeniedException.class,
                () -> commentService.approveComment(40L));
        verify(commentRepository, never()).save(any(Comment.class));
    }

    private User user(Long id, String username) {
        User user = new User();
        user.setId(id);
        user.setUsername(username);
        return user;
    }

    private Comic comic(Long id) {
        Comic comic = new Comic();
        comic.setId(id);
        comic.setModerationStatus("PUBLISHED");
        comic.setIsDeleted(false);
        return comic;
    }

    private Comment comment(Long id, User owner, Comic comic, String status) {
        Comment comment = new Comment();
        comment.setId(id);
        comment.setUser(owner);
        comment.setComic(comic);
        comment.setContent("Nội dung");
        comment.setStatus(status);
        return comment;
    }

    private void authenticate(String username, String role) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        username,
                        "token",
                        List.of(new SimpleGrantedAuthority(role))));
    }
}
