sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/BusyIndicator"
], function (Controller, Filter, FilterOperator, MessageToast, JSONModel, BusyIndicator) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.PhyInvDocSBinList", {

        onInit: function () {
            sap.ui.core.UIComponent.getRouterFor(this)
                .getRoute("RouteCountSBinList")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            var oArgs  = oEvent.getParameter("arguments");
            this._doc  = oArgs.doc;
            this._year = oArgs.year;

            // Safety check — if still null, read from component
            if (!this._doc) {
                this._doc  = this.getOwnerComponent().lastDoc;
                this._year = this.getOwnerComponent().lastYear;
            }

            this.byId("docNo").setText("PI Doc no: " + this._doc);

            this._loadStorageBins();
        },

        _loadStorageBins: function () {
            if (!this._doc) {
                MessageToast.show("Document not available");
                return;
            }

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");
            var that   = this;

            BusyIndicator.show(0);

            // ── Read bins using ONLY the key field filter (doc) ──
            // ZI_PHYSICALINVBIN only supports PhysicalInventoryDocument filter
            oModel.read("/ZI_PHYSICALINVBIN", {
                filters: [
                    new Filter(
                        "PhysicalInventoryDocument",
                        FilterOperator.EQ,
                        that._doc
                    )
                ],
                success: function (oBinData) {

                    var aRawBins = (oBinData.results || []);

                    if (!aRawBins.length) {
                        BusyIndicator.hide();
                        that._setBinModel([]);
                        return;
                    }

                    // ── Now read items to derive count status per bin ──
                    // Use only PhysicalInventoryDocument filter (supported)
                    oModel.read("/ZI_PHYSICALINVITEM", {
                        filters: [
                            new Filter(
                                "PhysicalInventoryDocument",
                                FilterOperator.EQ,
                                that._doc
                            )
                        ],
                        success: function (oItemData) {
                            BusyIndicator.hide();

                            var aItems = oItemData.results || [];

                            // Group item counts by StorageBin
                            var mBins = {};
                            aItems.forEach(function (oItem) {
                                var sBinRaw = (oItem.StorageBin || "").trim();
                                var sBin    = sBinRaw ? sBinRaw : "No Bin";
                                if (!sBin) return;

                                if (!mBins[sBin]) {
                                    mBins[sBin] = { total: 0, counted: 0 };
                                }
                                mBins[sBin].total++;

                                if (
                                    oItem.ItemCounted === true ||
                                    oItem.ZeroCount   === true ||
                                    parseFloat(oItem.CountedQty || 0) > 0
                                ) {
                                    mBins[sBin].counted++;
                                }
                            });

                            // Build display model from the bin list
                            var aBins = aRawBins.map(function (o) {
                                var sBinRaw = (o.StorageBin || "").trim();
                                var sBin    = sBinRaw ? sBinRaw : "No Bin";
                                var oStats = mBins[sBin];
                                var sStatus, sState;

                                if (!oStats || oStats.total === 0) {
                                    sStatus = "No Items";
                                    sState  = "None";
                                } else if (oStats.counted === 0) {
                                    sStatus = "Not Started (" + oStats.total + ")";
                                    sState  = "Error";
                                } else if (oStats.counted < oStats.total) {
                                    sStatus = "In Progress (" + oStats.counted + "/" + oStats.total + ")";
                                    sState  = "Warning";
                                } else {
                                    sStatus = "Completed (" + oStats.total + ")";
                                    sState  = "Success";
                                }

                                return {
                                    StorageBin : sBin,
                                    CountStatus: sStatus,
                                    StatusState: sState
                                };
                            });

                            // Sort alphabetically
                            aBins.sort(function (a, b) {
                                return a.StorageBin.localeCompare(b.StorageBin);
                            });

                            that._setBinModel(aBins);
                            that._checkAndEnableSave(aItems);
                        },
                        error: function () {
                            BusyIndicator.hide();
                            // Items failed — show bins with no status
                            var aBins = aRawBins.map(function (o) {
                                return {
                                    StorageBin : o.StorageBin.trim(),
                                    CountStatus: "Pending",
                                    StatusState: "None"
                                };
                            });
                            that._setBinModel(aBins);
                        }
                    });
                },
                error: function () {
                    BusyIndicator.hide();
                    MessageToast.show("Failed to load storage bins");
                    that._setBinModel([]);
                }
            });
        },

        _setBinModel: function (aBins) {
            this.getView().setModel(new JSONModel(aBins), "itemsModel");
            this.byId("idCount").setText(aBins.length + " items shown");
        },
        onItemPress: function (oEvent) {
            var oCtx = oEvent.getSource().getBindingContext("itemsModel");
            var sBin = oCtx.getProperty("StorageBin");

            this.getOwnerComponent().lastBin  = sBin;
            this.getOwnerComponent().lastDoc  = this._doc;
            this.getOwnerComponent().lastYear = this._year;

            // Navigate directly to PhyInvDoc2 (material scanning page)
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView3", {
                doc : this._doc,
                year: this._year,
                bin : sBin
            });
        },
        onBack: function () {
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteCountStBin", {
                doc: this._doc,
                year: this._year
            });
        },
        onMenu: function () {
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView1");
        },
        onSave: function () {
            var oComp  = this.getOwnerComponent();
            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");

            if (!this._doc || !this._year) {
                MessageToast.show("Document details missing");
                return;
            }

            BusyIndicator.show(0);

            oModel.callFunction("/Post", {
                method: "POST",
                urlParameters: {
                    PhysicalInventoryDocument: this._doc,
                    FiscalYear: this._year
                },
                success: function (oData, oResponse) {

                    BusyIndicator.hide();

                    var sMsg = "Document posted successfully";
                    var bBackendError = false;

                    try {
                        if (oResponse && oResponse.headers && oResponse.headers["sap-message"]) {

                            var oMsg = JSON.parse(oResponse.headers["sap-message"]);

                            if (oMsg.message) {
                                sMsg = oMsg.message;
                            }

                            // 🔥 Backend error check
                            if (oMsg.severity === "error" || 
                                oMsg.type === "E" || 
                                oMsg.type === "Error") {

                                bBackendError = true;
                            }
                        }
                    } catch (e) {
                        console.error("sap-message parse error", e);
                    }

                    // 🔥 If backend returned error → show error instead of success
                    if (bBackendError) {
                        sap.m.MessageBox.error(sMsg);
                        return;
                    }

                    // ✅ Otherwise show success
                    sap.m.MessageBox.success(sMsg, {
                        actions: [sap.m.MessageBox.Action.OK],
                        onClose: function (oAction) {
                            if (oAction === sap.m.MessageBox.Action.OK) {

                                var oComp = this.getOwnerComponent();
                                oComp._refreshAfterPost = true;

                                sap.ui.core.UIComponent
                                    .getRouterFor(this)
                                    .navTo("RouteView2");
                            }
                        }.bind(this)
                    });

                }.bind(this),

                error: function (oError) {
                    BusyIndicator.hide();

                    var sErr = "Post failed";
                    try {
                        var oErr = JSON.parse(oError.responseText);
                        if (oErr.error && oErr.error.message && oErr.error.message.value) {
                            sErr = oErr.error.message.value;
                        }
                    } catch (e) {}

                    MessageBox.error(sErr);
                }
            });
        },

        _checkAndEnableSave: function (aItems) {
            var aData = aItems || (this.getView().getModel("itemsModel")
                ? this.getView().getModel("itemsModel").getData()
                : []);

            var bAllCounted = aData.length > 0 && aData.every(function (i) {
                return i.ItemCounted === true ||
                    i.ZeroCount   === true ||
                    parseFloat(i.CountedQty || 0) > 0;
            });

            this.byId("btnSave").setEnabled(bAllCounted);
        }
    });
});