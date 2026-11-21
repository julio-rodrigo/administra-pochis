package com.administrapochi.configurations;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.web.authentication.rememberme.PersistentRememberMeToken;
import org.springframework.security.web.authentication.rememberme.PersistentTokenRepository;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.util.Date;
import java.util.List;

@Repository
@RequiredArgsConstructor
public class PersistentLoginRepository implements PersistentTokenRepository {

    private final JdbcTemplate jdbc;

    @Override
    public void createNewToken(PersistentRememberMeToken token) {
        jdbc.update("INSERT INTO persistent_logins (username, series, token, last_used) VALUES (?, ?, ?, ?)",
                token.getUsername(), token.getSeries(), token.getTokenValue(), new Timestamp(token.getDate().getTime()));
    }

    @Override
    public void updateToken(String series, String tokenValue, Date lastUsed) {
        int updated = jdbc.update("UPDATE persistent_logins SET token = ?, last_used = ? WHERE series = ?",
                tokenValue, new Timestamp(lastUsed.getTime()), series);
        if (updated != 1) {
            throw new IllegalStateException("Persistent login could not be updated");
        }
    }

    @Override
    public PersistentRememberMeToken getTokenForSeries(String series) {
        List<PersistentRememberMeToken> tokens = jdbc.query(
                "SELECT username, series, token, last_used FROM persistent_logins WHERE series = ?",
                (rs, row) -> new PersistentRememberMeToken(rs.getString("username"), rs.getString("series"),
                        rs.getString("token"), rs.getTimestamp("last_used")), series);
        return tokens.isEmpty() ? null : tokens.getFirst();
    }

    @Override
    public void removeUserTokens(String username) {
        jdbc.update("DELETE FROM persistent_logins WHERE username = ?", username);
    }

    public void removeToken(String series, String token) {
        jdbc.update("DELETE FROM persistent_logins WHERE series = ? AND token = ?", series, token);
    }
}
