package com.administrapochi.controllers;

import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.repositories.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:authentication_persistence;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;"
                + "INIT=RUNSCRIPT FROM 'classpath:h2-init.sql'",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.show-sql=false",
        "security.remember-me.key=test-key",
        "security.cookie.secure=false"
})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Transactional
class AuthenticationPersistenceIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;

    private User owner;

    @BeforeEach
    void setUp() {
        users.save(user("admin", UserRole.ADMIN, "admin-password"));
        owner = users.save(user("owner", UserRole.OWNER, "owner-password"));
    }

    @Test
    void logoutRevokesOnlyCurrentBrowserAndClearsSessionAndCookies() throws Exception {
        MvcResult first = login("owner", "owner-password", true);
        MvcResult second = login("owner", "owner-password", true);
        Cookie firstCookie = first.getResponse().getCookie("remember-me");
        Cookie secondCookie = second.getResponse().getCookie("remember-me");
        MockHttpSession session = (MockHttpSession) first.getRequest().getSession(false);
        assertThat(tokenCount("owner")).isEqualTo(2);

        mvc.perform(post("/api/auth/logout").session(session).cookie(firstCookie).with(csrf()))
                .andExpect(status().isNoContent())
                .andExpect(cookie().maxAge("remember-me", 0))
                .andExpect(cookie().maxAge("JSESSIONID", 0));
        assertThat(session.isInvalid()).isTrue();
        assertThat(tokenCount("owner")).isEqualTo(1);
        mvc.perform(get("/api/auth/me").cookie(firstCookie)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/me").cookie(secondCookie))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(owner.getId()));
        assertThat(tokenCount("owner")).isEqualTo(1);
    }

    @Test
    void passwordChangeRevokesAllPersistentLoginsButKeepsCurrentSession() throws Exception {
        MvcResult first = login("owner", "owner-password", true);
        MvcResult second = login("owner", "owner-password", true);
        MockHttpSession session = (MockHttpSession) first.getRequest().getSession(false);
        assertThat(tokenCount("owner")).isEqualTo(2);

        mvc.perform(post("/api/auth/change-password").session(session).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"wrong\",\"newPassword\":\"new-password\"}"))
                .andExpect(status().isBadRequest());
        assertThat(tokenCount("owner")).isEqualTo(2);
        mvc.perform(post("/api/auth/change-password").session(session)
                        .cookie(first.getResponse().getCookie("remember-me")).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"owner-password\",\"newPassword\":\"new-password\"}"))
                .andExpect(status().isNoContent()).andExpect(cookie().maxAge("remember-me", 0));
        assertThat(tokenCount("owner")).isZero();
        mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk());
        mvc.perform(get("/api/auth/me").cookie(second.getResponse().getCookie("remember-me")))
                .andExpect(status().isUnauthorized());
        loginExpectUnauthorized("owner", "owner-password");
        login("owner", "new-password", false);
    }

    @Test
    void adminResetAndDeactivationRevokeEveryPersistentLogin() throws Exception {
        MockHttpSession adminSession = (MockHttpSession) login("admin", "admin-password", false)
                .getRequest().getSession(false);
        MvcResult first = login("owner", "owner-password", true);
        MvcResult second = login("owner", "owner-password", true);
        mvc.perform(put("/api/users/{id}/password", owner.getId()).session(adminSession).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"newPassword\":\"new-password\"}"))
                .andExpect(status().isNoContent());
        assertThat(tokenCount("owner")).isZero();
        mvc.perform(get("/api/auth/me").cookie(first.getResponse().getCookie("remember-me")))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/me").cookie(second.getResponse().getCookie("remember-me")))
                .andExpect(status().isUnauthorized());
        loginExpectUnauthorized("owner", "owner-password");

        MvcResult active = login("owner", "new-password", true);
        MvcResult another = login("owner", "new-password", true);
        assertThat(tokenCount("owner")).isEqualTo(2);
        mvc.perform(delete("/api/users/{id}", owner.getId()).session(adminSession).with(csrf()))
                .andExpect(status().isNoContent());
        assertThat(tokenCount("owner")).isZero();
        mvc.perform(get("/api/auth/me").session((MockHttpSession) active.getRequest().getSession(false)))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/me").cookie(another.getResponse().getCookie("remember-me")))
                .andExpect(status().isUnauthorized());
        loginExpectUnauthorized("owner", "new-password");
        assertThat(users.findById(owner.getId())).get().extracting(User::getActive).isEqualTo(false);
    }

    private User user(String username, UserRole role, String password) {
        return User.builder().name(username).username(username).role(role).active(true)
                .passwordHash(encoder.encode(password)).build();
    }

    private MvcResult login(String username, String password, boolean remember) throws Exception {
        return mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password
                                + "\",\"rememberMe\":" + remember + "}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.passwordHash").doesNotExist()).andReturn();
    }

    private void loginExpectUnauthorized(String username, String password) throws Exception {
        mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isUnauthorized());
    }

    private int tokenCount(String username) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM persistent_logins WHERE username = ?", Integer.class, username);
    }
}
