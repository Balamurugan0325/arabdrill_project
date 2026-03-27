sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/ui/core/BusyIndicator",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ndc/BarcodeScanner" 
], function (Controller, MessageToast, BusyIndicator, Filter, FilterOperator,BarcodeScanner) {
    "use strict";
    
    return Controller.extend("managephysicalinventorycount.controller.PhyInvDoc1", {
        
        onInit: function () {
            var oDatepicker = this.byId("idCountDate");
            oDatepicker.setDateValue(new Date());

            this.byId("inpYear").setValue(new Date().getFullYear());

            var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            oRouter.getRoute("RouteView2").attachPatternMatched(this._onRouteMatched, this);

            var oComp = this.getOwnerComponent();
            oComp.getEventBus().subscribe("PhysicalInventory", "CountUpdated", function(sChannel, sEvent, oData) {
                this.byId("Counted").setText(oData.counted);
                this.byId("unCounted").setText(oData.uncounted);
                this._uncountedItems = parseInt(oData.uncounted || 0, 10);
            }.bind(this));
        },

        _onRouteMatched: function () {
            var oComp = this.getOwnerComponent();

            if (oComp._refreshAfterPost === true) {

                oComp._refreshAfterPost = false;

                this._resetView();   // clear everything
                this.byId("detailBox").setVisible(false);

                return;
            }

            if (oComp._navSource === "MENU") {
                this._resetView();
                oComp._navSource = "";   
                return;
            }

            if (oComp._countedItems !== undefined) {
                this.byId("Counted").setText(oComp._countedItems);
                this.byId("unCounted").setText(oComp._uncountedItems);
            }
        },

        _openDocScanner: function () {

            var oInput = this.byId("inpDoc");
            if (!oInput) return;

            oInput.focus();

            BarcodeScanner.scan(
                function (oResult) {
                    if (oResult.text) {
                        oInput.setValue(oResult.text.trim());
                    }
                },
                function () {
                    sap.m.MessageToast.show("Scanner failed");
                }
            );
        },
        
        onGoPress: function () {

            var oDoc  = this.byId("inpDoc").getValue();
            var oYear = this.byId("inpYear").getValue();

            if (!oDoc || !oYear) {
                MessageToast.show("Please enter both Physical Inventory Document and Fiscal Year");
                return;
            }

            BusyIndicator.show();

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");
            var sPath  = "/ZR_PHYSICALINVLIST";

            var oPayload = {
                PhysicalInventoryDocument: oDoc,
                FiscalYear: oYear
            };

            oModel.create(sPath, oPayload, {

                success: function () {

                    var aFilters = [
                        new Filter("PhysicalInventoryDocument", FilterOperator.EQ, oDoc),
                        new Filter("FiscalYear", FilterOperator.EQ, oYear)
                    ];

                    oModel.read(sPath, {
                        filters: aFilters,

                        success: function (oData) {
                            BusyIndicator.hide();

                            if (!oData.results || oData.results.length === 0) {
                                MessageToast.show("No data found");
                                return;
                            }

                            var oHeader = oData.results[0];

                            this.byId("Plant").setText(
                                (oHeader.PlantName || "") + " (" + (oHeader.Plant || "") + ")"
                            );

                            this.byId("Sloc").setText(
                                (oHeader.StorageLocationName || "") + " (" + (oHeader.StorageLocation || "") + ")"
                            );

                            this.byId("txtPlnDate")
                                .setText(this.formatDate(oHeader.PlannedCountDate));

                            this.byId("Counted").setText(oHeader.Counted || "0");
                            this.byId("unCounted").setText(oHeader.Uncounted || "0");

                            this._uncountedItems = parseInt(oHeader.Uncounted || 0, 10);

                            this.byId("detailBox").setVisible(true);
                            // this.byId("idItem").setVisible(true);
                            // this.byId("idCount").setVisible(true);
                        }.bind(this),

                        error: function (oError) {
                            BusyIndicator.hide();
                            this._showBackendError(oError);
                        }.bind(this)
                    });

                }.bind(this),

                error: function (oError) {
                    BusyIndicator.hide();
                    this._showBackendError(oError);
                }.bind(this)
            });
        },

        _showBackendError: function (oError) {
            var sMsg = "Backend error occurred";

            try {
                var oErr = JSON.parse(oError.responseText);
                if (oErr.error && oErr.error.message && oErr.error.message.value) {
                    sMsg = oErr.error.message.value;
                }
            } catch (e) {
                // ignore JSON parse error
            }

            MessageToast.show(sMsg);
        },
        
        formatDate: function (sDateTime) {
            if (!sDateTime) {
                return "";
            }

            var oDate = new Date(sDateTime);

            return sap.ui.core.format.DateFormat
                .getDateTimeInstance({
                    pattern: "dd-MM-yyyy"
                })
                .format(oDate);
        },
        
        nxtPage: function () {

            var oDoc  = this.byId("inpDoc").getValue();
            var oYear = this.byId("inpYear").getValue();
            var oDP = this.byId("idCountDate");
            var oDate = oDP.getDateValue();


            if (!oDate) {
                MessageToast.show("Please select Count Date");
                return;
            }

            var oCountDate = new Date(
                Date.UTC(
                    oDate.getFullYear(),
                    oDate.getMonth(),
                    oDate.getDate()
                )
            );

            console.log("Selected Date (UI):", oDP.getValue());
            console.log("Date Object:", oDate);
            console.log("Date sent to backend:", oCountDate.toISOString());

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");

            var sHeaderPath =
                "/ZR_PHYSICALINVLIST(" +
                "PhysicalInventoryDocument='" + oDoc + "'," +
                "FiscalYear='" + oYear + "'" +
                ")";

            BusyIndicator.show(0);

            oModel.update(sHeaderPath, {
                CountDate: oCountDate
            }, {
                merge: true,

                success: function () {
                    BusyIndicator.hide();

                    this.getOwnerComponent()._countDate = oCountDate;

                    if (String(this._uncountedItems) === "0") {
                        this._goToItemList();   
                        return;
                    }

                    sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteCountStBin", {
                        doc: oDoc,
                        year: oYear
                    });

                }.bind(this),

                error: function (oError) {
                    BusyIndicator.hide();
                    MessageToast.show("Count Date update failed");
                    console.error(oError);
                }
            });
        },

        prePage: function () {
            this._resetView();
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView1");
        },

        _resetView: function () {

            this.byId("inpDoc").setValue("");
            this.byId("inpYear").setValue(new Date().getFullYear());
            this.byId("idCountDate").setDateValue(new Date());

            this.byId("Plant").setText("");
            this.byId("Sloc").setText("");
            this.byId("txtPlnDate").setText("");
            this.byId("Counted").setText("");
            this.byId("unCounted").setText("");

            this.byId("detailBox").setVisible(false);
            // this.byId("idItem").setVisible(false);
            // this.byId("idCount").setVisible(false);

            this._uncountedItems = undefined;
        },

        _goToItemList: function () {

            var oDoc  = this.byId("inpDoc").getValue();
            var oYear = this.byId("inpYear").getValue();

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");
            var oComp  = this.getOwnerComponent();

            BusyIndicator.show(0);

            oModel.read("/ZI_PHYSICALINVITEM", {
                filters: [
                    new Filter("PhysicalInventoryDocument", FilterOperator.EQ, oDoc),
                    new Filter("FiscalYear", FilterOperator.EQ, oYear)
                ],
                success: function (oData) {
                    BusyIndicator.hide();

                    var aItems = oData.results || [];

                    aItems.forEach(function (oItem) {
                        oItem.CountStatus =
                            oItem.ZeroCount === true ||
                            (oItem.CountedQty && parseFloat(oItem.CountedQty) > 0)
                                ? "Yes"
                                : "No";
                    });

                    oComp.allItems  = aItems;
                    oComp.lastDoc   = oDoc;
                    oComp.lastYear  = oYear;
                    oComp._fromView1 = true;

                    oComp.setModel(new sap.ui.model.json.JSONModel(aItems), "itemsModel");

                    sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteCountSBinList", {
                        doc : oDoc,
                        year: oYear
                    });

                }.bind(this),
                error: function () {
                    BusyIndicator.hide();
                    MessageToast.show("Failed to load item list");
                }
            });
        },

        onDocSubmit: function () {
            this._tryAutoLoad();
        },

        onDocChange: function () {
            this._tryAutoLoad();
        },

        onYearChange: function () {
            this._tryAutoLoad();
        },

        _tryAutoLoad: function () {

            var oDoc  = this.byId("inpDoc").getValue();
            var oYear = this.byId("inpYear").getValue();

            if (!oDoc) {
                return;
            }

            if (oYear) {
                this.onGoPress();
            }
        }
    });
});
