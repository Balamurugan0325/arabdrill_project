sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/SelectDialog",
    "sap/m/StandardListItem",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageToast"
], function (Controller, JSONModel, SelectDialog, StandardListItem, Filter, FilterOperator, MessageToast) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.StockView", {

        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("RouteStockView").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this.toReset();
        },

        onMaterialVH: function () {

            var oModel = this.getOwnerComponent().getModel("ZSB_STOCK_AVAIL");
            var that = this;

            if (!this._oMatDialog) {

                this._oMatDialog = new SelectDialog({
                    title: "Select Material",
                    liveChange: function (oEvent) {

                        var sValue = oEvent.getParameter("value");
                        var aFilters = [];

                        if (sValue) {
                            aFilters.push(new Filter({
                                filters: [
                                    new Filter("Material", FilterOperator.Contains, sValue),
                                    new Filter("Material_Text", FilterOperator.Contains, sValue)
                                ],
                                and: false
                            }));
                        }

                        oEvent.getSource().getBinding("items").filter(aFilters);
                    },

                    confirm: function (oEvent) {

                        var oItem = oEvent.getParameter("selectedItem");
                        if (oItem) {
                            that.byId("MatId").setValue(oItem.getTitle());
                            that.byId("PlantId").setValue("");
                        }
                    }
                });

                this._oMatDialog.setModel(oModel);

                this._oMatDialog.bindAggregation("items", {
                    path: "/I_MaterialVH",
                    template: new StandardListItem({
                        title: "{Material}",
                        description: "{Material_Text}"
                    })
                });
            }

            this._oMatDialog.getBinding("items").filter([]);
            this._oMatDialog.open();
        },
        onPlantVH: function () {

            var sMaterial = this.byId("MatId").getValue();

            if (!sMaterial) {
                MessageToast.show("Select Material First");
                return;
            }

            var oModel = this.getOwnerComponent().getModel("ZSB_STOCK_AVAIL");
            var that = this;

            if (!this._oPlantDialog) {

                this._oPlantDialog = new SelectDialog({
                    title: "Select Plant",

                    liveChange: function (oEvent) {

                        var sValue = oEvent.getParameter("value");
                        var aFilters = [];

                        // Always filter by material
                        aFilters.push(new Filter("Material", FilterOperator.EQ, sMaterial));

                        if (sValue) {
                            aFilters.push(new Filter("Plant", FilterOperator.Contains, sValue));
                        }

                        oEvent.getSource().getBinding("items").filter(aFilters);
                    },

                    confirm: function (oEvent) {

                        var oItem = oEvent.getParameter("selectedItem");
                        if (oItem) {

                            that.byId("PlantId").setValue(oItem.getTitle());
                            that._loadHeaderData();
                        }
                    }
                });

                this._oPlantDialog.setModel(oModel);

                this._oPlantDialog.bindAggregation("items", {
                    path: "/ZI_PLANTVH",
                    template: new StandardListItem({
                        title: "{Plant}",
                        description: "{PlantDescription}"
                    })
                });
            }

            var aInitialFilters = [
                new Filter("Material", FilterOperator.EQ, sMaterial)
            ];

            this._oPlantDialog.getBinding("items").filter(aInitialFilters);
            this._oPlantDialog.open();
        },

        _loadHeaderData: function () {

            var sMaterial = this.byId("MatId").getValue();
            var sPlant = this.byId("PlantId").getValue();

            if (!sMaterial || !sPlant) {
                return;
            }

            var oModel = this.getOwnerComponent().getModel("ZSB_STOCK_AVAIL");
            var that = this;

            oModel.read("/ZI_PLANT_STOCK", {
                filters: [
                    new Filter("Material", FilterOperator.EQ, sMaterial),
                    new Filter("Plant", FilterOperator.EQ, sPlant)
                ],
                success: function (oData) {

                    if (oData.results.length > 0) {

                        var data = oData.results[0];

                        that.byId("MDescId").setText(data.MatDesc);
                        that.byId("UnitId").setText(data.UoM);
                        that.byId("PlDescId").setText(data.PlantDesc);
                        that.byId("CStockId").setText(that._formatNumber(data.CurrentStock));
                        // that.byId("QInsId").setText(that._formatNumber(data.QualityInspection));
                        // that.byId("BStockId").setText(that._formatNumber(data.BlockedStock));
                        that.byId("InTransId").setText(that._formatNumber(data.StockInTransit));

                    } else {
                        MessageToast.show("No Data Found");
                    }
                }
            });
        },

        _formatNumber: function (vValue) {

            if (vValue === null || vValue === undefined || vValue === "") {
                return "";
            }

            var iNumber = parseFloat(vValue);

            if (isNaN(iNumber)) {
                return vValue;
            }

            return iNumber.toLocaleString("en-IN"); 
        },

        toFetch: function () {

            var sMaterial = this.byId("MatId").getValue();
            var sPlant = this.byId("PlantId").getValue();

            if (!sMaterial || !sPlant) {
                MessageToast.show("Select Material and Plant");
                return;
            }

            var oModel = this.getOwnerComponent().getModel("ZSB_STOCK_AVAIL");
            var that = this;

            oModel.read("/ZI_SLOC_STOCK", {
                filters: [
                    new Filter("Material", FilterOperator.EQ, sMaterial),
                    new Filter("Plant", FilterOperator.EQ, sPlant)
                ],
                success: function (oData) {

                    var aFormattedResults = oData.results.map(function (item) {
                        return {
                            ...item,
                            CurrentStock: that._formatNumber(item.CurrentStock),
                            QualityInspection: that._formatNumber(item.QualityInspection),
                            BlockedStock: that._formatNumber(item.BlockedStock),
                            StockInTransit: that._formatNumber(item.StockInTransit)
                        };
                    });

                    var oJsonModel = new JSONModel({
                        items: aFormattedResults
                    });

                    var oTable = that.byId("Table");

                    oTable.setModel(oJsonModel);
                    oTable.bindItems({
                        path: "/items",
                        template: oTable.getBindingInfo("items").template
                    });

                    that.byId("StockCount")
                        .setText(oData.results.length + " items shown");
                }
            });
        },

        onMaterialLiveChange: function (oEvent) {

            var sValue = oEvent.getParameter("value");

            this.byId("PlantId").setValue("");
            this.byId("MDescId").setText("");
            this.byId("UnitId").setText("");
            this.byId("PlDescId").setText("");
            this.byId("CStockId").setText("");
            // this.byId("QInsId").setText("");
            // this.byId("BStockId").setText("");
            this.byId("InTransId").setText("");
            this.byId("Table").setModel(null);
            this.byId("StockCount").setText("0 items shown");

            if (!sValue) {
                return;
            }
        },

        onPlantLiveChange: function (oEvent) {

            var sPlant = oEvent.getParameter("value");
            var sMaterial = this.byId("MatId").getValue();

            if (!sMaterial || !sPlant) {
                return;
            }

            var oModel = this.getOwnerComponent().getModel("ZSB_STOCK_AVAIL");
            var that = this;

            oModel.read("/ZI_PLANT_STOCK", {
                filters: [
                    new Filter("Material", FilterOperator.EQ, sMaterial),
                    new Filter("Plant", FilterOperator.EQ, sPlant)
                ],
                success: function (oData) {

                    if (oData.results.length > 0) {

                        var data = oData.results[0];

                        that.byId("MDescId").setText(data.MatDesc);
                        that.byId("UnitId").setText(data.UoM);
                        that.byId("PlDescId").setText(data.PlantDesc);
                        that.byId("CStockId").setText(that._formatNumber(data.CurrentStock));
                        // that.byId("QInsId").setText(that._formatNumber(data.QualityInspection));
                        // that.byId("BStockId").setText(that._formatNumber(data.BlockedStock));
                        that.byId("InTransId").setText(that._formatNumber(data.StockInTransit));

                    } else {
                        that.byId("MDescId").setText("");
                        that.byId("UnitId").setText("");
                        that.byId("PlDescId").setText("");
                        that.byId("CStockId").setText("");
                        // that.byId("QInsId").setText("");
                        // that.byId("BStockId").setText("");
                        that.byId("InTransId").setText("");
                    }
                }
            });
        },

        toReset: function () {

            this.byId("MatId").setValue("");
            this.byId("PlantId").setValue("");

            this.byId("MDescId").setText("");
            this.byId("UnitId").setText("");
            this.byId("PlDescId").setText("");
            this.byId("CStockId").setText("");
            // this.byId("QInsId").setText("");
            // this.byId("BStockId").setText("");
            this.byId("InTransId").setText("");

            this.byId("Table").setModel(null);
            this.byId("StockCount").setText("0 items shown");
        },

        onBack: function () {
            this.getOwnerComponent().getRouter().navTo("RouteView1");
        }
    });
});