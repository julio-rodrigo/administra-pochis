package com.administrapochi.controllers;

import com.administrapochi.configurations.PersistentLoginRepository;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.repositories.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {"security.remember-me.key=test-key", "security.cookie.secure=false"})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class UserAdministrationTransactionTest {
    @Autowired MockMvc mvc;
    @Autowired PasswordEncoder encoder;
    @MockitoBean UserRepository users;
    @MockitoBean PersistentLoginRepository tokens;

    @BeforeEach
    void setUp() {
        User admin = User.builder().id(1).username("admin").name("Admin").role(UserRole.ADMIN)
                .active(true).passwordHash(encoder.encode("admin-password")).build();
        User target = User.builder().id(2).username("owner").name("Owner").role(UserRole.OWNER)
                .active(true).passwordHash(encoder.encode("owner-password")).build();
        when(users.findByUsername("admin")).thenReturn(Optional.of(admin));
        when(users.findById(1)).thenReturn(Optional.of(admin));
        when(users.findByIdForUpdate(1)).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
            return Optional.of(admin);
        });
        when(users.findByIdForUpdate(2)).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
            return Optional.of(target);
        });
        when(users.save(any(User.class))).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
            return invocation.getArgument(0);
        });
        doAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
            return null;
        }).when(tokens).removeUserTokens(eq("owner"));
        doAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
            return null;
        }).when(tokens).createNewToken(any());
    }

    @Test
    void loginAndResetRunUnderActualSpringTransactions() throws Exception {
        var result = mvc.perform(post("/api/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"admin-password\",\"rememberMe\":true}"))
                .andExpect(status().isOk()).andReturn();
        var session = (MockHttpSession) result.getRequest().getSession(false);
        mvc.perform(put("/api/users/2/password").session(session).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newPassword\":\"new-password\"}"))
                .andExpect(status().isNoContent());
    }
}
