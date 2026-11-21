package com.administrapochi.repositories;

import com.administrapochi.models.entities.Driver;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface DriverRepository extends JpaRepository<Driver, Integer> {

    List<Driver> findAllByDeletedFalseOrderByIdAsc();

    List<Driver> findAllByDeletedTrueOrderByIdAsc();

    @Query("""
            SELECT d FROM Driver d WHERE d.deleted = false AND EXISTS (
                SELECT a.id FROM PochiAssignment a WHERE a.driver = d AND a.pochi.owner.id = :ownerId)
            ORDER BY d.id
            """)
    List<Driver> findVisibleByOwner(@Param("ownerId") Integer ownerId);

    @Query("""
            SELECT d FROM Driver d WHERE d.id = :id AND d.deleted = false AND EXISTS (
                SELECT a.id FROM PochiAssignment a WHERE a.driver = d AND a.pochi.owner.id = :ownerId)
            """)
    Optional<Driver> findVisibleById(@Param("id") Integer id, @Param("ownerId") Integer ownerId);

    Optional<Driver> findByIdAndDeletedFalse(Integer id);

    Optional<Driver> findByIdAndDeletedTrue(Integer id);

    Optional<Driver> findByCurp(String curp);

    boolean existsByCurp(String curp);
}
