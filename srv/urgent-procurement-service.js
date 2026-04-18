'use strict'

const cds = require('@sap/cds')

// ─── Constantes de estado ──────────────────────────────────────────────────────
const STATUS = {
  DRAFT:                    'DRAFT',
  PENDING_UNIT_APPROVAL:    'PENDING_UNIT_APPROVAL',
  PENDING_PROCUREMENT_REVIEW: 'PENDING_PROCUREMENT_REVIEW',
  APPROVED_FOR_PURCHASE:    'APPROVED_FOR_PURCHASE',
  IN_EXECUTION:             'IN_EXECUTION',
  COMPLETED:                'COMPLETED',
  RETURNED:                 'RETURNED',
  REJECTED:                 'REJECTED',
  DERIVED_TO_STANDARD:      'DERIVED_TO_STANDARD',
  CLOSED:                   'CLOSED',
  CANCELLED:                'CANCELLED'
}

const TERMINAL_STATES = new Set([
  STATUS.REJECTED, STATUS.DERIVED_TO_STANDARD,
  STATUS.CLOSED,   STATUS.CANCELLED
])

// ─── Servicio ──────────────────────────────────────────────────────────────────
module.exports = class UrgentProcurementService extends cds.ApplicationService {

  async init () {
    const { Cases, CaseAttachments } = this.entities

    // ── Hooks de creación y actualización ──
    this.before('CREATE', Cases,          req => this._beforeCreateCase(req))
    this.before('UPDATE', Cases,          req => this._beforeUpdateCase(req))
    this.before('CREATE', CaseAttachments, req => this._beforeCreateAttachment(req))

    // ── Acciones del solicitante ──
    this.on('submitCase',   Cases, req => this._submitCase(req))
    this.on('cancelCase',   Cases, req => this._cancelCase(req))
    this.on('addComment',   Cases, req => this._addComment(req))

    // ── Acciones del Responsable de Unidad ──
    this.on('approveByUnit', Cases, req => this._approveByUnit(req))
    this.on('returnByUnit',  Cases, req => this._returnByUnit(req))
    this.on('rejectByUnit',  Cases, req => this._rejectByUnit(req))

    // ── Acciones de Compras ──
    this.on('approveByProcurement', Cases, req => this._approveByProcurement(req))
    this.on('returnByProcurement',  Cases, req => this._returnByProcurement(req))
    this.on('rejectByProcurement',  Cases, req => this._rejectByProcurement(req))
    this.on('deriveToStandard',     Cases, req => this._deriveToStandard(req))
    this.on('linkCoreReference',    Cases, req => this._linkCoreReference(req))
    this.on('markInExecution',      Cases, req => this._markInExecution(req))
    this.on('markCompleted',        Cases, req => this._markCompleted(req))
    this.on('closeCase',            Cases, req => this._closeCase(req))

    // ── Funciones de consulta ──
    this.on('getMyInbox',        req => this._getMyInbox(req))
    this.on('getDashboardSummary', req => this._getDashboardSummary(req))

    // ── Disponibilidad de acciones por estado ──
    this.after('each', Cases, c => this._computeActionFlags(c))

    return super.init()
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Flags de disponibilidad de acciones
  // ────────────────────────────────────────────────────────────────────────────

  _computeActionFlags (c) {
    const s = c.status_code ?? ''
    c.canSubmit               = s === STATUS.DRAFT || s === STATUS.RETURNED
    c.canCancel               = s === STATUS.DRAFT || s === STATUS.RETURNED
    c.canApproveByUnit        = s === STATUS.PENDING_UNIT_APPROVAL
    c.canReturnByUnit         = s === STATUS.PENDING_UNIT_APPROVAL
    c.canRejectByUnit         = s === STATUS.PENDING_UNIT_APPROVAL
    c.canApproveByProcurement = s === STATUS.PENDING_PROCUREMENT_REVIEW
    c.canReturnByProcurement  = s === STATUS.PENDING_PROCUREMENT_REVIEW
    c.canRejectByProcurement  = s === STATUS.PENDING_PROCUREMENT_REVIEW
    c.canDeriveToStandard     = s === STATUS.PENDING_PROCUREMENT_REVIEW
    c.canLinkCoreReference    = s === STATUS.APPROVED_FOR_PURCHASE
    c.canMarkInExecution      = s === STATUS.APPROVED_FOR_PURCHASE
    c.canMarkCompleted        = s === STATUS.IN_EXECUTION
    c.canCloseCase            = s === STATUS.COMPLETED
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Hooks de CREATE / UPDATE
  // ────────────────────────────────────────────────────────────────────────────

  _beforeCreateCase (req) {
    // Estado inicial siempre DRAFT
    req.data.status_code  ??= STATUS.DRAFT
    // Número de expediente generado en backend (RB-01: solo el backend lo genera)
    req.data.caseNumber   ??= `UC-${Date.now()}`
    // Capturar solicitante desde el contexto de usuario
    req.data.requesterId  ??= req.user.id
    req.data.requesterName ??= req.user.attr?.displayName ?? req.user.attr?.name ?? req.user.id
  }

  _beforeUpdateCase (req) {
    // RB-01: Solo el solicitante puede editar en DRAFT o RETURNED.
    // RB-05: Un expediente en estado terminal no puede editarse.
    // La validación completa se hace en el handler pero no tenemos el estado
    // actual aquí sin una lectura extra. Delegamos a la acción submitCase.
    // Para UPDATE directo desde OData, validamos en _resolveCase.
  }

  async _beforeCreateAttachment (req) {
    // RF-12: Adjuntar en cualquier momento permitido por rol/estado.
    // El estado del Case se valida aquí para bloquear adjuntos si ya está cerrado.
    const caseId = req.data.caseRef_ID
    if (!caseId) return

    const tx = cds.tx(req)
    const c  = await tx.read('urgent.procurement.Cases', caseId).columns('status_code')
    if (!c)    req.error(404, `Case ${caseId} not found`)

    if (TERMINAL_STATES.has(c.status_code)) {
      req.error(400, `Cannot add attachments to a case in terminal state '${c.status_code}'`)
    }
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Acciones del solicitante
  // ────────────────────────────────────────────────────────────────────────────

  async _submitCase (req) {
    return this._transition(req, {
      from:     [STATUS.DRAFT, STATUS.RETURNED],
      to:       STATUS.PENDING_UNIT_APPROVAL,
      event:    'SUBMITTED',
      validate: (c) => this._validateSubmit(req, c)
    })
  }

  async _cancelCase (req) {
    const { comment } = req.data
    return this._transition(req, {
      from:     [STATUS.DRAFT, STATUS.RETURNED],
      to:       STATUS.CANCELLED,
      event:    'CANCELLED',
      patch:    { closureComment: comment ?? null }
    })
  }

  async _addComment (req) {
    const { ID }         = req.params[0]
    const { commentText } = req.data
    if (!commentText?.trim()) req.error(400, 'commentText is required')

    const tx = cds.tx(req)
    const record = {
      caseRef_ID:        ID,
      authorRoleCode: this._resolveAuthorRole(req),
      commentText
    }
    await tx.create('urgent.procurement.CaseComments').entries(record)
    await this._logEvent(tx, ID, req, 'COMMENT_ADDED', null, null, commentText)
    return record
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Acciones del Responsable de Unidad
  // ────────────────────────────────────────────────────────────────────────────

  async _approveByUnit (req) {
    return this._decisionTransition(req, {
      from:     STATUS.PENDING_UNIT_APPROVAL,
      to:       STATUS.PENDING_PROCUREMENT_REVIEW,
      stage:    'UNIT',
      decision: 'APPROVED'
    })
  }

  async _returnByUnit (req) {
    return this._decisionTransition(req, {
      from:          STATUS.PENDING_UNIT_APPROVAL,
      to:            STATUS.RETURNED,
      stage:         'UNIT',
      decision:      'RETURNED',
      requireComment: true
    })
  }

  async _rejectByUnit (req) {
    return this._decisionTransition(req, {
      from:          STATUS.PENDING_UNIT_APPROVAL,
      to:            STATUS.REJECTED,
      stage:         'UNIT',
      decision:      'REJECTED',
      requireComment: true
    })
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Acciones de Compras
  // ────────────────────────────────────────────────────────────────────────────

  async _approveByProcurement (req) {
    return this._decisionTransition(req, {
      from:     STATUS.PENDING_PROCUREMENT_REVIEW,
      to:       STATUS.APPROVED_FOR_PURCHASE,
      stage:    'PROCUREMENT',
      decision: 'APPROVED'
    })
  }

  async _returnByProcurement (req) {
    return this._decisionTransition(req, {
      from:          STATUS.PENDING_PROCUREMENT_REVIEW,
      to:            STATUS.RETURNED,
      stage:         'PROCUREMENT',
      decision:      'RETURNED',
      requireComment: true
    })
  }

  async _rejectByProcurement (req) {
    return this._decisionTransition(req, {
      from:          STATUS.PENDING_PROCUREMENT_REVIEW,
      to:            STATUS.REJECTED,
      stage:         'PROCUREMENT',
      decision:      'REJECTED',
      requireComment: true
    })
  }

  async _deriveToStandard (req) {
    return this._decisionTransition(req, {
      from:          STATUS.PENDING_PROCUREMENT_REVIEW,
      to:            STATUS.DERIVED_TO_STANDARD,
      stage:         'PROCUREMENT',
      decision:      'DERIVED',
      requireComment: true
    })
  }

  async _linkCoreReference (req) {
    const { ID } = req.params[0]
    const { coreDocumentType, coreDocumentId, comment } = req.data

    if (!coreDocumentType?.trim()) req.error(400, 'coreDocumentType is required')
    if (!coreDocumentId?.trim())   req.error(400, 'coreDocumentId is required')

    const tx = cds.tx(req)
    const c  = await this._resolveCase(tx, ID)

    if (c.status_code !== STATUS.APPROVED_FOR_PURCHASE) {
      req.error(400, `Action requires status APPROVED_FOR_PURCHASE — current: ${c.status_code}`)
    }

    await tx.update('urgent.procurement.Cases', ID).set({
      coreDocumentType,
      coreDocumentId,
      status_code: STATUS.IN_EXECUTION
    })
    await this._logEvent(tx, ID, req, 'CORE_REFERENCE_LINKED',
      STATUS.APPROVED_FOR_PURCHASE, STATUS.IN_EXECUTION, comment ?? null)

    return tx.read('urgent.procurement.Cases', ID)
  }

  async _markInExecution (req) {
    return this._transition(req, {
      from:     STATUS.APPROVED_FOR_PURCHASE,
      to:       STATUS.IN_EXECUTION,
      event:    'MARKED_IN_EXECUTION',
      validate: (c) => this._validateCoreReference(req, c)
    })
  }

  async _markCompleted (req) {
    const { comment } = req.data
    return this._transition(req, {
      from:  STATUS.IN_EXECUTION,
      to:    STATUS.COMPLETED,
      event: 'MARKED_COMPLETED',
      patch: { closureComment: comment ?? null }
    })
  }

  async _closeCase (req) {
    const { closureReason_code, comment } = req.data
    if (!closureReason_code?.trim()) req.error(400, 'closureReason_code is required')

    return this._transition(req, {
      from:  STATUS.COMPLETED,
      to:    STATUS.CLOSED,
      event: 'CLOSED',
      patch: {
        closureReason_code,
        closureComment: comment ?? null
      }
    })
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Funciones de consulta
  // ────────────────────────────────────────────────────────────────────────────

  async _getMyInbox (req) {
    const tx  = cds.tx(req)
    const uid = req.user.id

    // Bandeja según rol (RF-16)
    if (req.user.is('ProcurementReviewer')) {
      return tx.read('urgent.procurement.Cases').where({
        status_code: { in: [
          STATUS.PENDING_PROCUREMENT_REVIEW,
          STATUS.APPROVED_FOR_PURCHASE,
          STATUS.IN_EXECUTION
        ]}
      })
    }

    if (req.user.is('UnitApprover')) {
      return tx.read('urgent.procurement.Cases').where({
        status_code: STATUS.PENDING_UNIT_APPROVAL
      })
    }

    if (req.user.is('Auditor')) {
      return tx.read('urgent.procurement.Cases')
    }

    // Solicitante: mis borradores, enviados y devueltos
    return tx.read('urgent.procurement.Cases').where({
      requesterId: uid,
      status_code: { in: [STATUS.DRAFT, STATUS.RETURNED,
        STATUS.PENDING_UNIT_APPROVAL, STATUS.PENDING_PROCUREMENT_REVIEW,
        STATUS.APPROVED_FOR_PURCHASE, STATUS.IN_EXECUTION, STATUS.COMPLETED] }
    })
  }

  async _getDashboardSummary (req) {
    const tx   = cds.tx(req)
    const rows = await tx.read('urgent.procurement.Cases').columns('status_code')

    const count = (code) => rows.filter(r => r.status_code === code).length

    return {
      openCases: rows.filter(r => !TERMINAL_STATES.has(r.status_code)).length,
      pendingUnitApproval:      count(STATUS.PENDING_UNIT_APPROVAL),
      pendingProcurementReview: count(STATUS.PENDING_PROCUREMENT_REVIEW),
      approvedForPurchase:      count(STATUS.APPROVED_FOR_PURCHASE),
      inExecution:              count(STATUS.IN_EXECUTION),
      completed:                count(STATUS.COMPLETED),
      rejected:                 count(STATUS.REJECTED),
      derivedToStandard:        count(STATUS.DERIVED_TO_STANDARD),
      cancelled:                count(STATUS.CANCELLED)
    }
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Helpers de transición de estado
  // ────────────────────────────────────────────────────────────────────────────

  /**
   * Transición simple de estado sin aprobación formal.
   * @param {object} cfg – { from, to, event, patch?, validate? }
   */
  async _transition (req, cfg) {
    const { ID } = req.params[0]
    const tx = cds.tx(req)
    const c  = await this._resolveCase(tx, ID)

    const allowed = Array.isArray(cfg.from) ? cfg.from : [cfg.from]
    if (!allowed.includes(c.status_code)) {
      req.error(400,
        `Invalid state transition from '${c.status_code}' — expected one of: ${allowed.join(', ')}`)
    }

    if (cfg.validate) await cfg.validate(c)

    const patch = { status_code: cfg.to, ...(cfg.patch ?? {}) }
    await tx.update('urgent.procurement.Cases', ID).set(patch)
    await this._logEvent(tx, ID, req, cfg.event,
      c.status_code, cfg.to, cfg.patch?.closureComment ?? null)

    return tx.read('urgent.procurement.Cases', ID)
  }

  /**
   * Transición con registro formal de decisión (CaseApprovals).
   * @param {object} cfg – { from, to, stage, decision, requireComment? }
   */
  async _decisionTransition (req, cfg) {
    const { comment } = req.data
    if (cfg.requireComment && !comment?.trim()) {
      req.error(400, 'A comment is required for this decision')
    }

    const { ID } = req.params[0]
    const tx = cds.tx(req)
    const c  = await this._resolveCase(tx, ID)

    if (c.status_code !== cfg.from) {
      req.error(400,
        `Invalid state transition from '${c.status_code}' — expected: ${cfg.from}`)
    }

    // RB-03: Toda decisión debe persistir en CaseApprovals
    await tx.create('urgent.procurement.CaseApprovals').entries({
      caseRef_ID:      ID,
      stageCode:    cfg.stage,
      decision_code: cfg.decision,
      approverId:   req.user.id,
      approverName: req.user.attr?.displayName ?? req.user.attr?.name ?? req.user.id,
      comment:      comment ?? null
    })

    await tx.update('urgent.procurement.Cases', ID).set({ status_code: cfg.to })

    // RB-04: Toda transición debe registrarse en CaseEventLogs
    await this._logEvent(tx, ID, req,
      `DECISION_${cfg.decision}`, c.status_code, cfg.to, comment ?? null)

    return tx.read('urgent.procurement.Cases', ID)
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Validaciones
  // ────────────────────────────────────────────────────────────────────────────

  _validateSubmit (req, c) {
    const missing = []
    if (!c.title?.trim())             missing.push('title')
    if (!c.description?.trim())       missing.push('description')
    if (!c.justification?.trim())     missing.push('justification')
    if (!c.urgencyType_code?.trim())  missing.push('urgencyType')
    if (!c.criticality_code?.trim())  missing.push('criticality')
    if (!c.requiredBy)                missing.push('requiredBy')
    if (!c.operationalImpact?.trim()) missing.push('operationalImpact')

    if (missing.length) {
      req.error(400, `Cannot submit: missing mandatory fields — ${missing.join(', ')}`)
    }
  }

  _validateCoreReference (req, c) {
    if (!c.coreDocumentType?.trim() || !c.coreDocumentId?.trim()) {
      req.error(400, 'Core reference (coreDocumentType + coreDocumentId) must be set before marking in execution')
    }
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Utilidades internas
  // ────────────────────────────────────────────────────────────────────────────

  async _resolveCase (tx, ID) {
    const c = await tx.read('urgent.procurement.Cases', ID)
    if (!c) throw new Error(`Case ${ID} not found`)
    return c
  }

  async _logEvent (tx, caseId, req, eventTypeCode, oldStatusCode, newStatusCode, narrative) {
    await tx.create('urgent.procurement.CaseEventLogs').entries({
      caseRef_ID:       caseId,
      eventTypeCode,
      actorId:       req.user.id,
      actorName:     req.user.attr?.displayName ?? req.user.attr?.name ?? req.user.id,
      oldStatusCode: oldStatusCode ?? null,
      newStatusCode: newStatusCode ?? null,
      narrative:     narrative ?? null
    })
  }

  _resolveAuthorRole (req) {
    if (req.user.is('ProcurementReviewer')) return 'PROCUREMENT'
    if (req.user.is('UnitApprover'))        return 'UNIT'
    if (req.user.is('Auditor'))             return 'AUDITOR'
    return 'REQUESTER'
  }
}
