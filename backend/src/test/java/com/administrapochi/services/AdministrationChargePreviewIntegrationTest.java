package com.administrapochi.services;

import com.administrapochi.configurations.AuthenticatedUserProvider;
import com.administrapochi.exceptions.NoApplicableAdministrationFeeRuleException;
import com.administrapochi.models.dtos.administrationcharges.AdministrationChargeCreateRequest;
import com.administrapochi.models.dtos.administrationcharges.AdministrationChargePreviewReason;
import com.administrapochi.models.entities.AdministrationFeeRule;
import com.administrapochi.models.entities.Driver;
import com.administrapochi.models.entities.Pochi;
import com.administrapochi.models.entities.PochiAssignment;
import com.administrapochi.models.entities.PochiDailyStatus;
import com.administrapochi.models.entities.Settlement;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.entities.WeeklyClosing;
import com.administrapochi.models.entities.WeeklyClosingPochi;
import com.administrapochi.models.enums.BloodType;
import com.administrapochi.models.enums.PochiDailyStatusType;
import com.administrapochi.models.enums.Shift;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.models.enums.WeeklyClosingStatus;
import com.administrapochi.repositories.AdministrationChargeRepository;
import com.administrapochi.repositories.AdministrationChargeSettlementRepository;
import com.administrapochi.repositories.AdministrationFeeRuleRepository;
import com.administrapochi.repositories.DriverRepository;
import com.administrapochi.repositories.PochiAssignmentRepository;
import com.administrapochi.repositories.PochiDailyStatusRepository;
import com.administrapochi.repositories.PochiRepository;
import com.administrapochi.repositories.SettlementRepository;
import com.administrapochi.repositories.UserRepository;
import com.administrapochi.repositories.WeeklyClosingPochiRepository;
import com.administrapochi.repositories.WeeklyClosingRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:charge_preview;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;"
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
class AdministrationChargePreviewIntegrationTest {

    @Autowired private AdministrationChargeService service;
    @Autowired private UserRepository users;
    @Autowired private PochiRepository pochis;
    @Autowired private DriverRepository drivers;
    @Autowired private PochiAssignmentRepository assignments;
    @Autowired private SettlementRepository settlements;
    @Autowired private AdministrationFeeRuleRepository rules;
    @Autowired private AdministrationChargeRepository charges;
    @Autowired private AdministrationChargeSettlementRepository links;
    @Autowired private PochiDailyStatusRepository dailyStatuses;
    @Autowired private WeeklyClosingRepository closings;
    @Autowired private WeeklyClosingPochiRepository closingPochis;
    @MockitoBean private AuthenticatedUserProvider authenticatedUserProvider;

    @Test
    void previewsRealRulesWithoutWritesAndRevalidatesAfterRuleChanges() {
        LocalDate date = LocalDate.of(2026, 11, 13);
        User actor = users.saveAndFlush(User.builder().name("Admin").username("preview-admin")
                .passwordHash("test").role(UserRole.ADMIN).active(true).build());
        when(authenticatedUserProvider.getCurrentUser()).thenReturn(actor);
        Pochi pochi = pochis.saveAndFlush(Pochi.builder().economicNumber("P-PRV")
                .owner(actor).active(true).build());
        Driver driver = drivers.saveAndFlush(Driver.builder().firstName("Test").firstLastName("Driver")
                .curp("TESTPREVIEW000001").bloodType(BloodType.O_POSITIVE).build());
        PochiAssignment assignment = assignments.saveAndFlush(PochiAssignment.builder()
                .pochi(pochi).driver(driver).assignmentDate(date).shift(Shift.MORNING).build());
        Settlement settlement = settlements.saveAndFlush(Settlement.builder().pochi(pochi).driver(driver)
                .workDate(date).expectedAmount(new BigDecimal("200.00"))
                .acceptedAmount(new BigDecimal("150.00")).adjustmentReason("Adjustment")
                .pochiAssignments(Set.of(assignment)).build());
        AdministrationFeeRule global = rules.saveAndFlush(rule(null, date, "40.00"));
        AdministrationFeeRule specific = rules.saveAndFlush(rule(pochi, date, "70.00"));

        PochiDailyStatus status = dailyStatuses.saveAndFlush(PochiDailyStatus.builder()
                .pochi(pochi).statusDate(date).status(PochiDailyStatusType.DAY_OFF).createdBy(actor).build());
        assertThat(service.preview(pochi.getId(), date).getReason())
                .isEqualTo(AdministrationChargePreviewReason.POCHI_DAILY_STATUS);
        dailyStatuses.delete(status);

        WeeklyClosing closing = closings.saveAndFlush(WeeklyClosing.builder().owner(actor)
                .weekYear(2026).weekNumber(46).weekStart(date.minusDays(4)).weekEnd(date.plusDays(2))
                .status(WeeklyClosingStatus.ADMIN_CLOSED).build());
        closingPochis.saveAndFlush(WeeklyClosingPochi.builder().weeklyClosing(closing).pochi(pochi).build());
        assertThat(service.preview(pochi.getId(), date).getReason())
                .isEqualTo(AdministrationChargePreviewReason.WEEK_CLOSED);
        closing.setStatus(WeeklyClosingStatus.OPEN);
        closings.saveAndFlush(closing);

        var preview = service.preview(pochi.getId(), date);
        assertThat(preview.isAvailable()).isTrue();
        assertThat(preview.getRuleId()).isEqualTo(specific.getId());
        assertThat(preview.getSuggestedAmount()).isEqualByComparingTo("70.00");
        assertThat(charges.count()).isZero();
        assertThat(links.count()).isZero();
        assertThat(settlements.findById(settlement.getId()).orElseThrow().getAcceptedAmount())
                .isEqualByComparingTo("150.00");

        specific.setActive(false);
        rules.saveAndFlush(specific);
        var fallback = service.preview(pochi.getId(), date);
        assertThat(fallback.getRuleId()).isEqualTo(global.getId());
        assertThat(fallback.getSuggestedAmount()).isEqualByComparingTo("40.00");

        global.setActive(false);
        rules.saveAndFlush(global);
        assertThat(service.preview(pochi.getId(), date).getReason())
                .isEqualTo(AdministrationChargePreviewReason.RULE_NOT_FOUND);
        AdministrationChargeCreateRequest request = new AdministrationChargeCreateRequest();
        request.setPochiId(pochi.getId());
        request.setChargeDate(date);
        assertThrows(NoApplicableAdministrationFeeRuleException.class, () -> service.create(request));
        assertThat(charges.count()).isZero();
        assertThat(links.count()).isZero();

        global.setActive(true);
        rules.saveAndFlush(global);
        var current = service.preview(pochi.getId(), date);
        var created = service.create(request);
        assertThat(created.getSuggestedAmount()).isEqualByComparingTo(current.getSuggestedAmount());
        assertThat(created.getAdministrationFeeRuleId()).isEqualTo(current.getRuleId());
        assertThat(charges.count()).isEqualTo(1);
        assertThat(links.count()).isEqualTo(1);
    }

    private AdministrationFeeRule rule(Pochi pochi, LocalDate date, String oneShiftAmount) {
        return AdministrationFeeRule.builder().pochi(pochi)
                .oneShiftAmount(new BigDecimal(oneShiftAmount))
                .twoShiftsAmount(new BigDecimal("100.00"))
                .validFrom(date).active(true).build();
    }
}
