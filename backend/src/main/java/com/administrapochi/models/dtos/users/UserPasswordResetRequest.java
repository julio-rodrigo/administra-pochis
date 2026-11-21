package com.administrapochi.models.dtos.users;

import jakarta.validation.constraints.NotBlank;

public record UserPasswordResetRequest(@NotBlank String newPassword) {
}
