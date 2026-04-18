# Build log — cap-mil (urgent-procurement-mvp) — 2026-04-17 / 2026-04-18

> Generado automáticamente. Revisar para incorporar gaps al skill.

## Incidencias registradas

### [Modelado CDS] `case` es palabra reservada en CDS
- **Síntoma:** CDS compiler error: `'case' is a reserved word - write '![case]' instead` en todas las entidades hijo (CaseApprovals, CaseAttachments, CaseComments, CaseEventLogs).
- **Causa:** El campo de back-reference a la entidad padre se llamaba `case` — coincide con la keyword de JS/CDS.
- **Fix aplicado:** Renombrar `case` → `caseRef` en todas las entidades hijo y en todas las cláusulas `on` de las Compositions. Actualizar `case_ID` → `caseRef_ID` en el handler JS.
- **Reference candidata:** `references/11-cds-modeling-guardrails.md`

### [Modelado CDS] `sap.common.CodeList` tiene clave String(11) — incompatible con códigos largos
- **Síntoma:** Códigos de estado como `PENDING_UNIT_APPROVAL` (21 chars) exceden el límite de 11 chars de `sap.common.CodeList`.
- **Causa:** La definición de `CodeList` en `@sap/cds/common` usa `key code: String(11)`.
- **Fix aplicado:** Definir aspecto personalizado `CatalogBase { key code: String(40); name: String(150); }` en lugar de extender `CodeList`. Eliminar import de `sap.common.CodeList`.
- **Reference candidata:** `references/11-cds-modeling-guardrails.md`

### [Modelado CDS] `default` en Association es ilegal
- **Síntoma:** `status: Association to CaseStatuses default 'DRAFT'` falla — CDS no soporta default directo en Associations sin FK explícita.
- **Causa:** Las Associations en CDS no admiten `default` en la forma abreviada.
- **Fix aplicado:** Eliminar `default 'DRAFT'` de la Association; establecer el estado inicial en el handler `before CREATE` vía `req.data.status_code ??= 'DRAFT'`.
- **Reference candidata:** `references/11-cds-modeling-guardrails.md`

### [Compatibilidad] `@cap-js/sqlite@^2` requiere `@sap/cds >= 9.8`
- **Síntoma:** `Cannot read properties of undefined (reading 'transitions')` al hacer deploy de CSVs con `@sap/cds 8.9.9` + `@cap-js/sqlite 2.2.0`.
- **Causa:** `@cap-js/db-service 2.9.0` (depende de `@cap-js/sqlite@^2`) usa `this.srv.resolve.transitions()` que solo existe en CDS v9 (`@sap/cds/lib/ql/resolve.js`). Los peer deps lo declaran explícitamente: `"@sap/cds": ">=9.8"`.
- **Fix aplicado:** Actualizar `package.json` de `"@sap/cds": "^8"` a `"@sap/cds": "^9"` y `"@sap/cds-dk": "^8"` a `"@sap/cds-dk": "^9"`. Ejecutar `npm install`.
- **Reference candidata:** `references/05-testing-deployment.md`

### [CDS v9] `cds.test()` requiere `@cap-js/cds-test` como dependencia explícita
- **Síntoma:** `Cannot find module '@cap-js/cds-test'` al ejecutar `npm test` con CDS v9.
- **Causa:** En CDS v9, el módulo de test se extrae a `@cap-js/cds-test` como paquete separado (no incluido en `@sap/cds`).
- **Fix aplicado:** `npm install @cap-js/cds-test --save-dev`.
- **Reference candidata:** `references/05-testing-deployment.md`

### [Auth] Usuarios mocked deben estar en `cds.requires.auth.users`, no en `cds.auth.users`
- **Síntoma:** 403 Forbidden en todas las acciones con `@requires`, aunque los usuarios están definidos en `package.json` con los roles correctos. `cds.env.requires.auth.users` mostraba roles por defecto de CDS (alice=admin, bob=cds.ExtensionDeveloper) en lugar de los del proyecto.
- **Causa:** En CDS v9, los usuarios mocked deben configurarse bajo `cds.requires.auth.users` (dentro del bloque `requires`). La ubicación `cds.auth.users` (fuera de `requires`) es ignorada — CDS v9 usa los usuarios built-in por defecto.
- **Fix aplicado:** Mover la configuración completa de `auth` (con `kind`, `users`) de `cds.auth` a `cds.requires.auth` en `.cdsrc.json`.
- **Reference candidata:** `references/04-security-auth.md`

### [Validación FE] `validate-fe.js` selector de filas detecta falso positivo en estado vacío
- **Síntoma:** "Row click did not navigate to ObjectPage" — FAIL — cuando la lista está vacía (sin datos de prueba).
- **Causa:** El selector `[role="row"]:not([aria-rowindex="1"])` hace match con la fila del estado vacío ("No se han encontrado resultados"), que tiene `role="row"`. El script cuenta `rowCount > 0` y trata de hacer click, pero la fila de estado vacío no navega.
- **Fix aplicado (workaround):** Verificación visual manual via screenshot — UI renderiza correctamente (shell, título i18n, columnas). El script necesita excluir filas con clase `.sapUiNoContentMessage` o verificar que la celda tenga un `aria-colindex`.
- **Reference candidata:** `references/09-cap-frontend-fiori.md`

### [Validación FE] `validate-metadata.js` deriva path incorrecto para servicios con `@path` custom
- **Síntoma:** Pass 2 del script falla al resolver `$metadata` — intenta `/odata/v4/urgent-procurement/` en lugar de `/odata/v4/UrgentProcurementService/`.
- **Causa:** El script convierte el nombre del servicio a kebab-case (`UrgentProcurementService` → `urgent-procurement`), pero cuando el servicio tiene `@path: 'UrgentProcurementService'` el path real conserva el nombre original.
- **Fix aplicado (workaround):** Verificación manual con `curl`. El script necesita también probar el nombre original del servicio como candidato.
- **Reference candidata:** `references/09-cap-frontend-fiori.md`

### [FE 2026-04-18] Botón Create no visible sin @odata.draft.enabled
- **Síntoma:** `UI.CreateHidden: false` + `InsertRestrictions.Insertable: true` en $metadata correctamente publicados pero el botón "Crear" no aparece en la toolbar. Verificado con Playwright dump de todos los botones del DOM.
- **Causa:** FE 1.120+ (y definitivamente 1.145.0) requiere `@odata.draft.enabled` en la entidad para renderizar el toolbar transaccional (Create, Edit). Sin draft, la List Report se comporta como read-only aunque las capability annotations digan lo contrario.
- **Fix aplicado:** `@odata.draft.enabled` añadido a `Cases` en `srv/urgent-procurement-service.cds`.
- **Reference candidata:** `references/09-cap-frontend-fiori.md`

### [Tests 2026-04-18] before('CREATE') dispara en draftActivate, no en POST inicial
- **Síntoma:** `draft.status_code === null` al hacer POST /Cases con draft habilitado. Assertions del test RF-01 fallaban.
- **Causa:** Con `@odata.draft.enabled`, el `POST /Cases` dispara el evento `NEW` (no `CREATE`). El `before('CREATE')` dispara durante `draftActivate` (cuando el draft se convierte en entidad activa). Los campos computados (status_code, caseNumber, requesterId) solo se populan después de la activación.
- **Fix aplicado:** Mover assertions de RF-01 al response de `draftActivate`. Añadir `draftActivate` tras cada creación en todos los tests.
- **Reference candidata:** `references/09-cap-frontend-fiori.md`

### [Tests 2026-04-18] PATCH directo sobre active entity bloqueado con draft habilitado
- **Síntoma:** `501 - cds.env.fiori.bypass_draft must be enabled` al hacer PATCH /Cases(ID,IsActiveEntity=true).
- **Causa:** Con `@odata.draft.enabled`, CAP bloquea modificaciones directas a entidades activas. El flujo FE correcto es: draftEdit → PATCH draft → draftActivate. Para tests de integración esto es excesivo.
- **Fix aplicado:** `"fiori": { "bypass_draft": true }` en `.cdsrc.json`.
- **Reference candidata:** `references/09-cap-frontend-fiori.md`

### [FE 2026-04-18] Row click y Create no navegan en standalone index.html con ushell sandbox
- **Síntoma:** App renderiza correctamente (List Report, datos, botón Crear) pero clicar una fila o el botón Crear no produce ninguna navegación. URL y hash no cambian. Playwright confirma `Hash events: []`.
- **Causa:** `sandbox.js` de ushell carga `sap.ushell.Container` pero no registra `ShellUIService`. FE AppComponent (1.120+) depende de `ShellUIService` para inicializar su contexto de navegación; sin él, los eventos de navegación son no-ops silenciosos. Diagnóstico clave: `sap.ushell.ui5service.ShellUIService not found in ServiceFactoryRegistry`.
- **Fix aplicado:** Eliminar el bloque `sap-ushell-bootstrap` y el `window["sap-ushell-config"]` del `index.html`. FE AppRouter funciona correctamente en modo standalone puro (sin ushell) — maneja hash changes (`#/Cases(ID=...,IsActiveEntity=true)`) directamente sin necesitar servicios de launchpad.
- **Reference candidata:** `references/09-cap-frontend-fiori.md`

### [validate-metadata.js 2026-04-18] No enviaba credenciales en Pass 2
- **Síntoma:** Pass 2 falla con "not reachable" aunque el servidor estaba activo. CAP devuelve 403 (no 401) sin credentials.
- **Causa:** El script `validate-metadata.js` no tenía soporte para `--credentials` en el fetch HTTP.
- **Fix aplicado:** Añadir parámetro `--credentials user:pass` al script que se incluye como `Authorization: Basic ...` en el fetch.
- **Reference candidata:** `references/05-testing-deployment.md`
