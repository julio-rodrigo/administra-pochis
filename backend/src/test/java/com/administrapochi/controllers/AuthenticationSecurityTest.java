package com.administrapochi.controllers;

import com.administrapochi.configurations.ActiveUserFilter;
import com.administrapochi.configurations.DatabaseUserDetailsService;
import com.administrapochi.configurations.PersistentLoginRepository;
import com.administrapochi.configurations.SecurityConfiguration;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.repositories.UserRepository;
import com.administrapochi.services.AuthenticationService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.authentication.rememberme.PersistentRememberMeToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Optional;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AuthenticationController.class,
        properties = {"security.remember-me.key=test-key", "security.cookie.secure=false"})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Import({SecurityConfiguration.class, ActiveUserFilter.class, DatabaseUserDetailsService.class,
        AuthenticationService.class})
class AuthenticationSecurityTest {
    @Autowired MockMvc mvc;
    @Autowired PasswordEncoder encoder;
    @MockitoBean UserRepository users;
    @MockitoBean PersistentLoginRepository tokens;
    @MockitoBean JdbcTemplate jdbc;

    private User user;

    @BeforeEach
    void setUp() {
        user = User.builder().id(7).name("Owner").username("owner").role(UserRole.OWNER)
                .passwordHash(encoder.encode("correct-password")).active(true).build();
        when(users.findByUsername("owner")).thenReturn(Optional.of(user));
        when(users.findById(7)).thenReturn(Optional.of(user));
        when(users.findByIdForUpdate(7)).thenReturn(Optional.of(user));
    }

    @Test
    void csrfAndAnonymousAccessAreProtected() throws Exception {
        mvc.perform(get("/api/auth/csrf")).andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.headerName").isNotEmpty());
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"owner\",\"password\":\"correct-password\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/pochis")).andExpect(status().isUnauthorized());
    }

    @Test
    void csrfEndpointProvidesUsableTokenForLogin() throws Exception {
        MvcResult csrfResult = mvc.perform(get("/api/auth/csrf")).andExpect(status().isOk()).andReturn();
        String response = csrfResult.getResponse().getContentAsString();
        String csrfToken = com.jayway.jsonpath.JsonPath.read(response, "$.token");
        String header = com.jayway.jsonpath.JsonPath.read(response, "$.headerName");
        MockHttpSession session = (MockHttpSession) csrfResult.getRequest().getSession(false);
        mvc.perform(post("/api/auth/login").session(session).header(header, csrfToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"owner\",\"password\":\"correct-password\"}"))
                .andExpect(status().isOk());
        verify(tokens, never()).createNewToken(any());
    }

    @Test
    void registrationOnlyCreatesFirstAdmin() throws Exception {
        when(users.count()).thenReturn(0L, 1L);
        when(users.saveAndFlush(any(User.class))).thenAnswer(invocation -> {
            User saved = invocation.getArgument(0);
            saved.setId(1);
            return saved;
        });
        String request = "{\"name\":\"Admin\",\"username\":\"admin\",\"password\":\"new-password\"}";
        mvc.perform(post("/api/auth/register").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
        mvc.perform(post("/api/auth/register").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isForbidden());
    }

    @Test
    void sessionLoginMeLogoutAndDeactivation() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String oldId = session.getId();
        MvcResult result = mvc.perform(post("/api/auth/login").session(session).with(request -> {
                            request.setRequestedSessionId(oldId);
                            request.setRequestedSessionIdValid(true);
                            return request;
                        }).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"owner\",\"password\":\"correct-password\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(7))
                .andExpect(content().string(not(containsString("passwordHash"))))
                .andReturn();
        org.assertj.core.api.Assertions.assertThat(session.getId()).isNotEqualTo(oldId);
        MockHttpSession authenticated = (MockHttpSession) result.getRequest().getSession(false);
        mvc.perform(get("/api/auth/me").session(authenticated))
                .andExpect(status().isOk()).andExpect(jsonPath("$.username").value("owner"));
        mvc.perform(get("/api/expense-types").session(authenticated)).andExpect(status().isForbidden());
        mvc.perform(get("/api/auth/me").session(authenticated))
                .andExpect(status().isOk()).andExpect(jsonPath("$.username").value("owner"));
        mvc.perform(post("/api/auth/logout").session(authenticated).with(csrf()))
                .andExpect(status().isNoContent());
        org.assertj.core.api.Assertions.assertThat(authenticated.isInvalid()).isTrue();

        MvcResult second = mvc.perform(post("/api/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"owner\",\"password\":\"correct-password\"}"))
                .andExpect(status().isOk()).andReturn();
        MockHttpSession deactivated = (MockHttpSession) second.getRequest().getSession(false);
        user.setActive(false);
        mvc.perform(get("/api/expense-types").session(deactivated))
                .andExpect(status().isUnauthorized());
        org.assertj.core.api.Assertions.assertThat(deactivated.isInvalid()).isTrue();
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void invalidCredentialsAndInactiveUserAreRejected() throws Exception {
        MvcResult wrongPassword = mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"owner\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized()).andReturn();
        MvcResult unknownUser = mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"missing\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized()).andReturn();
        org.assertj.core.api.Assertions.assertThat(unknownUser.getResponse().getContentAsString())
                .isEqualTo(wrongPassword.getResponse().getContentAsString());
        user.setActive(false);
        mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"owner\",\"password\":\"correct-password\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void changePasswordRequiresAuthenticationAndValidCsrf() throws Exception {
        mvc.perform(post("/api/auth/change-password").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"correct-password\",\"newPassword\":\"new-password\"}"))
                .andExpect(status().isUnauthorized());
        MvcResult login = mvc.perform(post("/api/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"owner\",\"password\":\"correct-password\"}"))
                .andExpect(status().isOk()).andReturn();
        MockHttpSession session = (MockHttpSession) login.getRequest().getSession(false);
        mvc.perform(post("/api/auth/change-password").session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"correct-password\",\"newPassword\":\"new-password\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/auth/change-password").session(session).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"correct-password\",\"newPassword\":\"new-password\"}"))
                .andExpect(status().isNoContent());
        verify(tokens).removeUserTokens("owner");
        org.assertj.core.api.Assertions.assertThat(encoder.matches("new-password", user.getPasswordHash())).isTrue();
        mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk());
    }

    @Test
    void rememberMeAuthenticatesWithoutSessionAndLogoutRevokesCurrentToken() throws Exception {
        var saved = org.mockito.ArgumentCaptor.forClass(PersistentRememberMeToken.class);
        MvcResult login = mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"owner\",\"password\":\"correct-password\",\"rememberMe\":true}"))
                .andExpect(status().isOk()).andExpect(cookie().exists("remember-me"))
                .andExpect(cookie().httpOnly("remember-me", true))
                .andExpect(cookie().maxAge("remember-me", 7 * 24 * 60 * 60)).andReturn();
        verify(tokens).createNewToken(saved.capture());
        PersistentRememberMeToken token = saved.getValue();
        when(tokens.getTokenForSeries(token.getSeries())).thenReturn(token);
        Cookie rememberedCookie = login.getResponse().getCookie("remember-me");
        MockHttpSession anonymousSession = new MockHttpSession();
        String oldId = anonymousSession.getId();
        MvcResult remembered = mvc.perform(get("/api/auth/me").cookie(rememberedCookie)
                        .session(anonymousSession).with(request -> {
                            request.setRequestedSessionId(oldId);
                            request.setRequestedSessionIdValid(true);
                            return request;
                        }))
                .andExpect(status().isOk()).andReturn();
        org.assertj.core.api.Assertions.assertThat(anonymousSession.getId()).isNotEqualTo(oldId);
        Cookie rotated = remembered.getResponse().getCookie("remember-me");
        org.assertj.core.api.Assertions.assertThat(rotated).isNotNull();
        mvc.perform(post("/api/auth/logout").cookie(rotated).with(csrf()))
                .andExpect(status().isNoContent());
        verify(tokens).removeToken(any(), any());
    }
}
