sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/BusyIndicator",
    "sap/m/MessageBox",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
], function (Controller, JSONModel, BusyIndicator, MessageBox, BarcodeScanner, MessageToast, Filter, FilterOperator) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.GRInboundMaterialScan", {

        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("RouteInboundMatScan")
                .attachPatternMatched(this._onRouteMatched, this);

            // Debounce timer handle for liveChange
            this._oScanTimer = null;
        },

        _onRouteMatched: function (oEvent) {

            var sDoc = oEvent.getParameter("arguments").doc;

            if (!sDoc) {
                console.error("No doc received in route!");
                return;
            }

            this._sDoc = sDoc;

            var sPaddedDoc = String(sDoc).padStart(10, "0");
            var oModel     = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

            BusyIndicator.show(0);

            oModel.read("/ZR_GRINBOUND('" + sPaddedDoc + "')", {
                urlParameters: { "$expand": "to_Item" },

                success: function (oData) {
                    BusyIndicator.hide();

                    this.getView().setModel(
                        new JSONModel({ InboundDlv: oData.InboundDlv }),
                        "GR_HEADER_CTX"
                    );

                    var aItems = (oData.to_Item && oData.to_Item.results) || [];
                    if (aItems.length === 0) {
                        MessageBox.information("No Items Found");
                        return;
                    }

                    this.getView().setModel(new JSONModel(aItems[0]), "item");

                    // Clear any previous input and set focus for handheld scanner
                    var oInput = this.byId("inpMaterialScan");
                    if (oInput) {
                        oInput.setValue("");
                        setTimeout(function () { oInput.focus(); }, 400);
                    }

                }.bind(this),

                error: function () {
                    BusyIndicator.hide();
                    MessageBox.error("Failed to load inbound data");
                }
            });
        },

        /* ================================================================== */
        /*  liveChange handler — called on every keystroke from the scanner   */
        /*                                                                     */
        /*  Handheld scanners inject the barcode value character-by-character  */
        /*  very quickly. We debounce 300 ms: if no new characters arrive      */
        /*  within that window we treat the value as complete and validate it. */
        /* ================================================================== */

        onMaterialLiveChange: function (oEvent) {
            var sValue = oEvent.getParameter("value");

            // Clear any pending timer
            if (this._oScanTimer) {
                clearTimeout(this._oScanTimer);
                this._oScanTimer = null;
            }

            if (!sValue || !sValue.trim()) { return; }

            // Wait 1500 ms — long enough for slow typists, scanners finish in ~50ms
            this._oScanTimer = setTimeout(function () {
                this._oScanTimer = null;
                var oInput = this.byId("inpMaterialScan");
                if (oInput) { oInput.setValue(""); } // clear field immediately
                this._validateMaterial(sValue.trim());
            }.bind(this), 1500);
        },

        _validateMaterial: function (sMaterial) {

            var oModel     = this.getOwnerComponent().getModel("ZSB_GRINBOUND");
            var sDoc       = this._sDoc;
            var sPaddedDoc = String(sDoc).padStart(10, "0");

            sMaterial = sMaterial.trim().toUpperCase();

            BusyIndicator.show(0);

            var aItemResults  = [];
            var aBatchResults = [];

            oModel.read("/ZI_GR_INBOUND_ITEM", {
                filters: [
                    new Filter("InboundDlv", FilterOperator.EQ, sPaddedDoc),
                    new Filter("Material",   FilterOperator.EQ, sMaterial)
                ],

                success: function (oItemData) {

                    aItemResults = oItemData.results || [];

                    oModel.read("/ZI_GR_INBOUND_BATCH", {
                        filters: [
                            new Filter("InboundDlv", FilterOperator.EQ, sPaddedDoc),
                            new Filter("Material",   FilterOperator.EQ, sMaterial)
                        ],

                        success: function (oBatchData) {

                            BusyIndicator.hide();
                            aBatchResults = oBatchData.results || [];

                            if (aItemResults.length === 0 && aBatchResults.length === 0) {
                                MessageBox.error("Wrong Material");
                                // Refocus after error so next scan is ready
                                this._refocusInput();
                                return;
                            }

                            if (aItemResults.length === 1) {

                                var sItemNo = aItemResults[0].Item;

                                oModel.read("/ZI_GR_INBOUND_ITEM", {
                                    filters: [
                                        new Filter("InboundDlv", FilterOperator.EQ, sPaddedDoc)
                                    ],
                                    success: function (oAllData) {

                                        var aAllItems = oAllData.results || [];

                                        aAllItems.sort(function (a, b) {
                                            return parseInt(a.Item, 10) - parseInt(b.Item, 10);
                                        });

                                        var iIndex = aAllItems.findIndex(function (o) {
                                            return o.Item === sItemNo;
                                        });

                                        if (iIndex === -1) {
                                            MessageBox.error("Item not found in full list");
                                            return;
                                        }

                                        // Pass exact Item key so GRCommon2 does precise lookup
                                        this.getOwnerComponent().setModel(
                                            new JSONModel({
                                                Item     : sItemNo,
                                                BatchItem: ""
                                            }),
                                            "ITEM_CTX"
                                        );

                                        this.getOwnerComponent().setModel(
                                            new JSONModel({ items: aAllItems }),
                                            "gr2Items"
                                        );

                                        this.getOwnerComponent().getRouter().navTo("GRCommon2", {
                                            doc  : sDoc,
                                            index: iIndex
                                        });

                                    }.bind(this)
                                });

                            } else {

                                this.getOwnerComponent().setModel(
                                    new JSONModel({ ScannedMaterial: sMaterial }),
                                    "SCAN_CTX"
                                );

                                this.getOwnerComponent().getRouter().navTo("GRInboundItemList", {
                                    doc: sDoc
                                });
                            }

                        }.bind(this),

                        error: function () {
                            BusyIndicator.hide();
                            MessageBox.error("Batch Read Failed");
                            this._refocusInput();
                        }.bind(this)
                    });

                }.bind(this),

                error: function () {
                    BusyIndicator.hide();
                    MessageBox.error("Item Read Failed");
                    this._refocusInput();
                }.bind(this)
            });
        },

        // Re-focus the input field so scanner is ready for next attempt
        _refocusInput: function () {
            var oInput = this.byId("inpMaterialScan");
            if (oInput) {
                setTimeout(function () { oInput.focus(); }, 300);
            }
        },

        // Next button — triggered manually when liveChange debounce doesn't fire
        // (e.g. handheld device Enter key doesn't trigger liveChange after input)
        onNext: function () {
            var oInput = this.byId("inpMaterialScan");
            var sValue = oInput ? oInput.getValue().trim() : "";

            if (!sValue) {
                MessageToast.show("Please enter or scan a material number.");
                if (oInput) { oInput.focus(); }
                return;
            }

            // Cancel any pending debounce timer — we're processing now
            if (this._oScanTimer) {
                clearTimeout(this._oScanTimer);
                this._oScanTimer = null;
            }

            if (oInput) { oInput.setValue(""); }
            this._validateMaterial(sValue);
        },

        onBack: function () {
            this.getOwnerComponent().getRouter().navTo("RouteView5");
        }

    });
});