package com.administrapochi.services;

import com.administrapochi.configurations.AuthenticatedPrincipal;
import com.administrapochi.configurations.AuthenticatedUserProvider;
import com.administrapochi.models.dtos.expenses.CancelExpenseRequest;
import com.administrapochi.models.dtos.expenses.CreateExpenseRequest;
import com.administrapochi.models.entities.Expense;
import com.administrapochi.models.entities.ExpenseType;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.models.mappers.ExpenseMapperImpl;
import com.administrapochi.repositories.ExpenseRepository;
import com.administrapochi.repositories.ExpenseTypeRepository;
import com.administrapochi.repositories.PochiRepository;
import com.administrapochi.repositories.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AuthenticatedActorIntegrationTest {
    private final UserRepository users = mock(UserRepository.class);
    private final ExpenseRepository expenses = mock(ExpenseRepository.class);
    private final ExpenseTypeRepository types = mock(ExpenseTypeRepository.class);
    private final PochiRepository pochis = mock(PochiRepository.class);
    private final WeeklyClosingMovementLockPolicy weeklyClosingLock =
            mock(WeeklyClosingMovementLockPolicy.class);
    private final AuthenticatedUserProvider provider = new AuthenticatedUserProvider(users);
    private final ExpenseServiceImpl service = new ExpenseServiceImpl(
            expenses, types, pochis, weeklyClosingLock, provider, new ExpenseMapperImpl());

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void recordsDifferentAuthenticatedUsersForCreationAndCancellation() {
        User creator = user(37, UserRole.ADMIN);
        User canceller = user(42, UserRole.ADMIN);
        when(users.findById(37)).thenReturn(Optional.of(creator));
        when(users.findById(42)).thenReturn(Optional.of(canceller));
        when(types.findById(3)).thenReturn(Optional.of(
                ExpenseType.builder().id(3).active(true).requiresPochi(false).build()));
        when(expenses.save(any(Expense.class))).thenAnswer(invocation -> invocation.getArgument(0));
        CreateExpenseRequest request = new CreateExpenseRequest();
        request.setExpenseTypeId(3);
        request.setAmount(new BigDecimal("10.00"));
        request.setExpenseDate(LocalDate.now());

        authenticate(creator);
        service.create(request);
        var saved = org.mockito.ArgumentCaptor.forClass(Expense.class);
        verify(expenses).save(saved.capture());
        Expense expense = saved.getValue();
        assertThat(expense.getPaidByUser()).isSameAs(creator);
        assertThat(expense.getRegisteredByUser()).isSameAs(creator);

        when(expenses.findByIdForUpdate(8)).thenReturn(Optional.of(expense));
        authenticate(canceller);
        CancelExpenseRequest cancellation = new CancelExpenseRequest();
        cancellation.setCancellationReason("Correction");
        service.cancel(8, cancellation);
        assertThat(expense.getCancelledByUser()).isSameAs(canceller);
        assertThat(expense.getRegisteredByUser()).isSameAs(creator);
    }

    @Test
    void rejectsUnauthenticatedOrInactiveActorsBeforeSaving() {
        when(types.findById(3)).thenReturn(Optional.of(
                ExpenseType.builder().id(3).active(true).requiresPochi(false).build()));
        CreateExpenseRequest request = new CreateExpenseRequest();
        request.setExpenseTypeId(3);
        request.setAmount(new BigDecimal("10.00"));
        request.setExpenseDate(LocalDate.now());
        assertThrows(InsufficientAuthenticationException.class, () -> service.create(request));

        User actor = user(37, UserRole.ADMIN);
        authenticate(actor);
        actor.setActive(false);
        when(users.findById(37)).thenReturn(Optional.of(actor));
        assertThrows(InsufficientAuthenticationException.class, () -> service.create(request));
        verify(expenses, never()).save(any());
    }

    @Test
    void reportScopeUsesCurrentAuthenticatedIdentityAndRole() {
        User owner = user(37, UserRole.OWNER);
        User admin = user(42, UserRole.ADMIN);
        when(users.findById(37)).thenReturn(Optional.of(owner));
        when(users.findById(42)).thenReturn(Optional.of(admin));
        ReportAccess access = new ReportAccess(provider);
        authenticate(owner);
        assertThat(access.resolve(null).ownerId()).isEqualTo(37);
        assertThat(access.resolve(null).admin()).isFalse();
        authenticate(admin);
        assertThat(access.resolve(73).ownerId()).isEqualTo(73);
        assertThat(access.resolve(null).admin()).isTrue();
    }

    private User user(int id, UserRole role) {
        return User.builder().id(id).username("user" + id).role(role).active(true).build();
    }

    private void authenticate(User user) {
        var principal = new AuthenticatedPrincipal(user);
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities()));
    }
}
