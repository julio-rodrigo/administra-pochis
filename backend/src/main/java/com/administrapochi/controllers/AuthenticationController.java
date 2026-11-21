package com.administrapochi.controllers;

import com.administrapochi.configurations.AuthenticatedPrincipal;
import com.administrapochi.configurations.BrowserRememberMeServices;
import com.administrapochi.models.dtos.auth.AuthenticatedUserResponse;
import com.administrapochi.models.dtos.auth.BootstrapRequest;
import com.administrapochi.models.dtos.auth.ChangePasswordRequest;
import com.administrapochi.models.dtos.auth.LoginRequest;
import com.administrapochi.services.AuthenticationService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthenticationController {
    private final AuthenticationService service;
    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository contexts;
    private final SessionAuthenticationStrategy sessionStrategy;
    private final BrowserRememberMeServices rememberMe;
    private final AuthenticationEntryPoint entryPoint;

    @GetMapping("/csrf")
    public CsrfToken csrf(CsrfToken token) {
        return token;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthenticatedUserResponse> register(@Valid @RequestBody BootstrapRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.bootstrap(request));
    }

    @PostMapping("/login")
    @Transactional
    public ResponseEntity<AuthenticatedUserResponse> login(@Valid @RequestBody LoginRequest body,
            HttpServletRequest request, HttpServletResponse response) throws IOException, jakarta.servlet.ServletException {
        Authentication authentication;
        AuthenticatedUserResponse user;
        try {
            if (body.password().getBytes(StandardCharsets.UTF_8).length > 72) {
                throw new BadCredentialsException("Invalid username or password");
            }
            authentication = authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password()));
            AuthenticatedPrincipal principal = (AuthenticatedPrincipal) authentication.getPrincipal();
            user = service.verifyLogin(principal.getId(), body.password());
        } catch (AuthenticationException exception) {
            rememberMe.loginFail(request, response);
            entryPoint.commence(request, response, exception);
            return null;
        }
        sessionStrategy.onAuthentication(authentication, request, response);
        boolean hasRememberCookie = request.getCookies() != null
                && java.util.Arrays.stream(request.getCookies()).anyMatch(cookie -> "remember-me".equals(cookie.getName()));
        if (hasRememberCookie) {
            rememberMe.logout(request, response, authentication);
        }
        if (Boolean.TRUE.equals(body.rememberMe())) {
            HttpServletRequest rememberRequest = new HttpServletRequestWrapper(request) {
                @Override
                public String getParameter(String name) {
                    return "remember-me".equals(name) ? "true" : super.getParameter(name);
                }
            };
            rememberMe.loginSuccess(rememberRequest, response, authentication);
        }
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status != STATUS_COMMITTED) {
                        SecurityContextHolder.clearContext();
                        var session = request.getSession(false);
                        if (session != null) {
                            session.invalidate();
                        }
                    }
                }
            });
        }
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return ResponseEntity.ok(user);
    }

    @GetMapping("/me")
    public AuthenticatedUserResponse me(@AuthenticationPrincipal AuthenticatedPrincipal principal) {
        return service.me(principal.getId());
    }

    @PostMapping("/change-password")
    public ResponseEntity<Void> changePassword(@AuthenticationPrincipal AuthenticatedPrincipal principal,
            @Valid @RequestBody ChangePasswordRequest body,
            HttpServletRequest request, HttpServletResponse response, Authentication authentication) {
        service.changePassword(principal.getId(), body.currentPassword(), body.newPassword());
        rememberMe.logout(request, response, authentication);
        return ResponseEntity.noContent().build();
    }
}
