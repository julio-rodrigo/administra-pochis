package com.administrapochi.controllers;

import com.administrapochi.configurations.ActiveUserFilter;
import com.administrapochi.configurations.AuthenticatedUserProvider;
import com.administrapochi.configurations.DatabaseUserDetailsService;
import com.administrapochi.configurations.PersistentLoginRepository;
import com.administrapochi.configurations.SecurityConfiguration;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.models.mappers.UserMapper;
import com.administrapochi.repositories.UserRepository;
import com.administrapochi.services.AuthenticationService;
import com.administrapochi.services.UserServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {UserController.class, AuthenticationController.class},
        properties = {"security.remember-me.key=test-key", "security.cookie.secure=false"})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Import({SecurityConfiguration.class, ActiveUserFilter.class, DatabaseUserDetailsService.class,
        AuthenticatedUserProvider.class, AuthenticationService.class, UserServiceImpl.class})
class UserAdministrationSecurityTest {
    @Autowired MockMvc mvc;
    @Autowired PasswordEncoder encoder;
    @MockitoBean UserRepository users;
    @MockitoBean PersistentLoginRepository tokens;
    @MockitoBean JdbcTemplate jdbc;
    @MockitoBean UserMapper mapper;
    private User admin;
    private User owner;

    @BeforeEach
    void setUp() {
        admin = User.builder().id(1).name("Admin").username("admin").role(UserRole.ADMIN)
                .active(true).passwordHash(encoder.encode("admin-password")).build();
        owner = User.builder().id(2).name("Owner").username("owner").role(UserRole.OWNER)
                .active(true).passwordHash(encoder.encode("owner-password")).build();
        when(users.findByUsername("admin")).thenReturn(Optional.of(admin));
        when(users.findByUsername("owner")).thenReturn(Optional.of(owner));
        when(users.findById(1)).thenReturn(Optional.of(admin));
        when(users.findById(2)).thenReturn(Optional.of(owner));
        when(users.findByIdForUpdate(1)).thenReturn(Optional.of(admin));
        when(users.findByIdForUpdate(2)).thenReturn(Optional.of(owner));
    }

    @Test
    void resetRequiresAdminAndCsrfAndNeverReturnsPassword() throws Exception {
        String body = "{\"newPassword\":\"new-password\"}";
        mvc.perform(put("/api/users/2/password").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        MockHttpSession ownerSession = login("owner", "owner-password");
        mvc.perform(put("/api/users/2/password").session(ownerSession).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        MockHttpSession adminSession = login("admin", "admin-password");
        mvc.perform(put("/api/users/2/password").session(adminSession)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/users/1/password").session(adminSession).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/users/2/password").session(adminSession).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNoContent()).andExpect(content().string(""));
        assertThat(encoder.matches("new-password", owner.getPasswordHash())).isTrue();
        verify(tokens).removeUserTokens("owner");
    }

    @Test
    void deactivationRevokesTokensAndBlocksPreviousSession() throws Exception {
        MockHttpSession ownerSession = login("owner", "owner-password");
        MockHttpSession adminSession = login("admin", "admin-password");
        mvc.perform(delete("/api/users/2").session(ownerSession).with(csrf()))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/users/2").session(adminSession).with(csrf()))
                .andExpect(status().isNoContent());
        verify(tokens).removeUserTokens("owner");
        assertThat(owner.getActive()).isFalse();
        mvc.perform(get("/api/auth/me").session(ownerSession)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"owner\",\"password\":\"owner-password\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void invalidResetDoesNotModifyTarget() throws Exception {
        MockHttpSession adminSession = login("admin", "admin-password");
        mvc.perform(put("/api/users/2/password").session(adminSession).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"newPassword\":\"short\"}"))
                .andExpect(status().isBadRequest());
        verify(users, never()).save(any(User.class));
        verify(tokens, never()).removeUserTokens("owner");
    }

    @Test
    void credentialsChangedDuringLoginAreRejected() throws Exception {
        User changed = User.builder().id(2).username("owner").role(UserRole.OWNER)
                .active(true).passwordHash(encoder.encode("different-password")).build();
        when(users.findByIdForUpdate(2)).thenReturn(Optional.of(changed));
        mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"owner\",\"password\":\"owner-password\",\"rememberMe\":true}"))
                .andExpect(status().isUnauthorized());
        verify(tokens, never()).createNewToken(any());
    }

    private MockHttpSession login(String username, String password) throws Exception {
        var result = mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()).andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }
}
