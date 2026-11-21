package com.administrapochi.configurations;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.CredentialsContainer;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.authentication.rememberme.CookieTheftException;
import org.springframework.security.web.authentication.rememberme.InvalidCookieException;
import org.springframework.security.web.authentication.rememberme.PersistentRememberMeToken;
import org.springframework.security.web.authentication.rememberme.PersistentTokenBasedRememberMeServices;
import org.springframework.security.web.authentication.rememberme.RememberMeAuthenticationException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Date;

public class BrowserRememberMeServices extends PersistentTokenBasedRememberMeServices {

    private final PersistentLoginRepository tokens;
    private final boolean secure;

    public BrowserRememberMeServices(String key, UserDetailsService users, PersistentLoginRepository tokens,
            boolean secure) {
        super(key, users, tokens);
        this.tokens = tokens;
        this.secure = secure;
        setUseSecureCookie(secure);
        setCookieCustomizer(cookie -> {
            cookie.setHttpOnly(true);
            cookie.setAttribute("SameSite", "Lax");
        });
    }

    @Override
    protected void onLoginSuccess(HttpServletRequest request, HttpServletResponse response,
            Authentication authentication) {
        PersistentRememberMeToken token = new PersistentRememberMeToken(authentication.getName(),
                generateSeriesData(), generateTokenData(), new Date());
        tokens.createNewToken(token);
        setCookie(new String[]{token.getSeries(), token.getTokenValue()}, getTokenValiditySeconds(), request, response);
    }

    @Override
    protected UserDetails processAutoLoginCookie(String[] parts, HttpServletRequest request,
            HttpServletResponse response) {
        if (parts.length != 2) {
            throw new InvalidCookieException("Invalid remember-me cookie");
        }
        PersistentRememberMeToken token = tokens.getTokenForSeries(parts[0]);
        if (token == null) {
            throw new RememberMeAuthenticationException("Invalid remember-me login");
        }
        if (!MessageDigest.isEqual(parts[1].getBytes(StandardCharsets.UTF_8),
                token.getTokenValue().getBytes(StandardCharsets.UTF_8))) {
            tokens.removeUserTokens(token.getUsername());
            throw new CookieTheftException("Invalid remember-me login");
        }
        if (token.getDate().getTime() + getTokenValiditySeconds() * 1000L < System.currentTimeMillis()) {
            throw new RememberMeAuthenticationException("Remember-me login expired");
        }
        UserDetails user = getUserDetailsService().loadUserByUsername(token.getUsername());
        if (!user.isEnabled()) {
            tokens.removeUserTokens(token.getUsername());
            throw new RememberMeAuthenticationException("Invalid remember-me login");
        }
        String nextToken = generateTokenData();
        tokens.updateToken(token.getSeries(), nextToken, new Date());
        setCookie(new String[]{token.getSeries(), nextToken}, getTokenValiditySeconds(), request, response);
        if (user instanceof CredentialsContainer credentials) {
            credentials.eraseCredentials();
        }
        return user;
    }

    @Override
    protected String[] decodeCookie(String cookieValue) {
        try {
            return super.decodeCookie(cookieValue);
        } catch (InvalidCookieException exception) {
            throw new InvalidCookieException("Invalid remember-me cookie");
        }
    }

    @Override
    public void logout(HttpServletRequest request, HttpServletResponse response, Authentication authentication) {
        String cookie = extractRememberMeCookie(request);
        if (cookie != null) {
            try {
                String[] parts = decodeCookie(cookie);
                if (parts.length == 2) {
                    tokens.removeToken(parts[0], parts[1]);
                }
            } catch (InvalidCookieException ignored) {
                // An invalid cookie cannot identify a persistent login.
            }
        }
        cancelCookie(request, response);
    }

    @Override
    protected void cancelCookie(HttpServletRequest request, HttpServletResponse response) {
        jakarta.servlet.http.Cookie cookie = new jakarta.servlet.http.Cookie(getCookieName(), "");
        String contextPath = request.getContextPath();
        cookie.setPath(contextPath == null || contextPath.isEmpty() ? "/" : contextPath);
        cookie.setMaxAge(0);
        cookie.setHttpOnly(true);
        cookie.setSecure(secure);
        cookie.setAttribute("SameSite", "Lax");
        response.addCookie(cookie);
    }
}
