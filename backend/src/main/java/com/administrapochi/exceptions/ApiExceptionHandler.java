package com.administrapochi.exceptions;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.Map;
import java.util.stream.Collectors;

@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(InvalidAuthenticationRequestException.class)
    public ProblemDetail handleInvalidAuthenticationRequest(InvalidAuthenticationRequestException exception) {
        return problem(HttpStatus.BAD_REQUEST, exception.getMessage());
    }

    @ExceptionHandler(BootstrapUnavailableException.class)
    public ProblemDetail handleBootstrapUnavailable(BootstrapUnavailableException exception) {
        return problem(HttpStatus.FORBIDDEN, exception.getMessage());
    }

    @ExceptionHandler(PochiNotFoundException.class)
    public ProblemDetail handlePochiNotFound(PochiNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(AdministrationChargeNotFoundException.class)
    public ProblemDetail handleAdministrationChargeNotFound(AdministrationChargeNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(AdministrationChargeConflictException.class)
    public ProblemDetail handleAdministrationChargeConflict(AdministrationChargeConflictException exception) {
        return problem(HttpStatus.CONFLICT, exception.getMessage());
    }

    @ExceptionHandler({SettlementRuleNotFoundException.class, NoApplicableSettlementRuleException.class})
    public ProblemDetail handleSettlementRuleNotFound(RuntimeException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler({DuplicateEconomicNumberException.class, DuplicateLicensePlateException.class})
    public ProblemDetail handlePochiConflict(RuntimeException exception) {
        return problem(HttpStatus.CONFLICT, exception.getMessage());
    }

    @ExceptionHandler(UserNotFoundException.class)
    public ProblemDetail handleUserNotFound(UserNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(WeeklyClosingNotFoundException.class)
    public ProblemDetail handleWeeklyClosingNotFound(WeeklyClosingNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(ReportAccessDeniedException.class)
    public ProblemDetail handleReportAccessDenied(ReportAccessDeniedException exception) {
        return problem(HttpStatus.FORBIDDEN, exception.getMessage());
    }

    @ExceptionHandler(WeeklyClosingIncompleteException.class)
    public ProblemDetail handleWeeklyClosingIncomplete(WeeklyClosingIncompleteException exception) {
        ProblemDetail problem = problem(HttpStatus.CONFLICT, exception.getMessage());
        problem.setProperty("message", exception.getMessage());
        problem.setProperty("unresolvedDays", exception.getUnresolvedDays());
        return problem;
    }

    @ExceptionHandler(UsernameAlreadyExistsException.class)
    public ProblemDetail handleUsernameAlreadyExists(UsernameAlreadyExistsException exception) {
        return problem(HttpStatus.CONFLICT, exception.getMessage());
    }

    @ExceptionHandler(ExpenseTypeNotFoundException.class)
    public ProblemDetail handleExpenseTypeNotFound(ExpenseTypeNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(ExpenseTypeConflictException.class)
    public ProblemDetail handleExpenseTypeConflict(ExpenseTypeConflictException exception) {
        return problem(HttpStatus.CONFLICT, exception.getMessage());
    }

    @ExceptionHandler(ExpenseNotFoundException.class)
    public ProblemDetail handleExpenseNotFound(ExpenseNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(ExpenseConflictException.class)
    public ProblemDetail handleExpenseConflict(ExpenseConflictException exception) {
        return problem(HttpStatus.CONFLICT, exception.getMessage());
    }

    @ExceptionHandler(DriverNotFoundException.class)
    public ProblemDetail handleDriverNotFound(DriverNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(DriverDebtNotFoundException.class)
    public ProblemDetail handleDriverDebtNotFound(DriverDebtNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler({
            AdministrationFeeRuleNotFoundException.class,
            NoApplicableAdministrationFeeRuleException.class
    })
    public ProblemDetail handleAdministrationFeeRuleNotFound(RuntimeException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(PochiAssignmentNotFoundException.class)
    public ProblemDetail handlePochiAssignmentNotFound(PochiAssignmentNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(PochiDailyStatusNotFoundException.class)
    public ProblemDetail handlePochiDailyStatusNotFound(PochiDailyStatusNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(SettlementNotFoundException.class)
    public ProblemDetail handleSettlementNotFound(SettlementNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(DriverLicenseNotFoundException.class)
    public ProblemDetail handleDriverLicenseNotFound(DriverLicenseNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(DriverAbsenceNotFoundException.class)
    public ProblemDetail handleDriverAbsenceNotFound(DriverAbsenceNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler({
            DuplicateCurpException.class,
            DriverDeletedException.class,
            DuplicateDriverLicenseNumberException.class,
            DriverMustBeActiveException.class,
            SettlementRuleOverlapException.class,
            PochiAssignmentConflictException.class,
            PochiAssignmentPeriodClosedException.class,
            PochiAssignmentReferencedException.class,
            PochiAssignmentDriverInactiveException.class,
            PochiAssignmentPochiInactiveException.class,
            PochiAssignmentAlreadySettledException.class,
            PochiDailyStatusConflictException.class,
            WeeklyClosingConflictException.class
    })
    public ProblemDetail handleDriverConflict(RuntimeException exception) {
        return problem(HttpStatus.CONFLICT, exception.getMessage());
    }

    @ExceptionHandler(DriverDebtConflictException.class)
    public ProblemDetail handleDriverDebtConflict(DriverDebtConflictException exception) {
        return problem(HttpStatus.CONFLICT, exception.getMessage());
    }

    @ExceptionHandler(AdministrationFeeRuleOverlapException.class)
    public ProblemDetail handleAdministrationFeeRuleConflict(
            AdministrationFeeRuleOverlapException exception) {
        return problem(HttpStatus.CONFLICT, exception.getMessage());
    }

    @ExceptionHandler({
            InvalidDriverLicenseDateRangeException.class,
            InvalidDriverAbsenceDateRangeException.class,
            InvalidSettlementRuleDateRangeException.class,
            InvalidPochiAssignmentFilterException.class,
            InvalidPochiDailyStatusException.class,
            InvalidSettlementFilterException.class,
            InvalidSettlementException.class,
            InvalidDriverDebtException.class,
            InvalidDriverDebtFilterException.class,
            InvalidExpenseException.class,
            InvalidAdministrationFeeRuleException.class,
            InvalidAdministrationChargeException.class,
            InvalidWeeklyClosingException.class
    })
    public ProblemDetail handleDriverDateValidation(RuntimeException exception) {
        return problem(HttpStatus.BAD_REQUEST, exception.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail handleValidation(MethodArgumentNotValidException exception) {
        ProblemDetail problem = problem(HttpStatus.BAD_REQUEST, "Request validation failed");
        Map<String, String> errors = exception.getBindingResult().getFieldErrors().stream()
                .collect(Collectors.toMap(
                        error -> error.getField(),
                        error -> error.getDefaultMessage() == null ? "Invalid value" : error.getDefaultMessage(),
                        (first, ignored) -> first));
        problem.setProperty("errors", errors);
        return problem;
    }

    @ExceptionHandler({
            HandlerMethodValidationException.class,
            MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class
    })
    public ProblemDetail handleInvalidRequestParameters(Exception exception) {
        return problem(HttpStatus.BAD_REQUEST, "Invalid request parameters.");
    }

    private ProblemDetail problem(HttpStatus status, String detail) {
        return ProblemDetail.forStatusAndDetail(status, detail);
    }
}
