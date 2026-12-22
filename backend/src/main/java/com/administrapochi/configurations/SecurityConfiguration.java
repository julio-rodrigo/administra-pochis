package com.administrapochi.configurations;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.ServletContextInitializer;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.rememberme.RememberMeAuthenticationFilter;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.authentication.session.CompositeSessionAuthenticationStrategy;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfiguration {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    ServletContextInitializer sessionCookieConfiguration(
            @Value("${security.cookie.secure:true}") boolean secure,
            @Value("${server.servlet.session.timeout:30m}") Duration timeout) {
        return context -> {
            long minutes = timeout.toMinutes();
            if (minutes <= 0 || !timeout.equals(Duration.ofMinutes(minutes)) || minutes > Integer.MAX_VALUE) {
                throw new IllegalStateException("Session timeout must be a positive whole number of minutes");
            }
            context.setSessionTimeout((int) minutes);
            var cookie = context.getSessionCookieConfig();
            cookie.setHttpOnly(true);
            cookie.setSecure(secure);
            cookie.setAttribute("SameSite", "Lax");
        };
    }

    @Bean
    AuthenticationManager authenticationManager(UserDetailsService users, PasswordEncoder encoder) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(users);
        provider.setPasswordEncoder(encoder);
        return new ProviderManager(provider);
    }

    @Bean
    SecurityContextRepository securityContextRepository() {
        HttpSessionSecurityContextRepository repository = new HttpSessionSecurityContextRepository();
        repository.setDisableUrlRewriting(true);
        return repository;
    }

    @Bean
    CsrfTokenRepository csrfTokenRepository() {
        return new HttpSessionCsrfTokenRepository();
    }

    @Bean
    SessionAuthenticationStrategy sessionAuthenticationStrategy(CsrfTokenRepository csrf) {
        return new CompositeSessionAuthenticationStrategy(List.of(
                new ChangeSessionIdAuthenticationStrategy(), new CsrfAuthenticationStrategy(csrf)));
    }

    @Bean
    BrowserRememberMeServices rememberMeServices(
            @Value("${security.remember-me.key}") String key,
            @Value("${security.cookie.secure:true}") boolean secure,
            UserDetailsService users, PersistentLoginRepository tokens) {
        if (key.isBlank()) {
            throw new IllegalStateException("security.remember-me.key must be configured");
        }
        BrowserRememberMeServices services = new BrowserRememberMeServices(key, users, tokens, secure);
        services.setTokenValiditySeconds(7 * 24 * 60 * 60);
        return services;
    }

    @Bean
    AuthenticationEntryPoint authenticationEntryPoint() {
        return (request, response, exception) -> {
            response.setStatus(401);
            response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.getWriter().write("{\"status\":401,\"title\":\"Unauthorized\"}");
        };
    }

    @Bean
    FilterRegistrationBean<ActiveUserFilter> activeUserFilterRegistration(ActiveUserFilter filter) {
        FilterRegistrationBean<ActiveUserFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setEnabled(false);
        return registration;
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(
            @Value("${cors.allowed-origin:http://localhost:5173}") String allowedOrigin) {
        if (allowedOrigin.isBlank() || "*".equals(allowedOrigin.trim())
                || allowedOrigin.contains("*")) {
            throw new IllegalStateException("CORS allowed origin must be an explicit origin and cannot contain '*'");
        }

        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(List.of(allowedOrigin.trim()));
        configuration.setAllowCredentials(true);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Content-Type", "Accept", "X-CSRF-TOKEN"));

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, SecurityContextRepository contexts,
            CsrfTokenRepository csrf, BrowserRememberMeServices rememberMe, ActiveUserFilter activeUserFilter,
            AuthenticationEntryPoint entryPoint, SessionAuthenticationStrategy sessionStrategy,
            CorsConfigurationSource corsConfigurationSource,
            @Value("${security.cookie.secure:true}") boolean secure) throws Exception {
        http.securityContext(context -> context.securityContextRepository(contexts))
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .sessionManagement(session -> session.sessionAuthenticationStrategy(sessionStrategy))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/api/auth/csrf", "/api/auth/register", "/api/auth/login",
                                "/swagger-ui/**",
                                "/swagger-ui.html",
                                "/v3/api-docs/**",
                                "/api-docs",
                                "/api-docs/**").permitAll()
                        .requestMatchers("/api/auth/me", "/api/auth/change-password").authenticated()
                        .requestMatchers("/api/weekly-closings/{id}/owner-close").hasRole("OWNER")
                        .requestMatchers(HttpMethod.GET, "/api/drivers/deleted").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/administration-charges/preview").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET,
                                "/api/pochis", "/api/pochis/{id}",
                                "/api/drivers", "/api/drivers/{id}",
                                "/api/expenses", "/api/expenses/{id}",
                                "/api/pochi-assignments", "/api/pochi-assignments/{id}",
                                "/api/settlements", "/api/settlements/{id}",
                                "/api/driver-debts", "/api/driver-debts/{id}",
                                "/api/driver-debts/{id}/payments",
                                "/api/administration-charges", "/api/administration-charges/{id}",
                                "/api/pochi-daily-statuses", "/api/pochi-daily-statuses/{id}",
                                "/api/weekly-closings", "/api/weekly-closings/{id}",
                                "/api/reports/weekly", "/api/reports/weekly/{weekYear}/{weekNumber}",
                                "/api/reports/weekly/history", "/api/reports/weekly/pending-owner-close")
                        .hasAnyRole("ADMIN", "OWNER")
                        .requestMatchers(
                                "/api/users", "/api/users/**",
                                "/api/pochis", "/api/pochis/**",
                                "/api/drivers", "/api/drivers/**",
                                "/api/pochi-assignments", "/api/pochi-assignments/**",
                                "/api/settlement-rules", "/api/settlement-rules/**",
                                "/api/settlements", "/api/settlements/**",
                                "/api/driver-debts", "/api/driver-debts/**",
                                "/api/administration-fee-rules", "/api/administration-fee-rules/**",
                                "/api/administration-charges", "/api/administration-charges/**",
                                "/api/expense-types", "/api/expense-types/**",
                                "/api/expenses", "/api/expenses/**",
                                "/api/pochi-daily-statuses", "/api/pochi-daily-statuses/**",
                                "/api/weekly-closings", "/api/weekly-closings/**",
                                "/api/reports", "/api/reports/**").hasRole("ADMIN")
                        .anyRequest().denyAll())
                .csrf(config -> config.csrfTokenRepository(csrf))
                .rememberMe(config -> config.rememberMeServices(rememberMe).key(rememberMe.getKey()))
                .addFilterAfter(activeUserFilter, RememberMeAuthenticationFilter.class)
                .requestCache(cache -> cache.disable())
                .logout(logout -> logout.logoutUrl("/api/auth/logout")
                        .logoutSuccessHandler((request, response, authentication) -> response.setStatus(204))
                        .addLogoutHandler((request, response, authentication) -> {
                            jakarta.servlet.http.Cookie cookie = new jakarta.servlet.http.Cookie("JSESSIONID", "");
                            String path = request.getContextPath();
                            cookie.setPath(path == null || path.isEmpty() ? "/" : path);
                            cookie.setMaxAge(0);
                            cookie.setHttpOnly(true);
                            cookie.setSecure(secure);
                            cookie.setAttribute("SameSite", "Lax");
                            response.addCookie(cookie);
                        }))
                .exceptionHandling(errors -> errors.authenticationEntryPoint(entryPoint)
                        .accessDeniedHandler((request, response, exception) -> {
                            response.setStatus(403);
                            response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
                            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                            response.getWriter().write("{\"status\":403,\"title\":\"Forbidden\"}");
                        }));
        return http.build();
    }
}