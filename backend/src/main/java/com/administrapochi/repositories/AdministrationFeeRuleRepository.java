package com.administrapochi.repositories;

import com.administrapochi.models.entities.AdministrationFeeRule;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

public interface AdministrationFeeRuleRepository extends
        JpaRepository<AdministrationFeeRule, Integer>,
        JpaSpecificationExecutor<AdministrationFeeRule> {

    @Query("""
            SELECT rule FROM AdministrationFeeRule rule
            WHERE rule.pochi.id = :pochiId
              AND rule.active = true
              AND rule.validFrom <= :date
              AND (rule.validTo IS NULL OR rule.validTo >= :date)
            ORDER BY rule.validFrom DESC
            """)
    List<AdministrationFeeRule> findApplicableForPochi(
            @Param("pochiId") Integer pochiId, @Param("date") LocalDate date);

    @Query("""
            SELECT rule FROM AdministrationFeeRule rule
            WHERE rule.pochi IS NULL
              AND rule.active = true
              AND rule.validFrom <= :date
              AND (rule.validTo IS NULL OR rule.validTo >= :date)
            ORDER BY rule.validFrom DESC
            """)
    List<AdministrationFeeRule> findApplicableGlobalRule(@Param("date") LocalDate date);

    default boolean existsOverlappingGlobalRule(
            LocalDate validFrom, LocalDate validTo, Integer excludedId) {
        return exists(overlappingRules(null, validFrom, validTo, excludedId));
    }

    default boolean existsOverlappingPochiRule(
            Integer pochiId, LocalDate validFrom, LocalDate validTo, Integer excludedId) {
        return exists(overlappingRules(pochiId, validFrom, validTo, excludedId));
    }

    private static Specification<AdministrationFeeRule> overlappingRules(
            Integer pochiId, LocalDate validFrom, LocalDate validTo, Integer excludedId) {
        return (root, query, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(pochiId == null
                    ? builder.isNull(root.get("pochi"))
                    : builder.equal(root.get("pochi").get("id"), pochiId));
            predicates.add(builder.isTrue(root.get("active")));
            predicates.add(builder.or(
                    builder.isNull(root.get("validTo")),
                    builder.greaterThanOrEqualTo(root.get("validTo"), validFrom)));
            if (excludedId != null) {
                predicates.add(builder.notEqual(root.get("id"), excludedId));
            }
            if (validTo != null) {
                predicates.add(builder.lessThanOrEqualTo(root.get("validFrom"), validTo));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
    }
}
