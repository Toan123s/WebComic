package com.comichub.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Stream;

@Service
public class OAuthProviderService {

    private final String googleClientId;
    private final String googleClientSecret;
    private final String facebookClientId;
    private final String facebookClientSecret;

    public OAuthProviderService(
            @Value("${app.oauth.google.client-id:}") String googleClientId,
            @Value("${app.oauth.google.client-secret:}") String googleClientSecret,
            @Value("${app.oauth.facebook.client-id:}") String facebookClientId,
            @Value("${app.oauth.facebook.client-secret:}") String facebookClientSecret) {
        this.googleClientId = googleClientId;
        this.googleClientSecret = googleClientSecret;
        this.facebookClientId = facebookClientId;
        this.facebookClientSecret = facebookClientSecret;
    }

    public List<String> enabledProviders() {
        return Stream.of(
                        isConfigured(googleClientId, googleClientSecret) ? "google" : null,
                        isConfigured(facebookClientId, facebookClientSecret) ? "facebook" : null)
                .filter(provider -> provider != null)
                .toList();
    }

    private boolean isConfigured(String clientId, String clientSecret) {
        return !clientId.isBlank() && !clientSecret.isBlank();
    }
}
