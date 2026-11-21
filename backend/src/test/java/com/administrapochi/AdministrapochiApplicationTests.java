package com.administrapochi;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest
class AdministrapochiApplicationTests {

	@Autowired
	private JdbcTemplate jdbc;

	@Test
	void contextLoads() {
	}

	@Test
	void persistentLoginTableIsAvailable() {
		jdbc.query("SELECT username, series, token, last_used FROM persistent_logins WHERE 1 = 0",
				rs -> {});
	}

}
