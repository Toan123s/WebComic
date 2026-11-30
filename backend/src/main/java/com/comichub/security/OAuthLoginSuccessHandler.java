package com.comichub.security;

import com.comichub.service.SocialAccountService;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@Component
public class OAuthLoginSuccessHandler implements AuthenticationSuccessHandler {

    private static final Logger logger =
            LoggerFactory.getLogger(OAuthLoginSuccessHandler.class);
    private final SocialAccountService socialAccountService;
    private final String frontendUrl;

    public OAuthLoginSuccessHandler(
            SocialAccountService socialAccountService,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl) {
        this.socialAccountService = socialAccountService;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
    }

    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication) throws IOException, ServletException {
        if (!(authentication instanceof OAuth2AuthenticationToken oauthToken)) {
            throw new ServletException("OAuth authentication response is invalid");
        }

        try {
            SocialAccountService.OAuthLoginResult result =
                    socialAccountService.authenticate(
                            oauthToken.getAuthorizedClientRegistrationId(),
                            oauthToken.getPrincipal());
            if (result.verificationRequired()) {
                response.sendRedirect(frontendUrl + "/oauth/callback?verificationRequired=1");
                return;
            }
            String code = URLEncoder.encode(
                    result.exchangeCode(), StandardCharsets.UTF_8);
            response.sendRedirect(frontendUrl + "/oauth/callback?code=" + code);
        } catch (ResponseStatusException exception) {
            logger.warn("Social login rejected with status {}", exception.getStatusCode());
            response.sendRedirect(frontendUrl + "/oauth/callback?error=account_not_ready");
        }
    }
}
