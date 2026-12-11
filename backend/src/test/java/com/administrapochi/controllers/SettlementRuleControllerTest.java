package com.administrapochi.controllers;

import com.administrapochi.exceptions.ApiExceptionHandler;
import com.administrapochi.exceptions.NoApplicableSettlementRuleException;
import com.administrapochi.exceptions.PochiNotFoundException;
import com.administrapochi.models.dtos.settlementrules.SettlementRuleResponse;
import com.administrapochi.models.dtos.settlementrules.SettlementRuleValidToUpdateRequest;
import com.administrapochi.models.entities.SettlementRule;
import com.administrapochi.models.mappers.SettlementRuleMapper;
import com.administrapochi.services.SettlementRuleService;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class SettlementRuleControllerTest {

    @Mock
    private SettlementRuleService settlementRuleService;

    @Mock
    private SettlementRuleMapper settlementRuleMapper;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(
                        new SettlementRuleController(settlementRuleService, settlementRuleMapper))
                .setControllerAdvice(new ApiExceptionHandler())
                .build();
    }

    @Test
    void resolveReturnsApplicableRuleWithoutInvokingMutationOperations() throws Exception {
        LocalDate date = LocalDate.of(2026, 12, 10);
        SettlementRule rule = SettlementRule.builder()
                .id(5)
                .shiftCount((short) 2)
                .amount(new BigDecimal("400.00"))
                .validFrom(date)
                .build();
        SettlementRuleResponse response = SettlementRuleResponse.builder()
                .id(5)
                .shiftCount(2)
                .amount(new BigDecimal("400.00"))
                .validFrom(date)
                .build();
        when(settlementRuleService.resolveApplicableRule(5, 2, date)).thenReturn(rule);
        when(settlementRuleMapper.toResponse(rule)).thenReturn(response);

        mockMvc.perform(get("/api/settlement-rules/resolve")
                        .param("pochiId", "5")
                        .param("shiftCount", "2")
                        .param("date", "2026-12-10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(5))
                .andExpect(jsonPath("$.shiftCount").value(2))
                .andExpect(jsonPath("$.amount").value(400.00))
                .andExpect(jsonPath("$.validFrom").value("2026-12-10"));

        verify(settlementRuleService).resolveApplicableRule(5, 2, date);
        verify(settlementRuleMapper).toResponse(rule);
        verifyNoMoreInteractions(settlementRuleService, settlementRuleMapper);
    }

    @Test
    void resolveUsesGeneralRuleSemanticsWhenPochiIdIsOmitted() throws Exception {
        LocalDate date = LocalDate.of(2026, 12, 10);
        SettlementRule rule = SettlementRule.builder()
                .shiftCount((short) 1)
                .amount(new BigDecimal("250.00"))
                .validFrom(date)
                .build();
        SettlementRuleResponse response = SettlementRuleResponse.builder()
                .shiftCount(1)
                .amount(new BigDecimal("250.00"))
                .validFrom(date)
                .build();
        when(settlementRuleService.resolveApplicableRule(null, 1, date)).thenReturn(rule);
        when(settlementRuleMapper.toResponse(rule)).thenReturn(response);

        mockMvc.perform(get("/api/settlement-rules/resolve")
                        .param("shiftCount", "1")
                        .param("date", "2026-12-10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shiftCount").value(1))
                .andExpect(jsonPath("$.amount").value(250.00));

        verify(settlementRuleService).resolveApplicableRule(null, 1, date);
        verify(settlementRuleMapper).toResponse(rule);
        verifyNoMoreInteractions(settlementRuleService, settlementRuleMapper);
    }

    @Test
    void resolveRejectsShiftCountOutsideSupportedRange() throws Exception {
        mockMvc.perform(get("/api/settlement-rules/resolve")
                        .param("shiftCount", "3")
                        .param("date", "2026-12-10"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.detail").value("Invalid request parameters."));

        verifyNoInteractions(settlementRuleService, settlementRuleMapper);
    }

    @Test
    void resolveRejectsMalformedDate() throws Exception {
        mockMvc.perform(get("/api/settlement-rules/resolve")
                        .param("shiftCount", "2")
                        .param("date", "10-12-2026"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.detail").value("Invalid request parameters."));

        verifyNoInteractions(settlementRuleService, settlementRuleMapper);
    }

    @Test
    void resolveMapsMissingRuleToExistingNotFoundProblem() throws Exception {
        LocalDate date = LocalDate.of(2026, 12, 10);
        when(settlementRuleService.resolveApplicableRule(5, 2, date))
                .thenThrow(new NoApplicableSettlementRuleException(5, 2, date));

        mockMvc.perform(get("/api/settlement-rules/resolve")
                        .param("pochiId", "5")
                        .param("shiftCount", "2")
                        .param("date", "2026-12-10"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value(
                        "No applicable Settlement Rule found for Pochi with id: 5, shift count: 2, date: 2026-12-10."));

        verify(settlementRuleService).resolveApplicableRule(5, 2, date);
        verifyNoMoreInteractions(settlementRuleService, settlementRuleMapper);
    }

    @Test
    void resolveMapsUnknownPochiToExistingNotFoundProblem() throws Exception {
        LocalDate date = LocalDate.of(2026, 12, 10);
        when(settlementRuleService.resolveApplicableRule(999, 2, date))
                .thenThrow(new PochiNotFoundException(999));

        mockMvc.perform(get("/api/settlement-rules/resolve")
                        .param("pochiId", "999")
                        .param("shiftCount", "2")
                        .param("date", "2026-12-10"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Pochi not found with id: 999"));

        verify(settlementRuleService).resolveApplicableRule(999, 2, date);
        verifyNoMoreInteractions(settlementRuleService, settlementRuleMapper);
    }

    @Test
    void patchUpdatesValidToAndReturnsRule() throws Exception {
        LocalDate validTo = LocalDate.of(2026, 11, 30);
        when(settlementRuleService.updateValidTo(eq(12), any()))
                .thenReturn(SettlementRuleResponse.builder()
                        .id(12)
                        .shiftCount(2)
                        .validTo(validTo)
                        .build());

        mockMvc.perform(patch("/api/settlement-rules/12")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "validTo": "2026-11-30"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(12))
                .andExpect(jsonPath("$.validTo").value("2026-11-30"))
                .andExpect(jsonPath("$.shiftCount").value(2));

        ArgumentCaptor<SettlementRuleValidToUpdateRequest> captor =
                ArgumentCaptor.forClass(SettlementRuleValidToUpdateRequest.class);
        verify(settlementRuleService).updateValidTo(eq(12), captor.capture());
        assertEquals(validTo, captor.getValue().getValidTo());
    }

    @Test
    void patchRequiresValidTo() throws Exception {
        mockMvc.perform(patch("/api/settlement-rules/12")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.validTo").exists());

        verifyNoInteractions(settlementRuleService);
    }
}
