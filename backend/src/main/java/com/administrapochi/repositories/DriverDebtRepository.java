package com.administrapochi.repositories;

import com.administrapochi.models.entities.DriverDebt;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface DriverDebtRepository extends
        JpaRepository<DriverDebt, Integer>,
        JpaSpecificationExecutor<DriverDebt> {

    @Override
    @EntityGraph(attributePaths = "owner")
    Page<DriverDebt> findAll(Specification<DriverDebt> specification, Pageable pageable);

    Optional<DriverDebt> findByIdAndOwnerId(Integer id, Integer ownerId);

    @Query("SELECT debt.owner.id FROM DriverDebt debt WHERE debt.id = :id")
    Optional<Integer> findOwnerIdById(@Param("id") Integer id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT debt FROM DriverDebt debt WHERE debt.id = :id")
    Optional<DriverDebt> findByIdForUpdate(@Param("id") Integer id);
}
