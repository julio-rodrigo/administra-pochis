# Prompt para Copilot — Backend Incremento 12

Trabaja en el repositorio backend de AdministraPochi. Lee el manifiesto `12-administrative-management-manifest.md` y la inspección `12-charges-administrative-rules-backend-inspection.md`. **Autorización:** implementar exclusivamente B2 y pruebas pertinentes; no otros cambios funcionales.

1. Inspecciona puntualmente `AdministrationFeeRuleServiceImpl`, `AdministrationFeeRuleRepository`, DTOs y pruebas relacionadas.
2. Modifica validación de traslapes: solo otras reglas **activas** bloquean una regla que va a quedar **activa**, dentro del mismo ámbito y con vigencias inclusivas. Reglas destino inactivas pueden traslaparse. Mantén prioridad específica/global y exclusión del mismo ID en actualización.
3. Verifica que POST crea activa por defecto y que PUT puede establecer `active`; al reactivar, rechaza conflictos con 409. No inventes `active` en create request. Mantén PATCH deactivate idempotente.
4. Agrega/ajusta pruebas unitarias y de contrato relevantes: traslape activo, inactivo, reactivación, límites de vigencia, ámbitos, idempotencia y no afectación de cobros previos. Ejecuta las pruebas acotadas disponibles.
5. No cambies entidades, BD, contratos REST, permisos, Reports, Settlements, Debts ni Weekly Closing salvo necesidad demostrada; ante una necesidad no prevista, detente y repórtala antes de ampliarla. No añadir Flyway, migraciones ni infraestructura.
6. Informa archivos modificados, lógica anterior/nueva, pruebas ejecutadas y resultados, riesgos y pendientes. No declares concurrencia real PostgreSQL validada sin haberla probado en entorno aislado.

Usa siempre Pochi/pochi. Implementa, no te limites a describir una propuesta.
