package com.administrapochi.controllers;

import com.administrapochi.exceptions.AdministrationFeeRuleOverlapException;
import com.administrapochi.exceptions.ApiExceptionHandler;
import com.administrapochi.models.dtos.administrationfeerules.AdministrationFeeRuleCreateRequest;
import com.administrapochi.models.dtos.administrationfeerules.AdministrationFeeRuleResponse;
import com.administrapochi.models.dtos.administrationfeerules.AdministrationFeeRuleUpdateRequest;
import com.administrapochi.services.AdministrationFeeRuleService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AdministrationFeeRuleControllerTest {

    private static final Integer RULE_ID = 12;

    @Mock
    private AdministrationFeeRuleService service;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new AdministrationFeeRuleController(service))
                .setControllerAdvice(new ApiExceptionHandler())
                .build();
    }

    @Test
    void createWithoutActiveReturnsActiveDefault() throws Exception {
        when(service.create(any())).thenReturn(response(true));

        mockMvc.perform(post("/api/administration-fee-rules")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "pochiId": null,
                                  "oneShiftAmount": 50.00,
                                  "twoShiftsAmount": 70.00,
                                  "validFrom": "2026-01-01"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.active").value(true));

        ArgumentCaptor<AdministrationFeeRuleCreateRequest> captor =
                ArgumentCaptor.forClass(AdministrationFeeRuleCreateRequest.class);
        verify(service).create(captor.capture());
        assertThat(captor.getValue().getActive()).isNull();
    }

    @Test
    void updateAcceptsActiveAndOverlapIsReturnedAsConflict() throws Exception {
        when(service.update(eq(RULE_ID), any(AdministrationFeeRuleUpdateRequest.class)))
                .thenReturn(response(true))
                .thenThrow(new AdministrationFeeRuleOverlapException(null));

        mockMvc.perform(put("/api/administration-fee-rules/{id}", RULE_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "oneShiftAmount": 50.00,
                                  "twoShiftsAmount": 70.00,
                                  "validFrom": "2026-01-01",
                                  "active": true
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true));

        ArgumentCaptor<AdministrationFeeRuleUpdateRequest> captor =
                ArgumentCaptor.forClass(AdministrationFeeRuleUpdateRequest.class);
        verify(service).update(eq(RULE_ID), captor.capture());
        assertThat(captor.getValue().getActive()).isTrue();

        mockMvc.perform(put("/api/administration-fee-rules/{id}", RULE_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "oneShiftAmount": 50.00,
                                  "twoShiftsAmount": 70.00,
                                  "validFrom": "2026-01-01",
                                  "active": true
                                }
                                """))
                .andExpect(status().isConflict());
    }

    private AdministrationFeeRuleResponse response(boolean active) {
        return AdministrationFeeRuleResponse.builder()
                .id(RULE_ID)
                .oneShiftAmount(new BigDecimal("50.00"))
                .twoShiftsAmount(new BigDecimal("70.00"))
                .validFrom(LocalDate.of(2026, 1, 1))
                .active(active)
                .global(true)
                .build();
    }
}
