package com.comichub.service;

import com.comichub.dto.mangadex.MangaDexChapterResponse;
import com.comichub.dto.mangadex.MangaDexMangaResponse;
import com.comichub.dto.mangadex.MangaDexPageResponse;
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
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class MangaDexService {
    private static final Logger log = LoggerFactory.getLogger(MangaDexService.class);
    private final RestClient restClient;

    public MangaDexService() {
        this(createRestClient());
    }

    MangaDexService(RestClient restClient) {
        this.restClient = restClient;
    }

    public MangaDexMangaResponse findManga(String title, String nativeTitle) {
        if (title == null || title.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tên truyện MangaDex không hợp lệ.");
        }
        Set<String> candidates = new LinkedHashSet<>();
        candidates.add(title.trim());
        if (nativeTitle != null && !nativeTitle.isBlank()) candidates.add(nativeTitle.trim());
        Set<String> normalizedCandidates = candidates.stream()
                .map(MangaDexService::normalize)
                .collect(java.util.stream.Collectors.toCollection(LinkedHashSet::new));
        Set<String> seenIds = new LinkedHashSet<>();
        for (String candidate : candidates) {
            JsonNode response = get("/manga", Map.of(
                    "title", candidate,
                    "limit", 100,
                    "includes[]", "cover_art",
                    "contentRating[]", "safe"));
            JsonNode data = response.path("data");
            if (!data.isArray()) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                        "MangaDex trả về dữ liệu không hợp lệ.");
            }
            for (JsonNode item : data) {
                String mangaId = item.path("id").asText();
                if (!seenIds.add(mangaId)) continue;
                if (matchesAnyTitle(item, normalizedCandidates)) {
                    return toManga(item);
                }
            }
        }
        throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                "Không tìm thấy truyện trùng tên trên MangaDex.");
    }

    public List<MangaDexMangaResponse> searchManga(String title, String nativeTitle) {
        if (title == null || title.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tên truyện MangaDex không hợp lệ.");
        }
        Set<String> candidates = new LinkedHashSet<>();
        candidates.add(title.trim());
        if (nativeTitle != null && !nativeTitle.isBlank()) candidates.add(nativeTitle.trim());

        Map<String, MangaDexMangaResponse> matches = new LinkedHashMap<>();
        for (String candidate : candidates) {
            JsonNode response = get("/manga", Map.of(
                    "title", candidate,
                    "limit", 20,
                    "order[relevance]", "desc",
                    "includes[]", "cover_art",
                    "contentRating[]", "safe"));
            JsonNode data = response.path("data");
            if (!data.isArray()) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                        "MangaDex trả về dữ liệu không hợp lệ.");
            }
            data.forEach(item -> {
                String mangaId = item.path("id").asText();
                if (!mangaId.isBlank()) matches.putIfAbsent(mangaId, toManga(item));
            });
        }
        return matches.values().stream().limit(20).toList();
    }

    public MangaDexMangaResponse getManga(String mangaId) {
        validateMangaId(mangaId);
        JsonNode response = get("/manga/" + mangaId, Map.of("includes[]", "cover_art"));
        JsonNode manga = response.path("data");
        if (!manga.isObject() || manga.path("id").asText().isBlank()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "Không tìm thấy truyện MangaDex.");
        }
        return toManga(manga);
    }

    private static boolean matchesAnyTitle(JsonNode item, Set<String> candidates) {
        JsonNode attributes = item.path("attributes");
        Set<String> names = new LinkedHashSet<>(textMapValues(attributes.path("title")));
        JsonNode altTitles = attributes.path("altTitles");
        if (altTitles.isArray()) altTitles.forEach(alt -> names.addAll(textMapValues(alt)));
        return names.stream().map(MangaDexService::normalize).anyMatch(candidates::contains);
    }

    public List<MangaDexChapterResponse> listChapters(String mangaId, String language) {
        validateMangaId(mangaId);
        String normalizedLanguage = language == null ? "en" : language.trim().toLowerCase(Locale.ROOT);
        if (!"all".equals(normalizedLanguage) && !normalizedLanguage.matches("^[a-z]{2}(-[a-z]{2})?$")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ngôn ngữ chương không hợp lệ.");
        }
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("limit", 100);
        if (!"all".equals(normalizedLanguage)) {
            query.put("translatedLanguage[]", normalizedLanguage);
        }
        query.put("order[chapter]", "asc");
        query.put("includes[]", "scanlation_group");
        List<MangaDexChapterResponse> chapters = new ArrayList<>();
        int offset = 0;
        long total = Long.MAX_VALUE;
        while (offset < total) {
            query.put("offset", offset);
            JsonNode response = get("/manga/" + mangaId + "/feed", query);
            JsonNode data = response.path("data");
            if (!data.isArray()) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                        "MangaDex trả về danh sách chương không hợp lệ.");
            }
            int batchSize = data.size();
            data.forEach(item -> chapters.add(toChapter(item)));
            if (response.path("total").isIntegralNumber()) {
                total = response.path("total").longValue();
            } else if (batchSize < 100) {
                break;
            }
            if (batchSize == 0) break;
            offset += batchSize;
        }
        return List.copyOf(chapters);
    }

    public MangaDexPageResponse getPages(String chapterId) {
        if (chapterId == null || !chapterId.matches("^[0-9a-fA-F-]{36}$")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã chương MangaDex không hợp lệ.");
        }
        JsonNode chapterResponse = get("/chapter/" + chapterId, Map.of("includes[]", "scanlation_group"));
        JsonNode chapterData = chapterResponse.path("data");
        JsonNode attributes = chapterData.path("attributes");
        JsonNode server = get("/at-home/server/" + chapterId, Map.of());
        JsonNode chapter = server.path("chapter");
        if (!server.path("baseUrl").isTextual() || !chapter.isObject()) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "MangaDex không trả về trang chương hợp lệ.");
        }
        String baseUrl = server.path("baseUrl").asText();
        String hash = chapter.path("hash").asText();
        JsonNode dataNodes = chapter.path("data");
        List<String> pages = new ArrayList<>();
        if (dataNodes.isArray()) {
            dataNodes.forEach(page -> pages.add(baseUrl + "/data/" + hash + "/" + page.asText()));
        }
        if (pages.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "Chương này chưa có trang ảnh khả dụng.");
        }
        String chapterNumber = text(attributes, "chapter");
        String chapterTitle = text(attributes, "title");
        List<String> groups = relationshipNames(chapterData.path("relationships"));
        return new MangaDexPageResponse(
                chapterId,
                chapterNumber,
                chapterTitle,
                List.copyOf(pages),
                List.copyOf(groups),
                "https://mangadex.org/chapter/" + chapterId);
    }

    private JsonNode get(String path, Map<String, ?> query) {
        try {
            JsonNode response = restClient.get()
                    .uri(uriBuilder -> {
                        uriBuilder.path(path);
                        query.forEach((key, value) -> uriBuilder.queryParam(key, value));
                        return uriBuilder.build();
                    })
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(JsonNode.class);
            if (response == null || !response.isObject()) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                        "MangaDex trả về phản hồi rỗng hoặc không hợp lệ.");
            }
            return response;
        } catch (RestClientResponseException exception) {
            log.warn("MangaDex returned HTTP {}", exception.getStatusCode().value());
            if (exception.getStatusCode().value() == 404) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Không tìm thấy dữ liệu hoặc trang chương MangaDex.");
            }
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "MangaDex tạm thời không xử lý được yêu cầu.");
        } catch (ResourceAccessException exception) {
            throw new ResponseStatusException(HttpStatus.GATEWAY_TIMEOUT,
                    "Không thể kết nối MangaDex lúc này.");
        }
    }

    private static MangaDexMangaResponse toManga(JsonNode item) {
        JsonNode attributes = item.path("attributes");
        Set<String> names = new LinkedHashSet<>(textMapValues(attributes.path("title")));
        JsonNode altTitles = attributes.path("altTitles");
        if (altTitles.isArray()) altTitles.forEach(alt -> names.addAll(textMapValues(alt)));
        List<String> altList = names.stream().filter(name -> !name.isBlank()).limit(20).toList();
        String primary = altList.isEmpty() ? "Không rõ tên" : altList.get(0);
        String nativeTitle = textMapValues(attributes.path("title")).stream()
                .filter(name -> name.matches(".*[\\p{IsHan}\\p{IsHiragana}\\p{IsKatakana}\\p{IsHangul}].*"))
                .findFirst().orElse(primary);
        String coverUrl = coverUrl(item);
        JsonNode yearNode = attributes.path("year");
        int year = yearNode.isIntegralNumber() ? yearNode.intValue() : 0;
        return new MangaDexMangaResponse(
                item.path("id").asText(),
                primary,
                nativeTitle,
                coverUrl,
                text(attributes, "status"),
                year,
                altList,
                List.of());
    }

    private static String coverUrl(JsonNode item) {
        JsonNode relationships = item.path("relationships");
        if (!relationships.isArray()) return "";
        for (JsonNode relationship : relationships) {
            if ("cover_art".equals(relationship.path("type").asText())) {
                String fileName = text(relationship.path("attributes"), "fileName");
                if (fileName != null) {
                    return "https://uploads.mangadex.org/covers/" + item.path("id").asText() + "/" + fileName + ".256.jpg";
                }
            }
        }
        return "";
    }

    private static MangaDexChapterResponse toChapter(JsonNode item) {
        JsonNode attributes = item.path("attributes");
        String externalUrl = text(attributes, "externalUrl");
        int pages = attributes.path("pages").isIntegralNumber() ? attributes.path("pages").intValue() : 0;
        return new MangaDexChapterResponse(
                item.path("id").asText(),
                text(attributes, "chapter"),
                text(attributes, "title"),
                text(attributes, "translatedLanguage"),
                text(attributes, "publishAt"),
                pages,
                externalUrl,
                relationshipNames(item.path("relationships")));
    }

    private static List<String> relationshipNames(JsonNode relationships) {
        if (!relationships.isArray()) return List.of();
        Set<String> names = new LinkedHashSet<>();
        relationships.forEach(relationship -> {
            if ("scanlation_group".equals(relationship.path("type").asText())) {
                String name = text(relationship.path("attributes"), "name");
                if (name != null) names.add(name);
            }
        });
        return List.copyOf(names);
    }

    private static Set<String> textMapValues(JsonNode node) {
        Set<String> values = new LinkedHashSet<>();
        if (node == null || !node.isObject()) return values;
        node.properties().forEach(property -> {
            if (property.getValue().isTextual()) values.add(property.getValue().asText());
        });
        return values;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        return value.isTextual() && !value.asText().isBlank() ? value.asText() : null;
    }

    private static String normalize(String value) {
        return value.toLowerCase(Locale.ROOT)
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim();
    }

    private static void validateMangaId(String mangaId) {
        if (mangaId == null || !mangaId.matches("^[0-9a-fA-F-]{36}$")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã truyện MangaDex không hợp lệ.");
        }
    }

    private static RestClient createRestClient() {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(12));
        return RestClient.builder()
                .baseUrl("https://api.mangadex.org")
                .defaultHeader("User-Agent", "ComicHub-Demo/1.0")
                .requestFactory(requestFactory)
                .build();
    }
}
