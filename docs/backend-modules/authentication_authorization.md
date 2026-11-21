# Authentication & Authorization — AdministraPochi

## 1. Purpose

This document defines the functional and technical rules for implementing Authentication and Authorization in AdministraPochi.

The implementation must integrate with the existing modules without changing their established business rules. Security must be added as a cross-cutting concern, while business services remain independent from HTTP Session, cookies, Remember Me, or any future JWT mechanism.

This document is the source of truth for the implementation.

---

## 2. Non-negotiable project conventions

- The domain term is always `Pochi` / `pochi` / `pochis`.
- Never introduce `Vehicle`, `vehicle`, or `vehicles` in entities, DTOs, repositories, services, controllers, tests, documentation, database objects, or security rules.
- Existing business modules and historical records must remain functional.
- Existing immutable records must remain immutable.
- IDs for business entities use `INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY`.
- Do not add infrastructure tables, entities, fields, or abstractions without a concrete requirement in this document.
- Do not implement JWT, OAuth2, social login, email recovery, Redis, or Spring Session JDBC.
- Do not create a native mobile authentication flow.
- Do not trust identity, roles, ownership, or audit-user fields received from the frontend.

---

## 3. Existing model

The existing `users` model already contains the required Authentication fields:

```java
private Integer id;
private String name;
private String username;
private String phone;
private UserRole role;
private String passwordHash;
private Boolean active;
private Instant createdAt;
```

The existing application already provides:

```java
@Bean
public PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
}
```

The existing `pochis` table contains:

```text
pochis.owner_id -> users.id
```

This relationship is the source of truth for current Pochi ownership.

Do not introduce an `owners` table. An OWNER is a `User` whose role is `OWNER`.

---

# Part I — Authentication

## 4. Authentication strategy

Authentication uses:

- Spring Security.
- `username + password`.
- BCrypt password hashes.
- HTTP Session for browser authentication.
- Persistent Remember Me for approximately seven days.
- PostgreSQL storage for persistent Remember Me tokens.
- Cookies for browser authentication.
- CSRF protection for state-changing requests.

Business services must not depend directly on HTTP Session, cookies, servlet requests, Remember Me, or JWT.

The authenticated identity must be exposed through an `AuthenticatedUserProvider` backed by Spring Security.

---

## 5. Password storage and handling

- Store only the BCrypt hash in `users.password_hash`.
- Never store, log, return, or expose plain-text passwords.
- Never return `passwordHash` in API responses.
- Never include `passwordHash` in read DTOs.
- Never create an endpoint capable of displaying the current password.
- Encode new or reset passwords using the existing `PasswordEncoder`.
- Minimum password length: 8 characters.
- Maximum accepted password length: 72 characters because BCrypt only processes the first 72 bytes.
- Do not require arbitrary uppercase, lowercase, number, and symbol combinations.
- Do not enforce periodic password expiration.
- Validate password confirmation in the frontend if desired, but the backend remains responsible for the actual password policy.

Passwords must never be written to application logs, exception messages, audit logs, test output, or request tracing.

---

## 6. User activation

`users.active` controls whether a user may use AdministraPochi.

Rules:

- `active = true`: authentication may proceed if credentials are valid.
- `active = false`: login must be rejected.
- An inactive user must not continue using an already authenticated session.
- Deactivating a user must revoke all persistent Remember Me tokens belonging to that username.
- Historical references to an inactive user must remain intact.
- Do not delete users merely to prevent access.

---

## 7. Initial ADMIN bootstrap

AdministraPochi needs a controlled mechanism to create the first ADMIN on a new installation.

### Bootstrap rule

`POST /api/auth/register` is allowed only when no user exists in the database.

The bootstrap endpoint must:

1. Verify atomically that the `users` table is empty.
2. Ignore or reject any requested role other than `ADMIN`.
3. Create exactly one active ADMIN.
4. Encode the password with BCrypt.
5. Reject further registration attempts once any user exists.

After the first user exists:

- `/api/auth/register` is permanently unavailable for normal registration.
- It must not be used by ADMIN to create later users.
- ADMIN creates subsequent accounts through the protected Users module.
- There is no public self-registration for OWNER users.

### Concurrency requirement

The check and creation must be protected against two simultaneous bootstrap requests. Do not implement a vulnerable `count == 0` check followed by an unprotected insert. Use an application/database strategy that guarantees only one initial ADMIN can be created.

### Failure behavior

- If users already exist, return `403 Forbidden` or `404 Not Found` according to the project's chosen exposure policy.
- Do not reveal details about existing usernames.

---

## 8. Login

Endpoint:

```text
POST /api/auth/login
```

Conceptual request:

```json
{
  "username": "julio",
  "password": "secret-password",
  "rememberMe": true
}
```

Rules:

1. Find the user by exact normalized username policy defined by the existing Users module.
2. Ensure the user exists and is active.
3. Verify the password through `PasswordEncoder`.
4. Authenticate through Spring Security's `AuthenticationManager` and provider infrastructure.
5. Persist the `SecurityContext` in the HTTP Session.
6. Apply session-fixation protection using Spring Security defaults.
7. If `rememberMe = true`, create a persistent Remember Me token.
8. Do not return the password hash.
9. Use a generic authentication error for nonexistent username, incorrect password, or unavailable account.

Example generic message:

```text
Invalid username or password
```

Do not disclose whether a specific username exists.

---

## 9. HTTP Session

- Use a stateful HTTP Session for the web application.
- Session inactivity timeout: 30 minutes.
- Multiple concurrent sessions are allowed.
- Do not configure `SessionCreationPolicy.STATELESS` for the browser security chain.
- Keep Spring Security session-fixation protection enabled.
- Normal sessions may be stored in application memory for v1.
- Do not introduce Spring Session JDBC or Redis.
- A backend restart may invalidate normal sessions; a valid Remember Me token may authenticate the browser again.

The 30-minute session timeout is different from the seven-day Remember Me lifetime.

---

## 10. Persistent Remember Me

Persistent Remember Me lifetime: 7 days.

Use Spring Security persistent-token Remember Me backed by PostgreSQL.

Database table:

```sql
CREATE TABLE public.persistent_logins (
    username VARCHAR(50) NOT NULL,
    series VARCHAR(64) NOT NULL,
    token VARCHAR(64) NOT NULL,
    last_used TIMESTAMPTZ NOT NULL,

    CONSTRAINT pk_persistent_logins
        PRIMARY KEY (series),

    CONSTRAINT fk_persistent_logins_user
        FOREIGN KEY (username)
        REFERENCES public.users(username)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

CREATE INDEX idx_persistent_logins_username
    ON public.persistent_logins(username);
```

This infrastructure table intentionally uses `series` as its primary key and does not use an identity integer.

Rules:

- A Remember Me token is not a business entity.
- Never expose token values through the API.
- Never log token or cookie values.
- Logout revokes the current browser's Remember Me token.
- Changing a password revokes all Remember Me tokens for that user.
- ADMIN password reset revokes all Remember Me tokens for the target user.
- Deactivating a user revokes all Remember Me tokens for the target user.
- A Remember Me authentication must still verify that the user remains active.

---

## 11. Cookies

Expected browser cookies include:

- `JSESSIONID`.
- Remember Me cookie.

Production configuration:

```text
HttpOnly = true
Secure   = true
SameSite = Lax
```

Development may use `Secure = false` only when running on local HTTP.

Rules:

- Cookie security must be environment-specific.
- Production is served over HTTPS through Cloudflare Tunnel.
- Prefer frontend and backend under one public origin, for example:

```text
https://administrapochi.example/
https://administrapochi.example/api/**
```

- Do not make authentication cookies readable by JavaScript.
- Configure proxy/forwarded-header handling correctly so Spring Boot recognizes the external HTTPS scheme behind Cloudflare Tunnel.
- Do not use `SameSite=None` unless a real cross-site deployment requires it; if used, `Secure` is mandatory.

---

## 12. CSRF

CSRF protection remains enabled because authentication uses browser cookies.

Rules:

- Do not globally disable CSRF.
- Safe methods such as `GET`, `HEAD`, and `OPTIONS` do not require a CSRF token.
- State-changing methods such as `POST`, `PUT`, `PATCH`, and `DELETE` require a valid CSRF token.
- Provide a frontend-compatible way to obtain and submit the CSRF token.
- Login, logout, password changes, password resets, user changes, and all business writes must follow the configured CSRF policy.
- Add tests proving that protected state-changing requests fail without a valid token.

Do not confuse CORS with CSRF. They solve different problems.

---

## 13. Current user endpoint

Endpoint:

```text
GET /api/auth/me
```

This endpoint obtains identity from Spring Security, not from request parameters.

Conceptual response:

```json
{
  "id": 7,
  "name": "Juan Pérez",
  "username": "juan",
  "role": "OWNER"
}
```

Rules:

- Never return `passwordHash`.
- Do not accept `userId`.
- Return `401 Unauthorized` if no valid authentication exists.
- Return only data necessary for the frontend session and navigation.

---

## 14. Logout

Endpoint:

```text
POST /api/auth/logout
```

Logout affects the current browser/device and must:

- Clear the Spring Security context.
- Invalidate the current HTTP Session.
- Expire/delete `JSESSIONID` where applicable.
- Revoke the current Remember Me token.
- Expire/delete the Remember Me cookie.

Other browsers or devices may remain authenticated.

Logout must not accidentally allow the Remember Me cookie to authenticate the browser again immediately.

---

## 15. Change own password

Endpoint:

```text
POST /api/auth/change-password
```

Conceptual request:

```json
{
  "currentPassword": "current-secret",
  "newPassword": "new-secret-value"
}
```

Rules:

- Requires authentication.
- The target is always the authenticated user.
- Do not accept `userId`.
- Verify `currentPassword` with `PasswordEncoder.matches`.
- Validate the new password policy.
- Encode and store the new password hash.
- Revoke all persistent Remember Me tokens for that user.
- Define clearly whether the current session remains active; for v1 it may remain active after successful change.
- Never log either password.

---

## 16. ADMIN password reset

Password reset is an administrative operation in the protected Users module. There is no email-based `forgot password` flow.

Conceptual endpoint:

```text
PUT /api/users/{userId}/password
```

Rules:

- ADMIN only.
- `userId` identifies the target user, not the actor.
- The actor comes from `AuthenticatedUserProvider`.
- ADMIN sets a new temporary password.
- The new password must satisfy the password policy.
- Encode the password with BCrypt.
- Revoke all persistent Remember Me tokens for the target user.
- Do not return the new password in the response.
- Do not add `must_change_password` in v1.
- ADMIN can instruct the user to sign in and change the temporary password.

There is no endpoint for viewing or recovering an old password.

---

## 17. AuthenticatedUserProvider

Create a small abstraction such as:

```text
AuthenticatedUserProvider
```

Its responsibility is only to provide the current authenticated identity from Spring Security.

Expected capabilities may include:

```text
getCurrentUser()
getCurrentUserId()
getCurrentUsername()
```

Exact method names must follow the existing project conventions.

Rules:

- Throw a consistent authentication/domain exception when no valid user is authenticated.
- Verify that the resolved user still exists and is active.
- Do not place resource authorization logic in this provider.
- Do not add methods such as `canEditExpense()` or `ownsPochi()`.
- Business modules depend on this abstraction, not on `SecurityContextHolder`, `HttpServletRequest`, Session, cookies, or JWT.

---

## 18. Remove temporary identities

Search the complete repository for:

```text
TEMPORARY_USER_ID
TEMPORARY_USER_ID = 1
userId = 1
hard-coded audit users
```

Replace every hard-coded actor identity with `AuthenticatedUserProvider`.

This applies to fields such as:

- `createdBy`.
- `registeredBy`.
- `paidBy` when it represents the logged-in actor.
- `cancelledBy`.
- `closedBy`.
- `ownerClosedBy`.
- Any other audit actor.

Do not blindly replace business target IDs. Distinguish:

```text
actor identity  -> authenticated user
resource target -> path/body identifier when appropriate
```

The frontend must not select or send the actor's `userId`.

---

# Part II — Authorization

## 19. Authorization model

Authorization combines:

1. Role: which type of operation may be performed.
2. Ownership/scope: over which resources it may be performed.

The v1 roles remain in the existing single `User.role` enum:

```text
ADMIN
OWNER
```

Do not create:

- `roles` table.
- `user_roles` table.
- `permissions` table.
- `role_permissions` table.
- Dynamic RBAC or ACL infrastructure.

The rules are fixed business rules implemented in backend code.

---

## 20. Role meanings

### ADMIN

ADMIN operates and administers AdministraPochi globally, subject to existing domain invariants.

ADMIN access does not mean immutable historical records become editable. Existing business rules still apply.

### OWNER

OWNER is highly restricted.

Default rule:

```text
OWNER is read-only unless a write operation is explicitly allowed.
```

OWNER may:

- Read their own basic profile.
- Change their own password.
- Read their currently owned Pochis.
- Read authorized information derived from those Pochis.
- Execute `OWNER_CLOSE` only for their own eligible Weekly Closing.

OWNER may not create/update/delete operational or financial records merely because they own a Pochi.

If an OWNER needs an Expense, Driver Debt, payment, Assignment, Settlement, or similar record created or corrected, they request it from ADMIN.

---

## 21. Ownership source of truth

Current ownership is determined by:

```text
pochis.owner_id -> users.id
```

Rules:

- An OWNER can access a Pochi when `pochi.owner_id == authenticatedUser.id`.
- Ownership is current, not historical.
- Do not create ownership-history tables in v1.
- Do not duplicate `owner_id` across derived resources when ownership can be reached through the resource's Pochi relationship.
- Audit fields such as `createdBy`, `registeredBy`, or `closedBy` never determine ownership.

If Pochi 82 changes from Owner A to Owner B:

- Owner A immediately loses access to Pochi 82 and its accessible history.
- Owner B gains access to Pochi 82 and its accessible history.

This is an intentional v1 rule.

---

## 22. Authorization matrix

| Module | ADMIN | OWNER |
|---|---|---|
| Users | CRUD, activation/deactivation, role assignment, password reset | Read own basic profile; change own password |
| Pochis | Administer all | Read currently owned Pochis |
| Drivers | Administer | Read |
| Pochi Assignments | Administer | Read assignments belonging to owned Pochis |
| Settlement Rules | Administer | No write; read only if required by an approved frontend use case |
| Settlements | Administer/register according to domain rules | Read settlements belonging to owned Pochis |
| Driver Debts | Administer globally | Read only when related to owned Pochis |
| Debt Payments | Administer globally | Read only when related to owned Pochis |
| Administration Fee Rules | Administer | No write; read only if needed for an approved display |
| Administration Charges | Administer | Read charges belonging to owned Pochis |
| Expense Types | Administer | Read only when needed to interpret authorized Expenses |
| Expenses | Administer | Read Expenses related to owned Pochis |
| Daily Status | Administer | Read statuses belonging to owned Pochis |
| Weekly Closing | Administer according to workflow | Read own closings and perform `OWNER_CLOSE` on eligible own closing |
| Reports | Global access | Only information corresponding to owned Pochis |

When the existing API contains operations not explicitly represented here, apply the default:

```text
ADMIN: allowed only if consistent with domain rules.
OWNER: denied unless this document explicitly grants it.
```

---

## 23. OWNER write restrictions

OWNER must not create, update, cancel, or delete:

- Users.
- Pochis.
- Drivers.
- Pochi Assignments.
- Settlement Rules.
- Settlements.
- Driver Debts.
- Debt Payments.
- Administration Fee Rules.
- Administration Charges.
- Expense Types.
- Expenses.
- Daily Status records.
- Global reports or report source data.

OWNER's only initial domain-specific write operation is:

```text
OWNER_CLOSE on an eligible Weekly Closing belonging to the OWNER.
```

OWNER may also change their own password.

---

## 24. Weekly Closing authorization

For `OWNER_CLOSE`, verify all existing Weekly Closing business rules plus authorization:

- The authenticated user has role `OWNER`.
- The closing belongs to the authenticated OWNER under the current closing/ownership model.
- The closing is in a status eligible for `OWNER_CLOSE`.
- Sequential closing rules remain enforced.
- Actor identity is read from `AuthenticatedUserProvider`.
- The frontend does not send or choose `ownerClosedBy`.
- `ownerClosedAt` is assigned by the backend.

ADMIN must not impersonate OWNER by placing another user's ID in the request.

If ADMIN has a separate administrative closing action, preserve its existing semantics instead of reusing `OWNER_CLOSE` incorrectly.

---

## 25. Expenses and global Expenses

For an Expense related to a Pochi:

```text
Expense -> Pochi -> owner_id
```

- ADMIN may access it according to normal business rules.
- OWNER may read it only when the Pochi is currently owned by that OWNER.

For a global Expense where `pochi_id` is null:

- ADMIN may access it.
- OWNER does not receive direct ledger access merely because the Expense may affect a global calculation.
- Reports may present the authorized calculated effect if existing report rules assign that effect to the OWNER.
- Do not fabricate ownership for a global Expense.

---

## 26. Driver Debts and Debt Payments

OWNER is read-only.

An OWNER may read a Driver Debt or Debt Payment only when the existing domain relationship connects it to one of the OWNER's current Pochis.

Rules:

- OWNER cannot create global debts.
- OWNER cannot create debts for owned Pochis.
- OWNER cannot register Debt Payments.
- OWNER cannot cancel or modify debts/payments.
- ADMIN performs those operations.
- `createdBy` and `registeredBy` are audit actors, not ownership sources.

If a legacy debt/payment has no relationship from which OWNER scope can be proven, deny OWNER access by default.

---

## 27. List and search endpoints

Authorization must be applied in the backend query/service layer.

For list endpoints:

- ADMIN receives the global authorized result set.
- OWNER receives only results within the OWNER's scope.
- Do not load global data and rely on the frontend to hide unauthorized records.
- Prefer repository/query predicates that include `owner_id` or the appropriate derived Pochi relationship.
- Pagination totals, counts, aggregates, and filters must also be scoped. Do not leak global totals to OWNER.
- Search, sorting, exports, and reports must preserve the same scope.

The frontend may hide controls for usability, but frontend hiding is never authorization.

---

## 28. Individual resources and IDOR protection

For endpoints such as:

```text
GET /api/pochis/{id}
GET /api/expenses/{id}
GET /api/settlements/{id}
GET /api/weekly-closings/{id}
```

verify both role and resource scope.

Changing an ID in the URL must never expose another OWNER's information.

Recommended response semantics:

- `401 Unauthorized`: no valid authentication.
- `403 Forbidden`: authenticated but role/action is not permitted.
- `404 Not Found`: resource does not exist within the caller's authorized scope, including another OWNER's resource.

Apply this consistently through the project's exception handling.

---

## 29. Authorization implementation boundaries

Use two levels:

### HTTP/security-chain rules

Use coarse restrictions for:

- Public Authentication/bootstrap endpoints.
- Authenticated endpoints.
- ADMIN-only endpoint groups where the entire group is administrative.

### Method/service/domain authorization

Use service-level checks for:

- Pochi ownership.
- Derived-resource ownership.
- `OWNER_CLOSE` eligibility.
- Self-service user operations.
- Endpoints whose behavior changes between ADMIN and OWNER.

Do not place all ownership logic solely in controllers.

Do not turn `AuthenticatedUserProvider` into an authorization service.

Create focused authorization helpers/services only where they reduce duplication and preserve clear domain semantics, for example checking whether the current OWNER owns a specific Pochi.

Avoid a giant generic `AuthorizationService` containing unrelated rules for every module.

---

## 30. User administration rules

ADMIN may:

- Create users after bootstrap through the Users module.
- Assign the existing `UserRole`.
- Activate and deactivate users.
- Reset user passwords.
- Assign Pochis to OWNER users through the existing Pochi management flow.

OWNER may:

- Read basic own-profile information.
- Change own password.

OWNER may not:

- List all users.
- Read another user's profile.
- Create users.
- Change roles.
- Activate/deactivate accounts.
- Reset another user's password.
- Assign Pochis.

Validate when assigning a Pochi owner that the target user is valid and has the `OWNER` role, unless an existing documented business rule explicitly allows otherwise.

---

## 31. Error handling

Provide consistent API errors without leaking secrets.

Expected categories:

- Invalid credentials: generic `401` response.
- Missing authentication: `401`.
- Authenticated but disallowed action: `403`.
- Resource outside OWNER scope: `404`.
- Invalid CSRF token: security error response suitable for the frontend.
- Inactive user: deny access without exposing internal account details unnecessarily.
- Invalid current password during password change: validation/security error without logging the supplied password.

Do not include stack traces, hashes, tokens, cookies, or sensitive authentication details in client responses.

---

# Part III — Implementation Components

## 32. Expected Spring Security components

Implement or configure the equivalent of:

- `SecurityConfiguration` / `SecurityFilterChain`.
- `AuthenticationManager`.
- `AuthenticationProvider`.
- Existing BCrypt `PasswordEncoder`.
- A `UserDetailsService` backed by the existing Users repository/model.
- A principal/UserDetails representation containing user ID, username, role, active state, and required display data.
- `PersistentTokenRepository` backed by `persistent_logins`.
- Persistent Remember Me services with a seven-day validity.
- HTTP Session management with 30-minute inactivity timeout.
- Session-fixation protection.
- CSRF configuration suitable for the future responsive/PWA frontend.
- Login success/failure behavior suitable for JSON APIs.
- `AuthenticationEntryPoint` for `401`.
- `AccessDeniedHandler` for `403`.
- Logout handlers for Session and Remember Me cleanup.
- `AuthenticatedUserProvider`.
- Method security where appropriate.
- Authorization checks integrated into existing services/repositories.

Use current Spring Security APIs compatible with the project's Spring Boot version. Do not use deprecated `WebSecurityConfigurerAdapter`.

---

## 33. Suggested Authentication endpoints

```text
POST /api/auth/register          Bootstrap first ADMIN only
POST /api/auth/login             Login
POST /api/auth/logout            Logout current browser
GET  /api/auth/me                Current user
POST /api/auth/change-password   Change own password
```

Administrative password reset belongs to the Users module:

```text
PUT /api/users/{userId}/password
```

Exact path naming may be aligned with existing controller conventions, but semantics must remain unchanged.

---

## 34. DTO principles

Create only the DTOs required by the API, such as:

- Login request.
- Authentication/current-user response.
- Change-password request.
- Initial ADMIN bootstrap request.
- ADMIN password-reset request.

Rules:

- Never return password hashes.
- Never put actor IDs in create/update DTOs when identity comes from the authenticated user.
- Target resource IDs may exist in paths or DTOs when they identify the resource being operated on.
- Keep validation annotations consistent with existing project conventions.
- Do not reuse the User entity directly as a request or response body.

---

## 35. Transaction and revocation rules

Operations that update password, active status, or persistent tokens must be transactionally coherent.

Examples:

- Password reset succeeds and tokens are revoked, or the transaction fails.
- User deactivation succeeds and tokens are revoked, or the transaction fails.
- Do not leave a deactivated user with valid persistent logins due to partial updates.

The implementation must handle username changes safely because `persistent_logins.username` references `users.username` with `ON UPDATE CASCADE`.

---

## 36. Testing requirements

Add unit and integration tests without removing existing tests.

### Authentication tests

- Bootstrap creates the first ADMIN when no users exist.
- A second bootstrap attempt is rejected.
- Concurrent bootstrap cannot create multiple initial ADMIN accounts.
- Valid active user can log in.
- Invalid password is rejected.
- Unknown username is rejected with the same public error shape.
- Inactive user cannot log in.
- Login persists SecurityContext in Session.
- Session fixation protection changes/protects the session identifier.
- Remember Me is created only when requested.
- Remember Me authenticates after normal session expiration.
- Remember Me expires after configured lifetime.
- Logout clears Session and current Remember Me token.
- `/me` returns current user without password hash.
- `/me` returns `401` without authentication.
- Change password requires correct current password.
- Change password stores a BCrypt hash and revokes all Remember Me tokens.
- ADMIN password reset is ADMIN-only and revokes all target-user Remember Me tokens.
- Deactivation prevents login and revokes persistent tokens.
- An inactive user with a prior authentication cannot continue accessing protected resources.
- CSRF is required for protected state-changing requests.
- Passwords, hashes, tokens, and cookies are not exposed in responses.

### Authorization tests

For every protected module, test at least:

- ADMIN authorized behavior.
- OWNER authorized read within scope.
- OWNER denied write.
- OWNER denied access to another OWNER's resources.
- List filtering and pagination totals are OWNER-scoped.
- Individual resource outside OWNER scope returns the selected `404` behavior.
- OWNER can read only Pochi-related Expenses.
- OWNER cannot directly read global Expense ledger entries unless an existing report intentionally presents an authorized calculation.
- OWNER cannot create Driver Debts or register Debt Payments.
- OWNER can perform `OWNER_CLOSE` only on an eligible own Weekly Closing.
- Actor audit fields come from the authenticated user, never from request payloads.
- Changing `userId`, `ownerId`, or resource IDs in requests cannot bypass authorization.

### Regression tests

- Existing business invariants remain enforced.
- Existing immutable historical records remain immutable.
- Reports produce the same calculations for ADMIN, with OWNER results properly scoped.
- Removal of `TEMPORARY_USER_ID` does not change business calculations.

---

# Part IV — Delivery Plan

## 37. Recommended implementation order

Implement in small, reviewable stages:

1. Inspect project Spring Boot/Spring Security versions and existing architecture.
2. Verify the `persistent_logins` migration is present.
3. Implement UserDetails/principal loading from existing `users`.
4. Implement the security chain, JSON authentication behavior, Session, Remember Me, cookies, CSRF, and error handlers.
5. Implement first-ADMIN bootstrap safely.
6. Implement `/login`, `/logout`, `/me`, and own password change.
7. Implement ADMIN password reset and account activation/deactivation revocation.
8. Implement `AuthenticatedUserProvider`.
9. Replace every temporary/hard-coded actor identity.
10. Apply coarse endpoint authorization.
11. Apply ownership filtering/checks module by module.
12. Implement OWNER `OWNER_CLOSE` authorization.
13. Add unit/integration/security tests.
14. Run the complete test suite and correct regressions.
15. Update project documentation with configuration variables and local/production behavior.

Do not attempt a massive unreviewed rewrite of every module in one step.

---

## 38. Configuration expectations

Use externalized configuration for secrets and environment-specific values.

Examples include:

- Remember Me private key/secret.
- Session timeout.
- Cookie secure behavior.
- Allowed frontend origin if cross-origin development requires CORS.
- Production forwarded-header/proxy behavior.

Rules:

- Do not commit secrets.
- Do not hard-code production domains or secret keys.
- Preserve the project's practice of excluding sensitive local configuration from Git.
- Document required environment variables/properties using placeholders only.

---

## 39. Explicitly out of scope

Do not implement:

- JWT or refresh tokens.
- OAuth2/social login.
- Native mobile authentication.
- Public OWNER registration.
- Email-based forgot-password.
- Password-reset token tables.
- `must_change_password`.
- Password history.
- Periodic password expiration.
- Login-history/audit infrastructure unless already required elsewhere.
- Failed-login lockout fields.
- CAPTCHA.
- Redis.
- Spring Session JDBC.
- Dynamic permissions/RBAC tables.
- Multi-role users.
- Historical Pochi ownership.
- Device-management screens.
- Global session-administration screens.

Future requirements can extend the design without making business services dependent on the authentication transport.

---

## 40. Definition of done

Authentication & Authorization are complete when:

- The first ADMIN can be bootstrapped safely on an empty installation.
- Public registration is unavailable after bootstrap.
- ADMIN creates and manages later users.
- Active users can authenticate with username/password.
- Sessions, Remember Me, cookies, CSRF, and logout behave as defined.
- `/me`, password change, and ADMIN password reset work securely.
- Inactive users cannot use the system.
- All temporary user IDs are removed.
- Actor identity always comes from Spring Security.
- ADMIN has the defined global administrative scope.
- OWNER is read-only by default and sees only authorized own/Pochi information.
- `OWNER_CLOSE` is the only initial OWNER domain write.
- Cross-owner ID manipulation does not expose data.
- List totals, filters, reports, and exports are scoped.
- Existing module rules and immutable history remain intact.
- Security and regression tests pass.
- No forbidden infrastructure or terminology was introduced.
