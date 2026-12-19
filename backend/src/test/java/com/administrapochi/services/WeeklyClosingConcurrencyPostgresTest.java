package com.administrapochi.services;

import com.administrapochi.configurations.AuthenticatedPrincipal;
import com.administrapochi.exceptions.WeeklyClosingConflictException;
import com.administrapochi.models.dtos.driverdebts.DriverDebtCreateRequest;
import com.administrapochi.models.dtos.driverdebts.DriverDebtPaymentCreateRequest;
import com.administrapochi.models.dtos.expenses.CancelExpenseRequest;
import com.administrapochi.models.dtos.expenses.CreateExpenseRequest;
import com.administrapochi.models.dtos.weeklyclosings.WeeklyClosingReopenRequest;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.sql.DriverManager;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.time.temporal.WeekFields;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@EnabledIfEnvironmentVariable(named = "WEEKLY_CONCURRENCY_ENABLED", matches = "true")
@SpringBootTest(properties = {
        "spring.jpa.hibernate.ddl-auto=validate",
        "spring.jpa.show-sql=false",
        "financial.business-zone=UTC",
        "security.remember-me.key=weekly-concurrency-test-only"
})
class WeeklyClosingConcurrencyPostgresTest {

    private static final String DATABASE = "weekly_closing_concurrency_test";
    private static final String USER = "weekly_test";
    private static final String PASSWORD = "weekly_test_password";
    private static final int TIMEOUT_SECONDS = 15;

    @Autowired JdbcTemplate jdbc;
    @Autowired TransactionTemplate tx;
    @Autowired WeeklyClosingServiceImpl closingService;
    @Autowired ExpenseServiceImpl expenseService;
    @Autowired DriverDebtServiceImpl debtService;

    private LocalDate week;
    private User admin;
    private User ownerA;
    private int pochiA;
    private int pochiB;
    private int closingA;
    private int closingB;
    private int driverA;
    private int settlementA;
    private int expenseType;
    private int expense;
    private int debt;

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) throws Exception {
        String port = System.getenv("WEEKLY_CONCURRENCY_PORT");
        String token = System.getenv("WEEKLY_CONCURRENCY_TOKEN");
        if (port == null || !port.matches("[0-9]{2,5}") || token == null
                || !token.matches("[a-f0-9]{32}")) {
            throw new IllegalStateException("Use the isolated Docker test runner.");
        }
        String url = "jdbc:postgresql://127.0.0.1:" + port + "/" + DATABASE
                + "?ApplicationName=weekly_concurrency_test&connectTimeout=5";
        try (var connection = DriverManager.getConnection(url, USER, PASSWORD);
             var statement = connection.prepareStatement(
                     "SELECT current_database(), current_user, token FROM public.weekly_test_identity")) {
            try (var rows = statement.executeQuery()) {
                if (!rows.next() || !DATABASE.equals(rows.getString(1))
                        || !USER.equals(rows.getString(2)) || !token.equals(rows.getString(3))
                        || rows.next()) {
                    throw new IllegalStateException("Disposable database identity mismatch.");
                }
            }
        }
        registry.add("spring.datasource.url", () -> url);
        registry.add("spring.datasource.username", () -> USER);
        registry.add("spring.datasource.password", () -> PASSWORD);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "6");
        registry.add("spring.datasource.hikari.connection-init-sql", () -> "SET statement_timeout = '12s'");
    }

    @BeforeEach
    void seed() {
        week = LocalDate.now().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).minusWeeks(2);
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        int adminId = insert("INSERT INTO users(name,username,password_hash,role) VALUES (?,?,?,'ADMIN') RETURNING id",
                "Test admin", "admin" + suffix, "test-only");
        int ownerAId = insert("INSERT INTO users(name,username,password_hash,role) VALUES (?,?,?,'OWNER') RETURNING id",
                "Test owner A", "ownerA" + suffix, "test-only");
        int ownerBId = insert("INSERT INTO users(name,username,password_hash,role) VALUES (?,?,?,'OWNER') RETURNING id",
                "Test owner B", "ownerB" + suffix, "test-only");
        admin = actor(adminId, UserRole.ADMIN);
        ownerA = actor(ownerAId, UserRole.OWNER);
        pochiA = insert("INSERT INTO pochis(economic_number,owner_id) VALUES (?,?) RETURNING id",
                "A" + suffix, ownerAId);
        pochiB = insert("INSERT INTO pochis(economic_number,owner_id) VALUES (?,?) RETURNING id",
                "B" + suffix, ownerBId);
        driverA = driver("A" + suffix);
        int driverB = driver("B" + suffix);
        settlementA = completeWeek(pochiA, driverA, adminId);
        completeWeek(pochiB, driverB, adminId);
        closingA = closing(ownerAId, pochiA);
        closingB = closing(ownerBId, pochiB);
        expenseType = insert("INSERT INTO expense_types(code,name) VALUES (?,?) RETURNING id",
                "type" + suffix, "Test expense " + suffix);
        expense = insert("INSERT INTO expenses(expense_type_id,pochi_id,amount,expense_date,"
                        + "paid_by_user_id,registered_by_user_id) VALUES (?,?,50,?,?,?) RETURNING id",
                expenseType, pochiA, week, adminId, adminId);
        debt = insert("INSERT INTO driver_debts(driver_id,owner_id,settlement_id,amount,description,debt_date,created_by) "
                        + "VALUES (?,?,?,100,'synthetic debt',?,?) RETURNING id",
                driverA, ownerAId, settlementA, week, adminId);
    }

    enum Movement { EXPENSE_CREATE, DEBT_CREATE, PAYMENT, EXPENSE_CANCEL, DEBT_CANCEL }

    @ParameterizedTest
    @EnumSource(value = Movement.class, names = "DEBT_CANCEL", mode = EnumSource.Mode.EXCLUDE)
    void closingCommitsFirstAndRejectsMovement(Movement movement) throws Exception {
        runOrdered(() -> closingService.closeByAdmin(closingA), () -> move(movement), true);
        assertState(movement, false);
    }

    @ParameterizedTest
    @EnumSource(value = Movement.class, names = "DEBT_CANCEL", mode = EnumSource.Mode.EXCLUDE)
    void movementCommitsFirstAndClosingWaits(Movement movement) throws Exception {
        runOrdered(() -> move(movement), () -> closingService.closeByAdmin(closingA), false);
        assertState(movement, true);
    }

    @Test
    void differentOwnersDoNotBlockEachOther() throws Exception {
        CountDownLatch held = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            Future<?> first = executor.submit(() -> inTransaction(admin, () -> {
                closingService.closeByAdmin(closingA);
                held.countDown();
                await(release);
            }));
            try {
                assertTrue(held.await(TIMEOUT_SECONDS, TimeUnit.SECONDS));
                Future<?> other = executor.submit(() -> inTransaction(admin,
                        () -> expenseService.create(expenseRequest(pochiB, week))));
                other.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            } finally {
                release.countDown();
            }
            first.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
        }
        assertThat(status(closingA)).isEqualTo("ADMIN_CLOSED");
        assertThat(status(closingB)).isEqualTo("OPEN");
        assertThat(count("SELECT count(*) FROM expenses WHERE pochi_id=?", pochiB)).isEqualTo(1);
    }

    @Test
    void paymentInOpenWeekForDebtFromClosedWeekIsAllowed() {
        inTransaction(admin, () -> closingService.closeByAdmin(closingA));
        inTransaction(admin, () -> debtService.registerPayment(debt, paymentRequest(week.plusWeeks(1))));
        assertThat(status(closingA)).isEqualTo("ADMIN_CLOSED");
        assertThat(count("SELECT count(*) FROM driver_debt_payments WHERE driver_debt_id=?", debt)).isEqualTo(1);
        assertThat(paid()).isEqualByComparingTo("25.00");
    }

    @Test
    void cancellationInOpenWeekForDebtFromClosedWeekIsAllowed() {
        inTransaction(admin, () -> closingService.closeByAdmin(closingA));
        inTransaction(admin, () -> debtService.cancel(debt, "Synthetic cancellation"));
        assertThat(jdbc.queryForObject("SELECT status FROM driver_debts WHERE id=?", String.class, debt))
                .isEqualTo("CANCELLED");
    }

    @Test
    void paymentAndCancellationAreSerializedAndPreservePayment() throws Exception {
        runOrdered(() -> debtService.registerPayment(debt, paymentRequest(week)),
                () -> debtService.cancel(debt, "Synthetic cancellation"), false);
        assertThat(paid()).isEqualByComparingTo("25.00");
        assertThat(jdbc.queryForObject("SELECT status FROM driver_debts WHERE id=?", String.class, debt))
                .isEqualTo("CANCELLED");
    }

    @Test
    void reopeningRestoresOperationsButOwnerCloseIsIrreversible() {
        inTransaction(admin, () -> closingService.closeByAdmin(closingA));
        WeeklyClosingReopenRequest request = new WeeklyClosingReopenRequest();
        request.setReason("Synthetic reopening");
        inTransaction(admin, () -> closingService.reopen(closingA, request));
        assertThat(status(closingA)).isEqualTo("OPEN");
        inTransaction(admin, () -> expenseService.create(expenseRequest(pochiA, week)));
        inTransaction(admin, () -> closingService.closeByAdmin(closingA));
        inTransaction(ownerA, () -> closingService.closeByOwner(closingA));
        assertThrows(WeeklyClosingConflictException.class,
                () -> inTransaction(admin, () -> closingService.reopen(closingA, request)));
        assertThrows(WeeklyClosingConflictException.class,
                () -> inTransaction(admin, () -> expenseService.create(expenseRequest(pochiA, week))));
        assertThat(status(closingA)).isEqualTo("OWNER_CLOSED");
        assertThat(count("SELECT count(*) FROM weekly_closing_reopens WHERE weekly_closing_id=?", closingA))
                .isEqualTo(1);
        assertThat(count("SELECT count(*) FROM expenses WHERE pochi_id=?", pochiA)).isEqualTo(2);
    }

    private void runOrdered(Runnable firstAction, Runnable secondAction, boolean expectRejection) throws Exception {
        CountDownLatch held = new CountDownLatch(1);
        CountDownLatch started = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            Future<?> first = executor.submit(() -> inTransaction(admin, () -> {
                firstAction.run();
                held.countDown();
                await(release);
            }));
            Future<?> second = null;
            try {
                assertTrue(held.await(TIMEOUT_SECONDS, TimeUnit.SECONDS), "first transaction did not acquire locks");
                second = executor.submit(() -> inTransaction(admin, () -> {
                    started.countDown();
                    secondAction.run();
                }));
                assertTrue(started.await(TIMEOUT_SECONDS, TimeUnit.SECONDS));
                waitForBlockedTransaction(second);
            } finally {
                release.countDown();
            }
            first.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            if (expectRejection) {
                Future<?> rejected = second;
                ExecutionException error = assertThrows(ExecutionException.class,
                        () -> rejected.get(TIMEOUT_SECONDS, TimeUnit.SECONDS));
                assertThat(error.getCause()).isInstanceOf(WeeklyClosingConflictException.class);
            } else {
                second.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            }
        }
    }

    private void waitForBlockedTransaction(Future<?> second) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(8);
        while (System.nanoTime() < deadline) {
            if (second.isDone()) {
                second.get();
                throw new AssertionError("Second operation completed instead of waiting for the lock");
            }
            Integer waiting = jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity "
                    + "WHERE datname=current_database() AND application_name='weekly_concurrency_test' "
                    + "AND wait_event_type='Lock' AND cardinality(pg_blocking_pids(pid))>0",
                    Integer.class);
            if (waiting != null && waiting > 0) {
                return;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("Did not observe the second transaction waiting for a PostgreSQL lock");
    }

    private void move(Movement movement) {
        switch (movement) {
            case EXPENSE_CREATE -> expenseService.create(expenseRequest(pochiA, week));
            case DEBT_CREATE -> {
                DriverDebtCreateRequest request = new DriverDebtCreateRequest();
                request.setDriverId(driverA);
                request.setOwnerId(ownerA.getId());
                request.setSettlementId(settlementA);
                request.setAmount(new BigDecimal("40.00"));
                request.setDescription("synthetic debt");
                request.setDebtDate(week);
                debtService.create(request);
            }
            case PAYMENT -> debtService.registerPayment(debt, paymentRequest(week));
            case EXPENSE_CANCEL -> {
                CancelExpenseRequest request = new CancelExpenseRequest();
                request.setCancellationReason("Synthetic cancellation");
                expenseService.cancel(expense, request);
            }
            case DEBT_CANCEL -> debtService.cancel(debt, "Synthetic cancellation");
        }
    }

    private void assertState(Movement movement, boolean moved) {
        assertThat(status(closingA)).isEqualTo("ADMIN_CLOSED");
        assertThat(status(closingB)).isEqualTo("OPEN");
        assertThat(count("SELECT count(*) FROM expenses WHERE pochi_id=?", pochiA))
                .isEqualTo(movement == Movement.EXPENSE_CREATE && moved ? 2 : 1);
        assertThat(count("SELECT count(*) FROM driver_debts WHERE settlement_id=?", settlementA))
                .isEqualTo(movement == Movement.DEBT_CREATE && moved ? 2 : 1);
        assertThat(count("SELECT count(*) FROM driver_debt_payments WHERE driver_debt_id=?", debt))
                .isEqualTo(movement == Movement.PAYMENT && moved ? 1 : 0);
        assertThat(paid()).isEqualByComparingTo(movement == Movement.PAYMENT && moved ? "25.00" : "0");
        assertThat(jdbc.queryForObject("SELECT status FROM expenses WHERE id=?", String.class, expense))
                .isEqualTo(movement == Movement.EXPENSE_CANCEL && moved ? "CANCELLED" : "ACTIVE");
        assertThat(jdbc.queryForObject("SELECT status FROM driver_debts WHERE id=?", String.class, debt))
                .isEqualTo(movement == Movement.DEBT_CANCEL && moved ? "CANCELLED"
                        : movement == Movement.PAYMENT && moved ? "PARTIALLY_PAID" : "PENDING");
        assertThat(count("SELECT count(*) FROM driver_debt_payments p LEFT JOIN driver_debts d "
                + "ON d.id=p.driver_debt_id WHERE d.id IS NULL")).isZero();
    }

    private int completeWeek(int pochi, int driver, int actor) {
        int firstSettlement = 0;
        for (int day = 0; day < 7; day++) {
            LocalDate date = week.plusDays(day);
            int assignment = insert("INSERT INTO pochi_assignments(assignment_date,pochi_id,driver_id,shift,created_by) "
                    + "VALUES (?,?,?,'MORNING',?) RETURNING id", date, pochi, driver, actor);
            int settlement = insert("INSERT INTO settlements(driver_id,pochi_id,work_date,expected_amount,"
                    + "accepted_amount,created_by) VALUES (?,?,?,100,100,?) RETURNING id",
                    driver, pochi, date, actor);
            jdbc.update("INSERT INTO settlement_assignments(settlement_id,pochi_assignment_id) VALUES (?,?)",
                    settlement, assignment);
            if (day == 0) firstSettlement = settlement;
        }
        return firstSettlement;
    }

    private int closing(int owner, int pochi) {
        WeekFields iso = WeekFields.ISO;
        int id = insert("INSERT INTO weekly_closings(owner_id,week_year,week_number,week_start,week_end,status) "
                        + "VALUES (?,?,?,?,?,'OPEN') RETURNING id", owner,
                week.get(iso.weekBasedYear()), week.get(iso.weekOfWeekBasedYear()), week, week.plusDays(6));
        jdbc.update("INSERT INTO weekly_closing_pochis(weekly_closing_id,pochi_id) VALUES (?,?)", id, pochi);
        return id;
    }

    private int driver(String suffix) {
        String curp = (suffix + "012345678901234567").substring(0, 18);
        return insert("INSERT INTO drivers(first_name,first_last_name,curp,blood_type) "
                + "VALUES ('Test','Driver',?,'O_POSITIVE') RETURNING id", curp);
    }

    private int insert(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    private long count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Long.class, args);
    }

    private String status(int id) {
        return jdbc.queryForObject("SELECT status FROM weekly_closings WHERE id=?", String.class, id);
    }

    private BigDecimal paid() {
        return jdbc.queryForObject("SELECT coalesce(sum(amount),0) FROM driver_debt_payments "
                + "WHERE driver_debt_id=?", BigDecimal.class, debt);
    }

    private static User actor(int id, UserRole role) {
        return User.builder().id(id).username("synthetic").passwordHash("test-only").role(role).active(true).build();
    }

    private CreateExpenseRequest expenseRequest(int pochi, LocalDate date) {
        CreateExpenseRequest request = new CreateExpenseRequest();
        request.setExpenseTypeId(expenseType);
        request.setPochiId(pochi);
        request.setAmount(new BigDecimal("20.00"));
        request.setExpenseDate(date);
        return request;
    }

    private DriverDebtPaymentCreateRequest paymentRequest(LocalDate date) {
        DriverDebtPaymentCreateRequest request = new DriverDebtPaymentCreateRequest();
        request.setAmount(new BigDecimal("25.00"));
        request.setPaymentDate(date);
        return request;
    }

    private void inTransaction(User actor, Runnable action) {
        var principal = new AuthenticatedPrincipal(actor);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        try {
            tx.executeWithoutResult(status -> action.run());
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    private static void await(CountDownLatch latch) {
        try {
            if (!latch.await(TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
                throw new AssertionError("Transaction barrier timed out");
            }
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Transaction barrier interrupted", exception);
        }
    }
}
