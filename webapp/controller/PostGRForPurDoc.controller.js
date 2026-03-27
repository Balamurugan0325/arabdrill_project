sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/Fragment",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast",
    "sap/ui/core/BusyIndicator",
    "sap/ui/model/json/JSONModel"
], function (
    Controller,
    Fragment,
    Filter,
    FilterOperator,
    BarcodeScanner,
    MessageToast,
    BusyIndicator,
    JSONModel
) {
    "use strict";

    // Navigation source constants — makes intent explicit and prevents magic-string bugs
    var NAV_SOURCE = {
        MENU:       "MENU",        // user tapped tile / menu entry
        LIST:       "LIST",        // user came back from GRItemList
        SCAN:       "SCAN",        // user came back from RoutePurchaseMatScan
        POST_DONE:  "POST_DONE"    // a GR posting just completed
    };

    return Controller.extend("managephysicalinventorycount.controller.PostGRForPurDoc", {

        onInit: function () {
            this._oPoHelpDialog = null;

            // Track where the last navigation away was headed.
            // Starts as MENU because the very first visit is always from the menu.
            this._sNavSource = NAV_SOURCE.MENU;

            /* ---------- HEADER MODEL ---------- */
            var oHeaderModel = new JSONModel({
                visible: false,
                hasError: false,
                InboundDelivery: "",
                PurchasingDocumentTypeName: "",
                VendorName: "",
                BillOfLading: "",
                MaterialDocumentHeaderText: "",
                DeliveryDocumentBySupplier: "",
                DocumentDate: "",
                PostingDate: ""
            });
            this.getView().setModel(oHeaderModel, "header");

            // Attach route pattern to decide what to do when page is entered
            var oRouter = this.getOwnerComponent().getRouter();
            var oRoute = oRouter.getRoute("RouteView6");
            if (oRoute) {
                oRoute.attachPatternMatched(this._onRouteMatched, this);
            }
        },

        // ─────────────────────────────────────────────────────────────────────────
        //  ROUTE MATCHED  — three distinct scenarios
        // ─────────────────────────────────────────────────────────────────────────
        _onRouteMatched: function () {
            // ── Consume GR_NAV_FLAG written by GRItemList/GRCommon1 after a post.
            //    Must happen BEFORE reading _sNavSource so it overrides the stale
            //    "LIST" or "SCAN" value that was set when the user left this page.
            var oNavFlag = this.getOwnerComponent().getModel("GR_NAV_FLAG");
            if (oNavFlag && oNavFlag.getProperty("/postDone") === true) {
                this.getOwnerComponent().setModel(null, "GR_NAV_FLAG"); // consume once
                this._sNavSource = NAV_SOURCE.POST_DONE;
                console.log("[PostGRForPurDoc] GR_NAV_FLAG detected → forcing POST_DONE");
            }

            var sSource = this._sNavSource;

            // Reset source to MENU so stale value cannot bleed into next visit
            this._sNavSource = NAV_SOURCE.MENU;

            console.log("[PostGRForPurDoc] _onRouteMatched — source:", sSource);

            switch (sSource) {

                // ── 1. Coming back from Item-List or Mat-Scan ─────────────────────
                //    Header data must be PRESERVED (user is mid-flow)
                case NAV_SOURCE.LIST:
                case NAV_SOURCE.SCAN: {
                    var oHeaderModel = this.getView().getModel("header");
                    var oHeaderData  = oHeaderModel ? oHeaderModel.getData() : {};

                    if (oHeaderData && oHeaderData.InboundDelivery) {
                        // Header is already correct — nothing to do except make
                        // sure the scanner auto-open flag stays suppressed.
                        this._bScanned = true;
                        console.log("[PostGRForPurDoc] Mid-flow return — keeping header for:", oHeaderData.InboundDelivery);
                    } else {
                        // Defensive: model was somehow lost — fall back to full reset
                        console.warn("[PostGRForPurDoc] Mid-flow return but header model empty — resetting");
                        this._resetPage();
                    }
                    break;
                }

                // ── 2. Coming back after a successful POST ────────────────────────
                //    Header MUST be cleared; scanner should reopen
                case NAV_SOURCE.POST_DONE: {
                    console.log("[PostGRForPurDoc] Post completed — resetting page");
                    this._resetPage();
                    break;
                }

                // ── 3. Fresh entry from the menu (or any unknown source) ──────────
                //    Always do a full reset
                case NAV_SOURCE.MENU:
                default: {
                    console.log("[PostGRForPurDoc] Menu / fresh entry — resetting page");
                    this._resetPage();
                    break;
                }
            }
        },

        // ─────────────────────────────────────────────────────────────────────────
        //  RESET  — clears header model, GR_HEADER component model, input field
        // ─────────────────────────────────────────────────────────────────────────
        _resetPage: function () {
            this._bScanned = false;

            var oHeaderModel = this.getView().getModel("header");
            if (oHeaderModel) {
                oHeaderModel.setData({
                    visible: false,
                    hasError: false,
                    InboundDelivery: "",
                    PurchasingDocumentTypeName: "",
                    VendorName: "",
                    BillOfLading: "",
                    MaterialDocumentHeaderText: "",
                    DeliveryDocumentBySupplier: "",
                    DocumentDate: "",
                    PostingDate: ""
                });
            }

            // Also clear the component-level GR_HEADER model if it still exists
            if (this.getOwnerComponent().getModel("GR_HEADER")) {
                this.getOwnerComponent().setModel(null, "GR_HEADER");
            }

            var oInput = this.byId("inptDoc");
            if (oInput) {
                oInput.setValue("");
                oInput.focus();
            }

            // Give the UI a moment to render before opening the scanner
            setTimeout(function () {
                this._openScanner();
            }.bind(this), 500);
        },

        // ─────────────────────────────────────────────────────────────────────────
        //  AFTER RENDERING  — open scanner only on the very first render
        // ─────────────────────────────────────────────────────────────────────────
        onAfterRendering: function () {
            console.log("[PostGRForPurDoc] onAfterRendering — _bScanned:", this._bScanned);
            var oInput = this.byId("inptDoc");

            if (oInput) {
                oInput.focus();

                if (!this._bScanned) {
                    this._bScanned = true;
                    setTimeout(this._openScanner.bind(this), 500);
                }
            }
        },

        // ─────────────────────────────────────────────────────────────────────────
        //  SCANNER
        // ─────────────────────────────────────────────────────────────────────────
        _openScanner: function () {
            console.log("[PostGRForPurDoc] Opening scanner");
            BarcodeScanner.scan(
                function (oResult) {
                    if (oResult && oResult.text) {
                        console.log("[PostGRForPurDoc] Scanned:", oResult.text);
                        this.byId("inptDoc").setValue(oResult.text);
                        this._loadPODetails(oResult.text);
                    }
                }.bind(this),
                function () {
                    console.log("[PostGRForPurDoc] Scanner cancelled");
                    MessageToast.show("Scanner cancelled");
                    this._bScanned = false;
                }.bind(this)
            );
        },

        // ─────────────────────────────────────────────────────────────────────────
        //  LIVE CHANGE on document input
        // ─────────────────────────────────────────────────────────────────────────
        onDocLiveChange: function (oEvent) {
            var sValue = oEvent.getParameter("value");

            if (this._searchTimeout) {
                clearTimeout(this._searchTimeout);
            }

            if (!sValue || sValue.length < 3) {
                return;
            }

            this._searchTimeout = setTimeout(function () {
                this._loadPODetails(sValue);
            }.bind(this), 500);
        },

        // ─────────────────────────────────────────────────────────────────────────
        //  HELPERS
        // ─────────────────────────────────────────────────────────────────────────
        _formatDateToDDMMYYYY: function (oDate) {
            var dd   = String(oDate.getDate()).padStart(2, "0");
            var mm   = String(oDate.getMonth() + 1).padStart(2, "0");
            var yyyy = oDate.getFullYear();
            return dd + "-" + mm + "-" + yyyy;
        },

        // ─────────────────────────────────────────────────────────────────────────
        //  LOAD PO DETAILS
        // ─────────────────────────────────────────────────────────────────────────
        _loadPODetails: function (sInboundDelivery) {
            var oModel       = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            var oHeaderModel = this.getView().getModel("header");
            var sCurrentDate = this._formatDateToDDMMYYYY(new Date());

            // Reset to a blank-but-dated state while loading
            oHeaderModel.setData({
                visible: false,
                hasError: false,
                InboundDelivery: "",
                PurchasingDocumentTypeName: "",
                VendorName: "",
                BillOfLading: "",
                MaterialDocumentHeaderText: "",
                DeliveryDocumentBySupplier: "",
                DocumentDate: sCurrentDate,
                PostingDate: sCurrentDate
            });

            sap.ui.core.BusyIndicator.show(0);

            oModel.read("/GR4PO_DL_Headers", {
                urlParameters: { "$expand": "Header2Items,Header2Items/Item2StockTypes" },
                filters: [
                    new sap.ui.model.Filter("SourceOfGR",      sap.ui.model.FilterOperator.EQ, "PURORD"),
                    new sap.ui.model.Filter("InboundDelivery",  sap.ui.model.FilterOperator.EQ, sInboundDelivery)
                ],
                success: function (oData, oResponse) {
                    sap.ui.core.BusyIndicator.hide();

                    var bHasError = this._checkForSapErrors(oResponse);
                    if (bHasError) return;

                    if (!oData.results || oData.results.length === 0) {
                        sap.m.MessageBox.error("No data found for document " + sInboundDelivery, {
                            title: "Document Not Found",
                            onClose: function () { this._resetPage(); }.bind(this)
                        });
                        return;
                    }

                    var oHeader = oData.results[0];
                    var aItems  = (oHeader.Header2Items && oHeader.Header2Items.results) || [];

                    if (aItems.length === 0) {
                        var sSapMessage = this._extractSapMessage(oResponse);
                        var sErrorMsg   = "No items available for this document";

                        if (sSapMessage) {
                            try {
                                var oMsg = JSON.parse(sSapMessage);
                                if (oMsg.message) sErrorMsg = oMsg.message;
                            } catch (e) { /* ignore */ }
                        }

                        sap.m.MessageBox.error(sErrorMsg, {
                            title: "No Selectable Items",
                            onClose: function () { this._resetPage(); }.bind(this)
                        });
                        return;
                    }

                    // ── All good — populate header model ──────────────────────────
                    oHeaderModel.setData({
                        visible: true,
                        hasError: false,
                        InboundDelivery:             oHeader.InboundDelivery,
                        PurchasingDocumentTypeName:  oHeader.PurchasingDocumentTypeName,
                        VendorName:                  oHeader.VendorName,
                        BillOfLading:                oHeader.BillOfLading                || "",
                        MaterialDocumentHeaderText:  oHeader.MaterialDocumentHeaderText   || "",
                        DeliveryDocumentBySupplier:  oHeader.DeliveryDocumentBySupplier   || "",
                        DocumentDate:                sCurrentDate,
                        PostingDate:                 sCurrentDate
                    });
                }.bind(this),

                error: function (oError) {
                    sap.ui.core.BusyIndicator.hide();
                    var sErrorMsg = this._parseSapErrorMessage(oError);
                    sap.m.MessageBox.error(sErrorMsg, {
                        title: "Load Failed",
                        onClose: function () { this._resetPage(); }.bind(this)
                    });
                }.bind(this)
            });
        },

        // ─────────────────────────────────────────────────────────────────────────
        //  SAP MESSAGE UTILITIES
        // ─────────────────────────────────────────────────────────────────────────
        _extractSapMessage: function (oResponse) {
            if (oResponse && oResponse.headers) {
                for (var sKey in oResponse.headers) {
                    if (sKey.toLowerCase() === "sap-message") {
                        return oResponse.headers[sKey];
                    }
                }
            }
            return null;
        },

        _checkForSapErrors: function (oResponse) {
            var sSapMessage = this._extractSapMessage(oResponse);
            if (!sSapMessage) return false;

            var oMsg;
            try {
                oMsg = typeof sSapMessage === "string" ? JSON.parse(sSapMessage) : sSapMessage;
            } catch (e) {
                return false;
            }

            if (oMsg.severity && oMsg.severity.toLowerCase() === "error") {
                sap.m.MessageBox.error(oMsg.message, {
                    title: "Error",
                    onClose: function () { this._resetPage(); }.bind(this)
                });
                return true;
            }

            if (oMsg.details && oMsg.details.length) {
                for (var i = 0; i < oMsg.details.length; i++) {
                    var d = oMsg.details[i];
                    if (d.severity && d.severity.toLowerCase() === "error") {
                        sap.m.MessageBox.error(d.message, {
                            title: "Validation Error",
                            onClose: function () { this._resetPage(); }.bind(this)
                        });
                        return true;
                    }
                }
            }

            return false;
        },

        _parseSapErrorMessage: function (oError) {
            try {
                if (!oError || !oError.responseText) return "Failed to load Purchase Order details";
                var oResp = JSON.parse(oError.responseText);
                if (oResp.error && oResp.error.message && oResp.error.message.value) {
                    return oResp.error.message.value;
                }
                if (oResp.error && oResp.error.innererror &&
                    oResp.error.innererror.errordetails &&
                    oResp.error.innererror.errordetails.length) {
                    return oResp.error.innererror.errordetails[0].message;
                }
            } catch (e) { /* ignore */ }
            return "Failed to load Purchase Order details";
        },

        // ─────────────────────────────────────────────────────────────────────────
        //  NAVIGATION
        // ─────────────────────────────────────────────────────────────────────────

        /** Back to main menu tile */
        prePage: function () {
            this._bScanned = false;
            // No _sNavSource set here — next entry will default to MENU (correct)
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView1");
        },

         
        _proceedToGRCommon1: function (oHeaderData) {
        

            this.getOwnerComponent().setModel(
                new JSONModel({
                    InboundDelivery:            oHeaderData.InboundDelivery,
                    DocumentDate:               oHeaderData.DocumentDate,
                    PostingDate:                oHeaderData.PostingDate,
                    PurchasingDocumentTypeName: oHeaderData.PurchasingDocumentTypeName,
                    VendorName:                 oHeaderData.VendorName,
                    BillOfLading:               oHeaderData.BillOfLading,
                    MaterialDocumentHeaderText: oHeaderData.MaterialDocumentHeaderText,
                    DeliveryDocumentBySupplier: oHeaderData.DeliveryDocumentBySupplier
                }),
                "GR_HEADER"
            );

            sap.ui.core.UIComponent.getRouterFor(this).navTo("GRCommon1", {
                doc:   oHeaderData.InboundDelivery,
                index: 0
            });
        },

      onList: function () {
            var oHeaderData = this.getView().getModel("header").getData();

            if (!oHeaderData.InboundDelivery) {
                sap.m.MessageToast.show("Purchase Document not loaded");
                return;
            }

            console.log("[PostGRForPurDoc] onList - Header Data:", JSON.stringify(oHeaderData));

            this.getOwnerComponent().setModel(
                new sap.ui.model.json.JSONModel({
                    InboundDelivery:            oHeaderData.InboundDelivery,
                    DocumentDate:               oHeaderData.DocumentDate,
                    PostingDate:                oHeaderData.PostingDate,
                    PurchasingDocumentTypeName: oHeaderData.PurchasingDocumentTypeName,
                    VendorName:                 oHeaderData.VendorName,
                    BillOfLading:               oHeaderData.BillOfLading,
                    MaterialDocumentHeaderText: oHeaderData.MaterialDocumentHeaderText,
                    DeliveryDocumentBySupplier: oHeaderData.DeliveryDocumentBySupplier
                }),
                "GR_HEADER"
            );

            console.log("[PostGRForPurDoc] GR_HEADER model set:", 
                JSON.stringify(this.getOwnerComponent().getModel("GR_HEADER").getData()));

            this._sNavSource = "LIST";
            this.getOwnerComponent().getRouter().navTo("GRItemList", {
                doc: oHeaderData.InboundDelivery
            });
        },

        onScan: function () {
            var oHeaderData = this.getView().getModel("header").getData();

            if (!oHeaderData.InboundDelivery) {
                sap.m.MessageToast.show("Purchase Document not loaded");
                return;
            }

            console.log("[PostGRForPurDoc] onScan - Header Data:", JSON.stringify(oHeaderData));

            this.getOwnerComponent().setModel(
                new sap.ui.model.json.JSONModel({
                    InboundDelivery:            oHeaderData.InboundDelivery,
                    DocumentDate:               oHeaderData.DocumentDate,
                    PostingDate:                oHeaderData.PostingDate,
                    PurchasingDocumentTypeName: oHeaderData.PurchasingDocumentTypeName,
                    VendorName:                 oHeaderData.VendorName,
                    BillOfLading:               oHeaderData.BillOfLading,
                    MaterialDocumentHeaderText: oHeaderData.MaterialDocumentHeaderText,
                    DeliveryDocumentBySupplier: oHeaderData.DeliveryDocumentBySupplier
                }),
                "GR_HEADER"
            );

            console.log("[PostGRForPurDoc] GR_HEADER model set:", 
                JSON.stringify(this.getOwnerComponent().getModel("GR_HEADER").getData()));

            this._sNavSource = "SCAN";
            this.getOwnerComponent().getRouter().navTo("RoutePurchaseMatScan", {
                doc: oHeaderData.InboundDelivery
            });
        },
        
        markPostDone: function () {
            this._sNavSource = NAV_SOURCE.POST_DONE;
        }
    });
});