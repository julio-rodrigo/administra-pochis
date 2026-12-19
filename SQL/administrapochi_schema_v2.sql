--
-- PostgreSQL database dump
--

\restrict ars6xRzSGOJ2Dg9jqteFeRTqjm6FAeJsLb9uGESNuRi59aoemu5nVUaAL4GBxMQ

-- Dumped from database version 16.16 (Debian 16.16-1.pgdg13+1)
-- Dumped by pg_dump version 16.16 (Debian 16.16-1.pgdg13+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

-- *not* creating schema, since initdb creates it


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS '';


--
-- Name: blood_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.blood_type AS ENUM (
    'A_POSITIVE',
    'A_NEGATIVE',
    'B_POSITIVE',
    'B_NEGATIVE',
    'AB_POSITIVE',
    'AB_NEGATIVE',
    'O_POSITIVE',
    'O_NEGATIVE'
);


--
-- Name: driver_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.driver_status AS ENUM (
    'ACTIVE',
    'INACTIVE'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: administration_charge_settlements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.administration_charge_settlements (
    administration_charge_id integer NOT NULL,
    settlement_id integer NOT NULL
);


--
-- Name: administration_charges; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.administration_charges (
    id integer NOT NULL,
    pochi_id integer NOT NULL,
    charge_date date NOT NULL,
    administration_fee_rule_id integer NOT NULL,
    shift_count smallint NOT NULL,
    suggested_amount numeric(10,2) NOT NULL,
    amount numeric(10,2) NOT NULL,
    note text,
    created_by integer NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_administration_charges_amount CHECK ((amount > (0)::numeric)),
    CONSTRAINT chk_administration_charges_note CHECK (((amount = suggested_amount) OR (NULLIF(TRIM(BOTH FROM note), ''::text) IS NOT NULL))),
    CONSTRAINT chk_administration_charges_shift_count CHECK ((shift_count = ANY (ARRAY[1, 2]))),
    CONSTRAINT chk_administration_charges_suggested_amount CHECK ((suggested_amount > (0)::numeric))
);


--
-- Name: administration_charges_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.administration_charges ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.administration_charges_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: administration_fee_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.administration_fee_rules (
    id integer NOT NULL,
    pochi_id integer,
    one_shift_amount numeric(10,2) NOT NULL,
    two_shifts_amount numeric(10,2) NOT NULL,
    valid_from date NOT NULL,
    valid_to date,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_administration_fee_rules_one_shift_amount CHECK ((one_shift_amount >= (0)::numeric)),
    CONSTRAINT chk_administration_fee_rules_two_shifts_amount CHECK ((two_shifts_amount >= (0)::numeric)),
    CONSTRAINT chk_administration_fee_rules_valid_dates CHECK (((valid_to IS NULL) OR (valid_to >= valid_from)))
);


--
-- Name: administration_fee_rules_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.administration_fee_rules ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.administration_fee_rules_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: driver_absences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.driver_absences (
    id integer NOT NULL,
    driver_id integer NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    reason character varying(100),
    notes character varying(500),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_driver_absence_dates CHECK ((end_date >= start_date))
);


--
-- Name: driver_absences_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.driver_absences ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.driver_absences_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: driver_debt_payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.driver_debt_payments (
    id integer NOT NULL,
    driver_debt_id integer NOT NULL,
    amount numeric(10,2) NOT NULL,
    payment_date date NOT NULL,
    notes character varying(500),
    created_by integer NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_driver_debt_payments_amount CHECK ((amount > (0)::numeric))
);


--
-- Name: driver_debt_payments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.driver_debt_payments ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.driver_debt_payments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: driver_debts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.driver_debts (
    id integer NOT NULL,
    driver_id integer NOT NULL,
    settlement_id integer,
    amount numeric(10,2) NOT NULL,
    status character varying(20) DEFAULT 'PENDING'::character varying NOT NULL,
    description character varying(500) NOT NULL,
    debt_date date NOT NULL,
    created_by integer NOT NULL,
    cancellation_reason character varying(500),
    cancelled_at timestamp with time zone,
    cancelled_by integer,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_driver_debts_amount CHECK ((amount > (0)::numeric)),
    CONSTRAINT chk_driver_debts_cancellation CHECK (((((status)::text = 'CANCELLED'::text) AND (NULLIF(TRIM(BOTH FROM cancellation_reason), ''::text) IS NOT NULL) AND (cancelled_at IS NOT NULL) AND (cancelled_by IS NOT NULL)) OR (((status)::text <> 'CANCELLED'::text) AND (cancellation_reason IS NULL) AND (cancelled_at IS NULL) AND (cancelled_by IS NULL)))),
    CONSTRAINT chk_driver_debts_status CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'PARTIALLY_PAID'::character varying, 'PAID'::character varying, 'CANCELLED'::character varying])::text[])))
);


--
-- Name: driver_debts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.driver_debts ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.driver_debts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: driver_licenses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.driver_licenses (
    id integer NOT NULL,
    driver_id integer NOT NULL,
    license_type character varying(20) DEFAULT 'C4'::character varying NOT NULL,
    license_number character varying(50) NOT NULL,
    issued_at date NOT NULL,
    expires_at date NOT NULL,
    issuing_municipality character varying(40) NOT NULL,
    current_license boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_driver_license_dates CHECK ((expires_at > issued_at))
);


--
-- Name: driver_licenses_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.driver_licenses ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.driver_licenses_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: drivers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.drivers (
    id integer NOT NULL,
    first_name character varying(40) NOT NULL,
    first_last_name character varying(40) NOT NULL,
    second_last_name character varying(40),
    curp character varying(18) NOT NULL,
    blood_type public.blood_type NOT NULL,
    employment_status public.driver_status DEFAULT 'ACTIVE'::public.driver_status NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT chk_drivers_curp_length CHECK ((char_length((curp)::text) = 18)),
    CONSTRAINT chk_drivers_deleted_at CHECK ((((deleted = false) AND (deleted_at IS NULL)) OR ((deleted = true) AND (deleted_at IS NOT NULL))))
);


--
-- Name: drivers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.drivers ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.drivers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: expense_types; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.expense_types (
    id integer NOT NULL,
    code character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    description character varying(255),
    requires_pochi boolean DEFAULT true NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: expense_types_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.expense_types ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.expense_types_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: expenses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.expenses (
    id integer NOT NULL,
    expense_type_id integer NOT NULL,
    pochi_id integer,
    amount numeric(12,2) NOT NULL,
    expense_date date NOT NULL,
    paid_by_user_id integer NOT NULL,
    registered_by_user_id integer NOT NULL,
    description text,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    cancellation_reason text,
    cancelled_at timestamp with time zone,
    cancelled_by_user_id integer,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_expenses_amount_positive CHECK ((amount > (0)::numeric)),
    CONSTRAINT chk_expenses_cancellation CHECK (((((status)::text = 'ACTIVE'::text) AND (cancellation_reason IS NULL) AND (cancelled_at IS NULL) AND (cancelled_by_user_id IS NULL)) OR (((status)::text = 'CANCELLED'::text) AND (NULLIF(TRIM(BOTH FROM cancellation_reason), ''::text) IS NOT NULL) AND (cancelled_at IS NOT NULL) AND (cancelled_by_user_id IS NOT NULL)))),
    CONSTRAINT chk_expenses_status CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'CANCELLED'::character varying])::text[])))
);


--
-- Name: expenses_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.expenses ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.expenses_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: persistent_logins; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.persistent_logins (
    username character varying(50) NOT NULL,
    series character varying(64) NOT NULL,
    token character varying(64) NOT NULL,
    last_used timestamp with time zone NOT NULL
);


--
-- Name: pochi_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pochi_assignments (
    id integer NOT NULL,
    assignment_date date NOT NULL,
    pochi_id integer NOT NULL,
    driver_id integer NOT NULL,
    shift character varying(20) NOT NULL,
    notes character varying(500),
    created_by integer,
    updated_by integer,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_pochi_assignments_shift CHECK (((shift)::text = ANY ((ARRAY['MORNING'::character varying, 'AFTERNOON'::character varying])::text[])))
);


--
-- Name: pochi_assignments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.pochi_assignments ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.pochi_assignments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: pochi_daily_status; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pochi_daily_status (
    id integer NOT NULL,
    pochi_id integer NOT NULL,
    status_date date NOT NULL,
    status character varying(20) NOT NULL,
    comment character varying(500),
    created_by integer NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_by integer,
    updated_at timestamp with time zone,
    CONSTRAINT chk_pochi_daily_status_not_worked_comment CHECK ((((status)::text <> 'NOT_WORKED'::text) OR (NULLIF(TRIM(BOTH FROM comment), ''::text) IS NOT NULL))),
    CONSTRAINT chk_pochi_daily_status_status CHECK (((status)::text = ANY ((ARRAY['DAY_OFF'::character varying, 'UNION_REST'::character varying, 'NOT_WORKED'::character varying])::text[])))
);


--
-- Name: pochi_daily_status_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.pochi_daily_status ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.pochi_daily_status_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: pochis; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pochis (
    id integer NOT NULL,
    economic_number character varying(10) NOT NULL,
    license_plate character varying(10),
    union_name character varying(15) DEFAULT 'UNTRAC'::character varying NOT NULL,
    owner_id integer NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: pochis_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.pochis ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.pochis_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: settlement_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settlement_assignments (
    settlement_id integer NOT NULL,
    pochi_assignment_id integer NOT NULL
);


--
-- Name: settlement_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settlement_rules (
    id integer NOT NULL,
    pochi_id integer,
    shift_count smallint NOT NULL,
    amount numeric(10,2) NOT NULL,
    valid_from date NOT NULL,
    valid_to date,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_settlement_rules_amount CHECK ((amount > (0)::numeric)),
    CONSTRAINT chk_settlement_rules_shift_count CHECK ((shift_count = ANY (ARRAY[1, 2]))),
    CONSTRAINT chk_settlement_rules_valid_dates CHECK (((valid_to IS NULL) OR (valid_to >= valid_from)))
);


--
-- Name: settlement_rules_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.settlement_rules ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.settlement_rules_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: settlements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settlements (
    id integer NOT NULL,
    driver_id integer NOT NULL,
    pochi_id integer NOT NULL,
    work_date date NOT NULL,
    expected_amount numeric(10,2) NOT NULL,
    accepted_amount numeric(10,2) NOT NULL,
    adjustment_reason character varying(255),
    notes character varying(500),
    created_by integer NOT NULL,
    modified_by integer,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_settlements_accepted_amount CHECK ((accepted_amount >= (0)::numeric)),
    CONSTRAINT chk_settlements_adjustment_reason CHECK (((accepted_amount = expected_amount) OR (NULLIF(TRIM(BOTH FROM adjustment_reason), ''::text) IS NOT NULL))),
    CONSTRAINT chk_settlements_expected_amount CHECK ((expected_amount >= (0)::numeric))
);


--
-- Name: settlements_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.settlements ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.settlements_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    username character varying(50) NOT NULL,
    password_hash character varying(255) NOT NULL,
    phone character varying(20),
    role character varying(15) DEFAULT 'OWNER'::character varying NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_users_role CHECK (((role)::text = ANY ((ARRAY['ADMIN'::character varying, 'OWNER'::character varying])::text[])))
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.users ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: weekly_closing_pochis; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.weekly_closing_pochis (
    id integer NOT NULL,
    weekly_closing_id integer NOT NULL,
    pochi_id integer NOT NULL
);


--
-- Name: weekly_closing_pochis_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.weekly_closing_pochis ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.weekly_closing_pochis_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: weekly_closing_reopens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.weekly_closing_reopens (
    id integer NOT NULL,
    weekly_closing_id integer NOT NULL,
    reopened_by integer NOT NULL,
    reopened_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    reason text NOT NULL,
    CONSTRAINT chk_weekly_closing_reopens_reason CHECK ((NULLIF(TRIM(BOTH FROM reason), ''::text) IS NOT NULL))
);


--
-- Name: weekly_closing_reopens_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.weekly_closing_reopens ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.weekly_closing_reopens_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: weekly_closings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.weekly_closings (
    id integer NOT NULL,
    owner_id integer NOT NULL,
    week_year integer NOT NULL,
    week_number integer NOT NULL,
    week_start date NOT NULL,
    week_end date NOT NULL,
    status character varying(20) DEFAULT 'OPEN'::character varying NOT NULL,
    closing_comment text,
    admin_closed_by integer,
    admin_closed_at timestamp with time zone,
    owner_closed_by integer,
    owner_closed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_weekly_closings_admin_close CHECK (((((status)::text = 'OPEN'::text) AND (((admin_closed_by IS NULL) AND (admin_closed_at IS NULL)) OR ((admin_closed_by IS NOT NULL) AND (admin_closed_at IS NOT NULL)))) OR (((status)::text = ANY ((ARRAY['ADMIN_CLOSED'::character varying, 'OWNER_CLOSED'::character varying])::text[])) AND (admin_closed_by IS NOT NULL) AND (admin_closed_at IS NOT NULL)))),
    CONSTRAINT chk_weekly_closings_owner_close CHECK (((((status)::text <> 'OWNER_CLOSED'::text) AND (owner_closed_by IS NULL) AND (owner_closed_at IS NULL)) OR (((status)::text = 'OWNER_CLOSED'::text) AND (owner_closed_by IS NOT NULL) AND (owner_closed_at IS NOT NULL)))),
    CONSTRAINT chk_weekly_closings_status CHECK (((status)::text = ANY ((ARRAY['OPEN'::character varying, 'ADMIN_CLOSED'::character varying, 'OWNER_CLOSED'::character varying])::text[]))),
    CONSTRAINT chk_weekly_closings_week_dates CHECK ((week_end = (week_start + 6))),
    CONSTRAINT chk_weekly_closings_week_end_sunday CHECK ((EXTRACT(isodow FROM week_end) = (7)::numeric)),
    CONSTRAINT chk_weekly_closings_week_number CHECK (((week_number >= 1) AND (week_number <= 53))),
    CONSTRAINT chk_weekly_closings_week_start_monday CHECK ((EXTRACT(isodow FROM week_start) = (1)::numeric))
);


--
-- Name: weekly_closings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.weekly_closings ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.weekly_closings_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: administration_charges administration_charges_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administration_charges
    ADD CONSTRAINT administration_charges_pkey PRIMARY KEY (id);


--
-- Name: administration_fee_rules administration_fee_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administration_fee_rules
    ADD CONSTRAINT administration_fee_rules_pkey PRIMARY KEY (id);


--
-- Name: driver_absences driver_absences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_absences
    ADD CONSTRAINT driver_absences_pkey PRIMARY KEY (id);


--
-- Name: driver_debt_payments driver_debt_payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_debt_payments
    ADD CONSTRAINT driver_debt_payments_pkey PRIMARY KEY (id);


--
-- Name: driver_debts driver_debts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_debts
    ADD CONSTRAINT driver_debts_pkey PRIMARY KEY (id);


--
-- Name: driver_licenses driver_licenses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_licenses
    ADD CONSTRAINT driver_licenses_pkey PRIMARY KEY (id);


--
-- Name: drivers drivers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT drivers_pkey PRIMARY KEY (id);


--
-- Name: expense_types expense_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expense_types
    ADD CONSTRAINT expense_types_pkey PRIMARY KEY (id);


--
-- Name: expenses expenses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_pkey PRIMARY KEY (id);


--
-- Name: administration_charge_settlements pk_administration_charge_settlements; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administration_charge_settlements
    ADD CONSTRAINT pk_administration_charge_settlements PRIMARY KEY (administration_charge_id, settlement_id);


--
-- Name: persistent_logins pk_persistent_logins; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.persistent_logins
    ADD CONSTRAINT pk_persistent_logins PRIMARY KEY (series);


--
-- Name: settlement_assignments pk_settlement_assignments; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settlement_assignments
    ADD CONSTRAINT pk_settlement_assignments PRIMARY KEY (settlement_id, pochi_assignment_id);


--
-- Name: pochi_assignments pochi_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_assignments
    ADD CONSTRAINT pochi_assignments_pkey PRIMARY KEY (id);


--
-- Name: pochi_daily_status pochi_daily_status_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_daily_status
    ADD CONSTRAINT pochi_daily_status_pkey PRIMARY KEY (id);


--
-- Name: pochis pochis_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochis
    ADD CONSTRAINT pochis_pkey PRIMARY KEY (id);


--
-- Name: settlement_rules settlement_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settlement_rules
    ADD CONSTRAINT settlement_rules_pkey PRIMARY KEY (id);


--
-- Name: settlements settlements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settlements
    ADD CONSTRAINT settlements_pkey PRIMARY KEY (id);


--
-- Name: driver_licenses uk_driver_licenses_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_licenses
    ADD CONSTRAINT uk_driver_licenses_number UNIQUE (license_number);


--
-- Name: drivers uk_drivers_curp; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT uk_drivers_curp UNIQUE (curp);


--
-- Name: expense_types uk_expense_types_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expense_types
    ADD CONSTRAINT uk_expense_types_code UNIQUE (code);


--
-- Name: expense_types uk_expense_types_name; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expense_types
    ADD CONSTRAINT uk_expense_types_name UNIQUE (name);


--
-- Name: pochis uk_pochis_economic_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochis
    ADD CONSTRAINT uk_pochis_economic_number UNIQUE (economic_number);


--
-- Name: pochis uk_pochis_license_plate; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochis
    ADD CONSTRAINT uk_pochis_license_plate UNIQUE (license_plate);


--
-- Name: users uk_users_username; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT uk_users_username UNIQUE (username);


--
-- Name: administration_charge_settlements uq_administration_charge_settlements_settlement; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administration_charge_settlements
    ADD CONSTRAINT uq_administration_charge_settlements_settlement UNIQUE (settlement_id);


--
-- Name: administration_charges uq_administration_charges_pochi_date; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administration_charges
    ADD CONSTRAINT uq_administration_charges_pochi_date UNIQUE (pochi_id, charge_date);


--
-- Name: pochi_assignments uq_pochi_assignment_date_driver_shift; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_assignments
    ADD CONSTRAINT uq_pochi_assignment_date_driver_shift UNIQUE (assignment_date, driver_id, shift);


--
-- Name: pochi_assignments uq_pochi_assignment_date_pochi_shift; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_assignments
    ADD CONSTRAINT uq_pochi_assignment_date_pochi_shift UNIQUE (assignment_date, pochi_id, shift);


--
-- Name: pochi_daily_status uq_pochi_daily_status_pochi_date; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_daily_status
    ADD CONSTRAINT uq_pochi_daily_status_pochi_date UNIQUE (pochi_id, status_date);


--
-- Name: settlement_assignments uq_settlement_assignments_assignment; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settlement_assignments
    ADD CONSTRAINT uq_settlement_assignments_assignment UNIQUE (pochi_assignment_id);


--
-- Name: weekly_closing_pochis uq_weekly_closing_pochi; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closing_pochis
    ADD CONSTRAINT uq_weekly_closing_pochi UNIQUE (weekly_closing_id, pochi_id);


--
-- Name: weekly_closings uq_weekly_closings_owner_week; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closings
    ADD CONSTRAINT uq_weekly_closings_owner_week UNIQUE (owner_id, week_year, week_number);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: weekly_closing_pochis weekly_closing_pochis_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closing_pochis
    ADD CONSTRAINT weekly_closing_pochis_pkey PRIMARY KEY (id);


--
-- Name: weekly_closing_reopens weekly_closing_reopens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closing_reopens
    ADD CONSTRAINT weekly_closing_reopens_pkey PRIMARY KEY (id);


--
-- Name: weekly_closings weekly_closings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closings
    ADD CONSTRAINT weekly_closings_pkey PRIMARY KEY (id);


--
-- Name: idx_administration_charges_charge_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_administration_charges_charge_date ON public.administration_charges USING btree (charge_date);


--
-- Name: idx_administration_charges_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_administration_charges_created_by ON public.administration_charges USING btree (created_by);


--
-- Name: idx_administration_charges_fee_rule; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_administration_charges_fee_rule ON public.administration_charges USING btree (administration_fee_rule_id);


--
-- Name: idx_administration_fee_rules_pochi_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_administration_fee_rules_pochi_id ON public.administration_fee_rules USING btree (pochi_id);


--
-- Name: idx_administration_fee_rules_pochi_validity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_administration_fee_rules_pochi_validity ON public.administration_fee_rules USING btree (pochi_id, valid_from, valid_to);


--
-- Name: idx_administration_fee_rules_validity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_administration_fee_rules_validity ON public.administration_fee_rules USING btree (valid_from, valid_to);


--
-- Name: idx_driver_absences_driver_dates; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_driver_absences_driver_dates ON public.driver_absences USING btree (driver_id, start_date, end_date);


--
-- Name: idx_driver_debt_payments_debt_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_driver_debt_payments_debt_id ON public.driver_debt_payments USING btree (driver_debt_id);


--
-- Name: idx_driver_debt_payments_payment_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_driver_debt_payments_payment_date ON public.driver_debt_payments USING btree (payment_date);


--
-- Name: idx_driver_debts_debt_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_driver_debts_debt_date ON public.driver_debts USING btree (debt_date);


--
-- Name: idx_driver_debts_driver_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_driver_debts_driver_id ON public.driver_debts USING btree (driver_id);


--
-- Name: idx_driver_debts_settlement_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_driver_debts_settlement_id ON public.driver_debts USING btree (settlement_id);


--
-- Name: idx_driver_debts_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_driver_debts_status ON public.driver_debts USING btree (status);


--
-- Name: idx_driver_licenses_driver; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_driver_licenses_driver ON public.driver_licenses USING btree (driver_id);


--
-- Name: idx_driver_licenses_expiration; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_driver_licenses_expiration ON public.driver_licenses USING btree (expires_at) WHERE (current_license = true);


--
-- Name: idx_drivers_employment_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_drivers_employment_status ON public.drivers USING btree (employment_status) WHERE (deleted = false);


--
-- Name: idx_drivers_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_drivers_name ON public.drivers USING btree (first_last_name, second_last_name, first_name) WHERE (deleted = false);


--
-- Name: idx_expenses_expense_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_expenses_expense_date ON public.expenses USING btree (expense_date);


--
-- Name: idx_expenses_expense_type_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_expenses_expense_type_id ON public.expenses USING btree (expense_type_id);


--
-- Name: idx_expenses_pochi_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_expenses_pochi_id ON public.expenses USING btree (pochi_id);


--
-- Name: idx_expenses_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_expenses_status ON public.expenses USING btree (status);


--
-- Name: idx_persistent_logins_username; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_persistent_logins_username ON public.persistent_logins USING btree (username);


--
-- Name: idx_pochi_assignments_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pochi_assignments_date ON public.pochi_assignments USING btree (assignment_date);


--
-- Name: idx_pochi_assignments_driver; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pochi_assignments_driver ON public.pochi_assignments USING btree (driver_id);


--
-- Name: idx_pochi_assignments_driver_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pochi_assignments_driver_date ON public.pochi_assignments USING btree (driver_id, assignment_date);


--
-- Name: idx_pochi_assignments_pochi; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pochi_assignments_pochi ON public.pochi_assignments USING btree (pochi_id);


--
-- Name: idx_pochi_daily_status_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pochi_daily_status_date ON public.pochi_daily_status USING btree (status_date);


--
-- Name: idx_pochi_daily_status_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pochi_daily_status_status ON public.pochi_daily_status USING btree (status);


--
-- Name: idx_pochis_owner_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pochis_owner_id ON public.pochis USING btree (owner_id);


--
-- Name: idx_settlement_rules_lookup; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_settlement_rules_lookup ON public.settlement_rules USING btree (pochi_id, shift_count, valid_from, valid_to);


--
-- Name: idx_settlements_driver_work_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_settlements_driver_work_date ON public.settlements USING btree (driver_id, work_date);


--
-- Name: idx_settlements_pochi_work_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_settlements_pochi_work_date ON public.settlements USING btree (pochi_id, work_date);


--
-- Name: idx_weekly_closing_pochis_pochi; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_weekly_closing_pochis_pochi ON public.weekly_closing_pochis USING btree (pochi_id);


--
-- Name: idx_weekly_closing_reopens_closing; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_weekly_closing_reopens_closing ON public.weekly_closing_reopens USING btree (weekly_closing_id);


--
-- Name: idx_weekly_closings_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_weekly_closings_owner ON public.weekly_closings USING btree (owner_id);


--
-- Name: idx_weekly_closings_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_weekly_closings_status ON public.weekly_closings USING btree (status);


--
-- Name: idx_weekly_closings_week; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_weekly_closings_week ON public.weekly_closings USING btree (week_year, week_number);


--
-- Name: uk_driver_current_license; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_driver_current_license ON public.driver_licenses USING btree (driver_id) WHERE (current_license = true);


--
-- Name: administration_charge_settlements fk_administration_charge_settlements_charge; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administration_charge_settlements
    ADD CONSTRAINT fk_administration_charge_settlements_charge FOREIGN KEY (administration_charge_id) REFERENCES public.administration_charges(id);


--
-- Name: administration_charge_settlements fk_administration_charge_settlements_settlement; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administration_charge_settlements
    ADD CONSTRAINT fk_administration_charge_settlements_settlement FOREIGN KEY (settlement_id) REFERENCES public.settlements(id);


--
-- Name: administration_charges fk_administration_charges_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administration_charges
    ADD CONSTRAINT fk_administration_charges_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: administration_charges fk_administration_charges_fee_rule; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administration_charges
    ADD CONSTRAINT fk_administration_charges_fee_rule FOREIGN KEY (administration_fee_rule_id) REFERENCES public.administration_fee_rules(id);


--
-- Name: administration_charges fk_administration_charges_pochi; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administration_charges
    ADD CONSTRAINT fk_administration_charges_pochi FOREIGN KEY (pochi_id) REFERENCES public.pochis(id);


--
-- Name: administration_fee_rules fk_administration_fee_rules_pochi; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administration_fee_rules
    ADD CONSTRAINT fk_administration_fee_rules_pochi FOREIGN KEY (pochi_id) REFERENCES public.pochis(id);


--
-- Name: driver_absences fk_driver_absences_driver; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_absences
    ADD CONSTRAINT fk_driver_absences_driver FOREIGN KEY (driver_id) REFERENCES public.drivers(id);


--
-- Name: driver_debt_payments fk_driver_debt_payments_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_debt_payments
    ADD CONSTRAINT fk_driver_debt_payments_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: driver_debt_payments fk_driver_debt_payments_debt; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_debt_payments
    ADD CONSTRAINT fk_driver_debt_payments_debt FOREIGN KEY (driver_debt_id) REFERENCES public.driver_debts(id);


--
-- Name: driver_debts fk_driver_debts_cancelled_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_debts
    ADD CONSTRAINT fk_driver_debts_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES public.users(id);


--
-- Name: driver_debts fk_driver_debts_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_debts
    ADD CONSTRAINT fk_driver_debts_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: driver_debts fk_driver_debts_driver; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_debts
    ADD CONSTRAINT fk_driver_debts_driver FOREIGN KEY (driver_id) REFERENCES public.drivers(id);


--
-- Name: driver_debts fk_driver_debts_settlement; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_debts
    ADD CONSTRAINT fk_driver_debts_settlement FOREIGN KEY (settlement_id) REFERENCES public.settlements(id);


--
-- Name: driver_licenses fk_driver_licenses_driver; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_licenses
    ADD CONSTRAINT fk_driver_licenses_driver FOREIGN KEY (driver_id) REFERENCES public.drivers(id);


--
-- Name: expenses fk_expenses_cancelled_by_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT fk_expenses_cancelled_by_user FOREIGN KEY (cancelled_by_user_id) REFERENCES public.users(id);


--
-- Name: expenses fk_expenses_expense_type; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT fk_expenses_expense_type FOREIGN KEY (expense_type_id) REFERENCES public.expense_types(id);


--
-- Name: expenses fk_expenses_paid_by_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT fk_expenses_paid_by_user FOREIGN KEY (paid_by_user_id) REFERENCES public.users(id);


--
-- Name: expenses fk_expenses_pochi; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT fk_expenses_pochi FOREIGN KEY (pochi_id) REFERENCES public.pochis(id);


--
-- Name: expenses fk_expenses_registered_by_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT fk_expenses_registered_by_user FOREIGN KEY (registered_by_user_id) REFERENCES public.users(id);


--
-- Name: persistent_logins fk_persistent_logins_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.persistent_logins
    ADD CONSTRAINT fk_persistent_logins_user FOREIGN KEY (username) REFERENCES public.users(username) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: pochi_assignments fk_pochi_assignments_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_assignments
    ADD CONSTRAINT fk_pochi_assignments_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: pochi_assignments fk_pochi_assignments_driver; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_assignments
    ADD CONSTRAINT fk_pochi_assignments_driver FOREIGN KEY (driver_id) REFERENCES public.drivers(id);


--
-- Name: pochi_assignments fk_pochi_assignments_pochi; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_assignments
    ADD CONSTRAINT fk_pochi_assignments_pochi FOREIGN KEY (pochi_id) REFERENCES public.pochis(id);


--
-- Name: pochi_assignments fk_pochi_assignments_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_assignments
    ADD CONSTRAINT fk_pochi_assignments_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: pochi_daily_status fk_pochi_daily_status_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_daily_status
    ADD CONSTRAINT fk_pochi_daily_status_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: pochi_daily_status fk_pochi_daily_status_pochi; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_daily_status
    ADD CONSTRAINT fk_pochi_daily_status_pochi FOREIGN KEY (pochi_id) REFERENCES public.pochis(id);


--
-- Name: pochi_daily_status fk_pochi_daily_status_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochi_daily_status
    ADD CONSTRAINT fk_pochi_daily_status_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: pochis fk_pochis_owner; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pochis
    ADD CONSTRAINT fk_pochis_owner FOREIGN KEY (owner_id) REFERENCES public.users(id);


--
-- Name: settlement_assignments fk_settlement_assignments_assignment; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settlement_assignments
    ADD CONSTRAINT fk_settlement_assignments_assignment FOREIGN KEY (pochi_assignment_id) REFERENCES public.pochi_assignments(id);


--
-- Name: settlement_assignments fk_settlement_assignments_settlement; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settlement_assignments
    ADD CONSTRAINT fk_settlement_assignments_settlement FOREIGN KEY (settlement_id) REFERENCES public.settlements(id);


--
-- Name: settlement_rules fk_settlement_rules_pochi; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settlement_rules
    ADD CONSTRAINT fk_settlement_rules_pochi FOREIGN KEY (pochi_id) REFERENCES public.pochis(id);


--
-- Name: settlements fk_settlements_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settlements
    ADD CONSTRAINT fk_settlements_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: settlements fk_settlements_driver; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settlements
    ADD CONSTRAINT fk_settlements_driver FOREIGN KEY (driver_id) REFERENCES public.drivers(id);


--
-- Name: settlements fk_settlements_modified_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settlements
    ADD CONSTRAINT fk_settlements_modified_by FOREIGN KEY (modified_by) REFERENCES public.users(id);


--
-- Name: settlements fk_settlements_pochi; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settlements
    ADD CONSTRAINT fk_settlements_pochi FOREIGN KEY (pochi_id) REFERENCES public.pochis(id);


--
-- Name: weekly_closing_pochis fk_weekly_closing_pochis_closing; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closing_pochis
    ADD CONSTRAINT fk_weekly_closing_pochis_closing FOREIGN KEY (weekly_closing_id) REFERENCES public.weekly_closings(id);


--
-- Name: weekly_closing_pochis fk_weekly_closing_pochis_pochi; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closing_pochis
    ADD CONSTRAINT fk_weekly_closing_pochis_pochi FOREIGN KEY (pochi_id) REFERENCES public.pochis(id);


--
-- Name: weekly_closing_reopens fk_weekly_closing_reopens_closing; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closing_reopens
    ADD CONSTRAINT fk_weekly_closing_reopens_closing FOREIGN KEY (weekly_closing_id) REFERENCES public.weekly_closings(id);


--
-- Name: weekly_closing_reopens fk_weekly_closing_reopens_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closing_reopens
    ADD CONSTRAINT fk_weekly_closing_reopens_user FOREIGN KEY (reopened_by) REFERENCES public.users(id);


--
-- Name: weekly_closings fk_weekly_closings_admin_closed_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closings
    ADD CONSTRAINT fk_weekly_closings_admin_closed_by FOREIGN KEY (admin_closed_by) REFERENCES public.users(id);


--
-- Name: weekly_closings fk_weekly_closings_owner; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closings
    ADD CONSTRAINT fk_weekly_closings_owner FOREIGN KEY (owner_id) REFERENCES public.users(id);


--
-- Name: weekly_closings fk_weekly_closings_owner_closed_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_closings
    ADD CONSTRAINT fk_weekly_closings_owner_closed_by FOREIGN KEY (owner_closed_by) REFERENCES public.users(id);


--
-- PostgreSQL database dump complete
--

\unrestrict ars6xRzSGOJ2Dg9jqteFeRTqjm6FAeJsLb9uGESNuRi59aoemu5nVUaAL4GBxMQ

