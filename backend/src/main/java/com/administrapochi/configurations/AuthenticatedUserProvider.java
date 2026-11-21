package com.administrapochi.configurations;

import com.administrapochi.models.entities.User;
import com.administrapochi.repositories.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class AuthenticatedUserProvider {
    private final UserRepository users;

    public User getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken
                || !(authentication.getPrincipal() instanceof AuthenticatedPrincipal principal)
                || principal.getId() == null) {
            throw authenticationRequired();
        }
        return users.findById(principal.getId())
                .filter(user -> Boolean.TRUE.equals(user.getActive()))
                .orElseThrow(AuthenticatedUserProvider::authenticationRequired);
    }

    public Integer getCurrentUserId() {
        return getCurrentUser().getId();
    }

    public String getCurrentUsername() {
        return getCurrentUser().getUsername();
    }

    private static InsufficientAuthenticationException authenticationRequired() {
        return new InsufficientAuthenticationException("Authentication required");
    }
}
