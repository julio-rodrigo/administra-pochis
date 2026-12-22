# AdministraPochi — Incremento 12
## Administrative Charges & Administrative Rules Management
**Estado:** diseño aprobado; implementación pendiente.  
**Fuentes:** inspecciones backend y frontend del Incremento 12 y decisiones A1+B2+C1+D1 aprobadas por Julio.

## 1. Objetivo y límites
Implementar en frontend la gestión de cobros administrativos y de sus reglas, reutilizando contratos backend existentes. Único cambio funcional previsto en backend: B2, tratamiento de traslapes de reglas inactivas. No desarrollar Reports Management, cancelación/edición de cobros, snapshots históricos, cambios de propiedad, migraciones ni infraestructura nueva. Usar exclusivamente Pochi/pochi.

## 2. Decisiones cerradas
- **A1:** cobros inmutables por API tras su creación; sin editar, cancelar ni eliminar.
- **B2:** reglas inactivas no bloquean traslapes; nunca permitir dos reglas activas con vigencia superpuesta dentro del mismo ámbito. Revalidar en toda transición a activa. Global y específica pueden coexistir, con precedencia de específica.
- **C1:** conservar importes sugerido y registrado e ID de regla; no introducir snapshot/versionado adicional.
- **D1:** visibilidad de cobros para OWNER según propietario actual del Pochi.

## 3. Backend: ajuste mínimo B2
En `AdministrationFeeRuleServiceImpl` y `AdministrationFeeRuleRepository`, adaptar la comprobación de solapamiento para que solo compare contra **otras reglas activas** cuando la regla destino vaya a quedar activa. Crear o actualizar una regla que queda inactiva no debe fallar por solapamiento. Excluir la propia regla al actualizar. Mantener intervalos inclusivos, ámbito global/específico y prioridad específica. `POST` crea activa por defecto según contrato actual: no inventar un campo `active` en el request de creación. `PUT` admite `active`, incluyendo reactivación con validación. La desactivación PATCH sigue idempotente. No alterar cargos existentes ni recalcular importes. Mantener los contratos REST salvo cambio estrictamente imprescindible y documentado. Revisar garantías de concurrencia; no afirmar garantía PostgreSQL sin comprobar DDL/pruebas reales.

## 4. Frontend: cobros
- Ruta `/app/charges` para ADMIN/OWNER: lista paginada (Spring Page), filtros por `pochiId`, `chargeDate` o rango `chargeDateFrom`/`chargeDateTo` (sin combinar fecha puntual y rango), `createdById`, `adjusted` cuando sea útil; tabla/cards responsive, carga, vacío, error, reintento.
- `/app/charges/new` solo ADMIN: Pochi y fecha obligatorios; `amount` y `note` opcionales según contrato. Ajuste de importe respecto del sugerido exige nota. **No presentar previsualización como cálculo definitivo**: la regla aplicable no determina por sí sola los turnos/Settlements. El backend resuelve asignaciones, regla y cobro final al crear. Confirmar operación irreversible por API antes de POST.
- `/app/charges/:id` ADMIN/OWNER: Pochi, fecha, turnos, regla, importes, adjusted, nota, creador, createdAt y Settlements del response. Sin editar/cancelar/eliminar.
- API: `POST/GET /api/administration-charges`, `GET /api/administration-charges/{id}`. DTOs nuevos y precisos según código backend, sin reutilizar tipos de Settlement Rule. Tratar 400/404/409 y 401/403 según convenciones existentes.

## 5. Frontend: reglas
- Incorporar acceso ADMIN en `Reglas y catálogos`, ruta propuesta `/app/rules/administrative` y subrutas coherentes con router real.
- Listado con ámbito global/Pochi, importes `oneShiftAmount`/`twoShiftsAmount`, `validFrom`/`validTo`, `active`, filtros `pochiId`, `global`, `active`, `validOn`. El endpoint devuelve **lista**, no Spring Page.
- Alta/edición: importes no negativos, dos turnos >= uno, fechas inclusivas válidas; ámbito fijo en edición; respetar campos exactos de DTO. No ofrecer creación inactiva si POST no la soporta.
- Consultar regla aplicable vía `GET /api/administration-fee-rules/applicable`; desactivar mediante `PATCH /{id}/deactivate` con confirmación; `PUT /{id}` para actualizar/reactivar, validando conflictos B2. Distinguir **desactivar** de **cerrar vigencia**.
- Reutilizar patrones visuales de Settlements, Settlement Rules y Debts, no sus DTOs ni semánticas financieras.

## 6. Seguridad e integraciones
- ADMIN: consultar/crear cobros; gestionar reglas. OWNER: consultar cobros propios; sin creación ni reglas. Menú, rutas y acciones coherentes con roles, sin confiar en ocultar botones como autorización.
- Mantener bloqueos backend por Weekly Closing y Pochi Daily Status, vínculo a uno/dos Settlements, unicidad diaria Pochi/fecha, importes del cobro separados de Settlements y Debts, y reporte semanal existente sin cambios.
- No inventar APIs de simulación, cancelación, pagos o historial.

## 7. Validación y aceptación
**Backend:** pruebas de creación/actualización de reglas activas e inactivas con intervalos superpuestos y límites inclusivos; reactivación conflictiva 409; precedencia específica/global; desactivación idempotente; no recálculo de cobros. Reportar si concurrencia/DDL PostgreSQL queda sin verificar.

**Frontend:** pruebas de APIs/DTOs, formularios, validaciones monetarias, filtros y paginación/lista, navegación y roles, 400/404/409, CSRF, estados de carga/vacío, confirmaciones. Pruebas funcionales ADMIN/OWNER, cobro con ajuste justificado, duplicado, semana cerrada, estado diario incompatible, detalle de Settlements, regla específica/global y reactivación conflictiva.

**Criterio de cierre:** código implementado, pruebas ejecutadas con resultados reportados, validación manual de flujos principales y pendientes técnicos documentados. No declarar probado lo no ejecutado.

## 8. Orden de ejecución y entregables
1. Backend: aplicar B2 y pruebas acotadas; entregar diff, resultados y riesgos.
2. Frontend: implementar ambos módulos usando contrato real y backend actualizado; entregar diff, resultados y riesgos.
3. Validación funcional conjunta por Julio antes de cerrar el incremento.

No modificar archivos ajenos al alcance ni crear dependencias/migraciones sin aprobación. Cualquier contradicción entre este manifiesto y DTOs reales debe señalarse y resolverse con evidencia antes de inventar campos.

## 9. Refinamientos R1, R2 y R3

- El alta consulta `GET /api/administration-charges/preview` con Pochi y fecha. La respuesta es orientativa; el POST vuelve a calcular y validar. Cuando no está disponible, se muestra el motivo y se impide el envío.
- Si la vista previa identifica una regla, su ámbito e identificador visible del Pochi se consultan en el detalle de esa regla. Si la consulta falla, se conserva el ID sin suponer el ámbito.
- El importe vacío acepta el sugerido; un ajuste requiere nota. Antes del POST se muestra un diálogo de confirmación y el resultado se notifica con Sonner.
- El detalle de Settlement ofrece a ADMIN crear un cobro por Pochi y fecha. Los valores solo se precargan si coinciden con todas las asignaciones; ante ambigüedad se solicita selección manual. No se transfieren importes ni se crea un cobro automáticamente.
- La desactivación de una regla requiere confirmación en un diálogo y se notifica con Sonner; conserva la vigencia configurada y no modifica cobros registrados. La acción no se ofrece para reglas inactivas.
