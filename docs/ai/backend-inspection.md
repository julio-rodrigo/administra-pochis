# Plantilla reutilizable: inspección de backend

**Uso:** copiar este documento o referenciarlo ante Copilot con acceso al repositorio **backend**. Reemplazar `[MÓDULO]`, `[INCREMENTO]` y `[RUTA_DOCUMENTACIÓN]`.

## Instrucción para Copilot

Realiza una **inspección de solo lectura** del backend de AdministraPochi para preparar el **Incremento [INCREMENTO] - [MÓDULO]**. Antes de analizar, consulta la documentación funcional existente en `[RUTA_DOCUMENTACIÓN]`, si existe, y contrástala con el código vigente.

### Límites obligatorios

- **No** modificar código, configuración, dependencias, base de datos, migraciones ni documentación.
- **No** ejecutar mutaciones, pruebas destructivas ni comandos que alteren estado; limitarse a lectura y, si resulta apropiado, verificaciones no destructivas.
- **No** inventar endpoints, DTOs, permisos, roles, estados, excepciones ni reglas de negocio.
- **No** inspeccionar todos los módulos: enfocarse en controller, DTOs, service/implementation y dependencias **directamente relevantes**. Referenciar piezas transversales solo si afectan el contrato.
- No dar por confirmada una regla solo porque aparece en documentación; señalar discrepancias con el código.

### Investigar y documentar

1. **Propósito funcional:** entidades y operaciones del módulo, relaciones con módulos existentes y dependencias reales.
2. **Contrato HTTP:** método, ruta completa, parámetros (path/query), paginación/ordenamiento, request, response, códigos de estado y validaciones. Citar archivo y método.
3. **DTOs y enums:** campos, tipos, obligatoriedad, longitudes, valores permitidos, diferencias entre creación y actualización, nulabilidad relevante.
4. **Reglas de negocio:** restricciones, conflictos, estados válidos, bloqueos, efectos secundarios, transacciones, auditoría, concurrencia, eliminación lógica/física y comportamiento histórico.
5. **Seguridad:** reglas de `SecurityFilterChain` relevantes y restricciones por propietario/usuario en el servicio. Diferenciar acceso HTTP y alcance de datos.
6. **Errores:** excepciones específicas, condiciones que las producen, códigos/mensajes verificables mediante handler. No asignar códigos sin evidencia.
7. **Integraciones:** otros repositorios, políticas o servicios que afecten operaciones. No ampliar a implementación de esos módulos.
8. **Discrepancias y riesgos:** diferencias documentación/código, incertidumbres que cambian la UX, puntos a confirmar con pruebas reales.
9. **Consecuencias para frontend:** qué se puede implementar con los endpoints existentes y qué no, sin diseñar UI todavía.

### Formato de entrega

Entregar **un único reporte Markdown conciso**, en español, con:

1. Resumen ejecutivo (máximo 10 viñetas).
2. Matriz de endpoints y DTOs.
3. Reglas de negocio y seguridad confirmadas.
4. Errores y casos límite.
5. Dependencias y restricciones para el frontend.
6. Diferencias entre documentación y código.
7. Preguntas bloqueantes (solo si son reales).
8. Inventario mínimo de archivos consultados y ruta exacta de cada uno.

Etiquetar cada hallazgo: **Confirmado en código / Documentado / Inferencia / Pendiente**. Evitar repetir hallazgos entre secciones. Priorizar precisión sobre longitud. **Detenerse tras entregar el reporte; no implementar.**
