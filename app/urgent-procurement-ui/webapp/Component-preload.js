// Empty preload — prevents CDS from returning text/html SPA fallback
// which would cause a MIME-type refusal when UI5 tries to load this file.
sap.ui.require.preload({}, "urgent/procurement/ui/Component-preload");
