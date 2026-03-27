sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel"
], function (Controller, MessageToast,JSONModel) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.RESView3", {

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("RouteRESView3").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            var oCtxModel = sap.ui.getCore().getModel("resCtx");

            if (!oCtxModel) {
                MessageToast.show("Reservation not found");
                return;
            }

            this._sReservation = oCtxModel.getProperty("/reservation");

            this._loadItems();
        },

        _loadItems: function () {
            var oModel = this.getOwnerComponent().getModel("ZUI_RESERVATIONLIST");
            var oView = this.getView();
            var that = this;

            var sPath = "/ZR_RESERVATIONLIST('" + this._sReservation + "')/to_Item";

            oModel.read(sPath, {
                success: function (oData) {
                    var aItems = oData.results || [];

                    var aMappedItems = aItems.map(function(oItem) {
                        return {
                            Item: oItem.ReservationItem,  
                            Material: oItem.Material,
                            Batch: oItem.Batch,
                            PickQuantity: oItem.PickQuantity || 0,
                            Status: (oItem.PickQuantity && parseFloat(oItem.PickQuantity) > 0) ? "SAVED" : "PENDING",
                            __fullItem: oItem
                        };
                    });

                    var oJsonModel = new JSONModel({
                        items: aMappedItems
                    });
                    oView.setModel(oJsonModel, "view3");

                    that.byId("ResCount").setText(aMappedItems.length + " Items");
                },
                error: function () {
                    MessageToast.show("Failed to load reservation items");
                }
            });
        },

        onBack: function () {
            this.getOwnerComponent().getRouter().navTo("RouteRESView2", {
                reservation: this._sReservation
            });
        },

        onClick: function (oEvent) {
            var oItemContext = oEvent.getSource().getBindingContext("view3");
            if (!oItemContext) {
                return;
            }

            var oFullItem = oItemContext.getProperty("__fullItem");

            sap.ui.getCore().setModel(
                new sap.ui.model.json.JSONModel({
                    material: oFullItem.Material,
                    item: oFullItem.ReservationItem
                }),
                "selMat"
            );

            this.getOwnerComponent().getRouter().navTo("RouteRESView2", {
                reservation: this._sReservation
            });
        }
    });
});
