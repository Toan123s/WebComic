package com.comichub.service;

import com.comichub.dto.mangadex.MangaDexChapterResponse;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.hamcrest.Matchers.containsString;

class MangaDexServiceTest {

    @Test
    void mangaDetailsIncludeDescriptionCreatorsAndGenres() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://api.mangadex.org");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("author")))
                .andRespond(withSuccess("""
                        {
                          "data": {
                            "id": "a94c7f7b-3b4e-4e31-8c83-4d4fae3c2b9a",
                            "attributes": {
                              "title": {"en": "Readable Manga"},
                              "description": {"en": "An English synopsis", "ja": "別の説明"},
                              "tags": [
                                {"attributes": {"group": "genre", "name": {"en": "Action"}}},
                                {"attributes": {"group": "theme", "name": {"en": "Sports"}}}
                              ],
                              "status": "ongoing",
                              "updatedAt": "2026-12-08T12:31:02+00:00"
                            },
                            "relationships": [
                              {"id": "author-id", "type": "author", "attributes": {"name": "Author Name"}},
                              {"id": "artist-id", "type": "artist", "attributes": {"name": "Artist Name"}}
                            ]
                          }
                        }
                        """, MediaType.APPLICATION_JSON));
        MangaDexService service = new MangaDexService(builder.build());

        var manga = service.getManga("a94c7f7b-3b4e-4e31-8c83-4d4fae3c2b9a");

        assertEquals("An English synopsis", manga.description());
        assertEquals(List.of("Author Name"), manga.authors());
        assertEquals(List.of("Artist Name"), manga.artists());
        assertEquals(List.of("Action"), manga.genres());
        assertEquals("2026-12-08T12:31:02+00:00", manga.updatedAt());
        server.verify();
    }

    @Test
    void catalogRequestsOnlyMangaWithAvailableChapters() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://api.mangadex.org");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("hasAvailableChapters=true")))
                .andRespond(withSuccess("""
                        {
                          "total": 25,
                          "data": [{
                            "id": "a94c7f7b-3b4e-4e31-8c83-4d4fae3c2b9a",
                            "attributes": {
                              "title": {"en": "Readable Manga"},
                              "altTitles": [],
                              "links": {"al": "108722"},
                              "year": 2024,
                              "status": "ongoing"
                            },
                            "relationships": [{
                              "id": "cover",
                              "type": "cover_art",
                              "attributes": {"fileName": "cover.jpg"}
                            }]
                          }]
                        }
                        """, MediaType.APPLICATION_JSON));
        MangaDexService service = new MangaDexService(builder.build());

        var catalog = service.getCatalog(null, null, null, 0, 24);

        assertEquals(1, catalog.items().size());
        assertEquals("Readable Manga", catalog.items().get(0).title());
        assertEquals(108722L, catalog.items().get(0).aniListId());
        assertEquals(
                "https://uploads.mangadex.org/covers/a94c7f7b-3b4e-4e31-8c83-4d4fae3c2b9a/cover.jpg.256.jpg",
                catalog.items().get(0).coverUrl());
        assertEquals(0, catalog.currentPage());
        assertTrue(catalog.hasNextPage());
        assertEquals(25, catalog.total());
        server.verify();
    }

    @Test
    void latestChaptersUsesReadableAtAndSkipsUnavailableChapters() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://api.mangadex.org");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("readableAt")))
                .andRespond(withSuccess("""
                        {
                          "data": [
                            {
                              "id": "latest",
                              "attributes": {
                                "chapter": "819",
                                "title": "Final Chapter",
                                "readableAt": "2026-12-08T12:31:02+00:00",
                                "pages": 27,
                                "isUnavailable": false
                              },
                              "relationships": []
                            },
                            {
                              "id": "unavailable",
                              "attributes": {
                                "chapter": "818",
                                "title": null,
                                "pages": 14,
                                "isUnavailable": true
                              },
                              "relationships": []
                            }
                          ]
                        }
                        """, MediaType.APPLICATION_JSON));
        MangaDexService service = new MangaDexService(builder.build());

        var chapters = service.listLatestChapters(
                "a94c7f7b-3b4e-4e31-8c83-4d4fae3c2b9a", "all", 4);

        assertEquals(1, chapters.size());
        assertEquals("819", chapters.get(0).chapter());
        assertEquals("Final Chapter", chapters.get(0).title());
        server.verify();
    }

    @Test
    void searchMangaIncludesAniListSynonymResults() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://api.mangadex.org");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        String titleResults = IntStream.range(0, 20)
                .mapToObj(index -> """
                        {
                          "id": "filler-%d",
                          "attributes": {"title": {"en": "Filler %d"}},
                          "relationships": []
                        }
                        """.formatted(index, index).trim())
                .collect(Collectors.joining(","));
        server.expect(requestTo(containsString("title=Example")))
                .andRespond(withSuccess("""
                        {"data": [%s]}
                        """.formatted(titleResults), MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("Alias")))
                .andRespond(withSuccess("""
                        {
                          "data": [{
                            "id": "a94c7f7b-3b4e-4e31-8c83-4d4fae3c2b9a",
                            "attributes": {
                              "title": {"en": "Example Manga"},
                              "altTitles": [{"en": "Example"}],
                              "links": {"al": "123456"},
                              "year": 2024,
                              "status": "ongoing"
                            },
                            "relationships": []
                          }]
                        }
                        """, MediaType.APPLICATION_JSON));

        MangaDexService service = new MangaDexService(builder.build());

        var matches = service.searchManga("Example", null, List.of("Example Alias"));

        assertEquals(21, matches.size());
        var aliasMatch = matches.get(20);
        assertEquals("a94c7f7b-3b4e-4e31-8c83-4d4fae3c2b9a", aliasMatch.id());
        assertEquals("Example Manga", aliasMatch.title());
        assertEquals(123456L, aliasMatch.aniListId());
        server.verify();
    }

    @Test
    void listChaptersLoadsEveryPageFromMangaDex() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://api.mangadex.org");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        String firstPage = IntStream.range(0, 100)
                .mapToObj(index -> """
                        {
                          "id": "%s",
                          "attributes": {
                            "chapter": "%s",
                            "translatedLanguage": "en",
                            "pages": 12
                          },
                          "relationships": []
                        }
                        """.formatted(index, index).trim())
                .collect(Collectors.joining(","));
        server.expect(requestTo(containsString("offset=0")))
                .andRespond(withSuccess("""
                        {"total": 101, "data": [%s]}
                        """.formatted(firstPage), MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("offset=100")))
                .andRespond(withSuccess("""
                        {
                          "total": 101,
                          "data": [{
                            "id": "last",
                            "attributes": {
                              "chapter": "100",
                              "translatedLanguage": "en",
                              "pages": 8
                            },
                            "relationships": []
                          }]
                        }
                        """, MediaType.APPLICATION_JSON));

        MangaDexService service = new MangaDexService(builder.build());

        var chapters = service.listChapters("a94c7f7b-3b4e-4e31-8c83-4d4fae3c2b9a", "en");

        assertEquals(101, chapters.size());
        MangaDexChapterResponse lastChapter = chapters.get(100);
        assertEquals("100", lastChapter.chapter());
        assertEquals(8, lastChapter.pages());
        server.verify();
    }
}
