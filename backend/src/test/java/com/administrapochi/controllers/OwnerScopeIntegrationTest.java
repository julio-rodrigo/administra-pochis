package com.administrapochi.controllers;

import com.administrapochi.configurations.AuthenticatedPrincipal;
import com.administrapochi.models.entities.AdministrationCharge;
import com.administrapochi.models.entities.AdministrationFeeRule;
import com.administrapochi.models.entities.Expense;
import com.administrapochi.models.entities.ExpenseType;
import com.administrapochi.models.entities.Driver;
import com.administrapochi.models.entities.DriverDebt;
import com.administrapochi.models.entities.DriverDebtPayment;
import com.administrapochi.models.entities.Pochi;
import com.administrapochi.models.entities.PochiAssignment;
import com.administrapochi.models.entities.PochiDailyStatus;
import com.administrapochi.models.entities.Settlement;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.entities.WeeklyClosing;
import com.administrapochi.models.entities.WeeklyClosingPochi;
import com.administrapochi.models.entities.WeeklyClosingReopen;
import com.administrapochi.models.enums.ExpenseStatus;
import com.administrapochi.models.enums.BloodType;
import com.administrapochi.models.enums.DriverDebtStatus;
import com.administrapochi.models.enums.PochiDailyStatusType;
import com.administrapochi.models.enums.Shift;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.models.enums.WeeklyClosingStatus;
import com.administrapochi.repositories.ExpenseRepository;
import com.administrapochi.repositories.AdministrationChargeRepository;
import com.administrapochi.repositories.AdministrationFeeRuleRepository;
import com.administrapochi.repositories.ExpenseTypeRepository;
import com.administrapochi.repositories.DriverRepository;
import com.administrapochi.repositories.DriverDebtRepository;
import com.administrapochi.repositories.DriverDebtPaymentRepository;
import com.administrapochi.repositories.PochiRepository;
import com.administrapochi.repositories.PochiAssignmentRepository;
import com.administrapochi.repositories.PochiDailyStatusRepository;
import com.administrapochi.repositories.SettlementRepository;
import com.administrapochi.repositories.UserRepository;
import com.administrapochi.repositories.WeeklyClosingPochiRepository;
import com.administrapochi.repositories.WeeklyClosingRepository;
import com.administrapochi.repositories.WeeklyClosingReopenRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import jakarta.persistence.EntityManager;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.DayOfWeek;
import java.time.ZoneId;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:owner_scope;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;"
                + "INIT=RUNSCRIPT FROM 'classpath:h2-init.sql'",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.show-sql=false",
        "security.remember-me.key=test-key",
        "financial.business-zone=UTC"
})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Transactional
class OwnerScopeIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired PochiRepository pochis;
    @Autowired ExpenseTypeRepository types;
    @Autowired ExpenseRepository expenses;
    @Autowired DriverRepository drivers;
    @Autowired SettlementRepository settlements;
    @Autowired DriverDebtRepository debts;
    @Autowired DriverDebtPaymentRepository payments;
    @Autowired WeeklyClosingRepository closings;
    @Autowired WeeklyClosingPochiRepository snapshots;
    @Autowired WeeklyClosingReopenRepository reopens;
    @Autowired EntityManager entityManager;
    @Autowired AdministrationChargeRepository charges;
    @Autowired AdministrationFeeRuleRepository feeRules;
    @Autowired PochiAssignmentRepository assignments;
    @Autowired PochiDailyStatusRepository dailyStatuses;

    private User first;
    private User second;
    private User admin;
    private Pochi firstPochi;
    private Expense firstExpense;
    private Expense secondExpense;
    private Expense globalExpense;
    private WeeklyClosing closing;
    private DriverDebt firstDebt;
    private DriverDebt secondDebt;
    private DriverDebt unlinkedDebt;

    @BeforeEach
    void setUp() {
        first = users.save(user("first"));
        second = users.save(user("second"));
        admin = users.save(User.builder().name("admin").username("admin").passwordHash("hash")
                .role(UserRole.ADMIN).active(true).build());
        firstPochi = pochis.save(Pochi.builder().economicNumber("P-101").owner(first).build());
        Pochi secondPochi = pochis.save(Pochi.builder().economicNumber("P-102").owner(second).build());
        ExpenseType type = types.save(ExpenseType.builder().code("TEST").name("Test").requiresPochi(false).build());
        firstExpense = expenses.save(expense(type, firstPochi, first, "10.00"));
        secondExpense = expenses.save(expense(type, secondPochi, second, "20.00"));
        globalExpense = expenses.save(expense(type, null, first, "100.00"));
        Driver driver = drivers.save(Driver.builder().firstName("Driver").firstLastName("Test")
                .curp("TEST00000000000001").bloodType(BloodType.O_POSITIVE).build());
        Settlement firstSettlement = settlements.save(settlement(driver, firstPochi));
        Settlement secondSettlement = settlements.save(settlement(driver, secondPochi));
        firstDebt = debt(driver, firstSettlement, first);
        secondDebt = debt(driver, secondSettlement, second);
        unlinkedDebt = debt(driver, null, first);
        firstDebt.setCreatedBy(second);
        secondDebt.setCreatedBy(first);
        unlinkedDebt.setCreatedBy(first);
        debts.save(firstDebt);
        debts.save(secondDebt);
        debts.save(unlinkedDebt);
        payments.save(DriverDebtPayment.builder().driverDebt(firstDebt).amount(new BigDecimal("5.00"))
                .paymentDate(LocalDate.of(2026, 11, 16)).build());
        payments.save(DriverDebtPayment.builder().driverDebt(unlinkedDebt).amount(new BigDecimal("7.00"))
                .paymentDate(LocalDate.of(2026, 11, 16)).build());
        closing = closings.save(WeeklyClosing.builder().owner(first).weekYear(2026).weekNumber(47)
                .weekStart(LocalDate.of(2026, 11, 16)).weekEnd(LocalDate.of(2026, 11, 22))
                .status(WeeklyClosingStatus.ADMIN_CLOSED).closingComment("private closing comment").build());
        snapshots.save(WeeklyClosingPochi.builder().weeklyClosing(closing).pochi(firstPochi).build());
        snapshots.save(WeeklyClosingPochi.builder().weeklyClosing(closing).pochi(secondPochi).build());
        reopens.save(WeeklyClosingReopen.builder().weeklyClosing(closing).reopenedBy(admin)
                .reason("private reopen reason").build());
        WeeklyClosing open = closings.save(WeeklyClosing.builder().owner(second).weekYear(2026).weekNumber(47)
                .weekStart(LocalDate.of(2026, 11, 16)).weekEnd(LocalDate.of(2026, 11, 22))
                .status(WeeklyClosingStatus.OPEN).build());
        snapshots.save(WeeklyClosingPochi.builder().weeklyClosing(open).pochi(secondPochi).build());
    }

    @Test
    void ownerDebtVisibilityFollowsHistoricalOwnerWhileOtherResourcesFollowCurrentOwnership() throws Exception {
        mvc.perform(get("/api/expenses").with(authentication(auth(first))).param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(firstExpense.getId()));
        mvc.perform(get("/api/expenses/{id}", globalExpense.getId()).with(authentication(auth(first))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/expenses/{id}", secondExpense.getId()).with(authentication(auth(first))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/driver-debts").param("size", "1").with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].id").value(firstDebt.getId()))
                .andExpect(jsonPath("$.content[0].ownerId").value(first.getId()))
                .andExpect(jsonPath("$.content[0].ownerName").value(first.getName()));
        mvc.perform(get("/api/driver-debts").param("sort", "id,asc").with(authentication(auth(admin))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[1].ownerName").value(second.getName()));
        mvc.perform(get("/api/driver-debts/{id}/payments", firstDebt.getId()).with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/driver-debts/{id}/payments", secondDebt.getId()).with(authentication(auth(first))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/driver-debts/{id}", unlinkedDebt.getId()).with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.ownerId").value(first.getId()))
                .andExpect(jsonPath("$.ownerName").value(first.getName()));
        mvc.perform(get("/api/weekly-closings/{id}", closing.getId()).with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pochiIds.length()").value(1))
                .andExpect(jsonPath("$.totalDayCount").value(7))
                .andExpect(jsonPath("$.closingComment").doesNotExist())
                .andExpect(jsonPath("$.reopens.length()").value(0));
        mvc.perform(get("/api/weekly-closings/{id}", closing.getId()).with(authentication(auth(admin))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pochiIds.length()").value(2))
                .andExpect(jsonPath("$.closingComment").value("private closing comment"))
                .andExpect(jsonPath("$.reopens.length()").value(1));
        mvc.perform(post("/api/weekly-closings/{id}/owner-close", closing.getId())
                        .with(authentication(auth(first))).with(csrf()))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/driver-debts").with(authentication(auth(first))).with(csrf()))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/expenses")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/reports/weekly/history").with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].expenses").value(10.00))
                .andExpect(jsonPath("$.content[0].closingComment").doesNotExist());
        mvc.perform(get("/api/reports/weekly/2026/47").with(authentication(auth(second))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pochis.length()").value(1))
                .andExpect(jsonPath("$.summary.expenses").value(20.00))
                .andExpect(jsonPath("$.closing.closingComment").doesNotExist());
        mvc.perform(get("/api/reports/weekly/2026/47").param("ownerId", second.getId().toString())
                        .with(authentication(auth(second))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/weekly-closings/{id}", closing.getId()).with(authentication(auth(second))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.ownerName").doesNotExist());

        firstPochi.setOwner(second);
        pochis.saveAndFlush(firstPochi);

        mvc.perform(get("/api/expenses/{id}", firstExpense.getId()).with(authentication(auth(first))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/driver-debts/{id}/payments", firstDebt.getId()).with(authentication(auth(first))))
                .andExpect(status().isOk());
        mvc.perform(get("/api/driver-debts").with(authentication(auth(second))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/reports/weekly/2026/47").with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.summary.debtPaymentsReceived").value(12.00));
        mvc.perform(get("/api/reports/weekly/history").with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content[0].debtPaymentsReceived").value(12.00));
        mvc.perform(get("/api/weekly-closings/{id}", closing.getId()).with(authentication(auth(first))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/expenses").with(authentication(auth(second))).param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(get("/api/reports/weekly/2026/47").with(authentication(auth(second))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pochis.length()").value(2))
                .andExpect(jsonPath("$.summary.expenses").value(30.00))
                .andExpect(jsonPath("$.summary.debtPaymentsReceived").value(0.00));

        WeeklyClosing previous = closings.save(WeeklyClosing.builder().owner(first).weekYear(2026).weekNumber(46)
                .weekStart(LocalDate.of(2026, 11, 9)).weekEnd(LocalDate.of(2026, 11, 15))
                .status(WeeklyClosingStatus.OWNER_CLOSED).build());
        snapshots.save(WeeklyClosingPochi.builder().weeklyClosing(previous).pochi(firstPochi).build());
        mvc.perform(get("/api/reports/weekly/history").param("size", "1").with(authentication(auth(second))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].expenses").value(30.00))
                .andExpect(jsonPath("$.content[0].debtPaymentsReceived").value(0.00));
    }

    @Test
    void debtPageLoadsOwnersWithThePage() {
        entityManager.flush();
        entityManager.clear();

        var page = debts.findAll((Specification<DriverDebt>) (root, query, builder) -> builder.conjunction(),
                PageRequest.of(0, 20));
        var persistence = entityManager.getEntityManagerFactory().getPersistenceUnitUtil();
        assertThat(page.getTotalElements()).isEqualTo(3);
        assertThat(page.getContent()).allSatisfy(debt -> assertThat(persistence.isLoaded(debt, "owner")).isTrue());
    }

    @Test
    void specialFinancialRulesDoNotInferOwnershipFromActors() throws Exception {
        mvc.perform(get("/api/expenses/{id}", globalExpense.getId()).with(authentication(auth(admin))))
                .andExpect(status().isOk());
        mvc.perform(get("/api/expenses").with(authentication(auth(admin))).param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(3));
        mvc.perform(get("/api/expenses").param("pochiId", firstPochi.getId().toString())
                        .with(authentication(auth(second))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/driver-debts/{id}", firstDebt.getId()).with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.createdById").value(second.getId()));
        mvc.perform(get("/api/driver-debts/{id}", secondDebt.getId()).with(authentication(auth(first))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/driver-debts/{id}", firstDebt.getId()).with(authentication(auth(second))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/driver-debts/{id}/payments", unlinkedDebt.getId())
                        .with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/driver-debts/{id}/payments", unlinkedDebt.getId())
                        .with(authentication(auth(admin))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(post("/api/driver-debts/{id}/payments", firstDebt.getId())
                        .with(authentication(auth(first))).with(csrf()))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/expenses").with(authentication(auth(first))).with(csrf()))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/reports/weekly/2026/47").with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.summary.expenses").value(10.00))
                .andExpect(jsonPath("$.summary.debtPaymentsReceived").value(12.00))
                .andExpect(jsonPath("$.independentDebtPayments.length()").value(1));
    }

    @Test
    void operationalResourcesAndCountsUseCurrentOwnershipAtQueryTime() throws Exception {
        Pochi otherPochi = secondDebt.getSettlement().getPochi();
        Driver driver = firstDebt.getDriver();
        LocalDate date = LocalDate.of(2026, 11, 10);
        PochiAssignment ownAssignment = assignments.save(PochiAssignment.builder().pochi(firstPochi)
                .driver(driver).assignmentDate(date).shift(Shift.MORNING).createdBy(second).build());
        PochiAssignment otherAssignment = assignments.save(PochiAssignment.builder().pochi(otherPochi)
                .driver(driver).assignmentDate(date.plusDays(1)).shift(Shift.MORNING).createdBy(first).build());
        PochiDailyStatus ownStatus = dailyStatuses.save(PochiDailyStatus.builder().pochi(firstPochi)
                .statusDate(date).status(PochiDailyStatusType.DAY_OFF).createdBy(second).build());
        PochiDailyStatus otherStatus = dailyStatuses.save(PochiDailyStatus.builder().pochi(otherPochi)
                .statusDate(date).status(PochiDailyStatusType.DAY_OFF).createdBy(first).build());
        AdministrationFeeRule rule = feeRules.save(AdministrationFeeRule.builder().validFrom(date)
                .oneShiftAmount(BigDecimal.ONE).twoShiftsAmount(BigDecimal.TWO).build());
        AdministrationCharge ownCharge = charges.save(charge(firstPochi, second, rule, date));
        AdministrationCharge otherCharge = charges.save(charge(otherPochi, first, rule, date));

        assertScopedResource("/api/pochi-assignments", ownAssignment.getId(), otherAssignment.getId());
        assertScopedResource("/api/pochi-daily-statuses", ownStatus.getId(), otherStatus.getId());
        assertScopedResource("/api/administration-charges", ownCharge.getId(), otherCharge.getId());
        assertScopedResource("/api/settlements", firstDebt.getSettlement().getId(),
                secondDebt.getSettlement().getId());
        mvc.perform(get("/api/drivers/{id}", driver.getId()).with(authentication(auth(first))))
                .andExpect(status().isOk());

        firstPochi.setOwner(second);
        pochis.saveAndFlush(firstPochi);
        for (String path : new String[]{"/api/pochi-assignments", "/api/pochi-daily-statuses",
                "/api/administration-charges", "/api/settlements"}) {
            mvc.perform(get(path).param("size", "1").with(authentication(auth(first))))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
            mvc.perform(get(path).param("size", "1").with(authentication(auth(second))))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2));
        }
        mvc.perform(get("/api/drivers/{id}", driver.getId()).with(authentication(auth(first))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/drivers/{id}", driver.getId()).with(authentication(auth(second))))
                .andExpect(status().isOk());
    }

    @Test
    void financialAuditActorsComeFromAuthenticatedUserRatherThanRequestBody() throws Exception {
        int expenseTypeId = firstExpense.getExpenseType().getId();
        mvc.perform(post("/api/expenses").with(authentication(auth(admin))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"expenseTypeId\":" + expenseTypeId + ",\"pochiId\":" + firstPochi.getId()
                                + ",\"amount\":10,\"expenseDate\":\"2026-11-23\",\"paidByUserId\":"
                                + first.getId() + ",\"registeredByUserId\":" + first.getId() + "}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.paidByUserId").value(admin.getId()))
                .andExpect(jsonPath("$.registeredByUserId").value(admin.getId()));
        mvc.perform(post("/api/driver-debts").with(authentication(auth(admin))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"driverId\":" + firstDebt.getDriver().getId() + ",\"ownerId\":"
                                + second.getId() + ",\"amount\":10,"
                                + "\"description\":\"test\",\"debtDate\":\"2026-11-16\",\"createdById\":"
                                + first.getId() + "}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.createdById").value(admin.getId()));
        mvc.perform(post("/api/driver-debts/{id}/payments", secondDebt.getId())
                        .with(authentication(auth(admin))).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":5,\"paymentDate\":\"2026-11-16\",\"createdById\":"
                                + first.getId() + "}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.createdById").value(admin.getId()));
    }

    @Test
    void cancelledPartialDebtKeepsHistoricalPaymentsInDetailAndHistory() throws Exception {
        firstDebt.setStatus(DriverDebtStatus.PARTIALLY_PAID);
        debts.saveAndFlush(firstDebt);
        mvc.perform(patch("/api/driver-debts/{id}/cancel", firstDebt.getId())
                        .with(authentication(auth(admin))).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cancellationReason\":\"Correction\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.paidAmount").value(5.00))
                .andExpect(jsonPath("$.remainingAmount").value(10.00))
                .andExpect(jsonPath("$.collectibleAmount").value(0));
        mvc.perform(post("/api/driver-debts/{id}/payments", firstDebt.getId())
                        .with(authentication(auth(admin))).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":1,\"paymentDate\":\"2026-11-23\"}"))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/reports/weekly/2026/47").with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.summary.debtPaymentsReceived").value(12.00))
                .andExpect(jsonPath("$.summary.newDriverDebts").value(30.00))
                .andExpect(jsonPath("$.pochis[0].debtsGenerated[0].status").value("CANCELLED"))
                .andExpect(jsonPath("$.independentDebts.length()").value(1))
                .andExpect(jsonPath("$.independentDebtPayments[0].origin").doesNotExist());
        mvc.perform(get("/api/reports/weekly/history").with(authentication(auth(first))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].debtPaymentsReceived").value(12.00));
        mvc.perform(patch("/api/driver-debts/{id}/cancel", unlinkedDebt.getId())
                        .with(authentication(auth(first))).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cancellationReason\":\"No permission\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void independentMovementsRespectOwnersClosedWeekAndReopening() throws Exception {
        String create = "{\"driverId\":" + firstDebt.getDriver().getId() + ",\"ownerId\":" + first.getId()
                + ",\"amount\":10,\"description\":\"test\",\"debtDate\":\"2026-11-16\"}";
        mvc.perform(post("/api/driver-debts").with(authentication(auth(admin))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(create))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/driver-debts/{id}/payments", unlinkedDebt.getId())
                        .with(authentication(auth(admin))).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":1,\"paymentDate\":\"2026-11-16\"}"))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/driver-debts/{id}/payments", unlinkedDebt.getId())
                        .with(authentication(auth(admin))).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":1,\"paymentDate\":\"2026-11-23\"}"))
                .andExpect(status().isCreated());
        closing.setStatus(WeeklyClosingStatus.OPEN);
        closings.saveAndFlush(closing);
        mvc.perform(post("/api/driver-debts").with(authentication(auth(admin))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(create))
                .andExpect(status().isCreated());
    }

    @Test
    void cancellationUsesCurrentBusinessWeekRatherThanDebtOriginWeek() throws Exception {
        LocalDate today = LocalDate.now(ZoneId.of("UTC"));
        LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        WeeklyClosing currentClosing = monday.equals(closing.getWeekStart()) ? closing
                : closings.saveAndFlush(WeeklyClosing.builder().owner(first)
                        .weekStart(monday).weekEnd(monday.plusDays(6))
                        .weekYear(today.get(IsoFields.WEEK_BASED_YEAR))
                        .weekNumber(today.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR))
                        .status(WeeklyClosingStatus.ADMIN_CLOSED).build());
        var cancel = patch("/api/driver-debts/{id}/cancel", unlinkedDebt.getId())
                .with(authentication(auth(admin))).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"cancellationReason\":\"Correction\"}");
        mvc.perform(cancel).andExpect(status().isConflict());
        currentClosing.setStatus(WeeklyClosingStatus.OPEN);
        closings.saveAndFlush(currentClosing);
        mvc.perform(cancel).andExpect(status().isOk()).andExpect(jsonPath("$.collectibleAmount").value(0));
    }

    @Test
    void linkedDebtRequiresMatchingHistoricalOwnerAndDriver() throws Exception {
        String base = "\"driverId\":" + firstDebt.getDriver().getId() + ",\"settlementId\":"
                + firstDebt.getSettlement().getId()
                + ",\"amount\":10,\"description\":\"test\",\"debtDate\":\"2026-11-23\"";
        mvc.perform(post("/api/driver-debts").with(authentication(auth(admin))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{" + base + ",\"ownerId\":" + first.getId() + "}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.ownerId").value(first.getId()));
        mvc.perform(post("/api/driver-debts").with(authentication(auth(admin))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{" + base + ",\"ownerId\":" + second.getId() + "}"))
                .andExpect(status().isConflict());
    }

    private void assertScopedResource(String path, Integer ownId, Integer otherId) throws Exception {
        mvc.perform(get(path + "/{id}", ownId).with(authentication(auth(first)))).andExpect(status().isOk());
        mvc.perform(get(path + "/{id}", otherId).with(authentication(auth(first)))).andExpect(status().isNotFound());
        mvc.perform(get(path).param("size", "1").with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(path).param("size", "1").with(authentication(auth(admin))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2));
    }

    private AdministrationCharge charge(Pochi pochi, User creator, AdministrationFeeRule rule, LocalDate date) {
        return AdministrationCharge.builder().pochi(pochi).createdBy(creator).administrationFeeRule(rule)
                .chargeDate(date).shiftCount((short) 1).suggestedAmount(BigDecimal.ONE).amount(BigDecimal.ONE).build();
    }

    @Test
    void ownerCloseUsesAuthenticatedActorAndEnforcesOwnershipAndSequence() throws Exception {
        User actor = users.save(user("closer"));
        Pochi pochi = pochis.save(Pochi.builder().economicNumber("P-103").owner(actor).build());
        WeeklyClosing earlier = closingFor(actor, pochi, 45, WeeklyClosingStatus.ADMIN_CLOSED);
        WeeklyClosing later = closingFor(actor, pochi, 46, WeeklyClosingStatus.ADMIN_CLOSED);
        WeeklyClosing open = closingFor(actor, pochi, 44, WeeklyClosingStatus.OPEN);

        mvc.perform(post("/api/weekly-closings/{id}/owner-close", earlier.getId())
                        .with(authentication(auth(admin))).with(csrf()))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/weekly-closings/{id}/owner-close", earlier.getId())
                        .with(authentication(auth(first))).with(csrf()))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/weekly-closings/{id}/owner-close", open.getId())
                        .with(authentication(auth(actor))).with(csrf()))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/weekly-closings/{id}/owner-close", earlier.getId())
                        .with(authentication(auth(actor))).with(csrf()))
                .andExpect(status().isConflict());
        open.setStatus(WeeklyClosingStatus.OWNER_CLOSED);
        closings.saveAndFlush(open);
        mvc.perform(post("/api/weekly-closings/{id}/owner-close", later.getId())
                        .with(authentication(auth(actor))).with(csrf()))
                .andExpect(status().isConflict());
        assertThat(closings.findById(later.getId()).orElseThrow().getStatus())
                .isEqualTo(WeeklyClosingStatus.ADMIN_CLOSED);

        Instant before = Instant.now();
        mvc.perform(post("/api/weekly-closings/{id}/owner-close", earlier.getId())
                        .with(authentication(auth(actor))).with(csrf())
                        .contentType("application/json")
                        .content("{\"ownerClosedById\":" + admin.getId()
                                + ",\"ownerClosedAt\":\"2000-01-01T00:00:00Z\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OWNER_CLOSED"))
                .andExpect(jsonPath("$.ownerClosedById").value(actor.getId()));
        Instant after = Instant.now();
        entityManager.flush();
        entityManager.clear();
        WeeklyClosing persisted = closings.findById(earlier.getId()).orElseThrow();
        assertThat(persisted.getOwnerClosedBy().getId()).isEqualTo(actor.getId());
        assertThat(persisted.getOwnerClosedAt()).isBetween(before.minusSeconds(1), after.plusSeconds(1));
        mvc.perform(post("/api/weekly-closings/{id}/owner-close", earlier.getId())
                        .with(authentication(auth(actor))).with(csrf()))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/weekly-closings/{id}/reopen", earlier.getId())
                        .with(authentication(auth(admin))).with(csrf())
                        .contentType("application/json").content("{\"reason\":\"correction\"}"))
                .andExpect(status().isConflict());
        mvc.perform(patch("/api/weekly-closings/{id}/comment", earlier.getId())
                        .with(authentication(auth(admin))).with(csrf())
                        .contentType("application/json").content("{\"closingComment\":\"changed\"}"))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/weekly-closings/{id}/owner-close", later.getId())
                        .with(authentication(auth(actor))).with(csrf()))
                .andExpect(status().isOk());
    }

    private WeeklyClosing closingFor(User owner, Pochi pochi, int week, WeeklyClosingStatus status) {
        LocalDate start = LocalDate.of(2026, 11, 2).plusWeeks(week - 45L);
        WeeklyClosing result = closings.save(WeeklyClosing.builder().owner(owner).weekYear(2026)
                .weekNumber(week).weekStart(start).weekEnd(start.plusDays(6)).status(status).build());
        snapshots.save(WeeklyClosingPochi.builder().weeklyClosing(result).pochi(pochi).build());
        return result;
    }

    private User user(String username) {
        return User.builder().name(username).username(username).passwordHash("hash")
                .role(UserRole.OWNER).active(true).build();
    }

    private Expense expense(ExpenseType type, Pochi pochi, User actor, String amount) {
        return Expense.builder().expenseType(type).pochi(pochi).paidByUser(actor).registeredByUser(actor)
                .expenseDate(LocalDate.of(2026, 11, 16)).amount(new BigDecimal(amount))
                .status(ExpenseStatus.ACTIVE).build();
    }

    private Settlement settlement(Driver driver, Pochi pochi) {
        return Settlement.builder().driver(driver).pochi(pochi).workDate(LocalDate.of(2026, 11, 16))
                .expectedAmount(new BigDecimal("50.00")).acceptedAmount(new BigDecimal("50.00")).build();
    }

    private DriverDebt debt(Driver driver, Settlement settlement, User owner) {
        return DriverDebt.builder().driver(driver).owner(owner).settlement(settlement).amount(new BigDecimal("15.00"))
                .status(DriverDebtStatus.PENDING).description("Test debt")
                .debtDate(LocalDate.of(2026, 11, 16)).build();
    }

    private UsernamePasswordAuthenticationToken auth(User user) {
        var principal = new AuthenticatedPrincipal(user);
        return UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities());
    }
}
