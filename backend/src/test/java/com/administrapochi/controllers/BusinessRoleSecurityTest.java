package com.administrapochi.controllers;

import com.administrapochi.configurations.ActiveUserFilter;
import com.administrapochi.configurations.AuthenticatedPrincipal;
import com.administrapochi.configurations.DatabaseUserDetailsService;
import com.administrapochi.configurations.PersistentLoginRepository;
import com.administrapochi.configurations.SecurityConfiguration;
import com.administrapochi.models.dtos.administrationcharges.AdministrationChargePreviewResponse;
import com.administrapochi.models.dtos.administrationcharges.AdministrationChargeResponse;
import com.administrapochi.models.dtos.settlementrules.SettlementRuleResponse;
import com.administrapochi.models.dtos.weeklyclosings.WeeklyClosingResponse;
import com.administrapochi.models.entities.SettlementRule;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.models.mappers.SettlementRuleMapper;
import com.administrapochi.repositories.UserRepository;
import com.administrapochi.services.DriverDebtService;
import com.administrapochi.services.AdministrationChargeService;
import com.administrapochi.services.PochiService;
import com.administrapochi.services.SettlementRuleService;
import com.administrapochi.services.WeeklyClosingService;
import jakarta.servlet.DispatcherType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {
        PochiController.class, DriverDebtController.class, WeeklyClosingController.class,
        SettlementRuleController.class, AdministrationChargeController.class
},
        properties = {"security.remember-me.key=test-key", "security.cookie.secure=false"})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Import({SecurityConfiguration.class, ActiveUserFilter.class, DatabaseUserDetailsService.class})
class BusinessRoleSecurityTest {
    @Autowired MockMvc mvc;
    @Autowired FilterChainProxy securityFilterChain;
    @MockitoBean UserRepository users;
    @MockitoBean PersistentLoginRepository tokens;
    @MockitoBean PochiService pochis;
    @MockitoBean DriverDebtService debts;
    @MockitoBean SettlementRuleService settlementRules;
    @MockitoBean SettlementRuleMapper settlementRuleMapper;
    @MockitoBean WeeklyClosingService closings;
    @MockitoBean AdministrationChargeService charges;
    private User admin;
    private User owner;

    @BeforeEach
    void setUp() {
        admin = User.builder().id(17).username("admin").role(UserRole.ADMIN).active(true).build();
        owner = User.builder().id(37).username("owner").role(UserRole.OWNER).active(true).build();
        lenient().when(users.findById(17)).thenReturn(Optional.of(admin));
        lenient().when(users.findById(37)).thenReturn(Optional.of(owner));
    }

    @Test
    void adminCanReachBusinessControllersButNotOwnerClose() throws Exception {
        when(pochis.findAll()).thenReturn(List.of());
        when(closings.closeByAdmin(5)).thenReturn(WeeklyClosingResponse.builder().id(5).build());
        mvc.perform(get("/api/pochis").with(authentication(auth(admin))))
                .andExpect(status().isOk());
        mvc.perform(post("/api/weekly-closings/5/admin-close").with(authentication(auth(admin))).with(csrf()))
                .andExpect(status().isOk());
        mvc.perform(post("/api/weekly-closings/5/owner-close").with(authentication(auth(admin))).with(csrf()))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"));
        verify(closings, never()).closeByOwner(5);
    }

    @Test
    void ownerCanReachPochiReadsButNotPochiWrites() throws Exception {
        when(pochis.findAll()).thenReturn(List.of());
        mvc.perform(get("/api/pochis").with(authentication(auth(owner)))).andExpect(status().isOk());
        mvc.perform(get("/api/pochis/5").with(authentication(auth(owner)))).andExpect(status().isOk());
        mvc.perform(post("/api/pochis").with(authentication(auth(owner))).with(csrf()))
                .andExpect(status().isForbidden());
        verify(pochis).findAll();
        verify(pochis).findById(5);
    }

    @Test
    void ownerCloseIsTheOnlyEnabledBusinessWriteAndRequiresCsrf() throws Exception {
        when(closings.closeByOwner(5)).thenReturn(WeeklyClosingResponse.builder().id(5).build());
        mvc.perform(post("/api/weekly-closings/5/owner-close").with(csrf()))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/weekly-closings/5/owner-close").with(authentication(auth(owner))))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/weekly-closings/5/owner-close").with(authentication(auth(owner))).with(csrf()))
                .andExpect(status().isOk());
        verify(closings).closeByOwner(5);
    }

    @Test
    void ownerClosePreservesNotFoundAndConflictResponses() throws Exception {
        when(closings.closeByOwner(5))
                .thenThrow(new com.administrapochi.exceptions.WeeklyClosingNotFoundException(5));
        when(closings.closeByOwner(6))
                .thenThrow(new com.administrapochi.exceptions.WeeklyClosingConflictException("Not eligible"));
        mvc.perform(post("/api/weekly-closings/5/owner-close").with(authentication(auth(owner))).with(csrf()))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/weekly-closings/6/owner-close").with(authentication(auth(owner))).with(csrf()))
                .andExpect(status().isConflict());
    }

    @Test
    void adminCanResolveSettlementRule() throws Exception {
        LocalDate date = LocalDate.of(2026, 12, 10);
        SettlementRule rule = SettlementRule.builder()
                .id(5)
                .shiftCount((short) 2)
                .amount(new BigDecimal("400.00"))
                .validFrom(date)
                .build();
        when(settlementRules.resolveApplicableRule(5, 2, date)).thenReturn(rule);
        when(settlementRuleMapper.toResponse(rule)).thenReturn(SettlementRuleResponse.builder()
                .id(5)
                .shiftCount(2)
                .amount(new BigDecimal("400.00"))
                .validFrom(date)
                .build());

        mvc.perform(get("/api/settlement-rules/resolve")
                        .param("pochiId", "5")
                        .param("shiftCount", "2")
                        .param("date", "2026-12-10")
                        .with(authentication(auth(admin))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amount").value(400.00));

        verify(settlementRules).resolveApplicableRule(5, 2, date);
    }

    @Test
    void ownerCannotResolveSettlementRule() throws Exception {
        mvc.perform(get("/api/settlement-rules/resolve")
                        .param("pochiId", "5")
                        .param("shiftCount", "2")
                        .param("date", "2026-12-10")
                        .with(authentication(auth(owner))))
                .andExpect(status().isForbidden());

        verifyNoInteractions(settlementRules, settlementRuleMapper);
    }

    @Test
    void chargePreviewIsAdminOnlyWithoutChangingOwnerChargeReads() throws Exception {
        LocalDate date = LocalDate.of(2026, 11, 13);
        when(charges.preview(35, date)).thenReturn(AdministrationChargePreviewResponse.builder()
                .pochiId(35).chargeDate(date).available(true).build());
        when(charges.findById(10)).thenReturn(AdministrationChargeResponse.builder().id(10).build());
        mvc.perform(get("/api/administration-charges/preview")
                        .param("pochiId", "35").param("chargeDate", "2026-11-13"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/administration-charges/preview")
                        .param("pochiId", "35").param("chargeDate", "2026-11-13")
                        .with(authentication(auth(owner))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/administration-charges/preview")
                        .param("pochiId", "35").param("chargeDate", "2026-11-13")
                        .with(authentication(auth(admin))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true));
        mvc.perform(get("/api/administration-charges/10").with(authentication(auth(owner))))
                .andExpect(status().isOk());
        verify(charges).preview(35, date);
        verify(charges).findById(10);
    }

    @ParameterizedTest
    @MethodSource("businessRoutes")
    void ownerIsDeniedBusinessRoutesPendingOwnershipAndAnonymousGets401(HttpMethod method, String path)
            throws Exception {
        mvc.perform(request(method, path).with(authentication(auth(owner))).with(csrf()))
                .andExpect(status().isForbidden());
        mvc.perform(request(method, path).with(csrf())).andExpect(status().isUnauthorized());
    }

    @ParameterizedTest
    @MethodSource("adminRoutes")
    void adminCanPassRoleChecksForEveryBusinessModule(HttpMethod method, String path) throws Exception {
        var result = mvc.perform(request(method, path).with(authentication(auth(admin))).with(csrf())).andReturn();
        int status = result.getResponse().getStatus();
        assertThat(status).isNotEqualTo(401).isNotEqualTo(403).isLessThan(500);
    }

    @Test
    void activeUsersRoleIsRefreshedBeforeAuthorization() throws Exception {
        var oldAdmin = auth(admin);
        admin.setRole(UserRole.OWNER);
        mvc.perform(get("/api/users").with(authentication(oldAdmin))).andExpect(status().isForbidden());
        verify(pochis, never()).findAll();
    }

    @Test
    void errorDispatchToErrorEndpointIsDeniedForAuthenticatedAdmin() throws Exception {
        var request = new MockHttpServletRequest("PUT", "/error");
        request.setServletPath("/error");
        request.setDispatcherType(DispatcherType.ERROR);
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth(admin));
        request.getSession().setAttribute(
                HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, context);
        var response = new MockHttpServletResponse();

        securityFilterChain.doFilter(request, response, new MockFilterChain());

        assertThat(response.getStatus()).isEqualTo(403);
    }

    private static Stream<Arguments> adminRoutes() {
        return businessRoutes().filter(arguments -> !arguments.get()[1].equals("/api/unknown"));
    }

    private static Stream<Arguments> businessRoutes() {
        return Stream.of(
                Arguments.of(HttpMethod.GET, "/api/users"),
                Arguments.of(HttpMethod.GET, "/api/drivers/deleted"),
                Arguments.of(HttpMethod.POST, "/api/pochis"),
                Arguments.of(HttpMethod.PUT, "/api/pochis/1"),
                Arguments.of(HttpMethod.GET, "/api/drivers/1/licenses"),
                Arguments.of(HttpMethod.POST, "/api/drivers/1/absences"),
                Arguments.of(HttpMethod.DELETE, "/api/drivers/1"),
                Arguments.of(HttpMethod.POST, "/api/pochi-assignments"),
                Arguments.of(HttpMethod.PATCH, "/api/settlement-rules/1"),
                Arguments.of(HttpMethod.POST, "/api/settlements"),
                Arguments.of(HttpMethod.POST, "/api/driver-debts"),
                Arguments.of(HttpMethod.POST, "/api/driver-debts/1/payments"),
                Arguments.of(HttpMethod.PATCH, "/api/driver-debts/1/cancel"),
                Arguments.of(HttpMethod.POST, "/api/administration-fee-rules"),
                Arguments.of(HttpMethod.POST, "/api/administration-charges"),
                Arguments.of(HttpMethod.DELETE, "/api/expense-types/1"),
                Arguments.of(HttpMethod.POST, "/api/expenses"),
                Arguments.of(HttpMethod.PATCH, "/api/expenses/1/cancel"),
                Arguments.of(HttpMethod.POST, "/api/pochi-daily-statuses"),
                Arguments.of(HttpMethod.DELETE, "/api/pochi-daily-statuses/1"),
                Arguments.of(HttpMethod.POST, "/api/weekly-closings"),
                Arguments.of(HttpMethod.POST, "/api/weekly-closings/5/admin-close"),
                Arguments.of(HttpMethod.POST, "/api/weekly-closings/5/reopen"),
                Arguments.of(HttpMethod.PATCH, "/api/weekly-closings/5/comment"),
                Arguments.of(HttpMethod.GET, "/api/unknown"));
    }

    private UsernamePasswordAuthenticationToken auth(User user) {
        var principal = new AuthenticatedPrincipal(user);
        return UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities());
    }
}
