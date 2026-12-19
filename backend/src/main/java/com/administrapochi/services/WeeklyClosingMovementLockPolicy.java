package com.administrapochi.services;

import com.administrapochi.exceptions.WeeklyClosingConflictException;
import com.administrapochi.models.enums.WeeklyClosingStatus;
import com.administrapochi.repositories.WeeklyClosingRepository;
import com.administrapochi.repositories.UserRepository;
import com.administrapochi.exceptions.UserNotFoundException;
import com.administrapochi.models.entities.User;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDate;
import java.util.List;

@Component
@RequiredArgsConstructor
public class WeeklyClosingMovementLockPolicy {

    private static final List<WeeklyClosingStatus> LOCKING_STATUSES =
            List.of(WeeklyClosingStatus.ADMIN_CLOSED, WeeklyClosingStatus.OWNER_CLOSED);
    private static final int DEBT_CLOSING_LOCK_NAMESPACE = 0x4442434c;

    private final WeeklyClosingRepository weeklyClosingRepository;
    private final UserRepository userRepository;
    private final JdbcTemplate jdbcTemplate;

    public User lockOwner(Integer ownerId) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Owner movement locks require an active transaction.");
        }
        Boolean postgres = jdbcTemplate.execute((ConnectionCallback<Boolean>) connection -> {
            String database = connection.getMetaData().getDatabaseProductName();
            if ("PostgreSQL".equals(database)) {
                // Advisory locks avoid conflicting with foreign-key checks during Pochi transfers.
                try (var statement = connection.prepareStatement("SELECT pg_advisory_xact_lock(?, ?)")) {
                    statement.setInt(1, DEBT_CLOSING_LOCK_NAMESPACE);
                    statement.setInt(2, ownerId);
                    statement.execute();
                }
                return true;
            }
            if ("H2".equals(database)) {
                return false;
            }
            throw new IllegalStateException("Unsupported database for owner movement locking: " + database);
        });
        if (postgres == null) {
            throw new IllegalStateException("Could not determine the owner movement lock.");
        }
        return (postgres ? userRepository.findById(ownerId) : userRepository.findByIdForUpdate(ownerId))
                .orElseThrow(() -> new UserNotFoundException(ownerId));
    }

    public void validateOwnerUnlocked(Integer ownerId, LocalDate date) {
        if (weeklyClosingRepository.existsProtectedMovementForOwnerAndDate(ownerId, date, LOCKING_STATUSES)) {
            throw new WeeklyClosingConflictException(
                    "Los movimientos para el propietario " + ownerId + " en " + date + " estan bloqueados por el cierre.");
        }
    }

    public void validateUnlocked(Integer pochiId, LocalDate date) {
        if (weeklyClosingRepository.existsProtectedMovementForPochiAndDate(pochiId, date, LOCKING_STATUSES)) {
            throw new WeeklyClosingConflictException(
                    "Los movimientos para el Pochi " + pochiId + " en " + date
                            + " estan bloqueados, el Administrador hizo el cierre.");
        }
    }
}
