package com.administrapochi.services;

import com.administrapochi.configurations.PersistentLoginRepository;
import com.administrapochi.exceptions.BootstrapUnavailableException;
import com.administrapochi.exceptions.InvalidAuthenticationRequestException;
import com.administrapochi.models.dtos.auth.AuthenticatedUserResponse;
import com.administrapochi.models.dtos.auth.BootstrapRequest;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.repositories.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;

@Service
@RequiredArgsConstructor
public class AuthenticationService {
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final PersistentLoginRepository tokens;
    private final JdbcTemplate jdbc;

    @Transactional
    public AuthenticatedUserResponse bootstrap(BootstrapRequest request) {
        jdbc.execute("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE");
        if (users.count() != 0) {
            throw new BootstrapUnavailableException();
        }
        PasswordPolicy.validate(request.password());
        User user = User.builder().name(request.name()).username(request.username()).phone(request.phone())
                .role(UserRole.ADMIN).active(true).passwordHash(passwordEncoder.encode(request.password())).build();
        return AuthenticatedUserResponse.from(users.saveAndFlush(user));
    }

    @Transactional(readOnly = true)
    public AuthenticatedUserResponse me(Integer id) {
        return AuthenticatedUserResponse.from(activeUser(id));
    }

    public AuthenticatedUserResponse verifyLogin(Integer id, String password) {
        User user = users.findByIdForUpdate(id)
                .filter(current -> Boolean.TRUE.equals(current.getActive()))
                .orElseThrow(() -> new BadCredentialsException("Invalid username or password"));
        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid username or password");
        }
        return AuthenticatedUserResponse.from(user);
    }

    @Transactional
    public void changePassword(Integer id, String currentPassword, String newPassword) {
        User user = users.findByIdForUpdate(id).filter(current -> Boolean.TRUE.equals(current.getActive()))
                .orElseThrow(() -> new InsufficientAuthenticationException("Authentication required"));
        if (currentPassword == null || currentPassword.getBytes(StandardCharsets.UTF_8).length > 72
                || !passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new InvalidAuthenticationRequestException("Current password is incorrect");
        }
        PasswordPolicy.validate(newPassword);
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        users.save(user);
        tokens.removeUserTokens(user.getUsername());
    }

    private User activeUser(Integer id) {
        return users.findById(id).filter(user -> Boolean.TRUE.equals(user.getActive()))
                .orElseThrow(() -> new InsufficientAuthenticationException("Authentication required"));
    }

}
