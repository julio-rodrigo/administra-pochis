package com.administrapochi.controllers;

import com.administrapochi.configurations.ActiveUserFilter;
import com.administrapochi.configurations.AuthenticatedPrincipal;
import com.administrapochi.configurations.AuthenticatedUserProvider;
import com.administrapochi.configurations.DatabaseUserDetailsService;
import com.administrapochi.configurations.PersistentLoginRepository;
import com.administrapochi.configurations.SecurityConfiguration;
import com.administrapochi.models.entities.Pochi;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.models.mappers.PochiMapperImpl;
import com.administrapochi.repositories.PochiRepository;
import com.administrapochi.repositories.UserRepository;
import com.administrapochi.services.PochiServiceImpl;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;

import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = PochiController.class,
        properties = {"security.remember-me.key=test-key", "security.cookie.secure=false"})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Import({SecurityConfiguration.class, ActiveUserFilter.class, DatabaseUserDetailsService.class,
        AuthenticatedUserProvider.class, PochiServiceImpl.class, PochiMapperImpl.class})
class PochiOwnerScopeSecurityTest {
    @Autowired MockMvc mvc;
    @MockitoBean UserRepository users;
    @MockitoBean PochiRepository pochis;
    @MockitoBean PersistentLoginRepository tokens;

    @Test
    void ownerReadsUseCurrentOwnershipAndHideAnotherOwnersPochi() throws Exception {
        User first = user(37);
        User second = user(42);
        Pochi pochi = Pochi.builder().id(10).economicNumber("P-10").owner(first).active(true).build();
        when(users.findById(37)).thenReturn(Optional.of(first));
        when(users.findById(42)).thenReturn(Optional.of(second));
        when(pochis.findAllByOwner_IdOrderByIdAsc(37)).thenReturn(List.of(pochi), List.of());
        when(pochis.findAllByOwner_IdOrderByIdAsc(42)).thenReturn(List.of(), List.of(pochi));
        when(pochis.findByIdAndOwner_Id(10, 37)).thenReturn(Optional.of(pochi), Optional.empty());
        when(pochis.findByIdAndOwner_Id(10, 42)).thenReturn(Optional.empty(), Optional.of(pochi));

        mvc.perform(get("/api/pochis").with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(10));
        mvc.perform(get("/api/pochis/10").with(authentication(auth(first)))).andExpect(status().isOk());
        mvc.perform(get("/api/pochis").with(authentication(auth(second))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/pochis/10").with(authentication(auth(second)))).andExpect(status().isNotFound());

        pochi.setOwner(second);
        mvc.perform(get("/api/pochis").with(authentication(auth(first))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/pochis/10").with(authentication(auth(first)))).andExpect(status().isNotFound());
        mvc.perform(get("/api/pochis").with(authentication(auth(second))))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(10));
        mvc.perform(get("/api/pochis/10").with(authentication(auth(second)))).andExpect(status().isOk());
        verify(pochis, never()).findAll();
        verify(pochis, never()).findById(10);
    }

    private User user(int id) {
        return User.builder().id(id).username("owner" + id).role(UserRole.OWNER).active(true).build();
    }

    private UsernamePasswordAuthenticationToken auth(User user) {
        var principal = new AuthenticatedPrincipal(user);
        return UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities());
    }
}
