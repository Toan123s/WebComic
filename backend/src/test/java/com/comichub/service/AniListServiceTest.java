package com.comichub.service;

import com.comichub.dto.anilist.AniListMediaResponse;
import com.comichub.dto.anilist.AniListSearchResponse;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class AniListServiceTest {

    @Test
    void searchMapsAniListMangaMetadata() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://graphql.anilist.co");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("https://graphql.anilist.co/"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("""
                        {
                          "data": {
                            "Page": {
                              "pageInfo": {
                                "currentPage": 1,
                                "hasNextPage": true,
                                "total": 42
                              },
                              "media": [{
                                "id": 30013,
                                "title": {
                                  "english": "One Piece",
                                  "romaji": "ONE PIECE",
                                  "native": "ONE PIECE"
                                },
                                "coverImage": {
                                  "extraLarge": "https://example.test/cover.jpg",
                                  "large": "https://example.test/cover-small.jpg"
                                },
                                "description": "Pirate story<br><br>From VIZ.",
                                "status": "RELEASING",
                                "startDate": {"year": 1997},
                                "genres": ["Action", "Adventure"],
                                "siteUrl": "https://anilist.co/manga/30013",
                                "averageScore": 91,
                                "popularity": 450000,
                                "updatedAt": 1730000000,
                                "staff": {
                                  "edges": [
                                    {
                                      "role": "Story & Art",
                                      "node": {"name": {"full": "Eiichirou Oda"}}
                                    },
                                    {
                                      "role": "Assistant",
                                      "node": {"name": {"full": "Other Staff"}}
                                    }
                                  ]
                                }
                              }]
                            }
                          }
                        }
                        """, MediaType.APPLICATION_JSON));

        AniListService service = new AniListService(builder.build());
        AniListSearchResponse result = service.search("One Piece", 1, 24);
        AniListMediaResponse media = result.items().get(0);

        assertEquals(1, result.currentPage());
        assertTrue(result.hasNextPage());
        assertEquals(42, result.total());
        assertEquals(30013, media.id());
        assertEquals("One Piece", media.title());
        assertEquals("https://example.test/cover.jpg", media.coverUrl());
        assertEquals("Pirate story\n\nFrom VIZ.", media.description());
        assertEquals("Eiichirou Oda", media.authors().get(0));
        assertEquals(1, media.authors().size());
        assertEquals(1997, media.releaseYear());
        assertEquals(91, media.averageScore());
        assertEquals(450000, media.popularity());
        assertEquals(1730000000L, media.updatedAt());
        server.verify();
    }

    @Test
    void searchPassesGenreStatusAndSortToAniList() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://graphql.anilist.co");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("https://graphql.anilist.co/"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().string(containsString("\"genre\":\"Action\"")))
                .andExpect(content().string(containsString("\"status\":\"FINISHED\"")))
                .andExpect(content().string(containsString("\"sort\":[\"SCORE_DESC\"]")))
                .andRespond(withSuccess("""
                        {
                          "data": {
                            "Page": {
                              "pageInfo": {"currentPage": 1, "hasNextPage": false, "total": 0},
                              "media": []
                            }
                          }
                        }
                        """, MediaType.APPLICATION_JSON));

        AniListService service = new AniListService(builder.build());
        AniListSearchResponse result = service.search(null, "Action", "finished", "score_desc", 1, 10);

        assertEquals(0, result.items().size());
        server.verify();
    }

    @Test
    void searchRejectsInvalidStatusOrSort() {
        AniListService service = new AniListService(RestClient.builder().baseUrl("https://graphql.anilist.co").build());

        ResponseStatusException statusEx = assertThrows(
                ResponseStatusException.class,
                () -> service.search(null, null, "INVALID", null, 1, 10));
        assertEquals(HttpStatus.BAD_REQUEST, statusEx.getStatusCode());

        ResponseStatusException sortEx = assertThrows(
                ResponseStatusException.class,
                () -> service.search(null, null, null, "INVALID_SORT", 1, 10));
        assertEquals(HttpStatus.BAD_REQUEST, sortEx.getStatusCode());
    }
}
