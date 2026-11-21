package com.administrapochi.repositories;

import com.administrapochi.models.entities.WeeklyClosingPochi;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface WeeklyClosingPochiRepository extends JpaRepository<WeeklyClosingPochi, Integer> {

    List<WeeklyClosingPochi> findAllByWeeklyClosing_IdOrderByPochi_IdAsc(Integer weeklyClosingId);

    List<WeeklyClosingPochi> findAllByWeeklyClosing_IdAndPochi_Owner_IdOrderByPochi_IdAsc(
            Integer weeklyClosingId, Integer ownerId);

    boolean existsByWeeklyClosing_IdAndPochi_Owner_IdNot(Integer weeklyClosingId, Integer ownerId);
}
