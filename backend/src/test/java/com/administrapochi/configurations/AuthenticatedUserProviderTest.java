package com.administrapochi.configurations;

import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.repositories.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.authentication.RememberMeAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AuthenticatedUserProviderTest {
    private final UserRepository users = mock(UserRepository.class);
    private final AuthenticatedUserProvider provider = new AuthenticatedUserProvider(users);

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void resolvesActiveAuthenticatedUser() {
        User user = User.builder().id(4).username("admin").role(UserRole.ADMIN).active(true).build();
        when(users.findById(4)).thenReturn(Optional.of(user));
        var principal = new AuthenticatedPrincipal(user);
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities()));
        assertSame(user, provider.getCurrentUser());
        assertEquals(4, provider.getCurrentUserId());
        assertEquals("admin", provider.getCurrentUsername());
        user.setActive(false);
        assertThrows(InsufficientAuthenticationException.class, provider::getCurrentUserId);
        assertThrows(InsufficientAuthenticationException.class, provider::getCurrentUsername);
        assertThrows(InsufficientAuthenticationException.class, provider::getCurrentUser);
    }

    @Test
    void rejectsMissingOrAnonymousAuthentication() {
        assertThrows(InsufficientAuthenticationException.class, provider::getCurrentUserId);
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.unauthenticated("anonymous", null));
        assertThrows(InsufficientAuthenticationException.class, provider::getCurrentUserId);
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated("unknown", null, List.of()));
        assertThrows(InsufficientAuthenticationException.class, provider::getCurrentUser);
        verifyNoInteractions(users);
    }

    @Test
    void rejectsAnonymousAuthenticationEvenWithAUserPrincipal() {
        var principal = new AuthenticatedPrincipal(
                User.builder().id(4).username("admin").role(UserRole.ADMIN).active(true).build());
        SecurityContextHolder.getContext().setAuthentication(new AnonymousAuthenticationToken(
                "key", principal, List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS"))));
        assertThrows(InsufficientAuthenticationException.class, provider::getCurrentUser);
        verifyNoInteractions(users);
    }

    @Test
    void rejectsMissingUserAndMissingPrincipalId() {
        var principal = new AuthenticatedPrincipal(
                User.builder().id(4).username("admin").role(UserRole.ADMIN).active(true).build());
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities()));
        when(users.findById(4)).thenReturn(Optional.empty());
        assertThrows(InsufficientAuthenticationException.class, provider::getCurrentUser);

        var missingId = new AuthenticatedPrincipal(
                User.builder().username("admin").role(UserRole.ADMIN).active(true).build());
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated(missingId, null, missingId.getAuthorities()));
        assertThrows(InsufficientAuthenticationException.class, provider::getCurrentUserId);
    }

    @Test
    void returnsCurrentDatabaseIdentityForRememberMe() {
        User previous = User.builder().id(4).username("old").role(UserRole.OWNER).active(true).build();
        User current = User.builder().id(4).username("new").role(UserRole.ADMIN).active(true).build();
        var principal = new AuthenticatedPrincipal(previous);
        when(users.findById(4)).thenReturn(Optional.of(current));
        SecurityContextHolder.getContext().setAuthentication(new RememberMeAuthenticationToken(
                "key", principal, principal.getAuthorities()));

        assertSame(current, provider.getCurrentUser());
        assertEquals("new", provider.getCurrentUsername());
        assertEquals(4, provider.getCurrentUserId());
    }
}
