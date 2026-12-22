package com.administrapochi.models.dtos.administrationcharges;

public enum AdministrationChargePreviewReason {
    CHARGE_ALREADY_EXISTS,
    WEEK_CLOSED,
    POCHI_DAILY_STATUS,
    NO_ASSIGNMENTS,
    INVALID_ASSIGNMENTS,
    SETTLEMENT_MISSING,
    SETTLEMENT_ALREADY_LINKED,
    RULE_NOT_FOUND,
    RULE_OVERLAP,
    NON_POSITIVE_SUGGESTED_AMOUNT
}
