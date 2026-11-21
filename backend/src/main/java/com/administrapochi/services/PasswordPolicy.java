package com.administrapochi.services;

import com.administrapochi.exceptions.InvalidAuthenticationRequestException;

import java.nio.charset.StandardCharsets;

public final class PasswordPolicy {
    private PasswordPolicy() {
    }

    public static void validate(String password) {
        if (password == null || password.isBlank()
                || password.codePointCount(0, password.length()) < 8
                || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new InvalidAuthenticationRequestException(
                    "Password must contain at least 8 characters and at most 72 UTF-8 bytes");
        }
    }
}
