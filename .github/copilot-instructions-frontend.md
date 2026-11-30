# Copilot Instructions — Frontend

## 1. Purpose

This document defines the general implementation rules for the AdministraPochi frontend.

These instructions apply to every frontend module, page, component, hook, form, API integration, and route. They complement the functional specifications stored in `docs/modules/`.

- This document defines **how the frontend must be built**.
- The module documentation defines **what the application must do**.
- Backend DTOs, endpoints, permissions, validations, and business rules remain the source of truth.
- Do not invent business rules, permissions, fields, endpoints, or states that are not supported by the existing documentation or backend.
- When requirements are unclear or conflict with the backend contract, stop and request clarification before implementing an assumption.

Before implementing any module:

1. Read this document completely.
2. Read the corresponding module specification.
3. Inspect the existing frontend conventions and reusable code.
4. Inspect the actual backend DTOs and endpoints involved.
5. Reuse established patterns instead of introducing a new approach without justification.

---

## 2. Current Technology Stack

Use the technologies already selected for AdministraPochi:

- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui
- Axios
- React Hook Form
- Zod
- PWA support when it is intentionally introduced

Do not add libraries merely for convenience. Before installing a dependency, verify that the requirement cannot be solved clearly with the current stack or a small local implementation.

Any new dependency must have a concrete purpose, be actively maintained, and avoid duplicating existing functionality.

---

## 3. General Engineering Principles

All frontend code must follow these principles:

- Prefer simple, explicit, maintainable solutions.
- Do not overengineer.
- Do not create abstractions without demonstrated reuse or complexity.
- Do not duplicate existing logic, components, types, schemas, or utilities.
- Keep business terminology consistent with the backend and documentation.
- Use `Pochi` and `pochi` throughout the domain. Do not replace these terms with `Vehicle` or `vehicle`.
- Preserve the current architecture unless a change has a clear and documented benefit.
- Keep each file focused on a clear responsibility.
- Avoid premature optimization.
- Do not silently change established conventions while implementing a feature.

When modifying existing code, make the smallest coherent change that fully satisfies the requirement.

---

## 4. Responsive and Mobile-First Design

Every page and reusable component must be responsive.

AdministraPochi is intended to work as a web application and later as a PWA, so every implementation must work correctly on both mobile devices and desktop screens.

### Required rules

- Design mobile-first and progressively enhance layouts for larger screens.
- Use Tailwind responsive breakpoints consistently.
- Do not create desktop-only screens that must be repaired later for mobile.
- Do not depend on horizontal scrolling for normal page usage.
- Tables with many columns must have an intentional mobile alternative, such as cards, a reduced column set, expandable rows, or controlled horizontal scrolling when it is genuinely appropriate.
- Dialogs must remain usable on small screens. Use a `Sheet`, full-height layout, or responsive dialog behavior when necessary.
- Forms must remain readable and operable on narrow screens.
- Touch targets must be large enough to use comfortably.
- Navigation, menus, filters, actions, and pagination must remain accessible on mobile.
- Critical actions must not disappear merely because the viewport is small.
- Validate layouts at representative widths, including approximately 360–390 px for mobile and 1280 px or wider for desktop.

Responsive behavior is part of the feature, not an optional visual improvement.

---

## 5. Frontend Organization

Prefer an organization based on responsibilities and business features. Use the existing project structure when it is already established.

A reasonable direction is:

```text
src/
├── api/
├── components/
│   ├── ui/
│   └── shared/
├── features/
├── hooks/
├── layouts/
├── lib/
├── pages/
├── routes/
├── types/
└── utils/
```

These folders are guidelines, not a requirement to create empty directories.

### Responsibilities

- `api/`: shared Axios client, API configuration, interceptors, and cross-cutting HTTP behavior.
- `components/ui/`: shadcn/ui primitives and approved low-level UI components.
- `components/shared/`: reusable application-level components used by multiple features.
- `features/`: code primarily owned by a business feature, including feature-specific API functions, hooks, schemas, types, and components.
- `hooks/`: reusable cross-feature hooks.
- `layouts/`: application shells and shared page layouts.
- `lib/`: library configuration and shared technical helpers.
- `pages/`: route-level composition components.
- `routes/`: route declarations, route guards, and navigation configuration.
- `types/`: truly shared types that do not belong to one feature.
- `utils/`: small, pure, reusable utility functions.

Do not create a new layer, folder, or wrapper only to imitate a theoretical architecture. Add structure when it improves ownership, reuse, readability, or testability.

---

## 6. Components and Composition

Components must be focused, readable, and reusable when reuse is justified.

### Required rules

- Prefer composition over large monolithic components.
- Keep route-level pages responsible mainly for orchestration and composition.
- Extract repeated or complex UI into appropriately named components.
- Do not split trivial markup into multiple components without a concrete benefit.
- Do not create chains such as `Container`, `Wrapper`, `Content`, and `ContentWrapper` when they add no behavior or meaningful abstraction.
- Use explicit props with TypeScript types.
- Avoid hidden side effects inside presentation components.
- Keep server communication and complex state transitions outside purely presentational components.
- Use stable and meaningful list keys. Never use an array index when the data has a stable identifier.
- Prefer controlled, predictable component APIs.
- Keep domain components named with the established business language, for example `PochiCard`, `OwnerSummary`, or `WeeklyClosingStatus`.

A component should be extracted when at least one of these conditions applies:

- It is reused.
- It has meaningful independent behavior.
- It contains enough complexity to obscure the parent component.
- It improves testing or accessibility.
- It represents a recognizable business concept.

---

## 7. TypeScript Rules

TypeScript must be used as a correctness tool, not only as syntax.

### Required rules

- Avoid `any`.
- Do not use type assertions merely to silence compiler errors.
- Define explicit types for component props, API contracts, form values, shared state, and reusable structures.
- Prefer `unknown` over `any` when external data has not yet been validated.
- Model finite states with unions or enums when appropriate.
- Preserve backend nullability instead of pretending values always exist.
- Do not duplicate equivalent types in multiple features.
- Keep types near the feature that owns them unless they are genuinely shared.
- Use the actual backend DTO shape as the source of truth.
- Do not include fields in frontend types that the backend does not return.
- Do not make required backend fields optional merely to avoid handling them correctly.

The project must compile without TypeScript errors.

---

## 8. API Communication and Axios

HTTP communication must be centralized and consistent.

### Required rules

- Use the shared Axios client.
- Do not call `axios.get`, `axios.post`, or similar methods directly from presentation components.
- Configure the backend base URL through environment configuration.
- Never hardcode development or production URLs inside components.
- Configure session cookie support, including `withCredentials`, in the shared client when required by the backend.
- Group feature-specific API functions within the owning feature or approved API layer.
- Use typed request and response DTOs.
- Do not transform backend errors differently on every screen.
- Centralize cross-cutting behavior such as authentication failures and common error normalization.
- Do not swallow errors.
- Do not log sensitive session, credential, or personal information.
- Prevent accidental duplicate submissions when an operation is in progress.
- Cancel or safely ignore obsolete requests when a component can issue overlapping queries.

Example responsibility boundary:

```text
Page or component
    ↓
Feature hook or action
    ↓
Feature API function
    ↓
Shared Axios client
    ↓
Backend
```

API functions should describe domain operations clearly. Prefer names such as `getPochis`, `createUser`, or `closeWeek` over generic names such as `fetchData` or `sendRequest`.

---

## 9. Environment Configuration

Environment-specific values must use Vite environment variables.

### Required rules

- Only expose variables intentionally prefixed with `VITE_`.
- Do not store passwords, secrets, private keys, database credentials, or session secrets in frontend environment files.
- Treat all frontend environment variables as publicly observable by the browser.
- Provide an `.env.example` containing required variable names without real secrets.
- Validate required configuration during application startup when practical.
- Keep development and production configuration separate from application code.

---

## 10. Authentication and Session Handling

The frontend must integrate with the backend session-based authentication model.

### Required rules

- Use HTTP sessions and cookies according to the backend contract.
- Do not store passwords.
- Do not store session identifiers manually in `localStorage` or `sessionStorage`.
- Do not invent JWT handling if the backend uses session cookies.
- Fetch or restore the authenticated user using the backend-supported session endpoint.
- Distinguish initial authentication loading from an unauthenticated state.
- Handle expired sessions consistently.
- On `401 Unauthorized`, clear stale authenticated user state and redirect or present the login flow as appropriate.
- Preserve safe navigation intent when redirecting a user to login, if the routing design supports it.
- Logout must call the backend logout operation and clear local authentication state.
- Do not expose sensitive authentication details in logs or UI messages.

The application must not briefly render protected content before authentication status is known.

---

## 11. Authorization and Role-Aware UI

The backend is the final authority for permissions.

The frontend may adapt the interface to the authenticated user's role and permissions, but hiding a button is never a security control.

### Required rules

- Use the authenticated user and documented permissions to determine visible routes, navigation items, controls, and actions.
- OWNER users must only see operations supported by the documented OWNER permissions.
- ADMIN-only actions must not be presented as available to OWNER users.
- Do not assume that an inaccessible button makes an endpoint secure.
- Always handle `403 Forbidden` responses gracefully.
- Do not infer resource ownership solely from frontend state.
- Do not duplicate backend authorization rules in scattered conditional expressions.
- Centralize reusable role and permission checks when doing so prevents inconsistency.
- Avoid exposing restricted data in preloaded state, logs, hidden HTML, or client-side caches.

Route protection improves navigation and user experience. It does not replace backend authorization.

---

## 12. Forms and Validation

Use React Hook Form and Zod for application forms unless a documented exception exists.

### Required rules

- Define a Zod schema for form validation.
- Connect schemas to React Hook Form through the configured resolver.
- Show clear validation messages next to the relevant field.
- Use labels associated with their inputs.
- Mark required fields clearly.
- Preserve user-entered values when a recoverable submission error occurs.
- Disable or guard submission while the request is in progress.
- Prevent duplicate submissions.
- Map backend validation errors to the form when the backend identifies specific fields.
- Show a clear form-level error when an error cannot be assigned to one field.
- Do not rely only on frontend validation. The backend remains responsible for enforcing business rules.
- Normalize values only when the contract requires it.
- Keep create and update schemas separate when their requirements differ.
- Confirm destructive or irreversible actions.

Frontend validation exists to improve the user experience. It must not contradict or replace backend validation.

---

## 13. UI Components, Tailwind CSS, and shadcn/ui

Use shadcn/ui as the base for reusable interface primitives and Tailwind CSS for styling.

### Required rules

- Check whether shadcn/ui already provides a suitable primitive before creating a custom one.
- Build business-specific components on top of approved primitives.
- Preserve the accessibility behavior of shadcn/ui components.
- Do not edit generated UI primitives unnecessarily when composition or variants solve the requirement.
- Prefer Tailwind utility classes and established variants over inline styles.
- Avoid arbitrary values when a theme token or normal Tailwind scale value is appropriate.
- Do not repeat hardcoded colors throughout the application.
- Use consistent spacing, typography, border radius, status colors, and interaction states.
- Keep visual variants intentional and limited.
- Use a class composition helper when the project already provides one.
- Do not introduce a second styling system.

Custom components are appropriate for domain concepts such as:

- `PochiCard`
- `OwnerSummary`
- `WeeklyClosingStatus`
- `DebtPaymentDialog`

Do not recreate common primitives such as buttons, dialogs, selects, or dropdown menus without a justified limitation in the existing component.

---

## 14. Required UI States

Every page or component that depends on asynchronous data must intentionally handle all applicable states.

### Required states

- Initial loading
- Refreshing or background loading, when applicable
- Success
- Empty result
- Validation error
- API or unexpected error
- Unauthorized (`401`)
- Forbidden (`403`)
- Not found (`404`), when applicable
- Submitting or mutating
- Successful mutation feedback

### Rules

- Do not display a blank page while loading.
- Do not display an empty table as if it were a completed result without explaining that no records exist.
- Error messages must tell the user what happened in useful language without exposing technical internals.
- Preserve existing data during a background refresh when possible.
- Use appropriate skeletons, spinners, inline indicators, alerts, or empty-state components consistently.
- Provide a retry action when retrying is safe and useful.
- Success feedback must be proportional to the action and must not interrupt normal workflow unnecessarily.

---

## 15. Data Presentation

Data must be presented using the domain vocabulary and formats expected by AdministraPochi users.

### Required rules

- Keep raw values available for calculations and use formatting only for display.
- Centralize reusable formatting for currency, dates, times, percentages, and status labels.
- Use the intended locale and timezone behavior consistently.
- Do not perform financial calculations with formatted strings.
- Make zero values visually distinct from missing values when the distinction matters.
- Do not replace `null`, unknown, not applicable, and zero with the same label.
- Use clear labels for money recovered from debts, including its origin, payer, and associated debt when required by the module specification.
- Avoid presenting internal identifiers unless they are meaningful to the user.

Business calculations must follow the module documentation and backend rules. Do not re-derive totals differently on individual screens.

---

## 16. State Management

Use the simplest state model that correctly represents the feature.

### Required rules

- Keep transient local UI state close to the component that owns it.
- Do not introduce global state for a value used by one screen.
- Keep authenticated user state and truly application-wide concerns in an appropriate shared layer.
- Treat backend data and local UI state as different concerns.
- Do not copy server data into multiple unrelated stores without a reason.
- Avoid derived state when it can be computed safely from existing state.
- Do not use effects to perform calculations that can happen during rendering.
- Keep effects focused on actual side effects.

If a new state-management or server-cache library is proposed, document the problem it solves before adding it.

---

## 17. Routing and Navigation

Routes must reflect user permissions and application structure.

### Required rules

- Define routes in a centralized and discoverable location.
- Use layouts for shared navigation and page shells.
- Protect authenticated routes.
- Apply role-aware route access where required.
- Provide a not-found route.
- Do not hardcode navigation paths repeatedly across components.
- Ensure browser back and forward navigation behaves predictably.
- Use query parameters for shareable filters, searches, pagination, or tabs when appropriate.
- Avoid placing sensitive information in URLs.
- Navigation must remain usable on mobile.

---

## 18. Accessibility

Accessibility is part of implementation quality and must be considered from the start.

### Minimum requirements

- Use semantic HTML.
- Associate labels with form inputs.
- Use actual buttons for actions and links for navigation.
- Maintain visible keyboard focus.
- Support keyboard operation for interactive elements.
- Preserve accessible names and descriptions in icon-only controls.
- Provide meaningful alternative text for informative images.
- Use empty alternative text for purely decorative images.
- Do not communicate status using color alone.
- Maintain adequate contrast.
- Keep heading levels logical.
- Announce important dynamic feedback when appropriate.
- Respect reduced-motion preferences for nonessential animations.

Do not add ARIA attributes when correct native HTML already provides the required semantics.

---

## 19. PWA Readiness

Build the application so that a PWA layer can be introduced without redesigning the entire frontend.

### Current rule

Do not implement offline behavior, background synchronization, or complex service-worker caching unless the corresponding PWA task has been explicitly approved.

### Readiness requirements

- Maintain responsive layouts.
- Avoid assumptions that the application always runs on a large screen.
- Keep navigation touch-friendly.
- Use environment-independent asset paths.
- Avoid browser APIs without checking support when they are not universally available.
- Ensure critical workflows remain understandable on mobile.
- Design update and cache behavior deliberately when PWA support is introduced.
- Never cache sensitive authenticated API responses without a specific security review and approved strategy.

PWA readiness does not mean pretending that network-dependent operations work offline.

---

## 20. Error Handling and User Feedback

Errors must be handled consistently and safely.

### Required rules

- Convert technical backend or Axios failures into user-friendly messages.
- Preserve enough internal context for development diagnostics without exposing it to users.
- Do not display stack traces, raw SQL messages, cookie values, or server internals.
- Distinguish validation errors, authentication errors, authorization errors, not-found errors, conflicts, and unexpected failures when the backend contract allows it.
- Use consistent toast, alert, inline, and page-level error patterns.
- Do not use a toast as the only representation of an error that blocks completing a form.
- Log only information appropriate for the current environment.
- Remove temporary debugging logs before considering a feature complete.

---

## 21. Performance

Optimize intentionally, not speculatively.

### Required rules

- Avoid unnecessary rerenders caused by unstable props or duplicated state.
- Do not add memoization everywhere by default.
- Lazy-load route-level areas when it provides a meaningful benefit.
- Keep large assets optimized.
- Do not fetch the same data repeatedly without a reason.
- Debounce search inputs when they trigger remote requests and the use case requires it.
- Paginate or virtualize genuinely large datasets rather than rendering an unbounded list.
- Prefer measurable improvements over theoretical micro-optimizations.

Correctness, clarity, accessibility, and maintainability take priority over premature optimization.

---

## 22. Testing

Tests must focus on behavior and business-critical interaction, not implementation details.

When the project testing setup is available, prioritize tests for:

- Authentication state and protected navigation
- Role-aware UI behavior
- Critical forms and validation
- API success and failure states
- Loading and empty states
- Destructive action confirmations
- Financial or operational calculations performed in the frontend
- Reusable components with meaningful behavior
- Regression-prone workflows

### Testing rules

- Prefer queries and assertions that reflect how a user interacts with the UI.
- Do not test internal state or private implementation details when behavior can be tested.
- Mock network boundaries, not every internal function.
- Include negative and permission-related cases.
- A feature is not considered safe merely because its happy path works manually.

Do not introduce a new testing framework without first checking the existing project setup.

---

## 23. Code Quality

All contributed code must meet the existing project quality gates.

### Required rules

- TypeScript must compile.
- ESLint must pass.
- The Vite production build must pass.
- Tests related to the change must pass.
- Remove unused imports, variables, components, and dead code.
- Remove debugging code and temporary console output.
- Use clear names that reflect domain intent.
- Keep comments focused on why a non-obvious decision exists, not on restating the code.
- Do not leave commented-out implementations.
- Do not bypass lint or type errors without documenting a legitimate reason.
- Maintain the existing formatting conventions.

---

## 24. Security

Frontend code must avoid creating avoidable security risks.

### Required rules

- Never include secrets in frontend code or environment variables.
- Never trust client-side authorization.
- Do not render unsanitized HTML from external or user-controlled sources.
- Avoid `dangerouslySetInnerHTML`; use it only after an explicit security review and sanitization strategy.
- Do not expose sensitive data in URLs, logs, analytics, local storage, or error messages.
- Use backend-supported CSRF protections and cookie configuration.
- Keep dependencies reviewed and limited.
- Do not weaken browser security controls to make development easier.
- Do not create fake security by obscuring routes or DOM elements.

If a requirement could expose another user's Pochis or operational data, stop and verify the backend authorization contract before continuing.

---

## 25. Documentation and Implementation Handoff

For each module implementation:

- Reference the module specification used.
- State any material assumption.
- Document any intentional deviation from existing frontend conventions.
- Identify new environment variables.
- Identify new dependencies and why they were necessary.
- Summarize the routes, components, hooks, API functions, schemas, and tests created or changed.
- Do not mark unresolved requirements as completed.

When handing work to another developer or Copilot, provide the exact files and contracts that must be reviewed first.

---

## 26. Definition of Done

A frontend feature is complete only when all applicable criteria below are satisfied.

### Functional correctness

- The feature follows the module specification.
- It uses the real backend contract and documented DTOs.
- It does not invent business rules, permissions, endpoints, or fields.
- Success and failure flows behave correctly.

### Responsive behavior

- It works on mobile and desktop.
- Mobile layout was intentionally designed, not merely compressed.
- Actions, forms, navigation, dialogs, tables, and feedback remain usable on small screens.

### Authentication and authorization

- Session handling follows the backend model.
- Protected content does not render before authentication is resolved.
- Role-aware UI behavior is correct.
- `401` and `403` responses are handled.
- Frontend restrictions are not treated as backend security.

### Forms and API integration

- Forms use React Hook Form and Zod when applicable.
- Validation messages are clear.
- Duplicate submissions are prevented.
- API functions use the shared Axios client.
- Components do not contain scattered direct Axios calls.
- Loading, submitting, error, empty, and success states are implemented where applicable.

### UI quality

- Existing shadcn/ui primitives and shared components are reused.
- Styling follows Tailwind and theme conventions.
- No unnecessary visual primitives or abstractions were introduced.
- The interface uses consistent domain terminology.

### Accessibility

- Inputs have labels.
- Keyboard and focus behavior work.
- Interactive elements use correct semantics.
- Status is not communicated through color alone.
- Icon-only controls have accessible names.

### Code quality

- No unnecessary `any` types were introduced.
- No duplicated types, schemas, API logic, or formatting logic were added.
- TypeScript compilation passes.
- ESLint passes.
- The production build passes.
- Relevant tests pass.
- Debugging code and dead code were removed.

### Documentation

- Material assumptions and deviations are documented.
- New environment variables and dependencies are documented.
- The implementation summary accurately reflects what was completed.

If one of these criteria does not apply, it may be marked as not applicable with a short explanation. It must not simply be ignored.

---

## 27. Instruction for Copilot Before Each Module

Use the following working order:

1. Read `docs/copilot-instructions-frontend.md` completely.
2. Read the corresponding specification in `docs/modules/`.
3. Inspect the existing frontend implementation and reuse its conventions.
4. Inspect the real backend endpoints and DTOs required by the module.
5. Present any conflict or missing contract before implementation.
6. Implement the smallest coherent solution that satisfies the requirements.
7. Validate responsive behavior, permissions, UI states, accessibility, TypeScript, linting, build, and tests.
8. Report the files changed, decisions made, assumptions, and any remaining issue.

Do not proceed by inventing missing business rules. Do not replace established terminology. Do not introduce a new architecture for one module.
