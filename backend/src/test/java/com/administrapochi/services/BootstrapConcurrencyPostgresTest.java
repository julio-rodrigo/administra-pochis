package com.administrapochi.services;

import com.administrapochi.configurations.PersistentLoginRepository;
import com.administrapochi.exceptions.BootstrapUnavailableException;
import com.administrapochi.models.dtos.auth.BootstrapRequest;
import com.administrapochi.models.entities.User;
import com.administrapochi.repositories.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@EnabledIfEnvironmentVariable(named = "AUTH_TEST_POSTGRES_URL", matches = ".+")
class BootstrapConcurrencyPostgresTest {

    @Test
    void onlyOneConcurrentBootstrapCommits() throws Exception {
        String url = System.getenv("AUTH_TEST_POSTGRES_URL");
        String username = System.getenv("AUTH_TEST_POSTGRES_USER");
        String password = System.getenv("AUTH_TEST_POSTGRES_PASSWORD");
        String schema = "auth_test_" + UUID.randomUUID().toString().replace("-", "");
        var root = new DriverManagerDataSource(url, username, password);
        JdbcTemplate admin = new JdbcTemplate(root);
        admin.execute("CREATE SCHEMA " + schema);
        try {
            String scopedUrl = url + (url.contains("?") ? "&" : "?") + "currentSchema=" + schema;
            var dataSource = new DriverManagerDataSource(scopedUrl, username, password);
            JdbcTemplate jdbc = new JdbcTemplate(dataSource);
            jdbc.execute("CREATE TABLE users (id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,"
                    + " username VARCHAR(50) NOT NULL, password_hash VARCHAR(255) NOT NULL)");
            UserRepository users = mock(UserRepository.class);
            when(users.count()).thenAnswer(invocation -> jdbc.queryForObject("SELECT COUNT(*) FROM users", Long.class));
            when(users.saveAndFlush(any(User.class))).thenAnswer(invocation -> {
                User user = invocation.getArgument(0);
                Integer id = jdbc.queryForObject(
                        "INSERT INTO users (username, password_hash) VALUES (?, ?) RETURNING id",
                        Integer.class, user.getUsername(), user.getPasswordHash());
                user.setId(id);
                return user;
            });
            AuthenticationService service = new AuthenticationService(users, new BCryptPasswordEncoder(),
                    mock(PersistentLoginRepository.class), jdbc);
            TransactionTemplate tx = new TransactionTemplate(new DataSourceTransactionManager(dataSource));
            CountDownLatch start = new CountDownLatch(1);
            try (var executor = Executors.newFixedThreadPool(2)) {
                var first = executor.submit(() -> bootstrap(tx, service, start, "first"));
                var second = executor.submit(() -> bootstrap(tx, service, start, "second"));
                start.countDown();
                int successes = (first.get(20, TimeUnit.SECONDS) ? 1 : 0)
                        + (second.get(20, TimeUnit.SECONDS) ? 1 : 0);
                assertEquals(1, successes);
            }
            assertEquals(1L, jdbc.queryForObject("SELECT COUNT(*) FROM users", Long.class));
        } finally {
            admin.execute("DROP SCHEMA " + schema + " CASCADE");
        }
    }

    private boolean bootstrap(TransactionTemplate transaction, AuthenticationService service,
            CountDownLatch start, String username) throws Exception {
        assertTrue(start.await(10, TimeUnit.SECONDS));
        try {
            transaction.executeWithoutResult(status ->
                    service.bootstrap(new BootstrapRequest("Admin", username, null, "test-password")));
            return true;
        } catch (BootstrapUnavailableException exception) {
            return false;
        }
    }
}
