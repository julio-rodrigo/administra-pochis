package com.administrapochi.models.dtos.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record BootstrapRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Size(max = 50) String username,
        @Size(max = 20) String phone,
        @NotBlank String password) {
}
