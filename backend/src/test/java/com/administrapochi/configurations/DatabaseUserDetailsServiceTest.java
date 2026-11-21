package com.administrapochi.configurations;

import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.repositories.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.userdetails.UsernameNotFoundException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class DatabaseUserDetailsServiceTest {

    private final UserRepository users = mock(UserRepository.class);
    private final DatabaseUserDetailsService service = new DatabaseUserDetailsService(users);

    @Test
    void loadsIdentityRoleAndActiveState() {
        when(users.findByUsername("owner")).thenReturn(Optional.of(User.builder()
                .id(42).username("owner").role(UserRole.OWNER)
                .passwordHash("hash").active(true).build()));

        AuthenticatedPrincipal principal = (AuthenticatedPrincipal) service.loadUserByUsername("owner");

        assertEquals(42, principal.getId());
        assertEquals("owner", principal.getUsername());
        assertEquals(UserRole.OWNER, principal.getRole());
        assertTrue(principal.isEnabled());
        assertEquals("ROLE_OWNER", principal.getAuthorities().iterator().next().getAuthority());
    }

    @Test
    void retainsInactiveState() {
        when(users.findByUsername("inactive")).thenReturn(Optional.of(User.builder()
                .id(2).username("inactive").role(UserRole.ADMIN).active(false).build()));

        assertFalse(service.loadUserByUsername("inactive").isEnabled());
    }

    @Test
    void missingUserHasGenericError() {
        when(users.findByUsername("missing")).thenReturn(Optional.empty());

        UsernameNotFoundException exception = assertThrows(UsernameNotFoundException.class,
                () -> service.loadUserByUsername("missing"));
        assertEquals("Invalid username or password", exception.getMessage());
    }
}
