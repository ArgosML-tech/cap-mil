'use strict'

const cds = require('@sap/cds')
const { describe, it, before } = require('node:test')
const assert = require('node:assert/strict')

// ─── Helpers ───────────────────────────────────────────────────────────────────

const BASE = '/odata/v4/UrgentProcurementService'

const auth = (user, password) =>
  ({ Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}` })

const ALICE       = auth('alice',       'alice')
const BOB         = auth('bob',         'bob')
const PROCUREMENT = auth('procurement', 'proc')
const AUDITOR     = auth('auditor',     'audit')

// OData draft key helpers
const draftKey  = (id) => `ID=${id},IsActiveEntity=false`
const activeKey = (id) => `ID=${id},IsActiveEntity=true`

const MINIMAL_CASE = {
  title:             'Compra urgente de EPIs',
  description:       'Se necesitan equipos de protección individual de inmediato',
  justification:     'Rotura de stock imprevista, línea parada',
  urgencyType_code:  'OPERATIONAL',
  criticality_code:  'HIGH',
  requiredBy:        '2026-05-01',
  operationalImpact: 'Parada de línea de producción crítica',
  quantity:          50,
  uom:               'UNI',
  deliveryLocation:  'Planta A, Almacén 3'
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe('UrgentProcurementService', () => {

  const { GET, POST, PATCH, axios } = cds.test(__dirname + '/..', '--with-mocks')

  let caseId

  // ── 1. Catálogos ─────────────────────────────────────────────────────────────

  describe('Catálogos', () => {

    it('GET UrgencyTypes devuelve los 5 tipos de urgencia', async () => {
      const { data } = await GET(`${BASE}/UrgencyTypes`, { headers: ALICE })
      assert.equal(data.value.length, 5)
    })

    it('GET Criticalities devuelve 4 criticidades', async () => {
      const { data } = await GET(`${BASE}/Criticalities`, { headers: ALICE })
      assert.equal(data.value.length, 4)
    })

    it('GET CaseStatuses devuelve 11 estados', async () => {
      const { data } = await GET(`${BASE}/CaseStatuses`, { headers: ALICE })
      assert.equal(data.value.length, 11)
    })

  })

  // ── 2. Happy path completo ────────────────────────────────────────────────────

  describe('Happy path — ciclo completo de expediente', () => {

    it('RF-01 Crear expediente en DRAFT', async () => {
      // With @odata.draft.enabled, POST creates an OData draft (IsActiveEntity=false).
      // before('CREATE') fires on draftActivate, not on the initial POST.
      const { data: draft, status } = await POST(`${BASE}/Cases`, MINIMAL_CASE, { headers: ALICE })
      assert.equal(status, 201)
      assert.ok(draft.ID, 'ID debe estar presente')
      caseId = draft.ID

      // Activate: triggers before('CREATE') which sets status_code, caseNumber, requesterId
      const { data: active } = await POST(
        `${BASE}/Cases(${draftKey(caseId)})/draftActivate`,
        {},
        { headers: ALICE }
      )
      assert.equal(active.status_code, 'DRAFT')
      assert.ok(active.caseNumber?.startsWith('UC-'), 'caseNumber debe tener prefijo UC-')
      assert.equal(active.requesterId, 'alice')
    })

    it('RF-02 Actualizar borrador (PATCH en DRAFT)', async () => {
      const { status } = await PATCH(
        `${BASE}/Cases(${activeKey(caseId)})`,
        { suggestedVendorName: 'Proveedor ABC' },
        { headers: ALICE }
      )
      assert.equal(status, 200)
    })

    it('RF-04 Enviar expediente → PENDING_UNIT_APPROVAL', async () => {
      const { data, status } = await POST(
        `${BASE}/Cases(${activeKey(caseId)})/UrgentProcurementService.submitCase`,
        {},
        { headers: ALICE }
      )
      assert.equal(status, 200)
      assert.equal(data.status_code, 'PENDING_UNIT_APPROVAL')
    })

    it('RF-05 Aprobar por Responsable de Unidad → PENDING_PROCUREMENT_REVIEW', async () => {
      const { data, status } = await POST(
        `${BASE}/Cases(${activeKey(caseId)})/UrgentProcurementService.approveByUnit`,
        { comment: 'Justificación válida, procede' },
        { headers: BOB }
      )
      assert.equal(status, 200)
      assert.equal(data.status_code, 'PENDING_PROCUREMENT_REVIEW')
    })

    it('RF-07 Aprobar por Compras → APPROVED_FOR_PURCHASE', async () => {
      const { data, status } = await POST(
        `${BASE}/Cases(${activeKey(caseId)})/UrgentProcurementService.approveByProcurement`,
        { comment: 'OK para compra urgente' },
        { headers: PROCUREMENT }
      )
      assert.equal(status, 200)
      assert.equal(data.status_code, 'APPROVED_FOR_PURCHASE')
    })

    it('RF-08 Registrar referencia externa → IN_EXECUTION', async () => {
      const { data, status } = await POST(
        `${BASE}/Cases(${activeKey(caseId)})/UrgentProcurementService.linkCoreReference`,
        { coreDocumentType: 'PO', coreDocumentId: 'PO-2026-00123', comment: 'PO creada en SAP' },
        { headers: PROCUREMENT }
      )
      assert.equal(status, 200)
      assert.equal(data.status_code, 'IN_EXECUTION')
      assert.equal(data.coreDocumentType, 'PO')
      assert.equal(data.coreDocumentId, 'PO-2026-00123')
    })

    it('RF-09 Marcar completado → COMPLETED', async () => {
      const { data, status } = await POST(
        `${BASE}/Cases(${activeKey(caseId)})/UrgentProcurementService.markCompleted`,
        { comment: 'Necesidad atendida al 100%' },
        { headers: PROCUREMENT }
      )
      assert.equal(status, 200)
      assert.equal(data.status_code, 'COMPLETED')
    })

    it('RF-10 Cerrar expediente → CLOSED', async () => {
      const { data, status } = await POST(
        `${BASE}/Cases(${activeKey(caseId)})/UrgentProcurementService.closeCase`,
        { closureReason_code: 'NEED_FULFILLED', comment: 'Expediente cerrado formalmente' },
        { headers: PROCUREMENT }
      )
      assert.equal(status, 200)
      assert.equal(data.status_code, 'CLOSED')
    })

    it('Bitácora: el expediente tiene eventos registrados (RB-04)', async () => {
      const { data } = await GET(
        `${BASE}/Cases(${activeKey(caseId)})/events`,
        { headers: AUDITOR }
      )
      assert.ok(data.value.length >= 5, `Debe haber al menos 5 eventos, encontrados: ${data.value.length}`)
    })

    it('Decisiones: CaseApprovals tiene 2 entradas (unidad + compras)', async () => {
      const { data } = await GET(
        `${BASE}/Cases(${activeKey(caseId)})/approvals`,
        { headers: AUDITOR }
      )
      assert.equal(data.value.length, 2)
    })

  })

  // ── 3. Flujo de devolución y reenvío ─────────────────────────────────────────

  describe('Devolución y reenvío (RF-05, RF-06)', () => {
    let returnedCaseId

    it('Crear expediente para test de devolución', async () => {
      const { data } = await POST(`${BASE}/Cases`, MINIMAL_CASE, { headers: ALICE })
      returnedCaseId = data.ID
      await POST(`${BASE}/Cases(${draftKey(returnedCaseId)})/draftActivate`, {}, { headers: ALICE })
    })

    it('Enviar expediente', async () => {
      const { data } = await POST(
        `${BASE}/Cases(${activeKey(returnedCaseId)})/UrgentProcurementService.submitCase`,
        {},
        { headers: ALICE }
      )
      assert.equal(data.status_code, 'PENDING_UNIT_APPROVAL')
    })

    it('Devolver por Unidad con comentario → RETURNED', async () => {
      const { data } = await POST(
        `${BASE}/Cases(${activeKey(returnedCaseId)})/UrgentProcurementService.returnByUnit`,
        { comment: 'Falta adjuntar presupuesto' },
        { headers: BOB }
      )
      assert.equal(data.status_code, 'RETURNED')
    })

    it('Solicitante puede editar expediente RETURNED', async () => {
      const { status } = await PATCH(
        `${BASE}/Cases(${activeKey(returnedCaseId)})`,
        { suggestedVendorName: 'Proveedor Actualizado' },
        { headers: ALICE }
      )
      assert.equal(status, 200)
    })

    it('Solicitante reenvía el expediente devuelto → PENDING_UNIT_APPROVAL', async () => {
      const { data } = await POST(
        `${BASE}/Cases(${activeKey(returnedCaseId)})/UrgentProcurementService.submitCase`,
        {},
        { headers: ALICE }
      )
      assert.equal(data.status_code, 'PENDING_UNIT_APPROVAL')
    })

  })

  // ── 4. Error paths — validaciones de negocio ──────────────────────────────────

  describe('Validaciones (error paths)', () => {

    it('RB-02 No se puede enviar expediente incompleto (sin justification)', async () => {
      const { data: created } = await POST(`${BASE}/Cases`, {
        title:       'Expediente incompleto',
        description: 'Solo tiene titulo y descripción'
      }, { headers: ALICE })
      await POST(`${BASE}/Cases(${draftKey(created.ID)})/draftActivate`, {}, { headers: ALICE })

      try {
        await POST(
          `${BASE}/Cases(${activeKey(created.ID)})/UrgentProcurementService.submitCase`,
          {},
          { headers: ALICE }
        )
        assert.fail('Debe haber lanzado error 400')
      } catch (e) {
        assert.equal(e.response?.status, 400)
      }
    })

    it('RB-07 No se puede cerrar sin motivo de cierre', async () => {
      const { data: c1 } = await POST(`${BASE}/Cases`, MINIMAL_CASE, { headers: ALICE })
      await POST(`${BASE}/Cases(${draftKey(c1.ID)})/draftActivate`, {}, { headers: ALICE })
      const k1 = activeKey(c1.ID)
      await POST(`${BASE}/Cases(${k1})/UrgentProcurementService.submitCase`,  {}, { headers: ALICE })
      await POST(`${BASE}/Cases(${k1})/UrgentProcurementService.approveByUnit`, { comment: 'ok' }, { headers: BOB })
      await POST(`${BASE}/Cases(${k1})/UrgentProcurementService.approveByProcurement`, { comment: 'ok' }, { headers: PROCUREMENT })
      await POST(`${BASE}/Cases(${k1})/UrgentProcurementService.linkCoreReference`,
        { coreDocumentType: 'PO', coreDocumentId: 'PO-TEST-001' }, { headers: PROCUREMENT })
      await POST(`${BASE}/Cases(${k1})/UrgentProcurementService.markCompleted`, {}, { headers: PROCUREMENT })

      try {
        await POST(`${BASE}/Cases(${k1})/UrgentProcurementService.closeCase`, {}, { headers: PROCUREMENT })
        assert.fail('Debe haber lanzado error 400')
      } catch (e) {
        assert.equal(e.response?.status, 400)
      }
    })

    it('RB-06 No se puede pasar a IN_EXECUTION sin referencia core', async () => {
      const { data: c2 } = await POST(`${BASE}/Cases`, MINIMAL_CASE, { headers: ALICE })
      await POST(`${BASE}/Cases(${draftKey(c2.ID)})/draftActivate`, {}, { headers: ALICE })
      const k2 = activeKey(c2.ID)
      await POST(`${BASE}/Cases(${k2})/UrgentProcurementService.submitCase`, {}, { headers: ALICE })
      await POST(`${BASE}/Cases(${k2})/UrgentProcurementService.approveByUnit`, { comment: 'ok' }, { headers: BOB })
      await POST(`${BASE}/Cases(${k2})/UrgentProcurementService.approveByProcurement`, { comment: 'ok' }, { headers: PROCUREMENT })

      try {
        await POST(`${BASE}/Cases(${k2})/UrgentProcurementService.markInExecution`, {}, { headers: PROCUREMENT })
        assert.fail('Debe haber lanzado error 400')
      } catch (e) {
        assert.equal(e.response?.status, 400)
      }
    })

    it('RB-08 Rechazo sin comentario devuelve error 400', async () => {
      const { data: c3 } = await POST(`${BASE}/Cases`, MINIMAL_CASE, { headers: ALICE })
      await POST(`${BASE}/Cases(${draftKey(c3.ID)})/draftActivate`, {}, { headers: ALICE })
      const k3 = activeKey(c3.ID)
      await POST(`${BASE}/Cases(${k3})/UrgentProcurementService.submitCase`, {}, { headers: ALICE })

      try {
        await POST(`${BASE}/Cases(${k3})/UrgentProcurementService.rejectByUnit`, {}, { headers: BOB })
        assert.fail('Debe haber lanzado error 400')
      } catch (e) {
        assert.equal(e.response?.status, 400)
      }
    })

    it('Transición inválida de estado devuelve 400', async () => {
      const { data: c4 } = await POST(`${BASE}/Cases`, MINIMAL_CASE, { headers: ALICE })
      await POST(`${BASE}/Cases(${draftKey(c4.ID)})/draftActivate`, {}, { headers: ALICE })

      try {
        await POST(
          `${BASE}/Cases(${activeKey(c4.ID)})/UrgentProcurementService.approveByUnit`,
          { comment: 'intentar aprobar DRAFT' },
          { headers: BOB }
        )
        assert.fail('Debe haber lanzado error 400')
      } catch (e) {
        assert.equal(e.response?.status, 400)
      }
    })

  })

  // ── 5. Auth — acceso por rol ──────────────────────────────────────────────────

  describe('Autorización por rol', () => {

    it('Solicitante no puede aprovar por Unidad (403)', async () => {
      const { data: c } = await POST(`${BASE}/Cases`, MINIMAL_CASE, { headers: ALICE })
      await POST(`${BASE}/Cases(${draftKey(c.ID)})/draftActivate`, {}, { headers: ALICE })
      await POST(`${BASE}/Cases(${activeKey(c.ID)})/UrgentProcurementService.submitCase`, {}, { headers: ALICE })

      try {
        await POST(
          `${BASE}/Cases(${activeKey(c.ID)})/UrgentProcurementService.approveByUnit`,
          { comment: 'intento ilegal' },
          { headers: ALICE }
        )
        assert.fail('Debe haber lanzado error 403')
      } catch (e) {
        assert.ok(
          e.response?.status === 403 || e.response?.status === 401,
          `Esperado 403/401, recibido ${e.response?.status}`
        )
      }
    })

    it('Auditor puede leer Cases', async () => {
      const { status } = await GET(`${BASE}/Cases`, { headers: AUDITOR })
      assert.equal(status, 200)
    })

  })

  // ── 6. Dashboard y cancelación ────────────────────────────────────────────────

  describe('Dashboard y funciones de consulta', () => {

    it('getDashboardSummary devuelve conteos enteros', async () => {
      const { data, status } = await GET(`${BASE}/getDashboardSummary()`, { headers: ALICE })
      assert.equal(status, 200)
      assert.ok(typeof data.openCases === 'number')
      assert.ok(typeof data.pendingUnitApproval === 'number')
    })

    it('RF-11 Cancelar expediente en DRAFT → CANCELLED', async () => {
      const { data: c } = await POST(`${BASE}/Cases`, MINIMAL_CASE, { headers: ALICE })
      await POST(`${BASE}/Cases(${draftKey(c.ID)})/draftActivate`, {}, { headers: ALICE })
      const { data, status } = await POST(
        `${BASE}/Cases(${activeKey(c.ID)})/UrgentProcurementService.cancelCase`,
        { comment: 'Necesidad cubierta internamente' },
        { headers: ALICE }
      )
      assert.equal(status, 200)
      assert.equal(data.status_code, 'CANCELLED')
    })

    it('getMyInbox devuelve un array', async () => {
      const { data, status } = await GET(`${BASE}/getMyInbox()`, { headers: ALICE })
      assert.equal(status, 200)
      assert.ok(Array.isArray(data.value))
    })

  })

})
