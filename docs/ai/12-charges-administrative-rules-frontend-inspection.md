# Incremento 12 — Inspección Frontend: Administrative Charges & Administrative Rules

## Alcance

Inspección de solo lectura del frontend existente para preparar la gestión de cobros y reglas administrativas. No se modificó código, instalaron dependencias, ejecutaron pruebas ni realizaron llamadas al backend. El único archivo creado es este informe.

La búsqueda de referencias a `AdministrationCharge`, `AdministrationFeeRule`, `/api/administration-charges` y `/api/administration-fee-rules` no encontró servicios, tipos o componentes frontend que consuman esos contratos. El menú contiene una entrada de cobros, pero su ruta resuelve a un placeholder.

## 1. Resumen ejecutivo

- **PARCIAL — Cobros administrativos:** aparece “Cobros administrativos” en la navegación para ADMIN y OWNER (`navigation.ts`), pero `/app/charges` no tiene página funcional; el router la resuelve a `ShellPlaceholder`. No hay tipos, servicios, hooks, formularios, listados, detalle ni pruebas de cobros.
- **NO IMPLEMENTADO — Reglas de cobros administrativos:** no hay frontend para `AdministrationFeeRule`. La sección de configuración existente solo conduce a reglas de liquidación (`SettlementRule`).
- **IMPLEMENTADO — Patrones reutilizables:** hay listados paginados, filtros de Pochi/fecha, vistas de detalle, validaciones de dinero, notas de ajuste, avisos de conflicto, formularios con confirmación y visualización de auditoría en Settlements, Settlement Rules y Debts.
- **INCOMPATIBILIDAD — Settlement Rules no es Administration Fee Rules:** su API, DTO y modelo difieren. Settlement Rule representa un `shiftCount` con un `amount`; Administration Fee Rule tiene `oneShiftAmount` y `twoShiftsAmount` en la misma regla. No son intercambiables ni debe apuntarse la interfaz existente a los endpoints nuevos sin adaptar su contrato.
- **SEGURIDAD — Patrón disponible:** la navegación filtra opciones por rol, y las rutas administrativas se protegen con `RequireRole`. El menú de cobros ya está visible a ambos roles, consistente con lectura ADMIN/OWNER; un control de UI no sustituye la autorización backend.
- **NO IMPLEMENTADO — Integración HTTP:** no hay llamadas frontend a los endpoints administrativos conocidos ni modelos que tipen sus requests/responses.
- **REQUIERE DECISIÓN FUNCIONAL:** el backend no soporta editar/cancelar cobros; la UI debe representar el cobro como registro de solo lectura una vez creado. También se necesita decidir cómo distinguir desactivar una regla de cerrar su vigencia, pues son acciones distintas en el contrato.

## 2. Inventario de componentes existentes

| Componente | Evidencia y responsabilidad | Estado |
|---|---|---|
| Navegación “Cobros administrativos” | [`navigation.ts`](../../frontend/src/app/router/navigation.ts), entrada `charges`, ruta `/app/charges`, roles `ADMIN` y `OWNER`. | **PARCIAL** — existe enlace, no una funcionalidad. |
| Ruta `/app/charges/*` | [`router.tsx`](../../frontend/src/app/router/router.tsx), construcción dinámica de rutas desde `navigationItems`; las rutas no implementadas se muestran como `ShellPlaceholder`. | **PARCIAL** — resuelve una ruta provisional, no lista ni detalle de cobros. |
| Catálogo “Reglas y catálogos” | [`RulesCatalogPage.tsx`](../../frontend/src/features/settlement-rules/pages/RulesCatalogPage.tsx), ofrece solo “Reglas de liquidación”. | **NO IMPLEMENTADO** para reglas administrativas. |
| API de Settlement Rules | [`settlementRules.api.ts`](../../frontend/src/features/settlement-rules/api/settlementRules.api.ts), funciones de lista, detalle, alta, actualización y cambio de `validTo`, todas para `/api/settlement-rules`. | **IMPLEMENTADO** para Settlement Rules; **NO IMPLEMENTADO** para Administration Fee Rules. |
| Formulario y listado de Settlement Rules | [`SettlementRuleForm.tsx`](../../frontend/src/features/settlement-rules/components/SettlementRuleForm.tsx), [`SettlementRulesPage.tsx`](../../frontend/src/features/settlement-rules/pages/SettlementRulesPage.tsx), detalle y diálogo de vigencia. | **IMPLEMENTADO** para reglas de liquidación; patrones, no funcionalidad administrativa. |
| Settlements | [`settlements.api.ts`](../../frontend/src/features/settlements/api/settlements.api.ts), [`SettlementForm.tsx`](../../frontend/src/features/settlements/components/SettlementForm.tsx), [`SettlementsPage.tsx`](../../frontend/src/features/settlements/pages/SettlementsPage.tsx), [`SettlementDetailPage.tsx`](../../frontend/src/features/settlements/pages/SettlementDetailPage.tsx). | **IMPLEMENTADO**; patrón financiero cercano para selección de Pochi/fecha, importes y detalle. |
| Debts | [`DebtsPage.tsx`](../../frontend/src/features/debts/DebtsPage.tsx), [`DebtDetailPage.tsx`](../../frontend/src/features/debts/DebtDetailPage.tsx), [`api.ts`](../../frontend/src/features/debts/api.ts). | **IMPLEMENTADO**; patrón de filtros, detalle y auditoría, pero su estado/pagos/cancelación no aplican directamente a cobros. |
| Control de roles y sesión | [`RequireRole.tsx`](../../frontend/src/app/router/RequireRole.tsx), [`RequireAuth.tsx`](../../frontend/src/app/router/RequireAuth.tsx), [`AppShell.tsx`](../../frontend/src/layouts/AppShell.tsx), [`csrf.ts`](../../frontend/src/features/auth/api/csrf.ts), [`SessionLostListener.tsx`](../../frontend/src/app/router/SessionLostListener.tsx). | **IMPLEMENTADO** como infraestructura común. |
| Mensajes HTTP | [`apiError.ts`](../../frontend/src/services/apiError.ts), [`ruleErrors.ts`](../../frontend/src/features/settlement-rules/utils/ruleErrors.ts). | **IMPLEMENTADO** genéricamente; no hay mapeo específico de errores de cobro ni de reglas administrativas. |

No se encontraron archivos frontend denominados o referidos como `AdministrationCharge`, `AdministrationFeeRule`, `administration-charges` o `administration-fee-rules`.

## 3. Estado actual de Administrative Charges

**NO IMPLEMENTADO como interfaz funcional.** La única presencia es la entrada de navegación:

- [`navigation.ts`](../../frontend/src/app/router/navigation.ts), `navigation`: etiqueta “Cobros administrativos”, path `/app/charges`, roles `ADMIN` y `OWNER`.
- [`router.tsx`](../../frontend/src/app/router/router.tsx), rutas construidas desde `navigationItems`: los paths sin página concreta se montan como `ShellPlaceholder`.
- No se encontraron API functions, interfaces TypeScript, schemas, hooks, páginas o componentes de cobros.
- No existe formulario que capture Pochi/fecha, muestre el importe sugerido, permita ajuste con nota ni consulte Settlement relacionados.
- No existe listado con filtros por Pochi, fechas o ajuste, detalle, errores administrativos contextualizados ni test del módulo.
- La presencia del elemento de navegación no equivale a soporte para listar, consultar detalle o crear. La ruta provisional no consume datos.

**Alineación posible con el backend conocido:** el backend permite crear un cobro enviando Pochi, fecha y opcionalmente importe/nota; resuelve por sí mismo regla, asignaciones y Settlement. No hay edición/cancelación. La UI futura no debe presentar esas operaciones como existentes ni asumir que el request recibe IDs de Settlement o de regla.

## 4. Estado actual de Administrative Rules

**NO IMPLEMENTADO como interfaz funcional.**

- [`RulesCatalogPage.tsx`](../../frontend/src/features/settlement-rules/pages/RulesCatalogPage.tsx), `RulesCatalogPage`: el catálogo solo enlaza a reglas de liquidación.
- [`router.tsx`](../../frontend/src/app/router/router.tsx): las rutas concretas bajo `/app/rules` son el catálogo y las páginas de Settlement Rules. No se encontró ruta para Administration Fee Rules.
- No existen tipos, servicios, hooks, schemas, páginas o formularios para `AdministrationFeeRule`.
- No existe interfaz para llamar al endpoint `/applicable`, crear o actualizar los importes de uno/dos turnos, desactivar una regla o visualizar conflictos del backend administrativo.
- Las funciones de creación/cambio de vigencia de Settlement Rules no prueban soporte administrativo: usan rutas y estructuras diferentes.

## 5. Contratos HTTP y modelos TypeScript

### Contratos administrativos conocidos frente al frontend

| Contrato backend | Evidencia frontend | Evaluación |
|---|---|---|
| `POST /api/administration-charges`; body con Pochi, fecha, `amount` opcional y `note` opcional | No existe función ni request type de cobro. | **NO IMPLEMENTADO** |
| `GET /api/administration-charges`; filtros Pochi, fecha exacta/rango, creador, ajustado; respuesta paginada | No existe función ni filtro/type de cobro. El frontend sí soporta paginación Spring en otras features. | **NO IMPLEMENTADO** |
| `GET /api/administration-charges/{id}`; `AdministrationChargeResponse` | No existe tipo ni llamada de detalle. | **NO IMPLEMENTADO** |
| `POST /api/administration-fee-rules`; `AdministrationFeeRuleCreateRequest` | No existe llamada ni request type. | **NO IMPLEMENTADO** |
| `PUT /api/administration-fee-rules/{id}`; `AdministrationFeeRuleUpdateRequest` | No existe llamada ni request type. | **NO IMPLEMENTADO** |
| `GET /api/administration-fee-rules`, `GET /{id}`, `GET /applicable` | No existe API o response type. | **NO IMPLEMENTADO** |
| `PATCH /api/administration-fee-rules/{id}/deactivate` | No existe llamada ni interfaz de desactivación. | **NO IMPLEMENTADO** |

### Contratos existentes comparables, no compatibles

- [`SettlementRuleResponse` y request types](../../frontend/src/features/settlement-rules/types/settlementRule.types.ts) modelan `pochiId`, `shiftCount: 1 | 2`, un `amount`, rango y filtros de paginación. El backend de reglas administrativas usa dos importes (`oneShiftAmount`, `twoShiftsAmount`), `active` y sus propios endpoints. La response de Settlement Rules tampoco tipa los campos administrativos.
- [`settlementRules.api.ts`](../../frontend/src/features/settlement-rules/api/settlementRules.api.ts) llama `/api/settlement-rules`; resuelve vigencia con PATCH a `/{id}` y body `validTo`. El backend administrativo desactiva con PATCH `/{id}/deactivate`; no equivale a cerrar vigencia.
- [`SettlementRuleCreateRequest`](../../frontend/src/features/settlement-rules/types/settlementRule.types.ts) no es un request válido para `AdministrationFeeRuleCreateRequest`. Reutilizarlo directamente implicaría campos faltantes y otros ajenos al contrato.
- [`settlementFiltersSchema`](../../frontend/src/features/settlements/schemas/settlement.schema.ts) valida `workDate`, `workDateFrom`/`workDateTo`, Pochi y conductor; no valida los filtros específicos del cobro (`chargeDate`, rango, `createdById`, `adjusted`).
- [`settlementRuleFiltersSchema`](../../frontend/src/features/settlement-rules/schemas/settlementRule.schema.ts) valida `shiftCount` y filtros/paginación de Settlement Rules; no contiene el parámetro `global` ni reproduce los filtros de Administration Fee Rules.
- [`SpringPage`](../../frontend/src/features/assignments/types/assignment.types.ts) y componentes de listados sirven como patrón para respuestas paginadas. El endpoint de lista de reglas administrativas conocido devuelve una lista, no necesariamente `SpringPage`; no asumir paginación en ese contrato.
- Dinero se representa como `number` en tipos Settlement/Debt y se formatea con [`settlementMoney.ts`](../../frontend/src/features/settlements/utils/settlementMoney.ts). Es un patrón de presentación, no evidencia de un tipo administrativo ya acordado.

**Errores:** [`apiErrorMessage`](../../frontend/src/services/apiError.ts) muestra el `detail` recibido para 400/404/409 cuando está disponible y usa mensajes genéricos de respaldo. [`ruleErrorMessage`](../../frontend/src/features/settlement-rules/utils/ruleErrors.ts) traduce 409 a un conflicto que habla de “ámbito y número de turnos”; esa semántica es específica de Settlement Rules y no debe reutilizarse para el traslape de Administration Fee Rules.

## 6. Componentes y patrones reutilizables

La reutilización recomendada es de convenciones y controles visuales; no de DTOs, APIs o reglas de negocio.

### Settlements Management

- [`SettlementsPage.tsx`](../../frontend/src/features/settlements/pages/SettlementsPage.tsx), `SettlementList`/`SettlementsPage`: filtros por fecha exacta/rango y Pochi, filtros serializados en URL, tabla responsive con alternativa de cards, estados de carga/vacío/error, filtros aplicados y navegación paginada.
- [`SettlementForm.tsx`](../../frontend/src/features/settlements/components/SettlementForm.tsx), `SettlementForm`: selección de Pochi y fecha, carga de disponibilidad, selección de asignaciones, consulta de importe esperado, ajuste con motivo, validación monetaria, confirmación y prevención de salida con cambios sin guardar.
- [`SettlementDetailPage.tsx`](../../frontend/src/features/settlements/pages/SettlementDetailPage.tsx), `SettlementDetailPage`: importes, Pochi, fecha, asignaciones relacionadas, notas/motivos y auditoría.
- [`settlementMoney.ts`](../../frontend/src/features/settlements/utils/settlementMoney.ts): helpers de formato/entrada y comparación en unidades menores para evitar comparar floats directamente.

### Settlement Rules Management

- [`SettlementRulesPage.tsx`](../../frontend/src/features/settlement-rules/pages/SettlementRulesPage.tsx): filtros, paginación, lista responsive, badges de vigencia, carga/error/vacío y diálogo de cierre de vigencia.
- [`SettlementRuleForm.tsx`](../../frontend/src/features/settlement-rules/components/SettlementRuleForm.tsx) y [`settlementRule.schema.ts`](../../frontend/src/features/settlement-rules/schemas/settlementRule.schema.ts): patrón para ámbito global/específico, selector de Pochi, validación de rango y mensajes por campo.
- [`RuleValidToDialog.tsx`](../../frontend/src/features/settlement-rules/components/RuleValidToDialog.tsx): confirmación explícita de cambio de `validTo`, visualización del efecto y manejo de errores.
- **Límite:** no copiar las semánticas de “cerrar vigencia” para el endpoint backend de desactivación administrativa, ni asumir igual comportamiento histórico. El formulario existente presenta una cantidad por regla y un solo `shiftCount`.

### Debts & Debt Payments

- [`DebtsPage.tsx`](../../frontend/src/features/debts/DebtsPage.tsx): filtros reproducibles desde URL, tabla/cards responsive, estado vacío, paginación y botón de alta condicionado a ADMIN.
- [`DebtDetailPage.tsx`](../../frontend/src/features/debts/DebtDetailPage.tsx): relaciones, montos, auditoría e historial. Los diálogos de pago/cancelación muestran consecuencias antes de confirmar.
- **Límite:** los estados PENDING/PARTIALLY_PAID/PAID/CANCELLED y el historial de pagos son conceptos propios de deuda. El backend de cobros no declara estados ni cancelación, por lo que estos controles no se deben trasladar como funcionalidad Charge.

### Weekly Closing y Pochi Daily Status

- [`closingErrors.ts`](../../frontend/src/features/weekly-closings/utils/closingErrors.ts) extrae payload estructurado de conflictos 409 relacionados con días sin resolver; es específico al contrato de cierre.
- [`DailyStatusesPage.tsx`](../../frontend/src/features/daily-statuses/pages/DailyStatusesPage.tsx) y sus acciones usan carga, errores, estados vacíos y acciones restringidas por rol.
- [`apiError.ts`](../../frontend/src/services/apiError.ts) permite presentar el detalle backend 409 de manera común cuando existe.
- No se encontró componente de frontend que identifique por adelantado una fecha bloqueada para crear un cobro ni un componente específico para las restricciones financieras de Pochi Daily Status. La futura UI deberá tratar el conflicto devuelto por backend; no deducirlo solo desde componentes de cierres/statuses.

## 7. Seguridad y navegación ADMIN/OWNER

- [`AppShell.tsx`](../../frontend/src/layouts/AppShell.tsx), `Navigation`: filtra cada item de menú con `item.roles.includes(role)`.
- [`navigation.ts`](../../frontend/src/app/router/navigation.ts): cobros administrativos está configurado para `ADMIN` y `OWNER`; la sección “Reglas y catálogos” solo para ADMIN.
- [`router.tsx`](../../frontend/src/app/router/router.tsx): las páginas protegidas por `RequireRole` están agrupadas bajo `adminRoles`. La ruta de cobros actual se genera como placeholder desde el item de navegación; las rutas existentes de configuración son admin-only.
- [`RequireRole.tsx`](../../frontend/src/app/router/RequireRole.tsx): si el usuario autenticado no tiene rol requerido, presenta “Acceso denegado”. [`RequireAuth.tsx`](../../frontend/src/app/router/RequireAuth.tsx) controla sesión antes de montar contenido protegido.
- [`csrf.ts`](../../frontend/src/features/auth/api/csrf.ts): agrega token CSRF a mutaciones POST/PUT/PATCH/DELETE; ante 401 no excluido despacha `auth:unauthorized`. [`SessionLostListener.tsx`](../../frontend/src/app/router/SessionLostListener.tsx) limpia cache/token y redirige a login.
- [`apiError.ts`](../../frontend/src/services/apiError.ts): 401 no devuelve un mensaje local (la sesión maneja redirección); 403 se presenta como problema de permisos/seguridad. Algunas páginas traducen 403 con mensaje específico, como [`SettlementsPage.tsx`](../../frontend/src/features/settlements/pages/SettlementsPage.tsx).

**Alineación con permisos backend conocidos:**

- **ADMIN:** el futuro flujo UI debe permitir listar y crear cobros, y administrar reglas.
- **OWNER:** la navegación de cobros ya es visible; el backend permite consultar cobros propios pero deniega creación. No hay acceso backend a reglas.
- **PARCIAL:** la visibilidad de menú concuerda con ambas roles para cobros, pero la ruta aún es placeholder. No existe aún control de acción “Crear” por rol porque no existe la página.
- **No confundir:** ocultar acciones o proteger una ruta en frontend no sustituye los permisos del servidor.

## 8. Patrones de UX existentes

| Necesidad observada | Patrón existente | Evaluación |
|---|---|---|
| Tabla, cards y paginación | [`SettlementsPage.tsx`](../../frontend/src/features/settlements/pages/SettlementsPage.tsx), [`SettlementRulesPage.tsx`](../../frontend/src/features/settlement-rules/pages/SettlementRulesPage.tsx), [`DebtsPage.tsx`](../../frontend/src/features/debts/DebtsPage.tsx) | **IMPLEMENTADO como patrón**; responsividad por cards en pantalla estrecha y tabla en escritorio. |
| Filtros de Pochi y fechas | Settlement/Settlement Rules y sus Zod schemas | **IMPLEMENTADO como patrón**; el tipo de filtros de cobro aún no existe. |
| Campos monetarios y ajuste justificado | [`SettlementForm.tsx`](../../frontend/src/features/settlements/components/SettlementForm.tsx), [`settlement.schema.ts`](../../frontend/src/features/settlements/schemas/settlement.schema.ts) | **IMPLEMENTADO como patrón**, incluye motivo cuando aceptado difiere del esperado. El cargo requiere mapear `amount`/`note`, no copiar names de Settlement. |
| Confirmación antes de operación sensible | Diálogos en Settlement Rule y Debt Detail | **IMPLEMENTADO como patrón**; crear cobro puede usar el mismo estilo, teniendo en cuenta que backend no ofrece reversa. |
| Detalle y auditoría | [`SettlementDetailPage.tsx`](../../frontend/src/features/settlements/pages/SettlementDetailPage.tsx), [`DebtDetailPage.tsx`](../../frontend/src/features/debts/DebtDetailPage.tsx) | **IMPLEMENTADO como patrón**; no hay DTO/página de detalle para cobro aún. |
| Carga/error/vacío/reintento | Páginas Settlement, Rules y Debts con `Skeleton`, `role=status` y `role=alert` | **IMPLEMENTADO como patrón**; se puede reutilizar la convención visual. |
| Avisos de conflicto | [`apiError.ts`](../../frontend/src/services/apiError.ts), [`ruleErrors.ts`](../../frontend/src/features/settlement-rules/utils/ruleErrors.ts) | **PARCIAL**; mensaje general admite 409, pero no existe interpretación de conflictos administrativos. |
| Estado visual de regla | [`RuleValidityBadge.tsx`](../../frontend/src/features/settlement-rules/components/RuleValidityBadge.tsx), `RuleValidToDialog` | **IMPLEMENTADO para Settlement Rules**; una badge de vigencia no comunica necesariamente `active=false`. |

## 9. Pruebas y cobertura

No se ejecutaron pruebas. La inspección de archivos `*.test.*` encontró:

- [`settlementRules.api.test.ts`](../../frontend/src/features/settlement-rules/api/settlementRules.api.test.ts): rutas y métodos del contrato Settlement Rules, CSRF, filtros inválidos y propagación de errores 400/404/409.
- [`settlementRule.schema.test.ts`](../../frontend/src/features/settlement-rules/schemas/settlementRule.schema.test.ts) y [`ruleValidity.test.ts`](../../frontend/src/features/settlement-rules/utils/ruleValidity.test.ts): validaciones y lógica de vigencia de reglas de liquidación.
- [`settlements.api.test.ts`](../../frontend/src/features/settlements/api/settlements.api.test.ts): disponibilidad paginada, resolver de Settlement Rules, mutaciones/CSRF, validación financiera y propagación de errores.
- [`useDailyStatusMutations.test.tsx`](../../frontend/src/features/daily-statuses/hooks/useDailyStatusMutations.test.tsx) y [`dailyStatus.schema.test.ts`](../../frontend/src/features/daily-statuses/schemas/dailyStatus.schema.test.ts): patrón de prueba para hooks de mutación y validación de estados diarios.
- [`navigationContext.test.ts`](../../frontend/src/lib/navigationContext.test.ts): contexto de navegación, no cobertura de permisos/rutas de cobros.

**Vacíos concretos:**

- **NO IMPLEMENTADO:** pruebas de API, schema, hook, página, ruta o navegación de cobros administrativos.
- **NO IMPLEMENTADO:** pruebas de API, schema, mutaciones, formulario o listado de Administration Fee Rules.
- No hay prueba que asegure que OWNER solo ve el elemento de consulta de cobros o que no obtiene acceso a reglas desde la interfaz.
- No hay prueba de presentación de errores específicos 400/404/409 para cobros o reglas administrativas.
- Las pruebas de Settlement Rules verifican ese contrato separado; no prueban compatibilidad con el contrato administrativo.

## 10. Funcionalidades faltantes

- **NO IMPLEMENTADO:** listado, filtros, paginación y detalle de cobros.
- **NO IMPLEMENTADO:** alta de cobros y presentación del importe sugerido, importe modificado con nota, Settlement vinculado y creador.
- **NO IMPLEMENTADO:** mensajes/presentación específica para cobro duplicado, fecha cerrada o Pochi Daily Status incompatible.
- **NO IMPLEMENTADO:** páginas, formularios, API, modelos y validaciones para Administration Fee Rules.
- **NO IMPLEMENTADO:** filtro/consulta de regla aplicable y manejo de traslapes administrativos.
- **NO IMPLEMENTADO:** acción visual de desactivar regla.
- **NO IMPLEMENTADO:** rutas funcionales para ambas features; la ruta `/app/charges` actual permanece placeholder.
- **NO IMPLEMENTADO por backend conocido:** editar/cancelar cobros. No debe implementarse una acción frontend que simule estas operaciones.
- **IMPLEMENTADO parcialmente como infraestructura:** navegación, seguridad de rutas y componentes generales que podrían servir como patrones.

## 11. Riesgos e incompatibilidades

1. **Riesgo de contrato:** reutilizar `SettlementRuleCreateRequest` enviaría `shiftCount`/`amount` donde se requieren `oneShiftAmount`/`twoShiftsAmount`.
2. **Semántica distinta:** el flujo actual de Settlement Rules usa PATCH de `validTo` para cerrar vigencia; Administration Fee Rules usa PATCH `/{id}/deactivate`. Cerrar una vigencia no significa desactivar una regla.
3. **Mensaje 409 no reusable sin cambios:** `ruleErrorMessage` menciona conflicto por ámbito y número de turnos; el conflicto de traslape administrativo corresponde a reglas superpuestas por ámbito y no expone el mismo modelo de una sola tarifa por turno-count.
4. **Ruta aparente sin función:** un usuario puede ver “Cobros administrativos” en el menú, pero el path lleva al placeholder. El menú no acredita que el listado o contrato se consuma.
5. **No asumir ajuste ilimitado o reglas históricas:** interfaz y copy deben reflejar los límites reales del backend; el cliente no debe calcular como fuente de verdad la regla ni permitir funciones ausentes.
6. **Errores contextuales:** el helper genérico puede mostrar `detail`, pero no hay mapeo específico para traducir conflictos administrativos o conectarlos con el campo relevante.
7. **Cobro sin cancelación:** controles de reversa/cancelación de deuda son inadecuados para el cobro porque su API no expone cancel/delete.
8. **Cobertura nula de incremento:** no hay tests frontend que protejan integración de cobros/reglas frente a cambios de contrato.

## 12. Recomendaciones para el diseño

Son criterios para la futura implementación, no cambios realizados ni diseño de pantallas:

- Mantener módulos/API/types separados para `AdministrationCharge` y `AdministrationFeeRule`; reutilizar controles visuales y helpers sin importar tipos de Settlement Rules.
- Definir DTOs TypeScript desde el contrato backend: `AdministrationChargeCreateRequest`, `AdministrationChargeResponse`, `AdministrationFeeRuleCreateRequest`, `AdministrationFeeRuleUpdateRequest` y `AdministrationFeeRuleResponse`, con nombres exactos y tipos de fecha/importe contrastados con backend.
- Reutilizar filtro Pochi/fecha, `SpringPage`, componentes responsive, `formatAmount`, Zod, manejo de errores y CSRF como patrones; alinear los nombres de query params exactamente con backend.
- Mantener en el cliente los roles backend: consulta Charge para ADMIN/OWNER; botón/formulario de creación solo ADMIN; gestión de reglas solo ADMIN. Conservar autorización real en servidor.
- Para Charge, representar el importe como sugerido y permitir el ajuste con nota según contrato. Mostrar Settlement relacionados solo a partir del response; el backend calcula las relaciones.
- Para reglas, diseñar controles independientes para ámbito, dos cantidades, vigencia y `active`. No presentar “cerrar vigencia” como equivalente de “desactivar”.
- Mostrar errores del backend 400/404/409 sin reemplazar detalles útiles, y cubrir específicamente conflictos de unicidad, cierre y estado diario en la feature nueva.
- Agregar pruebas acotadas de API/schema, roles/navegación, listados y errores cuando se implemente; no reutilizar la suite de Settlement Rules como evidencia de compatibilidad.
- Conservar la entrada `/app/charges` solo al integrarla con una ruta/página funcional; confirmar si reglas administrativas se integran en “Reglas y catálogos” respetando su acceso ADMIN.

