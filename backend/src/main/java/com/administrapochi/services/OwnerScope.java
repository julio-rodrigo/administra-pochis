package com.administrapochi.services;

import com.administrapochi.configurations.AuthenticatedUserProvider;
import com.administrapochi.models.entities.WeeklyClosing;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.repositories.WeeklyClosingPochiRepository;
import jakarta.persistence.criteria.Path;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;

final class OwnerScope {
    private OwnerScope() {
    }

    static Integer ownerId(AuthenticatedUserProvider provider) {
        var user = provider.getCurrentUser();
        if (user.getRole() == UserRole.ADMIN) {
            return null;
        }
        if (user.getRole() != UserRole.OWNER) {
            throw new AccessDeniedException("Unsupported user role");
        }
        return user.getId();
    }

    static <T> Specification<T> ownedPochi(Integer ownerId, String... path) {
        return (root, query, builder) -> {
            if (ownerId == null) {
                return builder.conjunction();
            }
            Path<?> current = root;
            for (String segment : path) {
                current = current.get(segment);
            }
            return builder.equal(current.get("owner").get("id"), ownerId);
        };
    }

    static boolean hasExclusiveClosingMetadata(WeeklyClosing closing, Integer ownerId,
                                               WeeklyClosingPochiRepository snapshots) {
        return ownerId.equals(closing.getOwner().getId())
                && !snapshots.existsByWeeklyClosing_IdAndPochi_Owner_IdNot(closing.getId(), ownerId);
    }
}
