# 🛵 Administrapochi

Sistema web para la administración de vehículos, conductores, cuotas, pagos y operaciones relacionadas.

Administrapochi nace como un proyecto personal para centralizar y simplificar la administración de una pequeña flotilla, sustituyendo registros manuales por una aplicación web sencilla y accesible.

## 🏗️ Arquitectura

El proyecto está dividido en frontend, backend y base de datos.

```text
                    ┌──────────────┐
                    │   Frontend   │
                    │    Web UI    │
                    └──────┬───────┘
                           │
                         REST
                           │
                    ┌──────▼───────┐
                    │   Backend    │
                    │ Spring Boot  │
                    └──────┬───────┘
                           │
                    ┌──────▼───────┐
                    │ PostgreSQL   │
                    └──────────────┘
```

Los servicios de la aplicación serán ejecutados mediante Docker.

## 🛠️ Tecnologías

### Backend

- Java 25 (OpenJDK)
- Spring Boot 4
- Spring Web
- Spring Data JPA
- Hibernate
- Bean Validation
- Maven

### Base de datos

- PostgreSQL 17

### Infraestructura

- Docker
- Docker Compose
- Raspberry Pi
- Raspberry Pi OS / Debian
- Git
- GitHub

### Frontend

Pendiente por definir.

## 📁 Estructura

```text
administrapochi/
├── backend/
│   ├── src/
│   ├── pom.xml
│   └── Dockerfile
│
├── frontend/
│
├── docker-compose.yml
├── .env
├── .gitignore
└── README.md
```

> El archivo `.env` contiene configuración local y secretos, por lo que no debe almacenarse en Git.

## 🚀 Ejecución

La aplicación completa será ejecutada utilizando Docker Compose.

```bash
docker compose up -d --build
```

Para revisar los servicios:

```bash
docker compose ps
```

Para detenerlos:

```bash
docker compose down
```

### Autenticación del backend

ADMIN tiene acceso global a los endpoints de negocio, sujeto a las reglas existentes.
OWNER puede consultar su perfil y los recursos vinculados a sus Pochis actuales, cambiar su
contraseña y cerrar un Weekly Closing elegible propio. Los recursos operativos y gastos se
filtran por el propietario actual del Pochi. Las deudas y sus pagos se filtran por el OWNER
histórico de la deuda, incluidas las deudas independientes; una transferencia del Pochi no
cambia ese acceso. Los gastos sin Pochi no son visibles para OWNER. Licencias, ausencias y
catálogos administrativos siguen restringidos a ADMIN.

El cierre requiere que todos los Pochis incluidos sigan perteneciendo al OWNER histórico
del cierre. En cierres con Pochis transferidos se limitan los datos y totales al ownership
actual y se ocultan comentarios y reaperturas que podrían referirse a otros Pochis. Para
detalles de reportes de una semana con varios cierres visibles, el parámetro `ownerId`
selecciona el propietario histórico del cierre, sin ampliar el scope de Pochis accesibles.
Los reportes OWNER solo incluyen cierres `ADMIN_CLOSED` o `OWNER_CLOSED`.
Las reglas actuales del reporte excluyen los gastos globales de los totales; no les asignan
un Pochi ni un propietario. Las deudas y pagos se atribuyen al OWNER histórico de la deuda;
los independientes aparecen en `independentDebts` e `independentDebtPayments`, sin Pochi.
El reporte conserva los pagos de deudas canceladas en la semana de `paymentDate`.
PostgreSQL debe contener la tabla
`persistent_logins` descrita en `docs/backend-modules/authentication_authorization.md`.

Configure `REMEMBER_ME_KEY` con un secreto aleatorio largo y persistente, sin guardarlo en el
repositorio. Las cookies son seguras por defecto; únicamente para HTTP local configure
`SECURITY_COOKIE_SECURE=false`. Detrás de un proxy confiable que reemplace las cabeceras
reenviadas, configure `FORWARD_HEADERS_STRATEGY=framework`; no confíe en esas cabeceras
directamente desde Internet. No habilite logs de solicitudes, parámetros JDBC ni tokens.

Para cancelar deudas configure `FINANCIAL_BUSINESS_ZONE` con la zona horaria IANA aprobada
para el negocio. La fecha efectiva de cancelación se determina en esa zona; si falta o es
inválida, la cancelación devuelve 503 y no modifica la deuda. Crear una deuda vinculada a
una liquidación requiere evidencia inequívoca del OWNER en los snapshots de la semana de
origen. Sin evidencia, o si hay propietarios contradictorios, se rechaza la operación.
`remainingAmount` es el saldo matemático actual y `collectibleAmount` es cero tras cancelar.

El cliente obtiene el token CSRF mediante `GET /api/auth/csrf` y envía el valor recibido en el
header indicado por la respuesta para cada operación que modifica datos. Debe obtener un token
nuevo después de iniciar o cerrar sesión. La sesión vence tras 30 minutos de inactividad y
Remember Me dura siete días; cambiar la contraseña mantiene la sesión actual.
Un ADMIN puede restablecer la contraseña de otro usuario con `PUT /api/users/{id}/password`
enviando `newPassword`; la respuesta no incluye la contraseña y se revocan todos los tokens
Remember Me del usuario objetivo. La desactivación de un usuario también revoca esos tokens.
Los servicios obtienen la identidad autenticada mediante `AuthenticatedUserProvider`, que
resuelve el usuario actual desde la base de datos y rechaza usuarios inexistentes o inactivos.
Los campos de auditoría de negocio se asignan con la identidad autenticada; los filtros y
los IDs de propietarios de recursos siguen representando objetivos de la operación.

Para la prueba concurrente de bootstrap, use una base PostgreSQL **aislada** y configure
`AUTH_TEST_POSTGRES_URL`, `AUTH_TEST_POSTGRES_USER` y `AUTH_TEST_POSTGRES_PASSWORD`. La prueba
crea y elimina un esquema temporal propio; sin esas variables queda omitida.
Las pruebas de integración de ownership y revocación de Remember Me utilizan H2 en memoria
aislada; no sustituyen la prueba concurrente específica de PostgreSQL.

## 💾 Persistencia

PostgreSQL utiliza un volumen de Docker para mantener los datos aunque el contenedor sea eliminado o recreado.

```text
postgres_data
```

Eliminar el volumen eliminará también los datos almacenados:

```bash
docker compose down -v
```

> ⚠️ No utilizar `-v` en un entorno con información que deba conservarse.

## 🧪 Estado del proyecto

Actualmente en desarrollo.

### Roadmap inicial

- [x] Preparar Raspberry Pi
- [x] Instalar y configurar Docker
- [x] Configurar PostgreSQL
- [x] Configurar persistencia de PostgreSQL
- [x] Crear repositorio Git
- [x] Configurar acceso SSH con GitHub
- [x] Crear proyecto Spring Boot
- [ ] Dockerizar backend
- [ ] Conectar Spring Boot con PostgreSQL
- [ ] Implementar módulo de vehículos
- [ ] Implementar módulo de conductores
- [ ] Implementar control de cuotas y pagos
- [ ] Definir e implementar frontend
- [ ] Implementar autenticación y seguridad
- [ ] Automatizar despliegue en Raspberry Pi

## 🔄 Flujo de desarrollo

El desarrollo se realiza en una computadora y la Raspberry Pi funciona como servidor.

```text
Development PC
      │
      │ git push
      ▼
    GitHub
      │
      │ git pull
      ▼
 Raspberry Pi
      │
      ▼
Docker Compose
      │
      ├── PostgreSQL
      ├── Backend
      └── Frontend
```

## 🔐 Seguridad

Los secretos y contraseñas no deben almacenarse en el repositorio.

Actualmente las variables sensibles se mantienen en:

```text
.env
```

El archivo está excluido mediante `.gitignore`.

## 📜 Licencia

Proyecto privado de uso personal.
