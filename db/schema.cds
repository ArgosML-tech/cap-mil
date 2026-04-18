namespace urgent.procurement;

using { cuid, managed } from '@sap/cds/common';

// ─── Aspect base para catálogos ────────────────────────────────────────────────
// Se define explícitamente (sin CodeList) para tener control total
// sobre la longitud de los códigos, que superan los 11 chars del CodeList estándar.

aspect CatalogBase {
  key code : String(40);
      name : String(150);
}

// ─── Code Lists ────────────────────────────────────────────────────────────────

entity UrgencyTypes : CatalogBase {
  requiresEvidence : Boolean default false;
  active           : Boolean default true;
}

entity Criticalities : CatalogBase {
  sortOrder : Integer;
  active    : Boolean default true;
}

entity CaseStatuses : CatalogBase {
  isTerminal : Boolean default false;
  active     : Boolean default true;
}

entity AttachmentTypes : CatalogBase {
  active : Boolean default true;
}

entity ClosureReasons : CatalogBase {
  active : Boolean default true;
}

entity DecisionTypes : CatalogBase {
  active : Boolean default true;
}

// ─── Main Entities ─────────────────────────────────────────────────────────────

entity Cases : cuid, managed {
  /**
   * Número de expediente generado en backend (UC-<timestamp>).
   * @readonly asegura que OData rechace modificaciones desde cliente.
   */
  @readonly
  caseNumber        : String(30);

  title             : String(120);
  description       : LargeString;
  justification     : LargeString;

  requesterId       : String(80);
  requesterName     : String(120);
  requesterUnitId   : String(80);
  requesterUnitName : String(120);

  urgencyType       : Association to UrgencyTypes;
  criticality       : Association to Criticalities;
  status            : Association to CaseStatuses;  // default set in before-CREATE handler

  requiredBy        : Date;
  operationalImpact : LargeString;

  quantity          : Decimal(13,3);
  uom               : String(10);
  deliveryLocation  : String(255);

  estimatedAmount   : Decimal(15,2);
  currencyCode      : String(3);
  suggestedVendorName : String(255);

  // Referencia manual al documento del sistema core
  coreDocumentType  : String(20);
  coreDocumentId    : String(60);

  closureReason     : Association to ClosureReasons;
  closureComment    : String(500);

  // Composiciones — objetos dependientes del expediente
  approvals         : Composition of many CaseApprovals
                      on approvals.caseRef = $self;
  attachments       : Composition of many CaseAttachments
                      on attachments.caseRef = $self;
  comments          : Composition of many CaseComments
                      on comments.caseRef = $self;
  events            : Composition of many CaseEventLogs
                      on events.caseRef = $self;
}

entity CaseApprovals : cuid, managed {
  caseRef      : Association to Cases not null;
  stageCode    : String(40);       // 'UNIT' | 'PROCUREMENT'
  decision     : Association to DecisionTypes;
  approverId   : String(80);
  approverName : String(120);
  comment      : String(1000);
}

entity CaseAttachments : cuid, managed {
  caseRef          : Association to Cases not null;
  attachmentType   : Association to AttachmentTypes;
  fileName         : String(255);
  mimeType         : String(100);
  storageReference : String(500);  // Referencia al object store / DMS
}

entity CaseComments : cuid, managed {
  caseRef        : Association to Cases not null;
  authorRoleCode : String(40);    // 'REQUESTER' | 'UNIT' | 'PROCUREMENT' | 'AUDITOR'
  commentText    : String(2000);
}

entity CaseEventLogs : cuid, managed {
  caseRef       : Association to Cases not null;
  eventTypeCode : String(50);
  actorId       : String(80);
  actorName     : String(120);
  oldStatusCode : String(40);
  newStatusCode : String(40);
  narrative     : String(2000);
}
