package com.administrapochi.models.dtos.auth;

import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;

public record AuthenticatedUserResponse(Integer id, String name, String username, UserRole role) {
    public static AuthenticatedUserResponse from(User user) {
        return new AuthenticatedUserResponse(user.getId(), user.getName(), user.getUsername(), user.getRole());
    }
}
