package com.comichub.service;

import com.comichub.dto.anilist.AniListMediaResponse;
import com.comichub.dto.anilist.AniListSearchResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AniListService {

    private static final Logger log = LoggerFactory.getLogger(AniListService.class);
    private static final int MAX_PAGE_SIZE = 30;
    private static final int MAX_CACHE_ENTRIES = 120;
    private static final Duration CACHE_TTL = Duration.ofMinutes(5);
    private static final Set<String> ALLOWED_STATUSES = Set.of(
            "FINISHED",
            "RELEASING",
            "NOT_YET_RELEASED",
            "CANCELLED",
            "HIATUS"
    );
    private static final Set<String> ALLOWED_SORTS = Set.of(
            "TRENDING_DESC",
            "POPULARITY_DESC",
            "SCORE_DESC",
            "UPDATED_AT_DESC",
            "FAVOURITES_DESC",
            "SEARCH_MATCH"
    );
    private static final String SEARCH_QUERY = """
            query ($page: Int!, $perPage: Int!, $search: String, $genre: String, $status: MediaStatus, $sort: [MediaSort]) {
              Page(page: $page, perPage: $perPage) {
                pageInfo { currentPage hasNextPage total }
                media(type: MANGA, search: $search, genre: $genre, status: $status, sort: $sort, isAdult: false) {
                  id
                  title { english romaji native }
                  synonyms
                  coverImage { extraLarge large }
                  description
                  status
                  startDate { year }
                  genres
                  siteUrl
                  averageScore
                  popularity
                  updatedAt
                  staff(sort: RELEVANCE, perPage: 8) {
                    edges { role node { name { full } } }
                  }
                }
              }
            }
            """;
    private static final String DETAIL_QUERY = """
            query ($id: Int!) {
              Media(id: $id, type: MANGA, isAdult: false) {
                id
                title { english romaji native }
                synonyms
                coverImage { extraLarge large }
                description
                status
                startDate { year }
                genres
                siteUrl
                averageScore
                popularity
                updatedAt
                staff(sort: RELEVANCE, perPage: 8) {
                  edges { role node { name { full } } }
                }
              }
            }
            """;

    private final RestClient restClient;
    private final Map<String, CacheEntry<AniListSearchResponse>> searchCache = new ConcurrentHashMap<>();
    private final Map<Long, CacheEntry<AniListMediaResponse>> detailCache = new ConcurrentHashMap<>();

    public AniListService() {
        this(createRestClient());
    }

    AniListService(RestClient restClient) {
        this.restClient = restClient;
    }

    public AniListSearchResponse search(String search, int page, int perPage) {
        return search(search, null, null, null, page, perPage);
    }

    public AniListSearchResponse search(
            String search,
            String genre,
            String status,
            String sort,
            int page,
            int perPage) {
        if (page < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Số trang phải lớn hơn 0.");
        }
        if (search != null && search.trim().length() > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Từ khóa tối đa 100 ký tự.");
        }
        if (genre != null && genre.trim().length() > 50) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Thể loại tối đa 50 ký tự.");
        }

        String normalizedSearch = normalizeOptional(search);
        String normalizedGenre = normalizeOptional(genre);
        String normalizedStatus = normalizeEnum(status, ALLOWED_STATUSES, "Trạng thái truyện không hợp lệ.");
        String resolvedSort = sort == null || sort.isBlank()
                ? (normalizedSearch == null ? "TRENDING_DESC" : "SEARCH_MATCH")
                : normalizeEnum(sort, ALLOWED_SORTS, "Kiểu sắp xếp không hợp lệ.");
        int normalizedPerPage = Math.max(1, Math.min(perPage, MAX_PAGE_SIZE));

        String cacheKey = String.join("|",
                String.valueOf(normalizedSearch),
                String.valueOf(normalizedGenre),
                String.valueOf(normalizedStatus),
                resolvedSort,
                String.valueOf(page),
                String.valueOf(normalizedPerPage));
        AniListSearchResponse cached = getCached(searchCache, cacheKey);
        if (cached != null) {
            return cached;
        }

        Map<String, Object> variables = new LinkedHashMap<>();
        variables.put("page", page);
        variables.put("perPage", normalizedPerPage);
        variables.put("search", normalizedSearch);
        variables.put("genre", normalizedGenre);
        variables.put("status", normalizedStatus);
        variables.put("sort", List.of(resolvedSort));

        JsonNode response = execute(SEARCH_QUERY, variables);
        rejectGraphQlErrors(response);
        JsonNode pageNode = response.path("data").path("Page");
        if (!pageNode.isObject()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY, "AniList không trả về danh sách truyện hợp lệ.");
        }

        JsonNode pageInfo = pageNode.path("pageInfo");
        List<AniListMediaResponse> items = new ArrayList<>();
        JsonNode mediaItems = pageNode.path("media");
        if (mediaItems.isArray()) {
            mediaItems.forEach(item -> items.add(toMedia(item)));
        }
        AniListSearchResponse result = new AniListSearchResponse(
                List.copyOf(items),
                pageInfo.path("currentPage").asInt(page),
                pageInfo.path("hasNextPage").asBoolean(false),
                pageInfo.path("total").asInt(items.size()));
        putCached(searchCache, cacheKey, result);
        return result;
    }

    public AniListMediaResponse getById(long id) {
        if (id < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã truyện AniList không hợp lệ.");
        }
        AniListMediaResponse cached = getCached(detailCache, id);
        if (cached != null) {
            return cached;
        }
        JsonNode response = execute(DETAIL_QUERY, Map.of("id", id));
        JsonNode media = response.path("data").path("Media");
        if (media.isMissingNode() || media.isNull()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy truyện trên AniList.");
        }
        rejectGraphQlErrors(response);
        AniListMediaResponse result = toMedia(media);
        putCached(detailCache, id, result);
        return result;
    }

    private JsonNode execute(String query, Map<String, Object> variables) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("query", query);
        body.put("variables", variables);
        try {
            JsonNode response = restClient.post()
                    .uri("/")
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
            if (response == null || !response.isObject()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY, "AniList trả về phản hồi rỗng hoặc không hợp lệ.");
            }
            return response;
        } catch (RestClientResponseException exception) {
            int status = exception.getStatusCode().value();
            log.warn("AniList returned HTTP {}", status);
            HttpStatus responseStatus = status == 429
                    ? HttpStatus.SERVICE_UNAVAILABLE
                    : HttpStatus.BAD_GATEWAY;
            throw new ResponseStatusException(
                    responseStatus,
                    status == 429
                            ? "AniList đang giới hạn yêu cầu. Vui lòng thử lại sau."
                            : "AniList tạm thời không xử lý được yêu cầu.");
        } catch (ResourceAccessException exception) {
            log.warn("AniList request timed out or failed: {}", exception.getClass().getSimpleName());
            throw new ResponseStatusException(
                    HttpStatus.GATEWAY_TIMEOUT, "Không thể kết nối AniList lúc này.");
        }
    }

    private static void rejectGraphQlErrors(JsonNode response) {
        JsonNode errors = response.path("errors");
        if (errors.isArray() && !errors.isEmpty()) {
            log.warn("AniList GraphQL returned {} error(s)", errors.size());
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY, "AniList không thể trả về dữ liệu truyện.");
        }
    }

    private static AniListMediaResponse toMedia(JsonNode media) {
        String englishTitle = text(media.path("title"), "english");
        String romajiTitle = text(media.path("title"), "romaji");
        String nativeTitle = text(media.path("title"), "native");
        String title = firstNonBlank(englishTitle, romajiTitle, nativeTitle);
        if (title == null || !media.path("id").canConvertToLong()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY, "AniList trả về thông tin truyện không hợp lệ.");
        }

        String coverUrl = firstNonBlank(
                text(media.path("coverImage"), "extraLarge"),
                text(media.path("coverImage"), "large"));
        List<String> authors = authors(media.path("staff").path("edges"));
        List<String> genres = new ArrayList<>();
        JsonNode genreItems = media.path("genres");
        if (genreItems.isArray()) {
            genreItems.forEach(genre -> {
                if (genre.isTextual() && !genre.asText().isBlank()) {
                    genres.add(genre.asText());
                }
            });
        }

        JsonNode yearNode = media.path("startDate").path("year");
        Integer year = yearNode.canConvertToInt() ? yearNode.intValue() : null;
        JsonNode scoreNode = media.path("averageScore");
        Integer averageScore = scoreNode.canConvertToInt() ? scoreNode.intValue() : null;
        JsonNode popularityNode = media.path("popularity");
        Integer popularity = popularityNode.canConvertToInt() ? popularityNode.intValue() : null;
        JsonNode updatedNode = media.path("updatedAt");
        Long updatedAt = updatedNode.canConvertToLong() ? updatedNode.longValue() : null;
        List<String> synonyms = new ArrayList<>();
        JsonNode synonymNodes = media.path("synonyms");
        if (synonymNodes.isArray()) {
            synonymNodes.forEach(synonym -> {
                if (synonym.isString() && !synonym.asString().isBlank()) {
                    synonyms.add(synonym.asString());
                }
            });
        }
        return new AniListMediaResponse(
                media.path("id").longValue(),
                title,
                nativeTitle,
                coverUrl,
                plainText(text(media, "description")),
                List.copyOf(authors),
                List.copyOf(genres),
                text(media, "status"),
                year,
                text(media, "siteUrl"),
                averageScore,
                popularity,
                updatedAt,
                List.copyOf(synonyms));
    }

    private static List<String> authors(JsonNode edges) {
        if (!edges.isArray()) return List.of();
        Set<String> names = new LinkedHashSet<>();
        edges.forEach(edge -> {
            String role = text(edge, "role");
            String normalizedRole = role == null ? "" : role.toLowerCase(Locale.ROOT);
            if (normalizedRole.contains("story")
                    || normalizedRole.contains("art")
                    || normalizedRole.contains("original")) {
                String name = text(edge.path("node"), "name", "full");
                if (name != null && !name.isBlank()) names.add(name);
            }
        });
        return List.copyOf(names);
    }

    private static String normalizeOptional(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String normalizeEnum(String value, Set<String> allowed, String errorMessage) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(normalized)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, errorMessage);
        }
        return normalized;
    }

    private static <K, V> V getCached(Map<K, CacheEntry<V>> cache, K key) {
        CacheEntry<V> entry = cache.get(key);
        if (entry == null) {
            return null;
        }
        if (Instant.now().isAfter(entry.expiresAt())) {
            cache.remove(key, entry);
            return null;
        }
        return entry.value();
    }

    private static <K, V> void putCached(Map<K, CacheEntry<V>> cache, K key, V value) {
        if (cache.size() >= MAX_CACHE_ENTRIES) {
            cache.clear();
        }
        cache.put(key, new CacheEntry<>(value, Instant.now().plus(CACHE_TTL)));
    }

    private static String text(JsonNode node, String... path) {
        JsonNode value = node;
        for (String segment : path) value = value.path(segment);
        return value.isTextual() && !value.asText().isBlank() ? value.asText() : null;
    }

    private static String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) return value;
        }
        return null;
    }

    private static String plainText(String value) {
        if (value == null) return "";
        return value
                .replaceAll("(?i)<br\\s*/?>", "\n")
                .replaceAll("<[^>]*>", " ")
                .replace("&amp;", "&")
                .replace("&quot;", "\"")
                .replace("&#039;", "'")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replaceAll("[ \\t\\x0B\\f]+", " ")
                .replaceAll(" *\\n *", "\n")
                .trim();
    }

    private static RestClient createRestClient() {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(12));
        return RestClient.builder()
                .baseUrl("https://graphql.anilist.co")
                .requestFactory(requestFactory)
                .build();
    }

    private record CacheEntry<V>(V value, Instant expiresAt) {
    }
}
