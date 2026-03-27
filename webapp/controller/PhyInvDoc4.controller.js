sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/BusyIndicator",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
], function (Controller, MessageToast, JSONModel, BusyIndicator, Filter, FilterOperator) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.PhyInvDoc4", {

        onInit: function () {
            this.getOwnerComponent()
                .getRouter()
                .getRoute("RouteView8")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            var oArgs  = oEvent.getParameter("arguments");
            this._doc  = oArgs.doc;
            this._year = oArgs.year;
            this._bin  = oArgs.bin;

            this.byId("idBinLabel").setText(this._bin ? "Bin: " + this._bin : "");

            this._loadItemsForBin();
        },

        _loadItemsForBin: function () {
            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");
            var that   = this;

            if (!oModel) {
                MessageToast.show("ZUI_PHYSICALINVENTORY model not found");
                return;
            }

            BusyIndicator.show(0);

            oModel.read("/ZI_PHYSICALINVITEM", {
                filters: [
                    new Filter("PhysicalInventoryDocument", FilterOperator.EQ, that._doc),
                    new Filter("FiscalYear", FilterOperator.EQ, that._year)
                ],
                success: function (oData) {

                    BusyIndicator.hide();

                    var aAll  = oData.results || [];
                    var sBin  = (that._bin || "").trim().toUpperCase();

                    var aItems = aAll.map(function (o) {

                        o.StorageBin = (o.StorageBin || "").trim();

                        if (!o.StorageBin) {
                            o.StorageBin = "No Bin";
                        }

                        return o;

                    }).filter(function (o) {

                        var sItemBin = (o.StorageBin || "").trim().toUpperCase();

                        if (sBin === "NO BIN") {
                            return sItemBin === "NO BIN";
                        }

                        if (sBin) {
                            return sItemBin === sBin;
                        }

                        return true;
                    });

                    var iCounted = 0;

                    aItems.forEach(function (oItem) {

                        var bCounted =
                            oItem.ItemCounted === true ||
                            oItem.ZeroCount === true ||
                            parseFloat(oItem.CountedQty || 0) > 0;

                        oItem.CountStatus = bCounted ? "Counted" : "Pending";
                        oItem.StatusState = bCounted ? "Success" : "Error";

                        if (bCounted) {
                            iCounted++;
                        }
                    });

                    var iTotal = aItems.length;
                    var sStatusText = "";
                    var sStatusState = "None";

                    if (iTotal === 0) {
                        sStatusText  = "No Items";
                        sStatusState = "None";
                    } else if (iCounted === 0) {
                        sStatusText  = "Not Started (" + iTotal + ")";
                        sStatusState = "Error";
                    } else if (iCounted < iTotal) {
                        sStatusText  = "In Progress (" + iCounted + "/" + iTotal + ")";
                        sStatusState = "Warning";
                    } else {
                        sStatusText  = "Completed (" + iTotal + ")";
                        sStatusState = "Success";
                    }

                    if (that._bin) {
                        that.byId("idBinLabel")
                            .setText("Bin: " + that._bin + " - " + sStatusText);
                    }

                    that.getView().setModel(new JSONModel(aItems), "itemsModel");
                    that.byId("LblCount").setText(iTotal + " items shown");
                },
                error: function () {
                    BusyIndicator.hide();
                    MessageToast.show("Failed to load items for bin");
                }
            });
        },

        onClick: function (oEvent) {

            var oCtx  = oEvent.getSource().getBindingContext("itemsModel");
            var oItem = oCtx.getObject();

            var oComp  = this.getOwnerComponent();
            var aItems = this.getView().getModel("itemsModel").getData();

            oComp.currentIndex = aItems.findIndex(function (i) {
                return i.Item === oItem.Item;
            });

            oComp.allItems      = aItems;
            oComp.lastDoc       = this._doc;
            oComp.lastYear      = this._year;
            oComp.lastBin       = this._bin;
            oComp._fromListItem = true;

            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView3", {
                doc : this._doc,
                year: this._year,
                bin : this._bin
            });
        },

        onMenu: function () {
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView1");
        },

        onBack: function () {
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView3", {
                doc : this._doc,
                year: this._year,
                bin : this._bin
            });
        }

    });
});
