package com.comichub.backend;

import com.comichub.entity.Chapter;
import com.comichub.entity.Comic;
import com.comichub.entity.PaymentOrder;
import com.comichub.entity.Subscription;
import com.comichub.entity.User;
import com.comichub.repository.ChapterRepository;
import com.comichub.repository.ComicRepository;
import com.comichub.repository.PaymentOrderRepository;
import com.comichub.repository.SubscriptionRepository;
import com.comichub.repository.UserRepository;
import com.comichub.repository.UserRoleRepository;
import jakarta.servlet.DispatcherType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@SpringBootTest
class SecurityAuthorizationIntegrationTest {

    @Autowired
    private WebApplicationContext applicationContext;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private UserRoleRepository userRoleRepository;
    @Autowired
    private ComicRepository comicRepository;
    @Autowired
    private ChapterRepository chapterRepository;
    @Autowired
    private PaymentOrderRepository paymentOrderRepository;
    @Autowired
    private SubscriptionRepository subscriptionRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = webAppContextSetup(applicationContext)
                .apply(springSecurity())
                .build();
    }

    @Test
    void devFrontendOriginOnAlternatePortPassesCorsPreflight() throws Exception {
        mockMvc.perform(options("/api/auth/login")
                        .header("Origin", "http://localhost:5174")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string(
                        "Access-Control-Allow-Origin",
                        "http://localhost:5174"));
    }

    @Test
    void anonymousCanReadPublicCategories() throws Exception {
        mockMvc.perform(get("/api/categories"))
                .andExpect(status().isOk());
    }

    @Test
    void invalidBearerTokenCanReadPublicCategories() throws Exception {
        mockMvc.perform(get("/api/categories")
                        .header("Authorization", "Bearer invalid"))
                .andExpect(status().isOk());
    }

    @Test
    void anonymousCanReadComicRecommendations() throws Exception {
        mockMvc.perform(get("/api/comics/1/recommendations"))
                .andExpect(status().isOk());
    }

    @Test
    void anonymousCannotReadUserAdministration() throws Exception {
        mockMvc.perform(get("/api/users"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void invalidBearerTokenCannotReadUserAdministration() throws Exception {
        mockMvc.perform(get("/api/users").header("Authorization", "Bearer invalid"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void errorDispatchDoesNotRequireAuthentication() throws Exception {
        mockMvc.perform(get("/error").with(request -> {
                    request.setDispatcherType(DispatcherType.ERROR);
                    return request;
                }))
                .andExpect(result -> org.junit.jupiter.api.Assertions.assertNotEquals(
                        401, result.getResponse().getStatus()));
    }

    @Test
    void ordinaryUserCannotReadUserAdministration() throws Exception {
        mockMvc.perform(get("/api/users").with(user("reader").roles("USER")))
                .andExpect(status().isForbidden());
    }

    @Test
    void authenticatedUserWithoutRoleCannotReadUserAdministration() throws Exception {
        mockMvc.perform(get("/api/users").with(user("unassigned")))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminCanReadUserAdministration() throws Exception {
        mockMvc.perform(get("/api/users").with(user("admin").roles("ADMIN")))
                .andExpect(status().isOk());
    }

    @Test
    @Transactional
    void adminCanBanUserAndOrdinaryUsersCannotChangeAccountStatus() throws Exception {
        User target = saveUser("status-target");

        mockMvc.perform(patch("/api/users/{id}/status", target.getId())
                        .with(user("reader").roles("USER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"BANNED\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/users/{id}/status", target.getId())
                        .with(user("admin").roles("ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"BANNED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("BANNED"));

        org.junit.jupiter.api.Assertions.assertEquals(
                "BANNED",
                userRepository.findById(target.getId()).orElseThrow().getStatus());
    }

    @Test
    @Transactional
    void adminAnalyticsReportsPaidOrdersAndSearchableUserStats() throws Exception {
        User analyticsUser = saveUser("analytics-user");
        LocalDateTime paidAt = LocalDateTime.now().minusDays(1);

        PaymentOrder payment = new PaymentOrder();
        payment.setUser(analyticsUser);
        payment.setTxnRef("analytics-" + UUID.randomUUID());
        payment.setPlanCode("CREATOR");
        payment.setAmountVnd(49_900L);
        payment.setDurationMonths(1);
        payment.setStatus("PAID");
        payment.setCreatedAt(paidAt);
        payment.setPaidAt(paidAt);
        payment.setExpiresAt(paidAt.plusMinutes(15));
        paymentOrderRepository.saveAndFlush(payment);

        Subscription subscription = new Subscription();
        subscription.setUser(analyticsUser);
        subscription.setPlanCode("CREATOR");
        subscription.setStatus("ACTIVE");
        subscription.setStartsAt(paidAt);
        subscription.setExpiresAt(paidAt.plusDays(30));
        subscription.setUpdatedAt(paidAt);
        subscriptionRepository.saveAndFlush(subscription);

        mockMvc.perform(get("/api/admin/analytics")
                        .with(user("reader").roles("USER")))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/analytics")
                        .with(user("admin").roles("ADMIN"))
                        .param("period", "LAST_7_DAYS")
                        .param("query", analyticsUser.getUsername())
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.period").value("LAST_7_DAYS"))
                .andExpect(jsonPath("$.users.totalElements").value(1))
                .andExpect(jsonPath("$.users.content[0].username")
                        .value(analyticsUser.getUsername()))
                .andExpect(jsonPath("$.users.content[0].paidOrderCount").value(1))
                .andExpect(jsonPath("$.users.content[0].amountPaidVnd").value(49_900))
                .andExpect(jsonPath("$.users.content[0].email").doesNotExist());
    }

    @Test
    @Transactional
    void userCanReadAndUpdateOnlyTheirOwnProfile() throws Exception {
        User profileUser = saveUser("profile-owner");
        mockMvc.perform(get("/api/users/me")
                        .with(user(profileUser.getUsername()).roles("USER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(profileUser.getUsername()))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.refreshToken").doesNotExist());

        mockMvc.perform(put("/api/users/me")
                        .with(user(profileUser.getUsername()).roles("USER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "profile-updated",
                                  "email": "profile-updated@example.test",
                                  "displayName": "Updated profile",
                                  "bio": "Profile bio",
                                  "status": "BANNED",
                                  "roles": ["ADMIN"]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("profile-updated"))
                .andExpect(jsonPath("$.displayName").value("Updated profile"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.roles").doesNotExist())
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @Transactional
    void userCannotUpdateAnotherUsersProfileThroughIdRoute() throws Exception {
        User owner = saveUser("profile-owner");
        User other = saveUser("profile-other");

        mockMvc.perform(put("/api/users/{id}", owner.getId())
                        .with(user(other.getUsername()).roles("USER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "hacked-profile",
                                  "email": "hacked-profile@example.test"
                                }
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    @Transactional
    void profileUpdateRejectsInvalidFields() throws Exception {
        User profileUser = saveUser("profile-validation");
        mockMvc.perform(put("/api/users/me")
                        .with(user(profileUser.getUsername()).roles("USER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "x",
                                  "email": "not-an-email"
                                }
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    @Transactional
    void publicRegistrationCreatesOnlyUserRoleAndDoesNotExposeSecrets() throws Exception {
        String username = "registration-" + UUID.randomUUID().toString().substring(0, 10);
        String email = username + "@example.test";
        String request = """
                {
                  "username": "%s",
                  "email": "%s",
                  "password": "valid-password",
                  "roles": ["ADMIN"],
                  "status": "BANNED"
                }
                """.formatted(username, email);

        String response = mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value(username))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(jsonPath("$.roles").doesNotExist())
                .andReturn()
                .getResponse()
                .getContentAsString();
        long userId = new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree(response).path("id").asLong();

        org.junit.jupiter.api.Assertions.assertEquals(
                java.util.List.of("USER"),
                userRoleRepository.findRoleNamesByUserId(userId));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "usernameOrEmail": "%s",
                                  "password": "valid-password"
                                }
                                """.formatted(username)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty());

        mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isConflict());

        String duplicateEmail = """
                {
                  "username": "%s",
                  "email": "%s",
                  "password": "valid-password"
                }
                """.formatted(
                "email-duplicate-" + UUID.randomUUID().toString().substring(0, 10),
                email);
        mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(duplicateEmail))
                .andExpect(status().isConflict());
    }

    @Test
    @Transactional
    void publicCreatorRegistrationGrantsStudioIdentityWithoutActivePlan() throws Exception {
        String username = "creator-" + UUID.randomUUID().toString().substring(0, 10);
        String response = mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "%s",
                                  "email": "%s@example.test",
                                  "password": "valid-password",
                                  "creatorSignup": true
                                }
                                """.formatted(username, username)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        long userId = new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree(response).path("id").asLong();

        org.junit.jupiter.api.Assertions.assertEquals(
                java.util.Set.of("AUTHOR", "USER"),
                java.util.Set.copyOf(userRoleRepository.findRoleNamesByUserId(userId)));
        org.junit.jupiter.api.Assertions.assertFalse(
                subscriptionRepository.findByUser_IdAndPlanCode(userId, "CREATOR").isPresent());
    }

    @Test
    void publicRegistrationRejectsInvalidRequiredFields() throws Exception {
        mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "x",
                                  "email": "not-an-email",
                                  "password": "short"
                                }
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void userCannotReadModerationQueue() throws Exception {
        mockMvc.perform(get("/api/moderation/comics/pending")
                        .with(user("reader").roles("USER")))
                .andExpect(status().isForbidden());
    }

    @Test
    void moderatorCannotAccessAdminUserList() throws Exception {
        mockMvc.perform(get("/api/users")
                        .with(user("moderator").roles("MODERATOR")))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminCanReadModerationQueue() throws Exception {
        mockMvc.perform(get("/api/moderation/comics/pending")
                        .with(user("admin").roles("ADMIN")))
                .andExpect(status().isOk());
    }

    @Test
    void ordinaryUserCannotCreateComic() throws Exception {
        mockMvc.perform(post("/api/comics")
                        .with(user("reader").roles("USER"))
                        .with(csrf())
                        .contentType("application/json")
                        .content("""
                                {
                                  "title": "test",
                                  "description": "test",
                                  "coverUrl": "https://example.test/cover.png"
                                }
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void authorCannotCallComicPublishEndpoint() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .patch("/api/comics/999/publish")
                        .with(user("author").roles("AUTHOR")))
                .andExpect(status().isForbidden());
    }

    @Test
    void authorCannotCallChapterPublishEndpoint() throws Exception {
        mockMvc.perform(post("/api/chapters/999/publish")
                        .with(user("author").roles("AUTHOR")))
                .andExpect(status().isForbidden());
    }

    @Test
    @Transactional
    void authorCannotSubmitAnotherAuthorsComic() throws Exception {
        User authorA = saveUser("owner-a");
        User authorB = saveUser("owner-b");
        activateCreatorPlan(authorA);
        Comic comic = saveComic(authorB);

        mockMvc.perform(post("/api/comics/" + comic.getId() + "/submit")
                        .with(user(authorA.getUsername()).roles("AUTHOR")))
                .andExpect(status().isForbidden());
    }

    @Test
    @Transactional
    void authorCanSubmitOwnComic() throws Exception {
        User author = saveUser("owner");
        activateCreatorPlan(author);
        Comic comic = saveComic(author);

        mockMvc.perform(post("/api/comics/" + comic.getId() + "/submit")
                        .with(user(author.getUsername()).roles("AUTHOR")))
                .andExpect(status().isOk());
    }

    @Test
    @Transactional
    void authorCannotEditAnotherAuthorsChapter() throws Exception {
        User authorA = saveUser("chapter-owner-a");
        User authorB = saveUser("chapter-owner-b");
        activateCreatorPlan(authorA);
        Comic comic = saveComic(authorB);
        Chapter chapter = new Chapter();
        chapter.setComic(comic);
        chapter.setChapterNumber(new BigDecimal("1.0"));
        chapter.setTitle("Original");
        chapter.setStatus("DRAFT");
        chapter.setPageCount(0);
        chapter.setViewCount(0L);
        chapter.setIsDeleted(false);
        chapter = chapterRepository.saveAndFlush(chapter);

        mockMvc.perform(patch("/api/chapters/" + chapter.getId())
                        .with(user(authorA.getUsername()).roles("AUTHOR"))
                        .contentType("application/json")
                        .content("{\"title\":\"Unauthorized edit\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @Transactional
    void expiredCreatorCanReadStudioDataButCannotCreateComic() throws Exception {
        User author = saveUser("expired-creator");
        saveCreatorPlan(author, LocalDateTime.now().minusDays(1));
        saveComic(author);

        mockMvc.perform(get("/api/comics/mine")
                        .with(user(author.getUsername()).roles("AUTHOR")))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/comics")
                        .with(user(author.getUsername()).roles("AUTHOR"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "expired plan comic",
                                  "description": "test",
                                  "coverUrl": "https://example.test/cover.png"
                                }
                                """))
                .andExpect(status().isForbidden());
    }

    private void activateCreatorPlan(User user) {
        saveCreatorPlan(user, LocalDateTime.now().plusDays(30));
    }

    private void saveCreatorPlan(User user, LocalDateTime expiresAt) {
        Subscription subscription = new Subscription();
        subscription.setUser(user);
        subscription.setPlanCode("CREATOR");
        subscription.setStatus("ACTIVE");
        subscription.setStartsAt(LocalDateTime.now().minusDays(1));
        subscription.setExpiresAt(expiresAt);
        subscription.setUpdatedAt(LocalDateTime.now());
        subscriptionRepository.saveAndFlush(subscription);
    }

    private User saveUser(String prefix) {
        String suffix = UUID.randomUUID().toString();
        User user = new User();
        user.setUsername(prefix + "-" + suffix.substring(0, 10));
        user.setEmail(prefix + "-" + suffix + "@example.test");
        user.setPasswordHash("test-hash");
        user.setStatus("ACTIVE");
        return userRepository.saveAndFlush(user);
    }

    private Comic saveComic(User author) {
        String suffix = UUID.randomUUID().toString();
        Comic comic = new Comic();
        comic.setAuthor(author);
        comic.setTitle("RBAC test comic");
        comic.setSlug("rbac-test-" + suffix);
        comic.setModerationStatus("DRAFT");
        comic.setPublicationStatus("ONGOING");
        comic.setViewCount(0L);
        comic.setIsDeleted(false);
        return comicRepository.saveAndFlush(comic);
    }
}
