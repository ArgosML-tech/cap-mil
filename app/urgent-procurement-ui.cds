using UrgentProcurementService as service from '../srv/urgent-procurement-service';

// ─── Etiquetas de campo ────────────────────────────────────────────────────────

annotate service.Cases with {
  caseNumber        @title: 'N.º Expediente';
  title             @title: 'Título';
  description       @title: 'Descripción';
  justification     @title: 'Justificación';
  requesterId       @title: 'ID Solicitante';
  requesterName     @title: 'Solicitante';
  requesterUnitId   @title: 'ID Unidad';
  requesterUnitName @title: 'Unidad';
  urgencyType       @title: 'Tipo de Urgencia';
  criticality       @title: 'Criticidad';
  status            @title: 'Estado';
  requiredBy        @title: 'Fecha Requerida';
  operationalImpact @title: 'Impacto Operativo';
  quantity          @title: 'Cantidad';
  uom               @title: 'UM';
  deliveryLocation  @title: 'Lugar de Entrega';
  estimatedAmount   @title: 'Importe Estimado';
  currencyCode      @title: 'Moneda';
  suggestedVendorName @title: 'Proveedor Sugerido';
  coreDocumentType  @title: 'Tipo Doc. Core';
  coreDocumentId    @title: 'ID Doc. Core';
  closureReason     @title: 'Motivo de Cierre';
  closureComment    @title: 'Comentario de Cierre';
}

// Texto de asociaciones para mostrar nombre en lugar de código
annotate service.Cases with {
  status      @Common.Text: status.name      @Common.TextArrangement: #TextOnly;
  urgencyType @Common.Text: urgencyType.name @Common.TextArrangement: #TextOnly;
  criticality @Common.Text: criticality.name @Common.TextArrangement: #TextOnly;
  closureReason @Common.Text: closureReason.name @Common.TextArrangement: #TextOnly;
}

// ─── List Report ───────────────────────────────────────────────────────────────

annotate service.Cases with @(
  UI.CreateHidden: false,
  UI.DeleteHidden: true,
  Capabilities.InsertRestrictions: { Insertable: true },
  Capabilities.DeleteRestrictions: { Deletable: false },

  UI.LineItem: [
    { $Type: 'UI.DataField', Value: caseNumber,       Label: 'N.º Expediente' },
    { $Type: 'UI.DataField', Value: title,            Label: 'Título' },
    { $Type: 'UI.DataField', Value: status_code,      Label: 'Estado'       },
    { $Type: 'UI.DataField', Value: criticality_code, Label: 'Criticidad'   },
    { $Type: 'UI.DataField', Value: urgencyType_code, Label: 'Urgencia'     },
    { $Type: 'UI.DataField', Value: requiredBy,       Label: 'Fecha Req.'   },
    { $Type: 'UI.DataField', Value: requesterName,    Label: 'Solicitante'  },
    { $Type: 'UI.DataField', Value: requesterUnitName,Label: 'Unidad'       }
  ],

  UI.SelectionFields: [
    status_code,
    criticality_code,
    urgencyType_code,
    requiredBy,
    requesterName,
    requesterUnitName
  ]
);

// ─── Object Page ───────────────────────────────────────────────────────────────

annotate service.Cases with @(

  UI.HeaderInfo: {
    TypeName:       'Expediente Urgente',
    TypeNamePlural: 'Expedientes Urgentes',
    Title:       { $Type: 'UI.DataField', Value: title },
    Description: { $Type: 'UI.DataField', Value: caseNumber }
  },

  UI.Facets: [
    // ── Información General ──
    {
      $Type:  'UI.CollectionFacet',
      ID:     'GeneralInfo',
      Label:  'Información General',
      Facets: [{
        $Type:  'UI.ReferenceFacet',
        ID:     'GeneralFields',
        Target: '@UI.FieldGroup#General'
      }]
    },
    // ── Justificación ──
    {
      $Type:  'UI.CollectionFacet',
      ID:     'Justification',
      Label:  'Justificación',
      Facets: [{
        $Type:  'UI.ReferenceFacet',
        ID:     'JustificationFields',
        Target: '@UI.FieldGroup#Justification'
      }]
    },
    // ── Datos Operativos ──
    {
      $Type:  'UI.CollectionFacet',
      ID:     'Operational',
      Label:  'Datos Operativos',
      Facets: [{
        $Type:  'UI.ReferenceFacet',
        ID:     'OperationalFields',
        Target: '@UI.FieldGroup#Operational'
      }]
    },
    // ── Referencia Externa (Core) ──
    {
      $Type:  'UI.CollectionFacet',
      ID:     'CoreReference',
      Label:  'Referencia del Sistema Core',
      Facets: [{
        $Type:  'UI.ReferenceFacet',
        ID:     'CoreReferenceFields',
        Target: '@UI.FieldGroup#CoreReference'
      }]
    },
    // ── Adjuntos ──
    {
      $Type:  'UI.ReferenceFacet',
      ID:     'Attachments',
      Label:  'Adjuntos',
      Target: 'attachments/@UI.LineItem'
    },
    // ── Comentarios ──
    {
      $Type:  'UI.ReferenceFacet',
      ID:     'Comments',
      Label:  'Comentarios',
      Target: 'comments/@UI.LineItem'
    },
    // ── Decisiones (aprobaciones) ──
    {
      $Type:  'UI.ReferenceFacet',
      ID:     'Approvals',
      Label:  'Decisiones',
      Target: 'approvals/@UI.LineItem'
    },
    // ── Bitácora de eventos ──
    {
      $Type:  'UI.ReferenceFacet',
      ID:     'EventLog',
      Label:  'Bitácora',
      Target: 'events/@UI.LineItem'
    }
  ],

  UI.FieldGroup#General: {
    Label: 'Información General',
    Data:  [
      { $Type: 'UI.DataField', Value: caseNumber       },
      { $Type: 'UI.DataField', Value: status_code      },
      { $Type: 'UI.DataField', Value: criticality_code },
      { $Type: 'UI.DataField', Value: urgencyType_code },
      { $Type: 'UI.DataField', Value: requiredBy       },
      { $Type: 'UI.DataField', Value: requesterName    },
      { $Type: 'UI.DataField', Value: requesterUnitName}
    ]
  },

  UI.FieldGroup#Justification: {
    Label: 'Justificación',
    Data:  [
      { $Type: 'UI.DataField', Value: title             },
      { $Type: 'UI.DataField', Value: description       },
      { $Type: 'UI.DataField', Value: justification     },
      { $Type: 'UI.DataField', Value: operationalImpact }
    ]
  },

  UI.FieldGroup#Operational: {
    Label: 'Datos Operativos',
    Data:  [
      { $Type: 'UI.DataField', Value: quantity           },
      { $Type: 'UI.DataField', Value: uom                },
      { $Type: 'UI.DataField', Value: deliveryLocation   },
      { $Type: 'UI.DataField', Value: estimatedAmount    },
      { $Type: 'UI.DataField', Value: currencyCode       },
      { $Type: 'UI.DataField', Value: suggestedVendorName}
    ]
  },

  UI.FieldGroup#CoreReference: {
    Label: 'Referencia del Core',
    Data:  [
      { $Type: 'UI.DataField', Value: coreDocumentType  },
      { $Type: 'UI.DataField', Value: coreDocumentId    },
      { $Type: 'UI.DataField', Value: closureReason_code},
      { $Type: 'UI.DataField', Value: closureComment    }
    ]
  }
);

// ─── Disponibilidad de acciones por estado ────────────────────────────────────
// Los campos virtuales canXxx se computan en el handler after 'each' según status_code.
// FE deshabilita el botón cuando OperationAvailable = false.

annotate service.Cases with actions {
  submitCase            @(Core.OperationAvailable: canSubmit);
  cancelCase            @(Core.OperationAvailable: canCancel);
  approveByUnit         @(Core.OperationAvailable: canApproveByUnit);
  returnByUnit          @(Core.OperationAvailable: canReturnByUnit);
  rejectByUnit          @(Core.OperationAvailable: canRejectByUnit);
  approveByProcurement  @(Core.OperationAvailable: canApproveByProcurement);
  returnByProcurement   @(Core.OperationAvailable: canReturnByProcurement);
  rejectByProcurement   @(Core.OperationAvailable: canRejectByProcurement);
  deriveToStandard      @(Core.OperationAvailable: canDeriveToStandard);
  linkCoreReference     @(Core.OperationAvailable: canLinkCoreReference);
  markInExecution       @(Core.OperationAvailable: canMarkInExecution);
  markCompleted         @(Core.OperationAvailable: canMarkCompleted);
  closeCase             @(Core.OperationAvailable: canCloseCase);
}

// ─── Botones de acción en el ObjectPage ───────────────────────────────────────

annotate service.Cases with @(
  UI.Identification: [
    // Acciones del solicitante
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.submitCase',          Label: 'Enviar para revisión'  },
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.cancelCase',           Label: 'Cancelar'              },
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.addComment',           Label: 'Añadir comentario'     },
    // Revisión por Unidad
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.approveByUnit',        Label: 'Aprobar (Unidad)'      },
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.returnByUnit',         Label: 'Devolver (Unidad)'     },
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.rejectByUnit',         Label: 'Rechazar (Unidad)'     },
    // Revisión por Compras
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.approveByProcurement', Label: 'Aprobar (Compras)'     },
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.returnByProcurement',  Label: 'Devolver (Compras)'    },
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.rejectByProcurement',  Label: 'Rechazar (Compras)'    },
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.deriveToStandard',     Label: 'Derivar a estándar'    },
    // Seguimiento por Compras
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.linkCoreReference',   Label: 'Vincular referencia'   },
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.markInExecution',      Label: 'Marcar en ejecución'   },
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.markCompleted',        Label: 'Marcar completado'     },
    { $Type: 'UI.DataFieldForAction', Action: 'UrgentProcurementService.closeCase',            Label: 'Cerrar expediente'     }
  ]
);

// ─── Anotaciones de composiciones ─────────────────────────────────────────────

annotate service.CaseApprovals with @(
  UI.LineItem: [
    { $Type: 'UI.DataField', Value: stageCode,     Label: 'Etapa'      },
    { $Type: 'UI.DataField', Value: decision_code, Label: 'Decisión'   },
    { $Type: 'UI.DataField', Value: approverName,  Label: 'Aprobador'  },
    { $Type: 'UI.DataField', Value: comment,       Label: 'Comentario' },
    { $Type: 'UI.DataField', Value: createdAt,     Label: 'Fecha'      }
  ]
);

annotate service.CaseAttachments with @(
  UI.LineItem: [
    { $Type: 'UI.DataField', Value: attachmentType_code, Label: 'Tipo'      },
    { $Type: 'UI.DataField', Value: fileName,            Label: 'Archivo'   },
    { $Type: 'UI.DataField', Value: storageReference,    Label: 'URL'       },
    { $Type: 'UI.DataField', Value: createdAt,           Label: 'Adjuntado' }
  ]
);

annotate service.CaseAttachments with {
  storageReference @Core.IsURL: true
                   @title: 'URL del documento (SharePoint, Teams, S3…)';
  fileName         @title: 'Nombre del archivo';
}

annotate service.CaseComments with @(
  UI.LineItem: [
    { $Type: 'UI.DataField', Value: authorRoleCode, Label: 'Rol'       },
    { $Type: 'UI.DataField', Value: commentText,    Label: 'Comentario'},
    { $Type: 'UI.DataField', Value: createdAt,      Label: 'Fecha'     },
    { $Type: 'UI.DataField', Value: createdBy,      Label: 'Autor'     }
  ]
);

annotate service.CaseEventLogs with @(
  UI.LineItem: [
    { $Type: 'UI.DataField', Value: eventTypeCode,  Label: 'Evento'          },
    { $Type: 'UI.DataField', Value: oldStatusCode,  Label: 'Estado anterior' },
    { $Type: 'UI.DataField', Value: newStatusCode,  Label: 'Estado nuevo'    },
    { $Type: 'UI.DataField', Value: actorName,      Label: 'Actor'           },
    { $Type: 'UI.DataField', Value: narrative,      Label: 'Detalle'         },
    { $Type: 'UI.DataField', Value: createdAt,      Label: 'Fecha/Hora'      }
  ]
);
