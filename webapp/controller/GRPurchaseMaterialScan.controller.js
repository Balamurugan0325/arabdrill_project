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

    return Controller.extend("managephysicalinventorycount.controller.GRPurchaseMaterialScan", {

        onInit: function () {

            var oRouter = this.getOwnerComponent().getRouter();

            oRouter.getRoute("RoutePurchaseMatScan")
                .attachPatternMatched(this._onMatched, this);

        },

        /* ================= ROUTE MATCH ================= */

        _onMatched: function (oEvent) {

            var sDoc = oEvent.getParameter("arguments").doc;

            console.log("Purchase Order:", sDoc);

            /* reset page */

            this.byId("matScanInp").setValue("");

            var oModel = new JSONModel({
                PurchaseOrder: sDoc,
                Material: ""
            });

            this.getView().setModel(oModel, "scan");

            /* auto scanner */

            setTimeout(function () {

                this._openScanner();

            }.bind(this), 500);

        },

        /* ================= SCANNER ================= */

        _openScanner: function () {

            BarcodeScanner.scan(

                function (oResult) {

                    if (oResult && oResult.text) {

                        var sMaterial = oResult.text;

                        this.byId("matScanInp").setValue(sMaterial);

                        this._processMaterial(sMaterial);

                    }

                }.bind(this),

                function () {

                    MessageToast.show("Scanner cancelled");

                }

            );

        },

        /* ================= INPUT CHANGE ================= */

        onMaterialLiveChange: function (oEvent) {

            var sMaterial = oEvent.getParameter("value");

            if (sMaterial.length < 3) {
                return;
            }

            if (this._searchTimeout) {
                clearTimeout(this._searchTimeout);
            }

            this._searchTimeout = setTimeout(function () {

                this._processMaterial(sMaterial);

            }.bind(this), 500);

        },

        /* ================= PROCESS MATERIAL ================= */

        _processMaterial: function (sMaterial) {

            var sDoc = this.getView().getModel("scan").getProperty("/PurchaseOrder");

            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

            BusyIndicator.show(0);

            oModel.read(
                "/GR4PO_DL_Headers(InboundDelivery='" + sDoc + "',SourceOfGR='PURORD')/Header2Items",
                {

                    filters: [
                        new Filter("Material", FilterOperator.EQ, sMaterial)
                    ],

                    success: function (oData) {

                        BusyIndicator.hide();

                        if (!oData.results || oData.results.length === 0) {

                            MessageBox.error("Material not found");

                            this.byId("matScanInp").setValue("");

                            this._openScanner();

                            return;
                        }

                        /* ===== FIND MATCHED ITEMS ===== */

                        var aMatchedItems = [];

                        for (var i = 0; i < oData.results.length; i++) {

                            if (oData.results[i].Material === sMaterial) {

                                aMatchedItems.push({
                                    item: oData.results[i],
                                    index: i
                                });

                            }

                        }

                        /* ===== IF MATERIAL NOT MATCH ===== */

                        if (aMatchedItems.length === 0) {

                            MessageBox.error("Material is wrong");

                            this.byId("matScanInp").setValue("");

                            return;

                        }

                        /* ===== SINGLE ITEM ===== */

                        if (aMatchedItems.length === 1) {

                            var iMatchedIndex = aMatchedItems[0].index;

                            console.log("Single Item Found");

                            this.getOwnerComponent().getRouter().navTo("GRCommon1", {
                                doc: sDoc,
                                index: iMatchedIndex
                            });

                            return;
                        }


                        console.log("Multiple Items Found");
                        var oUI = this.getOwnerComponent().getModel("ui");
                        if (oUI) {
                            oUI.setProperty("/scannedMaterial", sMaterial);
                        }
                        this.getOwnerComponent().getRouter().navTo("GRItemList", {
                            doc: sDoc
                        });
                    }.bind(this),

                    error: function () {

                        BusyIndicator.hide();

                        MessageBox.error("Failed to load material");
                    }
                }
            );
        },

        onBack: function () {

            var sDoc = this.getView().getModel("scan").getProperty("/PurchaseOrder");

            this.getOwnerComponent().getRouter().navTo("RouteView6", {
                doc: sDoc
            });

        },

        onNext: function () {

            var sMaterial = this.byId("matScanInp").getValue();

            if (!sMaterial) {
                sap.m.MessageBox.warning("Please enter or scan material");
                return;
            }

            this._processMaterial(sMaterial);

        }

        
    });
});