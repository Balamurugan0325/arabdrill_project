sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/BusyIndicator"
], function (Controller, Filter, FilterOperator, BarcodeScanner, MessageToast, JSONModel, BusyIndicator) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.PhyInvDocStBin", {

        onInit: function () {
            var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            oRouter.getRoute("RouteCountStBin")
                .attachPatternMatched(this._onRouteMatched, this);

            this._scannerOpened = false;
            this._validBins = [];   // cache of valid bins for this doc
        },

        _onRouteMatched: function (oEvent) {
            this._doc  = oEvent.getParameter("arguments").doc;
            this._year = oEvent.getParameter("arguments").year;

            this.byId("idDoc").setText(this._doc);
            this.byId("idSBin").setValue("");

            // Load valid bins first, then open scanner
            this._loadValidBins();
        },

        // ── Load ALL bins for this doc once, cache them for validation ──
        _loadValidBins: function () {
            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");

            BusyIndicator.show(0);

            oModel.read("/ZI_PHYSICALINVBIN", {
                filters: [
                    new Filter(
                        "PhysicalInventoryDocument",
                        FilterOperator.EQ,
                        this._doc
                    )
                ],
                success: function (oData) {
                    BusyIndicator.hide();

                    // Cache the list of valid StorageBin values
                    this._validBins = (oData.results || []).map(function (o) {
                        return (o.StorageBin || "").toUpperCase();
                    });

                    if (!this._validBins.length) {
                        MessageToast.show("No storage bins found for this document");
                    }

                    if (!this._scannerOpened) {
                        this._scannerOpened = true;
                        setTimeout(function () {
                            this._openScanner();
                        }.bind(this), 500);
                    }
                }.bind(this),

                error: function () {
                    BusyIndicator.hide();
                    MessageToast.show("Failed to load storage bins");
                }
            });
        },

        _openScanner: function () {
            BarcodeScanner.scan(
                function (oResult) {
                    if (oResult.text) {
                        var sBin = oResult.text.trim().toUpperCase();
                        this.byId("idSBin").setValue(sBin);
                        this._validateStorageBin(sBin);
                    }
                }.bind(this),
                function () {
                    MessageToast.show("Scanner failed");
                }
            );
        },

        _validateStorageBin: function (sBin) {
            if (!sBin) return;

            var sUpper = sBin.toUpperCase();

            if (this._validBins.indexOf(sUpper) !== -1) {
                // ✅ Valid bin → navigate to counting screen
                this._scannerOpened = false;   // reset for next visit
                sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView3", {
                    doc : this._doc,
                    year: this._year,
                    bin : sUpper
                });
            } else {
                MessageToast.show("Wrong Storage Bin: " + sUpper);
                // this.byId("idSBin").setValue("");
            }
        },

        onBinLiveChange: function (oEvent) {
            var sBin = oEvent.getParameter("value").trim().toUpperCase();
            this.byId("idSBin").setValue(sBin);
            this._validateStorageBin(sBin);
        },

        onList: function () {
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteCountSBinList", {
                doc : this._doc,
                year: this._year
            });
        },

        onBack: function () {
            this._scannerOpened = false;   
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView2");
        }
    });
});