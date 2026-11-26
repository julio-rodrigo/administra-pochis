# Deudas técnicas - AdministraPochi

Este documento registra las deudas técnicas detectadas durante el análisis y desarrollo de AdministraPochi. Su objetivo es evitar que ajustes importantes se pierdan mientras se continúa con otras áreas del proyecto.

> Regla de mantenimiento: cada deuda nueva debe incluir contexto, impacto, solución propuesta, archivos o capas por revisar y criterios de aceptación. Cuando se resuelva, no debe eliminarse; debe cambiarse su estado a `RESUELTA` y registrar la fecha y la solución aplicada.

---

## DT-001 - Permitir `OWNER_CLOSE` a un ADMIN asociado con el Owner

- **Estado:** PENDIENTE
- **Prioridad:** Alta
- **Módulo:** Weekly Closing / Authorization
- **Detectada durante:** Análisis funcional del frontend
- **Tipo:** Regla de autorización y comparación de identidades

### Contexto

Una persona puede tener un único usuario con rol `ADMIN` y, al mismo tiempo, estar asociada con un `Owner` que posee uno o más Pochis.

No se crearán dos cuentas separadas para representar a la misma persona. El rol técnico determina sus capacidades generales y la asociación con `Owner` determina sobre cuáles Pochis y cierres puede actuar como propietario.

Ejemplo:

```text
User
- id: 1
- username: julio
- role: ADMIN

Owner
- id: 7
- user_id: 1

Weekly Closing
- owner_id: 7
```

El mismo usuario puede realizar dos actos de negocio distintos y auditables:

```text
14:37 - realizó ADMIN_CLOSE
16:05 - realizó OWNER_CLOSE de sus propios Pochis
```

Ambas acciones deben conservarse por separado:

```text
admin_closed_by = user 1
admin_closed_at = ...

owner_closed_by = user 1
owner_closed_at = ...
```

### Problema actual

El método `closeByOwner(Integer id)` contiene una validación equivalente a:

```java
if (actor.getRole() != UserRole.OWNER) {
    throw new AccessDeniedException(
            "Only an Owner can perform Owner closing."
    );
}
```

Esto bloquea a un usuario con rol `ADMIN` aunque esté legítimamente asociado con el Owner del cierre.

Además, el método parece comparar identificadores de entidades distintas:

```java
actor.getId().equals(closing.getOwner().getId())
```

Esto puede estar comparando `users.id` contra `owners.id`. Si `User` y `Owner` son entidades independientes, la coincidencia de IDs no demuestra que exista una relación entre ambas y puede causar rechazos incorrectos o coincidencias accidentales.

La misma situación aparece al validar los Pochis:

```java
actor.getId().equals(pochi.getOwner().getId())
```

### Regla funcional acordada

`OWNER_CLOSE` puede ser ejecutado por:

1. Un usuario con rol `OWNER` asociado con el Owner del Weekly Closing.
2. Un usuario con rol `ADMIN` que también esté asociado con ese mismo Owner.

El rol `ADMIN` por sí solo no permite confirmar cierres de otros Owners.

Aunque el mismo usuario realice `ADMIN_CLOSE` y `OWNER_CLOSE`, ambas operaciones deben permanecer separadas y ser auditadas individualmente.

### Solución propuesta

1. Obtener el usuario autenticado.
2. Resolver el `Owner` asociado con dicho usuario.
3. Permitir el acceso inicial a roles `OWNER` y `ADMIN`.
4. Comprobar que el `Owner` asociado con el usuario sea el mismo Owner del Weekly Closing.
5. Validar los Pochis mediante `actorOwner.getId()` contra `pochi.getOwner().getId()`.
6. Mantener las validaciones existentes de estado, secuencia y cambio de propietario.
7. Registrar `owner_closed_by` con el `User` autenticado, no con la entidad `Owner`.
8. Revisar cualquier `@PreAuthorize` o regla de `SecurityFilterChain` que limite el endpoint exclusivamente a `OWNER`.

Ejemplo conceptual:

```java
boolean allowedRole = actor.getRole() == UserRole.OWNER
        || actor.getRole() == UserRole.ADMIN;

if (!allowedRole) {
    throw new AccessDeniedException(
            "Only an Owner or an Admin associated with an Owner "
                    + "can perform Owner closing."
    );
}

Owner actorOwner = ownerRepository.findByUser_Id(actor.getId())
        .orElseThrow(() -> new AccessDeniedException(
                "The authenticated user is not associated with an Owner."
        ));

if (!actorOwner.getId().equals(closing.getOwner().getId())) {
    throw new WeeklyClosingNotFoundException(id);
}
```

La implementación definitiva debe adaptarse a los nombres reales de las relaciones y repositorios del proyecto.

### Componentes por revisar

- Entidad `User`.
- Entidad `Owner`.
- Relación entre `User` y `Owner`.
- Relación `Pochi.owner`.
- Relación `WeeklyClosing.owner`.
- Método `closeByOwner(Integer id)`.
- Endpoint de `OWNER_CLOSE`.
- Anotaciones `@PreAuthorize` relacionadas.
- Reglas de Weekly Closing en `SecurityFilterChain`.
- Pruebas unitarias y de integración de Weekly Closing.

### Casos de prueba requeridos

| Caso | Resultado esperado |
|---|---|
| `OWNER` asociado con el Owner del cierre | Permite `OWNER_CLOSE` |
| `OWNER` asociado con otro Owner | Responde como recurso no encontrado o según la política de ocultamiento vigente |
| `ADMIN` asociado con el Owner del cierre | Permite `OWNER_CLOSE` |
| `ADMIN` sin asociación con un Owner | Deniega acceso |
| `ADMIN` asociado con otro Owner | No permite cerrar el recurso |
| Usuario no autenticado | Responde `401 Unauthorized` |
| Cierre diferente de `ADMIN_CLOSED` | Conflicto |
| Existe una semana anterior pendiente | Conflicto |
| Todos los Pochis continúan con el mismo Owner | Permite continuar |
| Uno o más Pochis cambiaron de Owner | Conflicto |
| El mismo usuario realiza `ADMIN_CLOSE` y después `OWNER_CLOSE` | Ambas acciones quedan auditadas por separado |

### Criterios de aceptación

- Un ADMIN asociado con el Owner correspondiente puede ejecutar `OWNER_CLOSE`.
- Un ADMIN no puede confirmar cierres de otros Owners.
- No se comparan directamente IDs de `User` con IDs de `Owner`.
- `admin_closed_by` y `owner_closed_by` registran al usuario autenticado.
- `ADMIN_CLOSE` y `OWNER_CLOSE` siguen siendo operaciones independientes.
- Las reglas de seguridad del endpoint y del servicio son consistentes.
- Existen pruebas automatizadas para los escenarios anteriores.

### Resolución

- **Fecha:** Pendiente
- **Cambio aplicado:** Pendiente
- **Pruebas ejecutadas:** Pendiente

---

## Plantilla para nuevas deudas técnicas

```markdown
## DT-XXX - Título

- **Estado:** PENDIENTE
- **Prioridad:** Baja / Media / Alta / Crítica
- **Módulo:**
- **Detectada durante:**
- **Tipo:**

### Contexto

### Problema actual

### Impacto

### Regla funcional acordada

### Solución propuesta

### Componentes por revisar

### Casos de prueba requeridos

### Criterios de aceptación

### Resolución

- **Fecha:** Pendiente
- **Cambio aplicado:** Pendiente
- **Pruebas ejecutadas:** Pendiente
```
