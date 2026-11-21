package com.administrapochi.configurations;

import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.web.authentication.rememberme.PersistentRememberMeToken;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class BrowserRememberMeServicesTest {

    @Test
    void logoutRevokesOnlyTheCurrentBrowserToken() {
        PersistentLoginRepository tokens = mock(PersistentLoginRepository.class);
        UserDetailsService users = mock(UserDetailsService.class);
        BrowserRememberMeServices service = new BrowserRememberMeServices("test-key", users, tokens, true);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setParameter("remember-me", "true");
        MockHttpServletResponse response = new MockHttpServletResponse();
        var auth = UsernamePasswordAuthenticationToken.authenticated("alice", null, java.util.List.of());
        service.loginSuccess(request, response, auth);
        Cookie cookie = response.getCookie("remember-me");
        assertNotNull(cookie);
        org.junit.jupiter.api.Assertions.assertTrue(cookie.isHttpOnly());
        org.junit.jupiter.api.Assertions.assertTrue(cookie.getSecure());
        org.junit.jupiter.api.Assertions.assertEquals("Lax", cookie.getAttribute("SameSite"));

        var capture = org.mockito.ArgumentCaptor.forClass(PersistentRememberMeToken.class);
        verify(tokens).createNewToken(capture.capture());
        PersistentRememberMeToken token = capture.getValue();
        request.setCookies(cookie);
        service.logout(request, new MockHttpServletResponse(), auth);
        verify(tokens).removeToken(token.getSeries(), token.getTokenValue());
    }

    @Test
    void inactiveUserCannotUseRememberMe() {
        PersistentLoginRepository tokens = mock(PersistentLoginRepository.class);
        UserDetailsService users = mock(UserDetailsService.class);
        BrowserRememberMeServices service = new BrowserRememberMeServices("test-key", users, tokens, true);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setParameter("remember-me", "true");
        MockHttpServletResponse response = new MockHttpServletResponse();
        service.loginSuccess(request, response,
                UsernamePasswordAuthenticationToken.authenticated("alice", null, java.util.List.of()));
        var capture = org.mockito.ArgumentCaptor.forClass(PersistentRememberMeToken.class);
        verify(tokens).createNewToken(capture.capture());
        when(tokens.getTokenForSeries(any())).thenReturn(capture.getValue());
        when(users.loadUserByUsername("alice")).thenReturn(new AuthenticatedPrincipal(User.builder()
                .id(1).username("alice").role(UserRole.OWNER).active(false).build()));
        MockHttpServletRequest remembered = new MockHttpServletRequest();
        remembered.setCookies(response.getCookie("remember-me"));

        assertNull(service.autoLogin(remembered, new MockHttpServletResponse()));
        verify(tokens).removeUserTokens("alice");
    }

    @Test
    void expiredRememberMeIsRejected() {
        PersistentLoginRepository tokens = mock(PersistentLoginRepository.class);
        UserDetailsService users = mock(UserDetailsService.class);
        BrowserRememberMeServices service = new BrowserRememberMeServices("test-key", users, tokens, false);
        service.setTokenValiditySeconds(7 * 24 * 60 * 60);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setParameter("remember-me", "true");
        MockHttpServletResponse response = new MockHttpServletResponse();
        service.loginSuccess(request, response,
                UsernamePasswordAuthenticationToken.authenticated("alice", null, java.util.List.of()));
        var capture = org.mockito.ArgumentCaptor.forClass(PersistentRememberMeToken.class);
        verify(tokens).createNewToken(capture.capture());
        var original = capture.getValue();
        when(tokens.getTokenForSeries(any())).thenReturn(new PersistentRememberMeToken(
                "alice", original.getSeries(), original.getTokenValue(),
                new java.util.Date(System.currentTimeMillis() - 8L * 24 * 60 * 60 * 1000)));
        MockHttpServletRequest remembered = new MockHttpServletRequest();
        remembered.setCookies(response.getCookie("remember-me"));
        assertNull(service.autoLogin(remembered, new MockHttpServletResponse()));
        org.mockito.Mockito.verifyNoInteractions(users);
    }
}
