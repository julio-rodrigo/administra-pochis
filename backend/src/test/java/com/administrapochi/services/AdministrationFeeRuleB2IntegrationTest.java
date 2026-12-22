package com.administrapochi.services;

import com.administrapochi.exceptions.AdministrationFeeRuleOverlapException;
import com.administrapochi.models.dtos.administrationfeerules.AdministrationFeeRuleCreateRequest;
import com.administrapochi.models.dtos.administrationfeerules.AdministrationFeeRuleUpdateRequest;
import com.administrapochi.models.entities.AdministrationCharge;
import com.administrapochi.models.entities.AdministrationFeeRule;
import com.administrapochi.models.entities.Pochi;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.repositories.AdministrationChargeRepository;
import com.administrapochi.repositories.AdministrationFeeRuleRepository;
import com.administrapochi.repositories.PochiRepository;
import com.administrapochi.repositories.UserRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:administration_fee_rule_b2;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;"
                + "INIT=RUNSCRIPT FROM 'classpath:h2-init.sql'",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.show-sql=false",
        "security.remember-me.key=test-key",
        "security.cookie.secure=false",
        "financial.business-zone=UTC"
})
@Transactional
class AdministrationFeeRuleB2IntegrationTest {

    private static final LocalDate FROM = LocalDate.of(2026, 1, 1);
    private static final LocalDate END = LocalDate.of(2026, 1, 31);

    @Autowired
    private AdministrationFeeRuleService ruleService;
    @Autowired
    private AdministrationFeeRuleRepository ruleRepository;
    @Autowired
    private AdministrationChargeRepository chargeRepository;
    @Autowired
    private PochiRepository pochiRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private EntityManager entityManager;

    private User firstOwner;
    private Pochi firstPochi;
    private Pochi secondPochi;

    @BeforeEach
    void setUp() {
        firstOwner = userRepository.saveAndFlush(user("owner-one"));
        User secondOwner = userRepository.saveAndFlush(user("owner-two"));
        firstPochi = pochiRepository.saveAndFlush(pochi("P-101", firstOwner));
        secondPochi = pochiRepository.saveAndFlush(pochi("P-102", secondOwner));
    }

    @Test
    void inactiveRulesMayOverlapButCannotBeReactivatedAcrossInclusiveBoundary() {
        var inactive = ruleService.create(createRequest(null, FROM, END, false));
        var active = ruleService.create(createRequest(null, FROM, END, null));
        var overlappingInactive = ruleService.create(createRequest(null, END, END.plusDays(2), false));

        assertThat(inactive.getActive()).isFalse();
        assertThat(active.getActive()).isTrue();
        assertThat(overlappingInactive.getActive()).isFalse();

        AdministrationFeeRuleUpdateRequest reactivate =
                updateRequest(FROM, END.plusDays(2), true);
        assertThrows(AdministrationFeeRuleOverlapException.class,
                () -> ruleService.update(overlappingInactive.getId(), reactivate));

        AdministrationFeeRuleUpdateRequest deactivateAndOverlap =
                updateRequest(FROM, END.plusDays(2), false);
        assertThat(ruleService.update(active.getId(), deactivateAndOverlap).getActive()).isFalse();
    }

    @Test
    void activeRulesOnlyConflictWithinTheirOwnScopeAndExcludeTheUpdatedRule() {
        var global = ruleService.create(createRequest(null, FROM, END, null));
        var specific = ruleService.create(createRequest(firstPochi.getId(), FROM, END, null));
        var otherSpecific = ruleService.create(createRequest(secondPochi.getId(), FROM, END, null));

        assertThat(global.getGlobal()).isTrue();
        assertThat(specific.getPochiId()).isEqualTo(firstPochi.getId());
        assertThat(otherSpecific.getPochiId()).isEqualTo(secondPochi.getId());
        assertThrows(AdministrationFeeRuleOverlapException.class,
                () -> ruleService.create(createRequest(firstPochi.getId(), END, END.plusDays(1), null)));

        assertThat(ruleService.update(specific.getId(), updateRequest(FROM, END, true)).getActive()).isTrue();
        assertThat(ruleService.create(
                createRequest(firstPochi.getId(), END.plusDays(1), END.plusDays(2), null)).getActive()).isTrue();
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void updatesOpenEndedRulesAndChecksInclusiveBoundariesInEachScope(boolean specific) {
        Integer pochiId = specific ? firstPochi.getId() : null;
        var first = ruleService.create(createRequest(pochiId, FROM, null, null));

        assertThat(ruleService.update(first.getId(), updateRequest(FROM, END, true)).getValidTo())
                .isEqualTo(END);
        assertThrows(AdministrationFeeRuleOverlapException.class,
                () -> ruleService.create(createRequest(pochiId, END, null, null)));

        var next = ruleService.create(createRequest(pochiId, END.plusDays(1), null, null));
        assertThrows(AdministrationFeeRuleOverlapException.class,
                () -> ruleService.update(first.getId(), updateRequest(FROM, null, true)));

        assertThat(ruleService.deactivate(next.getId()).getActive()).isFalse();
        assertThat(ruleService.deactivate(next.getId()).getActive()).isFalse();
        var replacement = ruleService.create(createRequest(pochiId, END.plusDays(1), null, null));
        assertThat(replacement.getActive()).isTrue();
        assertThrows(AdministrationFeeRuleOverlapException.class,
                () -> ruleService.update(next.getId(), updateRequest(END.plusDays(1), null, true)));
    }

    @Test
    void changingRuleDoesNotRecalculateAmountsOfExistingCharges() {
        var createdRule = ruleService.create(createRequest(null, FROM, null, null));
        AdministrationFeeRule rule = ruleRepository.findById(createdRule.getId()).orElseThrow();
        AdministrationCharge charge = chargeRepository.saveAndFlush(AdministrationCharge.builder()
                .pochi(firstPochi)
                .chargeDate(FROM)
                .administrationFeeRule(rule)
                .shiftCount((short) 1)
                .suggestedAmount(new BigDecimal("70.00"))
                .amount(new BigDecimal("65.00"))
                .createdBy(firstOwner)
                .build());

        ruleService.update(createdRule.getId(), updateRequest(FROM, null, true));
        entityManager.flush();
        entityManager.clear();

        assertChargeAmountsUnchanged(charge.getId());

        ruleService.deactivate(createdRule.getId());
        entityManager.flush();
        entityManager.clear();

        assertChargeAmountsUnchanged(charge.getId());
    }

    private void assertChargeAmountsUnchanged(Integer chargeId) {
        AdministrationCharge charge = chargeRepository.findById(chargeId).orElseThrow();
        assertThat(charge.getSuggestedAmount()).isEqualByComparingTo("70.00");
        assertThat(charge.getAmount()).isEqualByComparingTo("65.00");
    }

    private AdministrationFeeRuleCreateRequest createRequest(
            Integer pochiId, LocalDate validFrom, LocalDate validTo, Boolean active) {
        AdministrationFeeRuleCreateRequest request = new AdministrationFeeRuleCreateRequest();
        request.setPochiId(pochiId);
        request.setOneShiftAmount(new BigDecimal("50.00"));
        request.setTwoShiftsAmount(new BigDecimal("70.00"));
        request.setValidFrom(validFrom);
        request.setValidTo(validTo);
        request.setActive(active);
        return request;
    }

    private AdministrationFeeRuleUpdateRequest updateRequest(
            LocalDate validFrom, LocalDate validTo, boolean active) {
        AdministrationFeeRuleUpdateRequest request = new AdministrationFeeRuleUpdateRequest();
        request.setOneShiftAmount(new BigDecimal("50.00"));
        request.setTwoShiftsAmount(new BigDecimal("70.00"));
        request.setValidFrom(validFrom);
        request.setValidTo(validTo);
        request.setActive(active);
        return request;
    }

    private User user(String username) {
        return User.builder()
                .name(username)
                .username(username)
                .passwordHash("test-hash")
                .role(UserRole.OWNER)
                .active(true)
                .build();
    }

    private Pochi pochi(String economicNumber, User owner) {
        return Pochi.builder()
                .economicNumber(economicNumber)
                .owner(owner)
                .active(true)
                .build();
    }
}
