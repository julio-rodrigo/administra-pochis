package com.administrapochi.configurations;

import com.administrapochi.repositories.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
@RequiredArgsConstructor
public class ActiveUserFilter extends OncePerRequestFilter {

    private final UserRepository users;
    private final AuthenticationEntryPoint entryPoint;
    private final BrowserRememberMeServices rememberMe;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated()
                && authentication.getPrincipal() instanceof AuthenticatedPrincipal principal) {
            var user = users.findById(principal.getId());
            if (user.isEmpty() || !Boolean.TRUE.equals(user.get().getActive())) {
                rememberMe.logout(request, response, authentication);
                SecurityContextHolder.clearContext();
                var session = request.getSession(false);
                if (session != null) {
                    session.invalidate();
                }
                entryPoint.commence(request, response,
                        new org.springframework.security.authentication.InsufficientAuthenticationException(
                                "Authentication required"));
                return;
            }
            AuthenticatedPrincipal current = new AuthenticatedPrincipal(user.get());
            current.eraseCredentials();
            Authentication refreshed = UsernamePasswordAuthenticationToken.authenticated(
                    current, null, current.getAuthorities());
            SecurityContextHolder.getContext().setAuthentication(refreshed);
        }
        chain.doFilter(request, response);
    }
}
