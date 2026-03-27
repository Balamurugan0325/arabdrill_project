sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/BusyIndicator",
    "sap/m/MessageBox"
], function (Controller, Filter, FilterOperator, BarcodeScanner, MessageToast,JSONModel,BusyIndicator,MessageBox) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.PhyInvDoc2", {

        onInit: function () {
            this._items = [];
            this._index = 0;
            this._busy = false;
            this._scanCompleted = false;
            this.totalCount = 0;
            this._isUpdating = false;

            this._scanValue = { mat: "", batch: "", bin: "" };

            this._keyHandler = this._handleKeyPress.bind(this);
            document.addEventListener("keydown", this._keyHandler);

            sap.ui.core.UIComponent.getRouterFor(this).getRoute("RouteView3").attachPatternMatched(this._onMatched, this);

        },

       _onMatched: function (oEvent) {
            this._allItemsSaved = false;
            this._doc  = oEvent.getParameter("arguments").doc;
            this._year = oEvent.getParameter("arguments").year;
            this._bin  = oEvent.getParameter("arguments").bin;

            this.byId("docId").setText(this._doc);
            this.byId("idStBin").setText(this._bin);

            var oComp = this.getOwnerComponent();

            if (oComp._fromListItem === true) {

                this._items = oComp.allItems || [];
                this._index = oComp.currentIndex || 0;

                oComp._fromListItem = false;

                var oItem = this._items[this._index];

                if (!oItem) {
                    sap.m.MessageToast.show("Item not found");
                    return;
                }

                this._currentItem = oItem;

                this.byId("matInput").setValue(oItem.Material || "");

                this.byId("batchInput").setValue(oItem.Batch || "");

                this.byId("matDes").setText(oItem.MaterialName || "");
                this.byId("idMPN").setText(oItem.MaterialPartNumber || "");

                var fQty = parseFloat(oItem.CountedQty || 0);
                this.totalCount = fQty;

                this.byId("idCountQty").setText(String(fQty));
                this.byId("idZeroCount").setSelected(!!oItem.ZeroCount);
                this.byId("idQty").setEnabled(!oItem.ZeroCount);
                this.byId("idQty").setValue("");

                this.byId("batchHBox").setVisible(!!oItem.Batch);
                this.byId("idBatch").setVisible(!!oItem.Batch);

                this.byId("vboxQtySection").setVisible(true);
                this.byId("idClr").setEnabled(fQty > 0);

                this._scanCompleted = true;

                return;
            }
            this._loadBinMaterials();
            this._refreshCurrentPage();

            this.byId("idNew").setEnabled(true);
        },

       _loadBinMaterials: function () {

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");
            var sBin   = (this._bin || "").trim();

            var bIsNoBin = sBin.toUpperCase() === "NO BIN";

            var aFilters = [
                new sap.ui.model.Filter(
                    "PhysicalInventoryDocument",
                    sap.ui.model.FilterOperator.EQ,
                    this._doc
                )
            ];

            if (!bIsNoBin) {
                aFilters.push(
                    new sap.ui.model.Filter(
                        "StorageBin",
                        sap.ui.model.FilterOperator.EQ,
                        sBin
                    )
                );
            }

            sap.ui.core.BusyIndicator.show(0);

            oModel.read("/ZI_PHYSICALINVBINMAT", {
                filters: aFilters,

                success: function (oData) {

                    sap.ui.core.BusyIndicator.hide();

                    this._allItemsSaved = false;

                    this._items = oData.results || [];

                    if (!this._items.length) {
                        sap.m.MessageToast.show("No materials found for this bin");
                        return;
                    }

                    this._index = 0;
                    this._bindBinMaterial();
                    this._refreshBinItemsAfterUpdate();
                
                }.bind(this),

                error: function () {
                    sap.ui.core.BusyIndicator.hide();
                    sap.m.MessageToast.show("Failed to load bin materials");
                }
            });
        },
        _bindBinMaterial: function () {

            var oItem = this._items[this._index];

            this.byId("matInput").setValue("");
            this.byId("batchInput").setValue("");

            this.byId("vboxQtySection").setVisible(false);

            this._expected = {
                mat: oItem.Material,
                batch: oItem.Batch || "",
                bin: this._bin
            };

            this._scanValue = { mat: "", batch: "", bin: "" };
            this._scanCompleted = false;

            this._forceOpenScanner();
        },
        _loadItemDetails: function (sMaterial) {

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");

            var sPath =
                "/ZR_PHYSICALINVLIST(" +
                "PhysicalInventoryDocument='" + this._doc + "'," +
                "FiscalYear='" + this._year + "'" +
                ")/to_Item";

            BusyIndicator.show(0);

            var sScannedBatch = this._scanValue.batch || "";

            oModel.read(sPath, {
                filters: [
                    new Filter("Material", FilterOperator.EQ, sMaterial),
                    new Filter(
                        "Batch",
                        FilterOperator.EQ,
                        sScannedBatch
                    ),
                    new Filter(
                        "StorageBin",
                        FilterOperator.EQ,
                        this._bin === "No Bin" ? "" : this._bin
                    )
                ],

                success: function (oData) {

                    BusyIndicator.hide();

                    if (!oData.results.length) {
                        MessageToast.show("Item not found for scanned Material + Batch");
                        return;
                    }

                    var oItem = oData.results[0];

                    this._currentItem = oItem;
                    this._items[this._index] = oItem;

                    if (oItem.Batch) {

                        this.byId("batchHBox").setVisible(true);
                        this.byId("idBatch").setVisible(true);

                        if (!this._scanCompleted) {
                            return;
                        }

                    } else {

                        this.byId("batchHBox").setVisible(false);
                        this.byId("idBatch").setVisible(false);

                        this._scanCompleted = true;
                    }

                    this.byId("matDes").setText(oItem.MaterialName || "");
                    this.byId("idMPN").setText(oItem.MaterialPartNumber || "");

                    var fQty  = parseFloat(oItem.CountedQty || 0);
                    var bZero = !!oItem.ZeroCount;

                    this.totalCount = fQty;

                    this.byId("idCountQty").setText(String(fQty));
                    this.byId("idZeroCount").setSelected(bZero);
                    this.byId("idQty").setEnabled(!bZero);
                    this.byId("idQty").setValue("");
                    this.byId("idClr").setEnabled(fQty > 0);

                    this.byId("vboxQtySection").setVisible(true);

                    this._focusQtyInput();
                    this._refreshBinItemsAfterUpdate();

                }.bind(this),

                error: function () {
                    BusyIndicator.hide();
                    MessageToast.show("Failed to load item details");
                }
            });
        },

        _loadItems: function () {

            var oModel = this.getView().getModel();

            var sNavPath =
                "/ZR_PHYSICALINVLIST(" +
                "PhysicalInventoryDocument='" + this._doc + "'," +
                "FiscalYear='" + this._year + "'" +
                ")/to_Item";

            BusyIndicator.show(0);

            oModel.read(sNavPath, {
                urlParameters: {
                    "$select": "Item,Material,MaterialName,Batch,StorageBin,CountedQty,UoM,MaterialPartNumber,StockType,StockTypeName,ItemCounted,ZeroCount,PhysicalInventoryDocument,FiscalYear",
                    "$inlinecount": "allpages"
                },
                success: function (oData) {
                    BusyIndicator.hide();

                    this._items = oData.results || [];
                    this.getOwnerComponent().allItems = this._items;

                    if (!this._items.length) {
                        MessageToast.show("No items found");
                        return;
                    }

                    if (!this.getOwnerComponent()._fromListItem) {
                        var iFirstUncountedIndex = this._items.findIndex(function (oItem) {
                            return oItem.ItemCounted !== true && oItem.ZeroCount !== true;
                        });

                        // if (iFirstUncountedIndex === -1) {
                        //     MessageToast.show("All items already counted");
                        //     return;
                        // }

                        this._index = iFirstUncountedIndex;
                    }

                    this._bindItem();
                    this._refreshBinItemsAfterUpdate();
                }.bind(this),
                error: function (e) {
                    BusyIndicator.hide();
                    MessageToast.show("Failed to load items");
                    console.error(e);
                }
            });
        },

        _bindItem: function () {

            ["matInput", "batchInput", "sbinInput"].forEach(function (id) {
                var oInput = this.byId(id);
                if (oInput) {
                    oInput.setValue("");
                }
            }.bind(this));

            this._scanValue = { mat: "", batch: "", bin: "" };

            var oItem = this._items[this._index];

            this.byId("LblCount")
                .setText((this._index + 1) + " of " + this._items.length + " items");

            this.byId("InpItem").setText(oItem.Item);
            this.byId("InpMat").setValue(oItem.Material);
            this.byId("InpBatch").setValue(oItem.Batch || "");
            this.byId("InpBin").setValue(oItem.StorageBin || "");
            this.byId("matDes").setText(oItem.MaterialName || "");
            this.byId("idMPN").setText(oItem.MaterialPartNumber || "");

            this.totalCount = oItem.CountedQty || 0;
            this.byId("idCountQty").setText(String(this.totalCount));

            this._expected = {
                mat: oItem.Material,
                batch: oItem.Batch || "",
                bin: oItem.StorageBin || ""
            };

            this.byId("batchHBox").setVisible(!!this._expected.batch);
            this.byId("idBatch").setVisible(!!this._expected.batch);
            this.byId("binHBox").setVisible(!!this._expected.bin);
            this.byId("idStBin").setVisible(!!this._expected.bin);

            this._scanCompleted = false;
            this.byId("vboxQtySection").setVisible(false);
            this.byId("idZeroCount").setSelected(!!oItem.ZeroCount);
            this.byId("idQty").setEnabled(!oItem.ZeroCount);
            // this.byId("idSave").setEnabled(false);
            this._refreshBinItemsAfterUpdate();

            this._forceOpenScanner();

            if (this._scanCompleted) {
                this._focusQtyInput();  
            }
        },

        goToNextItem: function () {
            var oItem = this._items[this._index];
            this.getOwnerComponent().lastSavedMaterial = oItem.Material;

            this._index++;
            if (this._index < this._items.length) {
                this._bindItem();
            } else {
                MessageToast.show("All item qty are updated");
            }
        },

        _scan: function (id) {
            if (this._busy) return;
            this._busy = true;

            BarcodeScanner.scan(
                function (res) {
                    this._busy = false;
                    if (!res.text) return;
                    var val = res.text.trim();

                    if (id === "matInput") this._scanValue.mat = val, this.onSubmitMat(true);
                    else if (id === "batchInput") this._scanValue.batch = val, this.onSubmitBatch(true);
                    else if (id === "sbinInput") this._scanValue.bin = val, this.onSubmitBin(true);
                }.bind(this),
                function () { this._busy = false; }.bind(this)
            );
        },

        onSubmitMat: function (fromScan) {
            var oInput = this.byId("matInput");
            var sMaterial = "";

            if (fromScan === true) {
                sMaterial = this._scanValue.mat;
            } else {
                sMaterial = oInput.getValue().trim().toUpperCase();
                this._scanValue.mat = sMaterial;
            }

            oInput.setValue(sMaterial);

            if (!sMaterial) return;

            this.byId("matDes").setText("");
            this.byId("idMPN").setText("");
            this.byId("batchInput").setValue("");
            this.byId("vboxQtySection").setVisible(false);

            var oMatchedItem = this._items.find(function (oItem) {
                return oItem.Material === sMaterial;
            });

            if (!oMatchedItem) {
                MessageToast.show("Wrong Material");
                oInput.focus();
                return;
            }

            this._currentItem = oMatchedItem;

            if (oMatchedItem.Batch) {
                this.byId("batchHBox").setVisible(true);
                this.byId("idBatch").setVisible(true);
                this._scanCompleted = false;

                MessageToast.show("Material OK - Scan Batch");

                setTimeout(function () {
                    this.byId("batchInput").focus();
                    this._scan("batchInput");
                }.bind(this), 500);

            } else {
                this.byId("batchHBox").setVisible(false);
                this.byId("idBatch").setVisible(false);

                this._scanCompleted = true;
                this._loadItemDetails(sMaterial);

                MessageToast.show("Material OK");
            }
        },


        onSubmitBatch: function (fromScan) {
            var oInput = this.byId("batchInput");
            var sBatch = "";

            if (fromScan === true) {
                sBatch = this._scanValue.batch;
            } else {
                sBatch = oInput.getValue().trim().toUpperCase();
                this._scanValue.batch = sBatch;
            }

            oInput.setValue(sBatch);

            if (!this._currentItem) {
                MessageToast.show("Scan Material First");
                return;
            }

            this._scanCompleted = true;
            this._loadItemDetails(this._currentItem.Material);

            MessageToast.show("Batch OK");
        },

    //    onSubmitBin: function (fromScan) {
    //         var oInput = this.byId("sbinInput");
    //         var val = "";

    //         if (fromScan === true) {
    //             val = this._scanValue.bin;
    //         }

    //         else {
    //             val = oInput.getValue().trim();
    //             this._scanValue.bin = val;
    //         }

    //         oInput.setValue(val); 

    //         if (val !== this._expected.bin) {
    //             MessageToast.show("Storage Bin mismatch");
    //             oInput.focus();
    //             return;
    //         }

    //         MessageToast.show("Storage Bin matched");

    //         this._scanCompleted = true;
    //         this.byId("vboxQtySection").setVisible(true);
    //         this._focusQtyInput(); 
    //     },

        onClick: function () {

            if (!this._scanCompleted) {
                MessageToast.show("Please complete barcode scan before proceeding");
                return;
            }

            if (!this._items || !this._items.length) {
                MessageToast.show("No items available");
                return;
            }

            var oItem = this._items[this._index];

            if (!oItem || !oItem.Material) {
                MessageToast.show("Item data missing");
                return;
            }

            var oComp = this.getOwnerComponent();

            oComp.currentIndex = this._index;
            oComp.allItems = this._items;
            oComp.lastDoc = this._doc;
            oComp.lastYear = this._year;

            oComp.setModel(new JSONModel(oItem),"TempSelectedItem");

            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView4",{ 
                mat: oItem.Material 
                }
            );
        },

        _focusQtyInput: function () {
            setTimeout(function () {
                var oQty = this.byId("idQty");
                if (oQty && oQty.getEnabled() && oQty.getVisible()) {
                    oQty.focus();
                }
            }.bind(this), 150);
        },

        _forceOpenScanner: function () {
            setTimeout(function () {
                if (this._busy) {
                    this._busy = false;
                }

                this.byId("matInput").focus();
                this._scan("matInput");

            }.bind(this), 600);
        },

        onBack: function () {
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteCountStBin", {
                doc: this._doc,
                year: this._year
            });
        },

        onList: function () {
            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");
            var that = this;

            BusyIndicator.show(0);

            oModel.read("/ZI_PHYSICALINVITEM", {
                filters: [
                    new Filter("PhysicalInventoryDocument", FilterOperator.EQ, this._doc),
                    new Filter("FiscalYear", FilterOperator.EQ, this._year)
                ],
                success: function (oData) {
                    BusyIndicator.hide();

                    var aItems = oData.results || [];

                    aItems.forEach(function (oItem) {
                        var bCounted =
                            oItem.ItemCounted === true ||
                            oItem.ZeroCount   === true ||
                            parseFloat(oItem.CountedQty || 0) > 0;

                        oItem.CountStatus = bCounted ? "Counted" : "Pending";
                        oItem.StatusState = bCounted ? "Success"  : "Error";
                    });

                    var oComp = that.getOwnerComponent();
                    oComp.lastDoc  = that._doc;
                    oComp.lastYear = that._year;
                    oComp.lastBin  = that._bin;

                    oComp.setModel(new JSONModel(aItems), "itemsModel");

                    sap.ui.core.UIComponent
                        .getRouterFor(that)
                        .navTo("RouteView8", {
                            doc : that._doc,
                            year: that._year,
                            bin : that._bin
                        });
                },
                error: function () {
                    BusyIndicator.hide();
                    MessageToast.show("Failed to load item list");
                }
            });
        },

        toNxt:function(){
            this.byId("idNew").setVisible(false);
            this.byId("idClr").setVisible(false);
            this.byId("idSave").setVisible(false);
            this.byId("idNxt").setVisible(false);

            this.byId("idBack").setVisible(true);
            this.byId("idMenu").setVisible(true);
            this.byId("idList").setVisible(true);
            this.byId("idNxtBtn").setVisible(true);
        },

        toNxtBtn:function(){
            this.byId("idNew").setVisible(true);
            this.byId("idClr").setVisible(true);
            this.byId("idSave").setVisible(true);
            this.byId("idNxt").setVisible(true);

            this.byId("idBack").setVisible(false);
            this.byId("idMenu").setVisible(false);
            this.byId("idList").setVisible(false);
            this.byId("idNxtBtn").setVisible(false);
        },

        toMenu: function () {
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView1");
        },

        onEntrySubmit: function () {

            if (!this._scanCompleted) {
                MessageToast.show("Complete scan first");
                return;
            }

            if (this.byId("idZeroCount").getSelected()) {
                MessageToast.show("Uncheck Zero Count to enter quantity");
                return;
            }

            var qty = parseFloat(this.byId("idQty").getValue());

            if (isNaN(qty) || qty <= 0) {
                MessageToast.show("Quantity not entered");
                return;
            }

            var oItem = this._items[this._index];
            var existingQty = 0;

            if (!oItem._clrPressed) {
                existingQty = parseFloat(oItem.CountedQty || 0);
            }

            var newTotalQty = existingQty + qty;

            oItem._clrPressed = false;
            this.totalCount = newTotalQty;
            this.byId("idCountQty").setText(newTotalQty.toString());

            this._updateItemQty(qty, false);
        },

        onSave: function () {

            // var oComp = this.getOwnerComponent();

            var bAnyQtyEntered = this._items.some(function (i) {
                return parseFloat(i.CountedQty || 0) > 0 || i.ZeroCount === true;
            });

            if (!bAnyQtyEntered) {
                MessageToast.show("Quantity has no value");
                return;
            }

            var bAllCounted = this._items.every(function (i) {
                return i.ItemCounted === true || i.ZeroCount === true || parseFloat(i.CountedQty || 0) > 0;
            });

            if (!bAllCounted) {
                MessageToast.show("Document is not fully counted");
                return;
            }

            this._postFinalDocument();
        },

        _postFinalDocument: function () {

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");

            BusyIndicator.show(0);

            oModel.callFunction("/Post", {
                method: "POST",
                urlParameters: {
                    PhysicalInventoryDocument: this._doc,
                    FiscalYear: this._year
                },
                success: function (oData, oResponse) {

                    BusyIndicator.hide();
                    this.getOwnerComponent()._isPosted = true;

                    this._disableAfterPost();

                    var sMsg = "Document posted successfully";
                    var bErrorFromBackend = false;

                    try {
                        if (oResponse && oResponse.headers && oResponse.headers["sap-message"]) {

                            var oMsg = JSON.parse(oResponse.headers["sap-message"]);

                            if (oMsg.message) {
                                sMsg = oMsg.message;
                            }

                            if (oMsg.severity === "error" || oMsg.type === "E") {
                                bErrorFromBackend = true;
                            }
                        }
                    } catch (e) {
                        console.error("sap-message parse error", e);
                    }

                    if (bErrorFromBackend) {

                        MessageBox.error(sMsg);
                        return;

                    }

                    MessageBox.success(sMsg, {
                        actions: [MessageBox.Action.OK],
                        onClose: function (oAction) {
                            if (oAction === MessageBox.Action.OK) {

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
                    this._disableAfterPost();

                    var sErr = "Post failed";

                    try {
                        if (oError.responseText) {
                            var oErr = JSON.parse(oError.responseText);
                            if (oErr.error && oErr.error.message && oErr.error.message.value) {
                                sErr = oErr.error.message.value;
                            }
                        }
                    } catch (e) {
                        console.error("Post error parse failed", e);
                    }

                    MessageBox.error(sErr);
                }.bind(this)
            });
        },

        _updateItemQty: function (qty, moveNext) {

            if (qty === null || qty === undefined || qty === "" || isNaN(qty)) {
                MessageToast.show("Quantity not entered");
                return;
            }

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");

            var oItem = this._items[this._index];

            if (!oItem) {
                MessageToast.show("Item not found");
                return;
            }

            var sPath =
                "/ZI_PHYSICALINVITEM(" +
                "PhysicalInventoryDocument='" + oItem.PhysicalInventoryDocument + "'," +
                "FiscalYear='" + oItem.FiscalYear + "'," +
                "Item='" + oItem.Item + "'" +
                ")";

            var existingQty = parseFloat(oItem.CountedQty || 0);
            var newTotalQty = existingQty + parseFloat(qty);

            var oPayload = {
                CountedQty: newTotalQty.toFixed(3),
                UoM: oItem.UoM || "EA"
            };

            BusyIndicator.show(0);
            this._isUpdating = true;

            oModel.update(sPath, oPayload, {
                merge: true,

                success: function () {

                    BusyIndicator.hide();
                    this._isUpdating = false;

                    oItem.CountedQty  = newTotalQty;
                    oItem.ItemCounted = true;
                    oItem.ZeroCount   = false;
                    oItem._clrPressed = false;

                    this.totalCount = newTotalQty;

                    this.byId("idCountQty").setText(newTotalQty.toString());
                    this.byId("idQty").setValue("");
                    this.byId("idClr").setEnabled(newTotalQty > 0);

                    this._refreshHeaderAfterSave();
                    this._refreshBinItemsAfterUpdate();

                    MessageToast.show("Quantity Updated");

                    if (moveNext === true) {
                        this._moveToNextItem();
                    }

                }.bind(this),

                error: function (e) {

                    BusyIndicator.hide();
                    this._isUpdating = false;

                    console.error("Update Error:", e);
                    MessageToast.show("Quantity update failed");

                }.bind(this)
            });
        },

        toClr: function () {

            var oItem = this._currentItem;
            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");

            var sPath =
                "/ZI_PHYSICALINVITEM(" +
                "PhysicalInventoryDocument='" + oItem.PhysicalInventoryDocument + "'," +
                "FiscalYear='" + oItem.FiscalYear + "'," +
                "Item='" + oItem.Item + "'" +
                ")";

            BusyIndicator.show(0);

            oModel.update(sPath, {
                CountedQty : "0.000",
                ItemCounted: false,
                ZeroCount  : false,
                UoM        : oItem.UoM || "EA"
            }, {
                merge: true,
                success: function () {
                    BusyIndicator.hide();

                    oItem.CountedQty  = 0;
                    oItem.ItemCounted = false;
                    oItem.ZeroCount   = false;
                    oItem._clrPressed = true;

                    this.totalCount = 0;
                    this.byId("idCountQty").setText("0");
                    this.byId("idQty").setValue("");
                    this.byId("idQty").setEnabled(true);
                    this.byId("idZeroCount").setSelected(false);
                    this.byId("idClr").setEnabled(false);

                    this._refreshHeaderAfterSave();
                    this._refreshBinItemsAfterUpdate();

                    MessageToast.show("Quantity cleared");
                    this.byId("idQty").focus();

                }.bind(this),
                error: function () {
                    BusyIndicator.hide();
                    MessageToast.show("Clear failed");
                }
            });
        },

        _handleKeyPress: function (e) {
            if (e.key === "F2") { e.preventDefault(); this.toNewItem(); }
            if (e.key === "F3") { e.preventDefault(); this.toClr(); }
            if (e.key === "F11") { e.preventDefault(); this.toSave(); }
            if (e.key === "F7") { e.preventDefault(); this.onBack(); }
            if (e.key === "F4") { e.preventDefault(); this.onList(); }
        },

        toNewItem: function () {

            if (!this._scanCompleted) {
                MessageToast.show("Complete scan first");
                return;
            }

            var oItem = this._items[this._index];

            var sEnteredQty = this.byId("idQty").getValue();
            var iEnteredQty = parseFloat(sEnteredQty);
            var iExistingQty = parseFloat(oItem.CountedQty || 0);

            if (
                oItem.ZeroCount !== true &&
                (isNaN(iEnteredQty) || iEnteredQty <= 0) &&
                (isNaN(iExistingQty) || iExistingQty <= 0)
            ) {
                MessageToast.show("Quantity not entered");
                return;
            }

            if (!isNaN(iEnteredQty) && iEnteredQty > 0) {
                this._updateItemQty(iEnteredQty, false);
            }

            setTimeout(function () {

                var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");

                var aFilters = [
                    new sap.ui.model.Filter(
                        "PhysicalInventoryDocument",
                        sap.ui.model.FilterOperator.EQ,
                        this._doc
                    )
                ];

                if (this._bin && this._bin.toUpperCase() !== "NO BIN") {
                    aFilters.push(
                        new sap.ui.model.Filter(
                            "StorageBin",
                            sap.ui.model.FilterOperator.EQ,
                            this._bin
                        )
                    );
                }

                oModel.read("/ZI_PHYSICALINVITEM", {
                    filters: aFilters,

                    success: function (oData) {

                        var aBinItems = oData.results || [];

                        var bAllCounted = aBinItems.length > 0 && aBinItems.every(function (i) {
                            return i.ItemCounted === true ||
                                i.ZeroCount === true ||
                                parseFloat(i.CountedQty || 0) > 0;
                        });

                        if (bAllCounted) {

                            MessageBox.success("All Items are counted in this bin", {
                                actions: [MessageBox.Action.OK],
                                onClose: function (oAction) {

                                    if (oAction === MessageBox.Action.OK) {
                                        sap.ui.core.UIComponent
                                            .getRouterFor(this)
                                            .navTo("RouteCountStBin", {
                                                doc: this._doc,
                                                year: this._year
                                            });
                                    }

                                }.bind(this)
                            });

                        } else {

                            var iNextIndex = this._items.findIndex(function (i, idx) {
                                return idx > this._index &&
                                    !(i.ItemCounted === true ||
                                    i.ZeroCount === true ||
                                    parseFloat(i.CountedQty || 0) > 0);
                            }.bind(this));

                            if (iNextIndex !== -1) {
                                this._index = iNextIndex;
                                this._refreshCurrentPage();
                            }

                        }

                    }.bind(this)
                });

            }.bind(this), 600);
        },
        _refreshCurrentPage: function () {
            this.byId("matInput").setValue("");
            this.byId("batchInput").setValue("");
            this.byId("idQty").setValue("");

            this.byId("matDes").setText("");
            this.byId("idMPN").setText("");
            this.byId("idCountQty").setText("0");

            this.byId("vboxQtySection").setVisible(false);
            this.byId("batchHBox").setVisible(false);
            this.byId("idBatch").setVisible(false);
            this.byId("idClr").setEnabled(false);

            this._scanCompleted = false;
            this.totalCount = 0;
            this._currentItem = null;

            this._forceOpenScanner();
        },

        _disableAfterPost: function () {
            this.byId("idNew").setEnabled(false);
            this.byId("idClr").setEnabled(false);
            this.byId("idSave").setEnabled(false);
            this.byId("idQty").setEnabled(false);
        },

        _moveToNextItem: function () {

            this.byId("idQty").setValue("");
            this.byId("idCountQty").setText("0");
            this.totalCount = 0;

            this._index++;

            if (this._index < this._items.length) {
                this._bindItem();
                this._forceOpenScanner();
            } else {
                MessageToast.show("All item qty are updated");

                // sap.ui.core.UIComponent
                //     .getRouterFor(this)
                //     .navTo("RouteView2");
            }
        },
        _refreshHeaderAfterSave: function () {

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");
            var oComp  = this.getOwnerComponent();

            var sPath =
                "/ZR_PHYSICALINVLIST(" +
                "PhysicalInventoryDocument='" + this._doc + "'," +
                "FiscalYear='" + this._year + "'" +
                ")";

            oModel.read(sPath, {
                success: function (oData) {

                    var iCounted   = parseInt(oData.Counted || "0", 10);
                    var iUncounted = parseInt(oData.Uncounted || "0", 10);

                    oComp._countedItems   = iCounted;
                    oComp._uncountedItems = iUncounted;

                    oComp.getEventBus().publish(
                        "PhysicalInventory",
                        "CountUpdated",
                        {
                            counted: iCounted,
                            uncounted: iUncounted
                        }
                    );
                },
                error: function () {
                    MessageToast.show("Failed to refresh inventory counts");
                }
            });
        },

        _refreshBinItemsAfterUpdate: function () {

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");

            var aFilters = [
                new sap.ui.model.Filter(
                    "PhysicalInventoryDocument",
                    sap.ui.model.FilterOperator.EQ,
                    this._doc
                )
            ];

            if (this._bin && this._bin.toUpperCase() !== "NO BIN") {
                aFilters.push(
                    new sap.ui.model.Filter(
                        "StorageBin",
                        sap.ui.model.FilterOperator.EQ,
                        this._bin
                    )
                );
            }

            oModel.read("/ZI_PHYSICALINVITEM", {
                filters: aFilters,
                success: function (oData) {

                    this._items = oData.results || [];

                    this._checkAndEnableSave();

                }.bind(this)
            });
        },
        _checkAndEnableSave: function () {

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");

            var aFilters = [
                new sap.ui.model.Filter(
                    "PhysicalInventoryDocument",
                    sap.ui.model.FilterOperator.EQ,
                    this._doc
                ),
                new sap.ui.model.Filter(
                    "FiscalYear",
                    sap.ui.model.FilterOperator.EQ,
                    this._year
                )
            ];

            oModel.read("/ZI_PHYSICALINVITEM", {
                filters: aFilters,
                success: function (oData) {

                    var aAllItems = oData.results || [];

                    if (!aAllItems.length) {
                        this.byId("idSave").setEnabled(false);
                        return;
                    }

                    var bAllCounted = aAllItems.every(function (i) {
                        return i.ItemCounted === true ||
                            i.ZeroCount === true ||
                            parseFloat(i.CountedQty || 0) > 0;
                    });

                    this.byId("idSave").setEnabled(bAllCounted);

                }.bind(this),

                error: function () {
                    this.byId("idSave").setEnabled(false);
                }.bind(this)
            });
        },

        onZeroCountSelect: function (oEvent) {

            var bSelected = oEvent.getSource().getSelected();
            var oItem = this._currentItem;

            var oModel = this.getView().getModel("ZUI_PHYSICALINVENTORY");

            var sPath =
                "/ZI_PHYSICALINVITEM(" +
                "PhysicalInventoryDocument='" + oItem.PhysicalInventoryDocument + "'," +
                "FiscalYear='" + oItem.FiscalYear + "'," +
                "Item='" + oItem.Item + "'" +
                ")";

            var oPayload = {
                ZeroCount   : bSelected,
                CountedQty : "0.000",
                ItemCounted: true,       
                UoM        : oItem.UoM || "EA"
            };

            BusyIndicator.show(0);

            oModel.update(sPath, oPayload, {
                merge: true,
                success: function () {
                    BusyIndicator.hide();

                    oItem.ZeroCount   = bSelected;
                    oItem.CountedQty  = 0;
                    oItem.ItemCounted = true;
                    oItem.CountStatus = bSelected ? "Yes" : "No";   

                    this.totalCount = 0;
                    this.byId("idCountQty").setText("0");
                    this.byId("idQty").setValue("");
                    this.byId("idQty").setEnabled(!bSelected);
                    this.byId("idClr").setEnabled(false);

                    if (bSelected) {
                        MessageToast.show("Zero Count saved");
                    } else {
                        MessageToast.show("Zero Count Removed, Enter the Quantity");
                    }

                    this._refreshHeaderAfterSave();

                    this._refreshBinItemsAfterUpdate();

                    // this._refreshCurrentPage();

                }.bind(this),
                error: function () {
                    BusyIndicator.hide();
                    MessageToast.show("Zero Count update failed");
                }
            });
        },

        onMatLiveChange: function (oEvent) {
            var val = oEvent.getParameter("value").trim().toUpperCase();
            this._scanValue.mat = val;

            if (!val) return;

            this.onSubmitMat(true);
        },

        onBatchLiveChange: function (oEvent) {
            var val = oEvent.getParameter("value").trim().toUpperCase();
            this._scanValue.batch = val;

            if (!val) return;

            this.onSubmitBatch(true);
        },

        // onBinLiveChange: function (oEvent) {
        //     var val = oEvent.getParameter("value").trim();
        //     this._scanValue.bin = val;

        //     if (!val) return;

        //     if (val === this._expected.bin) {
        //         this.byId("sbinInput").setValue(val);
        //         this.onSubmitBin(true);
        //     }
        // }
    });
});
