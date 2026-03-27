sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel"
], function (Controller, MessageToast, JSONModel) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.OutboundView3", {

        onInit: function () {
            this.getOwnerComponent()
                .getRouter()
                .getRoute("RouteOBDView3")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {

            var oCtxModel = sap.ui.getCore().getModel("OBDContext");


            this._sDelivery =
                oEvent.getParameter("arguments").outboundid ||
                (oCtxModel && oCtxModel.getProperty("/delivery"));

            if (!this._sDelivery) {
                MessageToast.show("Delivery not found");
                return;
            }

            this.byId("lblDelivery").setText("Delivery : " + this._sDelivery);

            this._postingDate =
                oCtxModel && oCtxModel.getProperty("/postingDate")
                    ? oCtxModel.getProperty("/postingDate")
                    : new Date();

            this._loadItems();
        },

        _loadItems: function () {
            var oModel = this.getOwnerComponent().getModel("ZSB_OUTBOUNDDELIVERY");
            var that = this;

            oModel.read(
                "/ZR_OUTBOUNDDELIVERY('" + this._sDelivery + "')/to_OBDitem",
                {
                    success: function (oData) {
                        var aItems = oData.results.map(function (o) {
                            return {
                                Item: o.Item,
                                Material: o.Material,
                                Batch: o.Batch,
                                PickQuantity: o.PickQuantity,
                                Status:
                                    parseFloat(o.PickQuantity || 0) ===
                                    parseFloat(o.ActualDeliveryQuantity || 0)
                                        ? "Saved"
                                        : "Pending"
                            };
                        });

                        var oJson = new JSONModel({ items: aItems });
                        that.byId("Table").setModel(oJson);

                        that.byId("Table").bindItems({
                            path: "/items",
                            template: that.byId("Table").getBindingInfo("items").template
                        });

                        that.byId("lblDelivery").setText(
                                "Total Items : " + aItems.length
                            );
                    },
                    error: function () {
                        MessageToast.show("Failed to load item list");
                    }
                }
            );
        },

        onBack: function () {
            var oCtx = sap.ui.getCore().getModel("OBDContext");

            var sDelivery =
                this._sDelivery ||
                (oCtx && oCtx.getProperty("/delivery"));

            if (!sDelivery) {
                MessageToast.show("Delivery not found");
                return;
            }

            sap.ui.core.UIComponent
                .getRouterFor(this)
                .navTo("RouteOBDView2", {
                    outboundid: sDelivery
                });
        },

        onClick: function (oEvent) {
            var oRow = oEvent.getSource().getBindingContext().getObject();

            
            var aItems = this.byId("Table").getModel().getProperty("/items");

            var iIndex = aItems.findIndex(function (o) {
                return o.Item === oRow.Item;
            });

            
            sap.ui.getCore()
                .getModel("OBDContext")
                .setProperty("/jumpIndex", iIndex);

            sap.ui.core.UIComponent
                .getRouterFor(this)
                .navTo("RouteOBDView2", {
                    outboundid: this._sDelivery
                });
        }

    });
});
