package com.administrapochi.services;

import com.administrapochi.configurations.AuthenticatedUserProvider;
import com.administrapochi.exceptions.InvalidWeeklyClosingException;
import com.administrapochi.exceptions.ReportAccessDeniedException;
import com.administrapochi.exceptions.WeeklyClosingConflictException;
import com.administrapochi.exceptions.WeeklyClosingIncompleteException;
import com.administrapochi.exceptions.WeeklyClosingNotFoundException;
import com.administrapochi.models.dtos.weeklyclosings.WeeklyClosingCreateRequest;
import com.administrapochi.models.dtos.weeklyclosings.WeeklyClosingCommentUpdateRequest;
import com.administrapochi.models.dtos.weeklyclosings.WeeklyClosingReopenRequest;
import com.administrapochi.models.dtos.weeklyclosings.WeeklyClosingResponse;
import com.administrapochi.models.dtos.weeklyclosings.UnresolvedPochiDayResponse;
import com.administrapochi.models.dtos.weeklyclosings.UnresolvedPochiDayReason;
import com.administrapochi.models.entities.Pochi;
import com.administrapochi.models.entities.PochiAssignment;
import com.administrapochi.models.entities.PochiDailyStatus;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.entities.WeeklyClosing;
import com.administrapochi.models.entities.WeeklyClosingPochi;
import com.administrapochi.models.entities.WeeklyClosingReopen;
import com.administrapochi.models.enums.PochiDailyStatusType;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.models.enums.WeeklyClosingStatus;
import com.administrapochi.models.mappers.WeeklyClosingMapper;
import com.administrapochi.repositories.PochiAssignmentRepository;
import com.administrapochi.repositories.PochiDailyStatusRepository;
import com.administrapochi.repositories.PochiRepository;
import com.administrapochi.repositories.SettlementRepository;
import com.administrapochi.repositories.WeeklyClosingPochiRepository;
import com.administrapochi.repositories.WeeklyClosingRepository;
import com.administrapochi.repositories.WeeklyClosingReopenRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class WeeklyClosingServiceImpl implements WeeklyClosingService {

    private final WeeklyClosingRepository weeklyClosingRepository;
    private final WeeklyClosingPochiRepository weeklyClosingPochiRepository;
    private final WeeklyClosingReopenRepository weeklyClosingReopenRepository;
    private final AuthenticatedUserProvider authenticatedUserProvider;
    private final PochiRepository pochiRepository;
    private final PochiAssignmentRepository assignmentRepository;
    private final PochiDailyStatusRepository dailyStatusRepository;
    private final SettlementRepository settlementRepository;
    private final WeeklyClosingMapper mapper;
    private final WeeklyClosingMovementLockPolicy movementLockPolicy;

    @Override
    @Transactional
    public WeeklyClosingResponse create(WeeklyClosingCreateRequest request) {
        LocalDate weekStart = IsoWeeks.start(request.getWeekYear(), request.getWeekNumber());
        LocalDate weekEnd = weekStart.plusDays(6);
        User owner = movementLockPolicy.lockOwner(request.getOwnerId());

        if (weeklyClosingRepository.existsByOwner_IdAndWeekYearAndWeekNumber(
                request.getOwnerId(), request.getWeekYear(), request.getWeekNumber())) {
            throw new WeeklyClosingConflictException(
                    "A weekly closing already exists for owner " + request.getOwnerId()
                            + " and ISO week " + request.getWeekNumber() + "/" + request.getWeekYear());
        }

        List<Pochi> pochis = pochiRepository.findAllByOwner_IdOrderByIdAsc(owner.getId());
        if (pochis.isEmpty()) {
            throw new WeeklyClosingConflictException(
                    "El usuario " + owner.getName() + " NO tiene Pochis para hacer un cierre de semana");
        }

        WeeklyClosing weeklyClosing = mapper.toEntity(request);
        weeklyClosing.setOwner(owner);
        weeklyClosing.setWeekStart(weekStart);
        weeklyClosing.setWeekEnd(weekEnd);
        weeklyClosing.setStatus(WeeklyClosingStatus.OPEN);
        WeeklyClosing savedClosing = weeklyClosingRepository.save(weeklyClosing);

        List<WeeklyClosingPochi> snapshots = pochis.stream()
                .map(pochi -> WeeklyClosingPochi.builder()
                        .weeklyClosing(savedClosing)
                        .pochi(pochi)
                        .build())
                .toList();
        savedClosing.setPochiSnapshots(weeklyClosingPochiRepository.saveAll(snapshots));
        return toResponse(savedClosing);
    }

    @Override
    @Transactional
    public WeeklyClosingResponse closeByAdmin(Integer id) {
        lockClosingOwner(id);
        WeeklyClosing closing = weeklyClosingRepository.findDetailsByIdForUpdate(id)
                .orElseThrow(() -> new WeeklyClosingNotFoundException(id));
        if (closing.getStatus() != WeeklyClosingStatus.OPEN) {
            throw new WeeklyClosingConflictException(
                    "Only an OPEN weekly closing can be closed by Admin");
        }
        if (!LocalDate.now().isAfter(closing.getWeekEnd())) {
            throw new WeeklyClosingConflictException(
                    "The weekly closing can be closed by Admin starting the Monday after "
                            + closing.getWeekEnd());
        }

        WeeklyClosing earlierOpenClosing = weeklyClosingRepository
                .findFirstByOwner_IdAndWeekStartBeforeAndStatusOrderByWeekStartAscIdAsc(
                        closing.getOwner().getId(), closing.getWeekStart(), WeeklyClosingStatus.OPEN)
                .orElse(null);
        if (earlierOpenClosing != null) {
            throw new WeeklyClosingConflictException(
                    "Earlier week " + earlierOpenClosing.getWeekNumber() + "/"
                            + earlierOpenClosing.getWeekYear() + " must be Admin-closed first");
        }

        closing.setPochiSnapshots(
                weeklyClosingPochiRepository.findAllByWeeklyClosing_IdOrderByPochi_IdAsc(id));
        if (closing.getPochiSnapshots().isEmpty()) {
            throw new WeeklyClosingConflictException(
                    "A weekly closing must contain at least one Pochi before Admin can close it");
        }
        lockSnapshotPochis(closing.getPochiSnapshots());
        WeeklyClosingResponse completeness = toResponse(closing);
        if (!Boolean.TRUE.equals(completeness.getComplete())) {
            throw new WeeklyClosingIncompleteException(completeness.getUnresolvedDays());
        }

        User actor = authenticatedUserProvider.getCurrentUser();
        Instant closedAt = Instant.now();
        closing.setStatus(WeeklyClosingStatus.ADMIN_CLOSED);
        closing.setAdminClosedBy(actor);
        closing.setAdminClosedAt(closedAt);
        weeklyClosingRepository.save(closing);
        return completeness.toBuilder()
                .status(WeeklyClosingStatus.ADMIN_CLOSED)
                .adminClosedById(actor.getId())
                .adminClosedAt(closedAt)
                .build();
    }

    @Override
    @Transactional
    public WeeklyClosingResponse closeByOwner(Integer id) {
        User actor = authenticatedUserProvider.getCurrentUser();
        if (actor.getRole() != UserRole.OWNER) {
            throw new AccessDeniedException("Only an Owner can perform Owner closing.");
        }
        lockClosingOwner(id);
        WeeklyClosing closing = weeklyClosingRepository.findDetailsByIdForUpdate(id)
                .orElseThrow(() -> new WeeklyClosingNotFoundException(id));
        if (!actor.getId().equals(closing.getOwner().getId())) {
            throw new WeeklyClosingNotFoundException(id);
        }
        List<WeeklyClosingPochi> snapshots =
                weeklyClosingPochiRepository.findAllByWeeklyClosing_IdOrderByPochi_IdAsc(id);
        if (snapshots.isEmpty()) {
            throw new WeeklyClosingConflictException("A weekly closing must contain at least one Pochi.");
        }
        long ownedCount = 0;
        for (WeeklyClosingPochi snapshot : snapshots) {
            Pochi pochi = pochiRepository.findByIdForUpdate(snapshot.getPochi().getId())
                    .orElseThrow(() -> new WeeklyClosingNotFoundException(id));
            if (actor.getId().equals(pochi.getOwner().getId())) {
                ownedCount++;
            }
        }
        if (ownedCount == 0) {
            throw new WeeklyClosingNotFoundException(id);
        }
        if (ownedCount != snapshots.size()) {
            throw new WeeklyClosingConflictException(
                    "Owner closing is not permitted when a Pochi has changed owner.");
        }
        if (closing.getStatus() != WeeklyClosingStatus.ADMIN_CLOSED) {
            throw new WeeklyClosingConflictException(
                    "Only an ADMIN_CLOSED weekly closing can be closed by Owner");
        }

        WeeklyClosing earlierPendingClosing = weeklyClosingRepository
                .findFirstByOwner_IdAndWeekStartBeforeAndStatusInOrderByWeekStartAscIdAsc(
                        closing.getOwner().getId(),
                        closing.getWeekStart(),
                        List.of(WeeklyClosingStatus.OPEN, WeeklyClosingStatus.ADMIN_CLOSED))
                .orElse(null);
        if (earlierPendingClosing != null) {
            String requiredAction = earlierPendingClosing.getStatus() == WeeklyClosingStatus.OPEN
                    ? "must be Admin-closed before Owner closing"
                    : "must be Owner-closed first";
            throw new WeeklyClosingConflictException(
                    "Earlier week " + earlierPendingClosing.getWeekNumber() + "/"
                            + earlierPendingClosing.getWeekYear() + " "
                            + requiredAction);
        }

        Instant closedAt = Instant.now();
        closing.setStatus(WeeklyClosingStatus.OWNER_CLOSED);
        closing.setOwnerClosedBy(actor);
        closing.setOwnerClosedAt(closedAt);
        weeklyClosingRepository.save(closing);
        closing.setPochiSnapshots(snapshots);
        return toResponse(closing).toBuilder()
                .reopens(weeklyClosingReopenRepository
                        .findAllByWeeklyClosing_IdOrderByReopenedAtAscIdAsc(id).stream()
                        .map(mapper::toReopenResponse)
                        .toList())
                .ownerClosedById(actor.getId())
                .ownerClosedAt(closedAt)
                .build();
    }

    @Override
    @Transactional
    public WeeklyClosingResponse reopen(Integer id, WeeklyClosingReopenRequest request) {
        String reason = request.getReason() == null ? "" : request.getReason().trim();
        if (reason.isEmpty()) {
            throw new InvalidWeeklyClosingException("A non-blank reopening reason is required.");
        }

        lockClosingOwner(id);
        WeeklyClosing closing = weeklyClosingRepository.findDetailsByIdForUpdate(id)
                .orElseThrow(() -> new WeeklyClosingNotFoundException(id));
        if (closing.getStatus() != WeeklyClosingStatus.ADMIN_CLOSED) {
            throw new WeeklyClosingConflictException(
                    "Only an ADMIN_CLOSED weekly closing can be reopened");
        }

        User actor = authenticatedUserProvider.getCurrentUser();
        WeeklyClosingReopen reopen = WeeklyClosingReopen.builder()
                .weeklyClosing(closing)
                .reopenedBy(actor)
                .reopenedAt(Instant.now())
                .reason(reason)
                .build();
        weeklyClosingReopenRepository.save(reopen);

        closing.setStatus(WeeklyClosingStatus.OPEN);
        weeklyClosingRepository.save(closing);
        closing.setPochiSnapshots(
                weeklyClosingPochiRepository.findAllByWeeklyClosing_IdOrderByPochi_IdAsc(id));
        return toResponse(closing).toBuilder()
                .reopens(weeklyClosingReopenRepository
                        .findAllByWeeklyClosing_IdOrderByReopenedAtAscIdAsc(id).stream()
                        .map(mapper::toReopenResponse)
                        .toList())
                .build();
    }

    @Override
    @Transactional
    public WeeklyClosingResponse updateComment(Integer id, WeeklyClosingCommentUpdateRequest request) {
        WeeklyClosing closing = weeklyClosingRepository.findDetailsByIdForUpdate(id)
                .orElseThrow(() -> new WeeklyClosingNotFoundException(id));
        if (closing.getStatus() == WeeklyClosingStatus.OWNER_CLOSED) {
            throw new WeeklyClosingConflictException(
                    "The closing comment cannot be changed after Owner closing");
        }

        closing.setClosingComment(request.getClosingComment());
        weeklyClosingRepository.save(closing);
        closing.setPochiSnapshots(
                weeklyClosingPochiRepository.findAllByWeeklyClosing_IdOrderByPochi_IdAsc(id));
        return toResponse(closing).toBuilder()
                .reopens(weeklyClosingReopenRepository
                        .findAllByWeeklyClosing_IdOrderByReopenedAtAscIdAsc(id).stream()
                        .map(mapper::toReopenResponse)
                        .toList())
                .build();
    }

    @Override
    public WeeklyClosingResponse findById(Integer id) {
        Integer ownerId = OwnerScope.ownerId(authenticatedUserProvider);
        WeeklyClosing closing = (ownerId == null ? weeklyClosingRepository.findDetailsById(id)
                : weeklyClosingRepository.findVisibleById(id, ownerId))
                .orElseThrow(() -> new WeeklyClosingNotFoundException(id));
        closing.setPochiSnapshots(visibleSnapshots(id, ownerId));
        boolean metadataVisible = ownerId == null
                || OwnerScope.hasExclusiveClosingMetadata(closing, ownerId, weeklyClosingPochiRepository);
        var response = toResponse(closing).toBuilder();
        if (!metadataVisible) {
            response.closingComment(null).reopens(List.of());
        } else {
            response.reopens(weeklyClosingReopenRepository
                    .findAllByWeeklyClosing_IdOrderByReopenedAtAscIdAsc(id).stream()
                    .map(mapper::toReopenResponse).toList());
        }
        if (ownerId != null && !ownerId.equals(closing.getOwner().getId())) {
            response.ownerName(null);
        }
        return response.build();
    }

    @Override
    public List<WeeklyClosingResponse> findAll(
            Integer ownerId, Integer weekYear, Integer weekNumber, WeeklyClosingStatus status) {
        Integer actorOwnerId = OwnerScope.ownerId(authenticatedUserProvider);
        if (actorOwnerId != null && ownerId != null && !actorOwnerId.equals(ownerId)) {
            throw new ReportAccessDeniedException("Closings for another Owner are not accessible.");
        }
        List<WeeklyClosing> closings = actorOwnerId == null
                ? weeklyClosingRepository.findAllFiltered(ownerId, weekYear, weekNumber, status)
                : weeklyClosingRepository.findAllVisible(actorOwnerId, weekYear, weekNumber, status);
        return closings.stream()
                .map(closing -> {
                    closing.setPochiSnapshots(visibleSnapshots(closing.getId(), actorOwnerId));
                    var response = toResponse(closing).toBuilder();
                    if (actorOwnerId != null
                            && !OwnerScope.hasExclusiveClosingMetadata(closing, actorOwnerId, weeklyClosingPochiRepository)) {
                        response.closingComment(null);
                    }
                    if (actorOwnerId != null && !actorOwnerId.equals(closing.getOwner().getId())) {
                        response.ownerName(null);
                    }
                    return response.build();
                })
                .toList();
    }

    private List<WeeklyClosingPochi> visibleSnapshots(Integer closingId, Integer ownerId) {
        return ownerId == null
                ? weeklyClosingPochiRepository.findAllByWeeklyClosing_IdOrderByPochi_IdAsc(closingId)
                : weeklyClosingPochiRepository.findAllByWeeklyClosing_IdAndPochi_Owner_IdOrderByPochi_IdAsc(
                        closingId, ownerId);
    }

    private void lockSnapshotPochis(List<WeeklyClosingPochi> snapshots) {
        snapshots.stream()
                .map(snapshot -> snapshot.getPochi().getId())
                .distinct()
                .sorted()
                .forEach(pochiId -> pochiRepository.findByIdForUpdate(pochiId)
                        .orElseThrow(() -> new WeeklyClosingConflictException(
                                "A Pochi included in the weekly closing no longer exists.")));
    }

    private void lockClosingOwner(Integer closingId) {
        Integer ownerId = weeklyClosingRepository.findOwnerIdById(closingId)
                .orElseThrow(() -> new WeeklyClosingNotFoundException(closingId));
        movementLockPolicy.lockOwner(ownerId);
    }

    private WeeklyClosingResponse toResponse(WeeklyClosing closing) {
        List<WeeklyClosingPochi> snapshots = closing.getPochiSnapshots();
        int totalDayCount = snapshots.size() * 7;
        if (snapshots.isEmpty()) {
            return mapper.toResponse(closing).toBuilder()
                    .unresolvedDays(List.of())
                    .resolvedDayCount(0)
                    .totalDayCount(0)
                    .complete(false)
                    .build();
        }

        List<Integer> pochiIds = snapshots.stream()
                .map(snapshot -> snapshot.getPochi().getId())
                .toList();
        List<PochiAssignment> assignments = assignmentRepository.findAllByPochi_IdInAndAssignmentDateBetween(
                pochiIds, closing.getWeekStart(), closing.getWeekEnd());
        List<PochiDailyStatus> dailyStatuses = dailyStatusRepository.findAllByPochi_IdInAndStatusDateBetween(
                pochiIds, closing.getWeekStart(), closing.getWeekEnd());
        Map<PochiDay, List<PochiAssignment>> assignmentsByDay = assignments.stream()
                .collect(Collectors.groupingBy(assignment -> new PochiDay(
                        assignment.getPochi().getId(), assignment.getAssignmentDate())));
        Set<Integer> assignmentIds = assignments.stream()
                .map(PochiAssignment::getId)
                .collect(Collectors.toSet());
        Set<Integer> settledAssignmentIds = assignmentIds.isEmpty()
                ? Set.of()
                : settlementRepository.findSettledAssignmentIds(assignmentIds);
        Set<PochiDay> statusDays = new HashSet<>();
        Set<PochiDay> dayOffs = new HashSet<>();
        for (PochiDailyStatus dailyStatus : dailyStatuses) {
            PochiDay day = new PochiDay(dailyStatus.getPochi().getId(), dailyStatus.getStatusDate());
            statusDays.add(day);
            if (dailyStatus.getStatus() == PochiDailyStatusType.DAY_OFF) {
                dayOffs.add(day);
            }
        }

        List<UnresolvedPochiDayResponse> unresolvedDays = new ArrayList<>();
        for (WeeklyClosingPochi snapshot : snapshots) {
            Integer pochiId = snapshot.getPochi().getId();
            for (LocalDate date = closing.getWeekStart(); !date.isAfter(closing.getWeekEnd()); date = date.plusDays(1)) {
                PochiDay day = new PochiDay(pochiId, date);
                List<PochiAssignment> dayAssignments = assignmentsByDay.getOrDefault(day, List.of());
                UnresolvedPochiDayReason reason = null;
                if (dayAssignments.isEmpty() && !statusDays.contains(day)) {
                    reason = UnresolvedPochiDayReason.MISSING_ACTIVITY;
                } else if (!dayAssignments.isEmpty() && !dayOffs.contains(day)
                        && dayAssignments.stream().anyMatch(
                                assignment -> !settledAssignmentIds.contains(assignment.getId()))) {
                    reason = UnresolvedPochiDayReason.MISSING_SETTLEMENT;
                }
                if (reason != null) {
                    unresolvedDays.add(UnresolvedPochiDayResponse.builder()
                            .pochiId(pochiId)
                            .date(date)
                            .reason(reason)
                            .build());
                }
            }
        }

        return mapper.toResponse(closing).toBuilder()
                .unresolvedDays(unresolvedDays)
                .resolvedDayCount(totalDayCount - unresolvedDays.size())
                .totalDayCount(totalDayCount)
                .complete(unresolvedDays.isEmpty())
                .build();
    }

    private record PochiDay(Integer pochiId, LocalDate date) {
    }
}
