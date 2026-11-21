package com.administrapochi.services;

import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;

class TemporaryIdentityRegressionTest {
    @Test
    void productionSourcesDoNotReintroduceTemporaryUserId() throws Exception {
        Path sources = Path.of(System.getProperty("basedir", "."), "src", "main", "java");
        assertThat(sources).isDirectory();
        try (var files = Files.walk(sources)) {
            var matches = files.filter(path -> path.toString().endsWith(".java"))
                    .filter(path -> containsTemporaryIdentity(path))
                    .toList();
            assertThat(matches).as("Production files using TEMPORARY_USER_ID").isEmpty();
        }
    }

    private boolean containsTemporaryIdentity(Path path) {
        try {
            return Files.readString(path).contains("TEMPORARY_USER_ID");
        } catch (java.io.IOException exception) {
            throw new java.io.UncheckedIOException(exception);
        }
    }
}
