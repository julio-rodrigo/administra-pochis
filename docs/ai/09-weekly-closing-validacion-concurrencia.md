# Procedimiento reproducible para PostgreSQL aislado

> **Actualización:** existe un runner de pruebas en
> [test-weekly-closing-concurrency.ps1](../../backend/scripts/test-weekly-closing-concurrency.ps1)
> y una suite PostgreSQL dedicada. Desde la raíz del proyecto ejecutar
> `.\backend\scripts\test-weekly-closing-concurrency.ps1`. El runner comprueba
> Docker, puerto y nombre; crea una base desechable y limpia el contenedor y
> sus volúmenes anónimos. Los resultados siguen pendientes hasta ejecutarlo.
> Usa `postgres:16`, elimina únicamente `\restrict` y `\unrestrict` de una
> copia temporal de V1 para `psql` 16 y aplica el archivo existente
> `SQL\V2_fix_weekly_closing_reopen.sql`. No modifica los originales.
>
> El contenido anterior reproducido abajo es histórico, no una alternativa
> validada al runner. No ejecutar sus comandos manuales.

> **Estado:** propuesta pendiente de implementación y ejecución. El procedimiento
> siguiente reproduce la respuesta anterior; no constituye una prueba automatizada.
> Los escenarios necesitan datos de prueba, clientes concurrentes y sincronización
> mediante barreras, que aún no existen. Verificar los nombres de tablas y columnas
> antes de ejecutar las consultas.
>
> **Corrección pendiente:** el comando que agrupa dos `ALTER SYSTEM` y
> `pg_reload_conf()` en una sola opción `-c` no es válido: PostgreSQL no permite
> `ALTER SYSTEM` dentro de un bloque de transacción. Deben ejecutarse por separado.
> No ejecutar ningún paso hasta obtener autorización.

No crearé archivos ni ejecutaré Docker/PostgreSQL en esta revisión.

## 1. Crear una base desechable

Utilizar `postgres:17` en un puerto distinto al PostgreSQL habitual:

```powershell
docker run -d --rm `
  --name administrapochi-concurrency `
  -e POSTGRES_DB=administrapochi_concurrency `
  -e POSTGRES_USER=pochitest `
  -e POSTGRES_PASSWORD=pochitest `
  -p 55432:5432 `
  postgres:17
```

Verificar:

```powershell
docker exec administrapochi-concurrency pg_isready `
  -U pochitest -d administrapochi_concurrency
```

No utilizar `docker-compose.yml`: usa el puerto habitual y un volumen persistente.

## 2. Cargar el esquema de referencia

```powershell
docker cp SQL\administrapochi_schema_v1.sql `
  administrapochi-concurrency:/tmp/administrapochi_schema_v1.sql

docker exec administrapochi-concurrency psql `
  -v ON_ERROR_STOP=1 `
  -U pochitest `
  -d administrapochi_concurrency `
  -f /tmp/administrapochi_schema_v1.sql
```

Confirmar tablas:

```powershell
docker exec administrapochi-concurrency psql `
  -U pochitest -d administrapochi_concurrency -c `
  "\dt public.*"
```

## 3. Conectar el backend

Configurar únicamente para el proceso de prueba:

```powershell
cd backend

$env:SPRING_DATASOURCE_URL="jdbc:postgresql://localhost:55432/administrapochi_concurrency"
$env:SPRING_DATASOURCE_USERNAME="pochitest"
$env:SPRING_DATASOURCE_PASSWORD="pochitest"
$env:SPRING_JPA_HIBERNATE_DDL_AUTO="validate"

.\mvnw.cmd spring-boot:run
```

Detener el backend con `Ctrl+C` al finalizar.

## 4. Casos de concurrencia

Preparar datos independientes en transacciones por OWNER:

- OWNER A: Pochi A, cierre semanal abierto y semana ISO completa.
- OWNER B: Pochi B, misma semana ISO y, preferentemente, estado abierto.
- Cada prueba debe comenzar con el cierre confirmado como `OPEN`.

Repetir suficientes veces, alternando el inicio de cada operación.

### Cierre vs gasto

Ejecutar simultáneamente:

- `POST /api/weekly-closings/{closingId}/admin-close`
- `POST /api/expenses`

Resultado esperado:

- El cierre gana: el gasto es rechazado.
- El gasto gana: el gasto queda registrado y el cierre termina `ADMIN_CLOSED`.
- Nunca ambos commit con un estado inconsistente.

### Cierre vs deuda

Ejecutar simultáneamente:

- Cierre administrativo.
- `POST /api/driver-debts`, usando una liquidación atribuible al Pochi.

Resultado esperado idéntico al caso de gastos.

Las deudas sin liquidación originaria no tienen OWNER verificable y quedan fuera de este bloqueo.

### Cierre vs pago

Ejecutar simultáneamente:

- Cierre administrativo.
- `POST /api/driver-debts/{debtId}/payments`.

Validar por fecha del pago y Pochi originario de la liquidación.

Un pago en semana abierta debe aceptarse aunque la deuda provenga de una semana anterior cerrada.

### Independencia entre OWNER

Concurrentemente:

- Cerrar el Pochi/semana de OWNER A.
- Registrar gasto o deuda en OWNER B para la misma semana ISO.

OWNER B no debe verse bloqueado.

## 5. Verificación de deadlocks

Abrir otra terminal y observar actividad:

```powershell
docker exec administrapochi-concurrency psql `
  -U pochitest -d administrapochi_concurrency -c `
  "SELECT pid, wait_event_type, wait_event, pg_blocking_pids(pid) FROM pg_stat_activity WHERE datname='administrapochi_concurrency';"
```

Activar y revisar logs con esperas:

```powershell
docker exec administrapochi-concurrency psql `
  -U pochitest -d administrapochi_concurrency -c `
  "ALTER SYSTEM SET log_lock_waits='on'; ALTER SYSTEM SET deadlock_timeout='1s'; SELECT pg_reload_conf();"
```

Luego:

```powershell
docker logs administrapochi-concurrency 2>&1 | Select-String "deadlock|lock wait"
```

No debe aparecer `deadlock detected` ni esperar las operaciones indefinidamente.

## 6. Integridad

Verificar después de cada operación:

```sql
SELECT id, status, owner_id, week_number, week_year
FROM public.weekly_closings
ORDER BY id;
```

Consultar únicamente los registros del Pochi probado:

```sql
SELECT id, pochi_id, expense_date, status
FROM public.expenses
ORDER BY id;

SELECT id, settlement_id, debt_date, status
FROM public.driver_debts
ORDER BY id;

SELECT id, driver_debt_id, payment_date, amount
FROM public.driver_debt_payments
ORDER BY id;
```

Validaciones exigidas:

- No hay movimiento financiero persistido después de un cierre ganador.
- El movimiento existe una sola vez si gana su operación.
- No quedan estados parciales, pagos huérfanos o deudas canceladas con pagos.
- OWNER A no afecta OWNER B.
- La operación inversa es linealizable mediante la secuencia temporal real.

## 7. Limpieza

```powershell
docker rm -f administrapochi-concurrency
```

Al terminar no debe quedar contenedor ni volumen nuevo.

## Pendiente

Las pruebas concurrentes aún deben implementarse o ejecutarse desde una prueba
dedicada con barreras; no fueron creadas ni ejecutadas. No se modificó PostgreSQL
ni el código de negocio.

Esperaré instrucciones antes de ejecutar el procedimiento.
