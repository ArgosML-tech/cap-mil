# Gestión de Compras Urgentes — MVP

Aplicación SAP CAP para la gestión de expedientes de compra urgente con trazabilidad reforzada. Implementa un flujo de aprobación multinivel (Solicitante → Unidad → Compras) con Fiori Elements como interfaz de usuario.

## Características principales

- Flujo de aprobación en dos niveles: Responsable de Unidad y Compras
- Gestión completa del ciclo de vida del expediente (Borrador → Completado/Cerrado)
- Trazabilidad total: registro de decisiones, comentarios y bitácora de eventos
- Adjuntos como referencias a documentos externos (SharePoint, Teams, S3…)
- Interfaz Fiori Elements con botones de acción contextuales según estado
- Roles diferenciados con control de acceso en la API y en el UI

## Requisitos previos

- Node.js >= 20
- `@sap/cds-dk` instalado globalmente (`npm i -g @sap/cds-dk`)

## Instalación

```bash
npm install
```

## Arrancar en local

```bash
npm run watch
# → http://localhost:4004
```

La aplicación arranca con base de datos SQLite en memoria y datos de ejemplo precargados.

## Usuarios de prueba (modo mocked)

| Usuario       | Contraseña | Rol                  | Acciones disponibles                                |
|---------------|------------|----------------------|-----------------------------------------------------|
| `alice`       | `alice`    | Requester            | Crear, enviar, cancelar expedientes propios         |
| `bob`         | `bob`      | UnitApprover         | Aprobar, devolver, rechazar (revisión de unidad)    |
| `procurement` | `proc`     | ProcurementReviewer  | Aprobar, devolver, derivar, vincular, ejecutar, cerrar |
| `auditor`     | `audit`    | Auditor              | Consulta de solo lectura                            |
| `admin`       | `admin`    | Admin (todos los roles) | Acceso completo                                  |

## Estados del expediente

```
DRAFT → PENDING_UNIT_APPROVAL → PENDING_PROCUREMENT_REVIEW → APPROVED_FOR_PURCHASE → IN_EXECUTION → COMPLETED → CLOSED
         ↓                        ↓                            ↓
      CANCELLED                RETURNED                    DERIVED_TO_STANDARD
                               REJECTED
```

## Flujo de trabajo

1. **Solicitante** crea el expediente en estado `DRAFT` y lo envía (`submitCase`)
2. **Responsable de Unidad** aprueba (`approveByUnit`), devuelve (`returnByUnit`) o rechaza (`rejectByUnit`)
3. **Compras** revisa, puede aprobar (`approveByProcurement`), devolver, rechazar o derivar a compra estándar (`deriveToStandard`)
4. Con estado `APPROVED_FOR_PURCHASE`, Compras vincula la referencia en el sistema core (`linkCoreReference`) y marca en ejecución
5. Finalmente se marca completado (`markCompleted`) y se cierra formalmente (`closeCase`)

## Ejecutar los tests

```bash
npm test
```

28 tests unitarios e integración que cubren el ciclo completo del workflow, validaciones de estado, control de acceso por rol y funciones de consulta.

## Estructura del proyecto

```
cap-mil/
├── db/
│   ├── schema.cds          # Modelo de datos (Cases, aprobaciones, adjuntos, comentarios, eventos)
│   └── data/               # Datos de referencia y casos de ejemplo (CSV)
├── srv/
│   ├── urgent-procurement-service.cds   # Definición del servicio OData y acciones
│   └── urgent-procurement-service.js    # Handlers: workflow, validaciones, flags de UI
├── app/
│   ├── urgent-procurement-ui.cds        # Anotaciones Fiori Elements (List Report + Object Page)
│   └── urgent-procurement-ui/webapp/    # Componente UI5 standalone
├── test/
│   └── urgent-procurement.test.js       # Tests de integración
├── xs-security.json                     # Roles y scopes para BTP
└── .cdsrc.json                          # Configuración local (auth mocked, sqlite, bypass_draft)
```

## Acceso a la UI

Con el servidor corriendo, la aplicación está disponible en:

```
http://localhost:4004/$fiori-preview/UrgentProcurementService/Cases#preview-app
```

La UI muestra los botones de acción habilitados según el estado actual del expediente. Un usuario con rol incorrecto verá el botón deshabilitado o recibirá un error 403 del servidor al intentar ejecutarlo.

## Despliegue en BTP

Para desplegar en SAP BTP con HANA y XSUAA:

1. Configurar el fichero `xs-security.json` con el `xsappname` correcto
2. Crear los servicios en BTP: HANA, XSUAA, Application Router
3. Ejecutar `cds build --for production`
4. Desplegar con `cf push` o MTA build

> El MVP está configurado para desarrollo local. La configuración de producción (HANA, XSUAA real) requiere los bindings de BTP correspondientes.
