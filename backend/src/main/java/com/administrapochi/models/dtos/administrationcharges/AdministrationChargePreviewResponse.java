package com.administrapochi.models.dtos.administrationcharges;

import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Builder
public class AdministrationChargePreviewResponse {
    private Integer pochiId;
    private LocalDate chargeDate;
    private Short shiftCount;
    private Integer ruleId;
    private BigDecimal suggestedAmount;
    private boolean available;
    private AdministrationChargePreviewReason reason;
}
