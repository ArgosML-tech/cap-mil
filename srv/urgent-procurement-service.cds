using { urgent.procurement as db } from '../db/schema';

/**
 * UrgentProcurementService
 *
 * Servicio principal para gestión de expedientes de compra urgente.
 * Requiere usuario autenticado en todos los endpoints.
 * Las acciones tienen restricciones adicionales por rol mediante @requires.
 */
@path: 'UrgentProcurementService'
service UrgentProcurementService @(requires: 'authenticated-user') {

  // ─── Catálogos (auto-expuestos por @cds.autoexpose en schema.cds) ──────────
  // CAP los genera automáticamente vía las asociaciones en Cases.
  // Se declaran explícitamente aquí para documentar y para poder
  // añadir anotaciones adicionales si fuera necesario.

  @readonly entity UrgencyTypes    as projection on db.UrgencyTypes;
  @readonly entity Criticalities   as projection on db.Criticalities;
  @readonly entity CaseStatuses    as projection on db.CaseStatuses;
  @readonly entity AttachmentTypes as projection on db.AttachmentTypes;
  @readonly entity ClosureReasons  as projection on db.ClosureReasons;
  @readonly entity DecisionTypes   as projection on db.DecisionTypes;

  // ─── Expediente principal ───────────────────────────────────────────────────
  @odata.draft.enabled
  entity Cases as projection on db.Cases {
    *,
    // Virtual flags — computed after READ based on status_code
    // Used by @Core.OperationAvailable to enable/disable action buttons in UI
    virtual null as canSubmit              : Boolean,
    virtual null as canCancel              : Boolean,
    virtual null as canApproveByUnit       : Boolean,
    virtual null as canReturnByUnit        : Boolean,
    virtual null as canRejectByUnit        : Boolean,
    virtual null as canApproveByProcurement: Boolean,
    virtual null as canReturnByProcurement : Boolean,
    virtual null as canRejectByProcurement : Boolean,
    virtual null as canDeriveToStandard    : Boolean,
    virtual null as canLinkCoreReference   : Boolean,
    virtual null as canMarkInExecution     : Boolean,
    virtual null as canMarkCompleted       : Boolean,
    virtual null as canCloseCase           : Boolean
  } actions {

    // Flujo del solicitante
    action submitCase() returns Cases;
    action cancelCase(comment : String(500)) returns Cases;
    action addComment(commentText : String(2000)) returns CaseComments;

    // Revisión por Responsable de Unidad
    @requires: 'UnitApprover'
    action approveByUnit(comment : String(1000)) returns Cases;

    @requires: 'UnitApprover'
    action returnByUnit(comment : String(1000)) returns Cases;

    @requires: 'UnitApprover'
    action rejectByUnit(comment : String(1000)) returns Cases;

    // Revisión por Compras
    @requires: 'ProcurementReviewer'
    action approveByProcurement(comment : String(1000)) returns Cases;

    @requires: 'ProcurementReviewer'
    action returnByProcurement(comment : String(1000)) returns Cases;

    @requires: 'ProcurementReviewer'
    action rejectByProcurement(comment : String(1000)) returns Cases;

    @requires: 'ProcurementReviewer'
    action deriveToStandard(comment : String(1000)) returns Cases;

    // Seguimiento y cierre por Compras
    @requires: 'ProcurementReviewer'
    action linkCoreReference(
      coreDocumentType : String(20),
      coreDocumentId   : String(60),
      comment          : String(500)
    ) returns Cases;

    @requires: 'ProcurementReviewer'
    action markInExecution() returns Cases;

    @requires: 'ProcurementReviewer'
    action markCompleted(comment : String(500)) returns Cases;

    @requires: 'ProcurementReviewer'
    action closeCase(
      closureReason_code : String(30),
      comment            : String(500)
    ) returns Cases;
  };

  // ─── Objetos dependientes del expediente ────────────────────────────────────
  entity CaseApprovals  as projection on db.CaseApprovals;
  entity CaseAttachments as projection on db.CaseAttachments;
  entity CaseComments   as projection on db.CaseComments;

  @readonly
  entity CaseEventLogs  as projection on db.CaseEventLogs;

  // ─── Funciones no ligadas a entidad ─────────────────────────────────────────

  /**
   * Devuelve los expedientes relevantes según el rol del usuario autenticado.
   * Bandeja de pendientes / inbox por rol.
   */
  function getMyInbox() returns array of Cases;

  /**
   * Resumen de conteos para el dashboard básico de control.
   */
  function getDashboardSummary() returns DashboardSummary;

  // ─── Tipos personalizados ────────────────────────────────────────────────────

  type DashboardSummary {
    openCases                : Integer;
    pendingUnitApproval      : Integer;
    pendingProcurementReview : Integer;
    approvedForPurchase      : Integer;
    inExecution              : Integer;
    completed                : Integer;
    rejected                 : Integer;
    derivedToStandard        : Integer;
    cancelled                : Integer;
  }
}
