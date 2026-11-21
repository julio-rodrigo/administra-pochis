package com.administrapochi.services;

import com.administrapochi.configurations.PersistentLoginRepository;
import com.administrapochi.exceptions.BootstrapUnavailableException;
import com.administrapochi.exceptions.InvalidAuthenticationRequestException;
import com.administrapochi.models.dtos.auth.BootstrapRequest;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.repositories.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AuthenticationServiceTest {
    private final UserRepository users = mock(UserRepository.class);
    private final PersistentLoginRepository tokens = mock(PersistentLoginRepository.class);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final PasswordEncoder encoder = new BCryptPasswordEncoder();
    private final AuthenticationService service = new AuthenticationService(users, encoder, tokens, jdbc);
    private User user;

    @BeforeEach
    void setUp() {
        user = User.builder().id(3).name("Test").username("test").role(UserRole.OWNER)
                .active(true).passwordHash(encoder.encode("old-password")).build();
    }

    @Test
    void bootstrapLocksBeforeCheckingAndCreatesAdmin() {
        when(users.count()).thenReturn(0L);
        when(users.saveAndFlush(any(User.class))).thenAnswer(invocation -> {
            User saved = invocation.getArgument(0);
            saved.setId(1);
            return saved;
        });
        var result = service.bootstrap(new BootstrapRequest("Admin", "admin", null, "new-password"));
        assertEquals(UserRole.ADMIN, result.role());
        var saved = org.mockito.ArgumentCaptor.forClass(User.class);
        InOrder order = inOrder(jdbc, users);
        order.verify(jdbc).execute("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE");
        order.verify(users).count();
        order.verify(users).saveAndFlush(saved.capture());
        assertTrue(saved.getValue().getActive());
        assertTrue(encoder.matches("new-password", saved.getValue().getPasswordHash()));
    }

    @Test
    void bootstrapRejectsExistingUsers() {
        when(users.count()).thenReturn(1L);
        assertThrows(BootstrapUnavailableException.class,
                () -> service.bootstrap(new BootstrapRequest("Admin", "admin", null, "new-password")));
        verify(users, never()).saveAndFlush(any());
    }

    @Test
    void passwordChangeVerifiesExistingPasswordAndRevokesTokens() {
        when(users.findByIdForUpdate(3)).thenReturn(Optional.of(user));
        assertThrows(InvalidAuthenticationRequestException.class,
                () -> service.changePassword(3, "wrong", "new-password"));
        verify(tokens, never()).removeUserTokens(any());
        service.changePassword(3, "old-password", "new-password");
        assertTrue(encoder.matches("new-password", user.getPasswordHash()));
        verify(tokens).removeUserTokens("test");
    }

    @Test
    void rejectsPasswordsOutsideUtf8ByteLimit() {
        when(users.findByIdForUpdate(3)).thenReturn(Optional.of(user));
        assertThrows(InvalidAuthenticationRequestException.class,
                () -> service.changePassword(3, "old-password", "é".repeat(37)));
        assertThrows(InvalidAuthenticationRequestException.class,
                () -> service.changePassword(3, "old-password", "short"));
        verify(tokens, never()).removeUserTokens(any());
    }
}
