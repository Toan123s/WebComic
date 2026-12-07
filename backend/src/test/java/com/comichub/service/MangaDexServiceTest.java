package com.comichub.service;

import com.comichub.dto.mangadex.MangaDexChapterResponse;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.hamcrest.Matchers.containsString;

class MangaDexServiceTest {

    @Test
    void searchMangaReturnsCandidatesForManualMatching() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://api.mangadex.org");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("title=Example")))
                .andRespond(withSuccess("""
                        {
                          "data": [{
                            "id": "a94c7f7b-3b4e-4e31-8c83-4d4fae3c2b9a",
                            "attributes": {
                              "title": {"en": "Example Manga"},
                              "altTitles": [{"en": "Example"}],
                              "year": 2024,
                              "status": "ongoing"
                            },
                            "relationships": []
                          }]
                        }
                        """, MediaType.APPLICATION_JSON));

        MangaDexService service = new MangaDexService(builder.build());

        var matches = service.searchManga("Example", null);

        assertEquals(1, matches.size());
        assertEquals("a94c7f7b-3b4e-4e31-8c83-4d4fae3c2b9a", matches.get(0).id());
        assertEquals("Example Manga", matches.get(0).title());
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
