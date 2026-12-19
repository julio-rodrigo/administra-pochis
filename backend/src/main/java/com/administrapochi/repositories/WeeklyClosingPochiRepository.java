package com.administrapochi.repositories;

import com.administrapochi.models.entities.WeeklyClosingPochi;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface WeeklyClosingPochiRepository extends JpaRepository<WeeklyClosingPochi, Integer> {

    List<WeeklyClosingPochi> findAllByWeeklyClosing_IdOrderByPochi_IdAsc(Integer weeklyClosingId);

    List<WeeklyClosingPochi> findAllByWeeklyClosing_IdAndPochi_Owner_IdOrderByPochi_IdAsc(
            Integer weeklyClosingId, Integer ownerId);

    boolean existsByWeeklyClosing_IdAndPochi_Owner_IdNot(Integer weeklyClosingId, Integer ownerId);

    @Query("""
            SELECT DISTINCT snapshot.weeklyClosing.owner.id FROM WeeklyClosingPochi snapshot
            WHERE snapshot.pochi.id = :pochiId AND snapshot.weeklyClosing.weekStart <= :date
              AND snapshot.weeklyClosing.weekEnd >= :date
            """)
    List<Integer> findOriginOwnerIds(@Param("pochiId") Integer pochiId, @Param("date") LocalDate date);
}
