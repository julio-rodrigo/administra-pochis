-- =========================================================
-- AdministraPochi - Clean PostgreSQL baseline
-- Recreates the public schema from zero.
-- WARNING: Removes every object and all data in public.
-- =========================================================

BEGIN;

DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO public;

-- =========================================================
-- USERS
-- =========================================================
CREATE TABLE users (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    username VARCHAR(50) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    phone VARCHAR(20),
    role VARCHAR(15) NOT NULL DEFAULT 'OWNER',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_users_username UNIQUE (username),
    CONSTRAINT chk_users_role CHECK (role IN ('ADMIN', 'OWNER'))
);

-- =========================================================
-- POCHIS
-- =========================================================
CREATE TABLE pochis (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    economic_number VARCHAR(10) NOT NULL,
    license_plate VARCHAR(10),
    union_name VARCHAR(15) NOT NULL DEFAULT 'UNTRAC',
    owner_id INTEGER NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_pochis_economic_number UNIQUE (economic_number),
    CONSTRAINT uk_pochis_license_plate UNIQUE (license_plate),
    CONSTRAINT fk_pochis_owner FOREIGN KEY (owner_id) REFERENCES users(id)
);
CREATE INDEX idx_pochis_owner_id ON pochis(owner_id);

-- =========================================================
-- DRIVER TYPES
-- Kept as PostgreSQL enums because the existing Java/DB model uses them.
-- =========================================================
CREATE TYPE driver_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE blood_type AS ENUM (
    'A_POSITIVE', 'A_NEGATIVE', 'B_POSITIVE', 'B_NEGATIVE',
    'AB_POSITIVE', 'AB_NEGATIVE', 'O_POSITIVE', 'O_NEGATIVE'
);

-- =========================================================
-- DRIVERS
-- =========================================================
CREATE TABLE drivers (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    first_name VARCHAR(40) NOT NULL,
    first_last_name VARCHAR(40) NOT NULL,
    second_last_name VARCHAR(40),
    curp VARCHAR(18) NOT NULL,
    blood_type blood_type NOT NULL,
    employment_status driver_status NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    CONSTRAINT uk_drivers_curp UNIQUE (curp),
    CONSTRAINT chk_drivers_curp_length CHECK (char_length(curp) = 18),
    CONSTRAINT chk_drivers_deleted_at CHECK (
        (deleted = FALSE AND deleted_at IS NULL)
        OR (deleted = TRUE AND deleted_at IS NOT NULL)
    )
);

CREATE TABLE driver_licenses (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    driver_id INTEGER NOT NULL,
    license_type VARCHAR(20) NOT NULL DEFAULT 'C4',
    license_number VARCHAR(50) NOT NULL,
    issued_at DATE NOT NULL,
    expires_at DATE NOT NULL,
    issuing_municipality VARCHAR(40) NOT NULL,
    current_license BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_driver_licenses_driver FOREIGN KEY (driver_id) REFERENCES drivers(id),
    CONSTRAINT uk_driver_licenses_number UNIQUE (license_number),
    CONSTRAINT chk_driver_license_dates CHECK (expires_at > issued_at)
);

CREATE TABLE driver_absences (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    driver_id INTEGER NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    reason VARCHAR(100),
    notes VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_driver_absences_driver FOREIGN KEY (driver_id) REFERENCES drivers(id),
    CONSTRAINT chk_driver_absence_dates CHECK (end_date >= start_date)
);

CREATE INDEX idx_drivers_employment_status ON drivers(employment_status) WHERE deleted = FALSE;
CREATE INDEX idx_drivers_name ON drivers(first_last_name, second_last_name, first_name) WHERE deleted = FALSE;
CREATE INDEX idx_driver_licenses_driver ON driver_licenses(driver_id);
CREATE INDEX idx_driver_licenses_expiration ON driver_licenses(expires_at) WHERE current_license = TRUE;
CREATE UNIQUE INDEX uk_driver_current_license ON driver_licenses(driver_id) WHERE current_license = TRUE;
CREATE INDEX idx_driver_absences_driver_dates ON driver_absences(driver_id, start_date, end_date);

-- =========================================================
-- POCHI ASSIGNMENTS
-- Audit columns are included directly; no ALTER TABLE is required.
-- =========================================================
CREATE TABLE pochi_assignments (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    assignment_date DATE NOT NULL,
    pochi_id INTEGER NOT NULL,
    driver_id INTEGER NOT NULL,
    shift VARCHAR(20) NOT NULL,
    notes VARCHAR(500),
    created_by INTEGER,
    updated_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pochi_assignments_pochi FOREIGN KEY (pochi_id) REFERENCES pochis(id),
    CONSTRAINT fk_pochi_assignments_driver FOREIGN KEY (driver_id) REFERENCES drivers(id),
    CONSTRAINT fk_pochi_assignments_created_by FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT fk_pochi_assignments_updated_by FOREIGN KEY (updated_by) REFERENCES users(id),
    CONSTRAINT chk_pochi_assignments_shift CHECK (shift IN ('MORNING', 'AFTERNOON')),
    CONSTRAINT uq_pochi_assignment_date_pochi_shift UNIQUE (assignment_date, pochi_id, shift),
    CONSTRAINT uq_pochi_assignment_date_driver_shift UNIQUE (assignment_date, driver_id, shift)
);
CREATE INDEX idx_pochi_assignments_date ON pochi_assignments(assignment_date);
CREATE INDEX idx_pochi_assignments_pochi ON pochi_assignments(pochi_id);
CREATE INDEX idx_pochi_assignments_driver ON pochi_assignments(driver_id);
CREATE INDEX idx_pochi_assignments_driver_date ON pochi_assignments(driver_id, assignment_date);

-- =========================================================
-- SETTLEMENT RULES AND SETTLEMENTS
-- =========================================================
CREATE TABLE settlement_rules (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pochi_id INTEGER,
    shift_count SMALLINT NOT NULL,
    amount NUMERIC(10,2) NOT NULL,
    valid_from DATE NOT NULL,
    valid_to DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_settlement_rules_pochi FOREIGN KEY (pochi_id) REFERENCES pochis(id),
    CONSTRAINT chk_settlement_rules_shift_count CHECK (shift_count IN (1, 2)),
    CONSTRAINT chk_settlement_rules_amount CHECK (amount > 0),
    CONSTRAINT chk_settlement_rules_valid_dates CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE INDEX idx_settlement_rules_lookup ON settlement_rules(pochi_id, shift_count, valid_from, valid_to);

CREATE TABLE settlements (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    driver_id INTEGER NOT NULL,
    pochi_id INTEGER NOT NULL,
    work_date DATE NOT NULL,
    expected_amount NUMERIC(10,2) NOT NULL,
    accepted_amount NUMERIC(10,2) NOT NULL,
    adjustment_reason VARCHAR(255),
    notes VARCHAR(500),
    created_by INTEGER NOT NULL,
    modified_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_settlements_driver FOREIGN KEY (driver_id) REFERENCES drivers(id),
    CONSTRAINT fk_settlements_pochi FOREIGN KEY (pochi_id) REFERENCES pochis(id),
    CONSTRAINT fk_settlements_created_by FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT fk_settlements_modified_by FOREIGN KEY (modified_by) REFERENCES users(id),
    CONSTRAINT chk_settlements_expected_amount CHECK (expected_amount >= 0),
    CONSTRAINT chk_settlements_accepted_amount CHECK (accepted_amount >= 0),
    CONSTRAINT chk_settlements_adjustment_reason CHECK (
        accepted_amount = expected_amount OR NULLIF(TRIM(adjustment_reason), '') IS NOT NULL
    )
);
CREATE INDEX idx_settlements_driver_work_date ON settlements(driver_id, work_date);
CREATE INDEX idx_settlements_pochi_work_date ON settlements(pochi_id, work_date);

CREATE TABLE settlement_assignments (
    settlement_id INTEGER NOT NULL,
    pochi_assignment_id INTEGER NOT NULL,
    CONSTRAINT pk_settlement_assignments PRIMARY KEY (settlement_id, pochi_assignment_id),
    CONSTRAINT fk_settlement_assignments_settlement FOREIGN KEY (settlement_id) REFERENCES settlements(id),
    CONSTRAINT fk_settlement_assignments_assignment FOREIGN KEY (pochi_assignment_id) REFERENCES pochi_assignments(id),
    CONSTRAINT uq_settlement_assignments_assignment UNIQUE (pochi_assignment_id)
);

-- =========================================================
-- DRIVER DEBTS AND PAYMENTS
-- =========================================================
CREATE TABLE driver_debts (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    driver_id INTEGER NOT NULL,
    settlement_id INTEGER,
    amount NUMERIC(10,2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    description VARCHAR(500) NOT NULL,
    debt_date DATE NOT NULL,
    created_by INTEGER NOT NULL,
    cancellation_reason VARCHAR(500),
    cancelled_at TIMESTAMPTZ,
    cancelled_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_driver_debts_driver FOREIGN KEY (driver_id) REFERENCES drivers(id),
    CONSTRAINT fk_driver_debts_settlement FOREIGN KEY (settlement_id) REFERENCES settlements(id),
    CONSTRAINT fk_driver_debts_created_by FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT fk_driver_debts_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES users(id),
    CONSTRAINT chk_driver_debts_amount CHECK (amount > 0),
    CONSTRAINT chk_driver_debts_status CHECK (status IN ('PENDING', 'PARTIALLY_PAID', 'PAID', 'CANCELLED')),
    CONSTRAINT chk_driver_debts_cancellation CHECK (
        (status = 'CANCELLED' AND NULLIF(TRIM(cancellation_reason), '') IS NOT NULL
         AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL)
        OR
        (status <> 'CANCELLED' AND cancellation_reason IS NULL
         AND cancelled_at IS NULL AND cancelled_by IS NULL)
    )
);

CREATE TABLE driver_debt_payments (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    driver_debt_id INTEGER NOT NULL,
    amount NUMERIC(10,2) NOT NULL,
    payment_date DATE NOT NULL,
    notes VARCHAR(500),
    created_by INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_driver_debt_payments_debt FOREIGN KEY (driver_debt_id) REFERENCES driver_debts(id),
    CONSTRAINT fk_driver_debt_payments_created_by FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT chk_driver_debt_payments_amount CHECK (amount > 0)
);
CREATE INDEX idx_driver_debts_driver_id ON driver_debts(driver_id);
CREATE INDEX idx_driver_debts_settlement_id ON driver_debts(settlement_id);
CREATE INDEX idx_driver_debts_status ON driver_debts(status);
CREATE INDEX idx_driver_debts_debt_date ON driver_debts(debt_date);
CREATE INDEX idx_driver_debt_payments_debt_id ON driver_debt_payments(driver_debt_id);
CREATE INDEX idx_driver_debt_payments_payment_date ON driver_debt_payments(payment_date);

-- =========================================================
-- ADMINISTRATION FEES AND CHARGES
-- =========================================================
CREATE TABLE administration_fee_rules (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pochi_id INTEGER,
    one_shift_amount NUMERIC(10,2) NOT NULL,
    two_shifts_amount NUMERIC(10,2) NOT NULL,
    valid_from DATE NOT NULL,
    valid_to DATE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_administration_fee_rules_pochi FOREIGN KEY (pochi_id) REFERENCES pochis(id),
    CONSTRAINT chk_administration_fee_rules_one_shift_amount CHECK (one_shift_amount >= 0),
    CONSTRAINT chk_administration_fee_rules_two_shifts_amount CHECK (two_shifts_amount >= 0),
    CONSTRAINT chk_administration_fee_rules_valid_dates CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE INDEX idx_administration_fee_rules_pochi_id ON administration_fee_rules(pochi_id);
CREATE INDEX idx_administration_fee_rules_validity ON administration_fee_rules(valid_from, valid_to);
CREATE INDEX idx_administration_fee_rules_pochi_validity ON administration_fee_rules(pochi_id, valid_from, valid_to);

CREATE TABLE administration_charges (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pochi_id INTEGER NOT NULL,
    charge_date DATE NOT NULL,
    administration_fee_rule_id INTEGER NOT NULL,
    shift_count SMALLINT NOT NULL,
    suggested_amount NUMERIC(10,2) NOT NULL,
    amount NUMERIC(10,2) NOT NULL,
    note TEXT,
    created_by INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_administration_charges_pochi FOREIGN KEY (pochi_id) REFERENCES pochis(id),
    CONSTRAINT fk_administration_charges_fee_rule FOREIGN KEY (administration_fee_rule_id) REFERENCES administration_fee_rules(id),
    CONSTRAINT fk_administration_charges_created_by FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT uq_administration_charges_pochi_date UNIQUE (pochi_id, charge_date),
    CONSTRAINT chk_administration_charges_shift_count CHECK (shift_count IN (1, 2)),
    CONSTRAINT chk_administration_charges_suggested_amount CHECK (suggested_amount > 0),
    CONSTRAINT chk_administration_charges_amount CHECK (amount > 0),
    CONSTRAINT chk_administration_charges_note CHECK (
        amount = suggested_amount OR NULLIF(TRIM(note), '') IS NOT NULL
    )
);

CREATE TABLE administration_charge_settlements (
    administration_charge_id INTEGER NOT NULL,
    settlement_id INTEGER NOT NULL,
    CONSTRAINT pk_administration_charge_settlements PRIMARY KEY (administration_charge_id, settlement_id),
    CONSTRAINT fk_administration_charge_settlements_charge FOREIGN KEY (administration_charge_id) REFERENCES administration_charges(id),
    CONSTRAINT fk_administration_charge_settlements_settlement FOREIGN KEY (settlement_id) REFERENCES settlements(id),
    CONSTRAINT uq_administration_charge_settlements_settlement UNIQUE (settlement_id)
);
CREATE INDEX idx_administration_charges_charge_date ON administration_charges(charge_date);
CREATE INDEX idx_administration_charges_created_by ON administration_charges(created_by);
CREATE INDEX idx_administration_charges_fee_rule ON administration_charges(administration_fee_rule_id);

-- =========================================================
-- EXPENSE TYPES AND EXPENSES
-- =========================================================
CREATE TABLE expense_types (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(255),
    requires_pochi BOOLEAN NOT NULL DEFAULT TRUE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_expense_types_code UNIQUE (code),
    CONSTRAINT uk_expense_types_name UNIQUE (name)
);

CREATE TABLE expenses (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    expense_type_id INTEGER NOT NULL,
    pochi_id INTEGER,
    amount NUMERIC(12,2) NOT NULL,
    expense_date DATE NOT NULL,
    paid_by_user_id INTEGER NOT NULL,
    registered_by_user_id INTEGER NOT NULL,
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    cancellation_reason TEXT,
    cancelled_at TIMESTAMPTZ,
    cancelled_by_user_id INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_expenses_expense_type FOREIGN KEY (expense_type_id) REFERENCES expense_types(id),
    CONSTRAINT fk_expenses_pochi FOREIGN KEY (pochi_id) REFERENCES pochis(id),
    CONSTRAINT fk_expenses_paid_by_user FOREIGN KEY (paid_by_user_id) REFERENCES users(id),
    CONSTRAINT fk_expenses_registered_by_user FOREIGN KEY (registered_by_user_id) REFERENCES users(id),
    CONSTRAINT fk_expenses_cancelled_by_user FOREIGN KEY (cancelled_by_user_id) REFERENCES users(id),
    CONSTRAINT chk_expenses_amount_positive CHECK (amount > 0),
    CONSTRAINT chk_expenses_status CHECK (status IN ('ACTIVE', 'CANCELLED')),
    CONSTRAINT chk_expenses_cancellation CHECK (
        (status = 'ACTIVE' AND cancellation_reason IS NULL AND cancelled_at IS NULL AND cancelled_by_user_id IS NULL)
        OR
        (status = 'CANCELLED' AND NULLIF(TRIM(cancellation_reason), '') IS NOT NULL
         AND cancelled_at IS NOT NULL AND cancelled_by_user_id IS NOT NULL)
    )
);
CREATE INDEX idx_expenses_expense_date ON expenses(expense_date);
CREATE INDEX idx_expenses_expense_type_id ON expenses(expense_type_id);
CREATE INDEX idx_expenses_pochi_id ON expenses(pochi_id);
CREATE INDEX idx_expenses_status ON expenses(status);

-- =========================================================
-- POCHI DAILY STATUS
-- =========================================================
CREATE TABLE pochi_daily_status (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pochi_id INTEGER NOT NULL,
    status_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL,
    comment VARCHAR(500),
    created_by INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by INTEGER,
    updated_at TIMESTAMPTZ,
    CONSTRAINT fk_pochi_daily_status_pochi FOREIGN KEY (pochi_id) REFERENCES pochis(id),
    CONSTRAINT fk_pochi_daily_status_created_by FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT fk_pochi_daily_status_updated_by FOREIGN KEY (updated_by) REFERENCES users(id),
    CONSTRAINT uq_pochi_daily_status_pochi_date UNIQUE (pochi_id, status_date),
    CONSTRAINT chk_pochi_daily_status_status CHECK (status IN ('DAY_OFF', 'UNION_REST', 'NOT_WORKED')),
    CONSTRAINT chk_pochi_daily_status_not_worked_comment CHECK (
        status <> 'NOT_WORKED' OR NULLIF(TRIM(comment), '') IS NOT NULL
    )
);
CREATE INDEX idx_pochi_daily_status_date ON pochi_daily_status(status_date);
CREATE INDEX idx_pochi_daily_status_status ON pochi_daily_status(status);

-- =========================================================
-- WEEKLY CLOSINGS
-- =========================================================
CREATE TABLE weekly_closings (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_id INTEGER NOT NULL,
    week_year INTEGER NOT NULL,
    week_number INTEGER NOT NULL,
    week_start DATE NOT NULL,
    week_end DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    closing_comment TEXT,
    admin_closed_by INTEGER,
    admin_closed_at TIMESTAMPTZ,
    owner_closed_by INTEGER,
    owner_closed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_weekly_closings_owner FOREIGN KEY (owner_id) REFERENCES users(id),
    CONSTRAINT fk_weekly_closings_admin_closed_by FOREIGN KEY (admin_closed_by) REFERENCES users(id),
    CONSTRAINT fk_weekly_closings_owner_closed_by FOREIGN KEY (owner_closed_by) REFERENCES users(id),
    CONSTRAINT uq_weekly_closings_owner_week UNIQUE (owner_id, week_year, week_number),
    CONSTRAINT chk_weekly_closings_week_number CHECK (week_number BETWEEN 1 AND 53),
    CONSTRAINT chk_weekly_closings_week_dates CHECK (week_end = week_start + 6),
    CONSTRAINT chk_weekly_closings_week_start_monday CHECK (EXTRACT(ISODOW FROM week_start) = 1),
    CONSTRAINT chk_weekly_closings_week_end_sunday CHECK (EXTRACT(ISODOW FROM week_end) = 7),
    CONSTRAINT chk_weekly_closings_status CHECK (status IN ('OPEN', 'ADMIN_CLOSED', 'OWNER_CLOSED')),
    CONSTRAINT chk_weekly_closings_admin_close CHECK (
        (status = 'OPEN' AND admin_closed_by IS NULL AND admin_closed_at IS NULL)
        OR
        (status IN ('ADMIN_CLOSED', 'OWNER_CLOSED') AND admin_closed_by IS NOT NULL AND admin_closed_at IS NOT NULL)
    ),
    CONSTRAINT chk_weekly_closings_owner_close CHECK (
        (status <> 'OWNER_CLOSED' AND owner_closed_by IS NULL AND owner_closed_at IS NULL)
        OR
        (status = 'OWNER_CLOSED' AND owner_closed_by IS NOT NULL AND owner_closed_at IS NOT NULL)
    )
);

CREATE TABLE weekly_closing_pochis (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    weekly_closing_id INTEGER NOT NULL,
    pochi_id INTEGER NOT NULL,
    CONSTRAINT fk_weekly_closing_pochis_closing FOREIGN KEY (weekly_closing_id) REFERENCES weekly_closings(id),
    CONSTRAINT fk_weekly_closing_pochis_pochi FOREIGN KEY (pochi_id) REFERENCES pochis(id),
    CONSTRAINT uq_weekly_closing_pochi UNIQUE (weekly_closing_id, pochi_id)
);

CREATE TABLE weekly_closing_reopens (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    weekly_closing_id INTEGER NOT NULL,
    reopened_by INTEGER NOT NULL,
    reopened_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reason TEXT NOT NULL,
    CONSTRAINT fk_weekly_closing_reopens_closing FOREIGN KEY (weekly_closing_id) REFERENCES weekly_closings(id),
    CONSTRAINT fk_weekly_closing_reopens_user FOREIGN KEY (reopened_by) REFERENCES users(id),
    CONSTRAINT chk_weekly_closing_reopens_reason CHECK (NULLIF(TRIM(reason), '') IS NOT NULL)
);
CREATE INDEX idx_weekly_closings_owner ON weekly_closings(owner_id);
CREATE INDEX idx_weekly_closings_status ON weekly_closings(status);
CREATE INDEX idx_weekly_closings_week ON weekly_closings(week_year, week_number);
CREATE INDEX idx_weekly_closing_pochis_pochi ON weekly_closing_pochis(pochi_id);
CREATE INDEX idx_weekly_closing_reopens_closing ON weekly_closing_reopens(weekly_closing_id);

-- =========================================================
-- AUTHENTICATION - Spring Security persistent remember-me
-- =========================================================
CREATE TABLE persistent_logins (
    username VARCHAR(50) NOT NULL,
    series VARCHAR(64) NOT NULL,
    token VARCHAR(64) NOT NULL,
    last_used TIMESTAMPTZ NOT NULL,
    CONSTRAINT pk_persistent_logins PRIMARY KEY (series),
    CONSTRAINT fk_persistent_logins_user FOREIGN KEY (username)
        REFERENCES users(username) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX idx_persistent_logins_username ON persistent_logins(username);

-- =========================================================
-- INITIAL BUSINESS DATA
-- =========================================================
INSERT INTO administration_fee_rules (
    pochi_id, one_shift_amount, two_shifts_amount, valid_from
) VALUES (
    NULL, 50.00, 70.00, DATE '2026-11-13'
);

COMMIT;
