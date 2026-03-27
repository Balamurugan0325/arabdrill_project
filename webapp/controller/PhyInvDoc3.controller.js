sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast",
    "sap/ui/core/BusyIndicator"
], function (Controller, BarcodeScanner, MessageToast, BusyIndicator) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.PhyInvDoc3", {

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("RouteView4")
                .attachPatternMatched(this._onObjectMatched, this);

            this.totalCount = 0;
            this._isUpdating = false;

            this._keyHandler = this._handleKeyPress.bind(this);
            document.addEventListener("keydown", this._keyHandler);
        },

        _onObjectMatched: function () {

            var oModel = this.getOwnerComponent().getModel("TempSelectedItem");
            if (!oModel) {
                console.error("TempSelectedItem model missing!");
                return;
            }

            var items = this.getOwnerComponent().allItems || [];
            var idx = this.getOwnerComponent().currentIndex;
            var oItem = items[idx];

            if (!oItem) {
                MessageToast.show("No item data found");
                return;
            }

            this.byId("idItem").setValue(oItem.PhysicalInventoryDocumentItem);
            this.byId("idMat").setValue(oItem.Material);
            this.byId("idBatch").setValue(oItem.Batch || "");
            this.byId("idStore").setValue(oItem.WarehouseStorageBin || "");

            this.totalCount = parseFloat(oItem.QuantityInUnitOfEntry) || 0;
            this.byId("idCountQty").setText(this.totalCount);

            this.byId("idQty").setValue("");
            this.byId("idQty").focus();

            oModel.setProperty("/Material", oItem.Material);
            oModel.setProperty("/Batch", oItem.Batch || "");
            oModel.setProperty("/Bin", oItem.WarehouseStorageBin || "");
            oModel.setProperty("/QuantityInUnitOfEntry", this.totalCount);
            oModel.setProperty("/PhysicalInventoryDocumentItem", oItem.PhysicalInventoryDocumentItem);
            oModel.setProperty("/PhysicalInventoryDocument", oItem.PhysicalInventoryDocument);
            oModel.setProperty("/FiscalYear", oItem.FiscalYear);
            oModel.setProperty("/UnitOfEntry", oItem.UnitOfEntry);
            oModel.setProperty("/DraftUUID", oItem.DraftUUID);
            oModel.setProperty("/IsActiveEntity", oItem.IsActiveEntity);
            oModel.setProperty("/PhysicalInventoryItemIsCounted", oItem.PhysicalInventoryItemIsCounted);
        },

        onEntrySubmit: function () {

            if (this._isUpdating) {
                MessageToast.show("Updating... please wait");
                return;
            }

            var addQty = parseFloat(this.byId("idQty").getValue());
            if (isNaN(addQty) || addQty <= 0) {
                MessageToast.show("Invalid number");
                this.byId("idQty").setValue("");
                return;
            }

            this.totalCount += addQty;
            this.byId("idCountQty").setText(this.totalCount);

            this.byId("idQty").setValue("");
            this.byId("idQty").focus();

            this._updateItemQty(this.totalCount, false);
        },

       
        toSave: function () {

            if (this._isUpdating) {
                MessageToast.show("Updating... please wait");
                return;
            }

            
            var oTemp = this.getOwnerComponent().getModel("TempSelectedItem");
            var fiscalYear = Number(oTemp.getProperty("/FiscalYear"));
            var currentYear = new Date().getFullYear();

            // if (fiscalYear < currentYear) {
            //     MessageToast.show("Fiscal year is closed. Changes cannot be saved.");
            //     return;
            // }

            this._updateItemQty(this.totalCount, true);
        },

        _isSoftErrorSignature: function (text) {
            if (!text) return false;
            text = (text || "").toString();
            var sigs = [
                "CX_SXML_PARSE_ERROR",
                "SXML_PARSE_ERROR",
                "unexpected element",
                "empty <atom",
                "No Content",
                "No entry elements",
                "Invalid character"
            ];
            for (var i = 0; i < sigs.length; i++) {
                if (text.indexOf(sigs[i]) !== -1) return true;
            }
            return false;
        },

        _extractErrorText: function (err) {
            if (!err) return "";
            try {
                if (typeof err === "string") return err;
                if (err.responseText) return err.responseText;
                if (err.message) return err.message;
                if (err.response && err.response.body) return err.response.body;
                if (err.response && err.responseText) return err.responseText;
                if (err.statusText) return err.statusText;
                return JSON.stringify(err);
            } catch (e) {
                return "";
            }
        },

        _updateItemQty: function (qty, isFinal) {

            var oTemp = this.getOwnerComponent().getModel("TempSelectedItem");
            var oOData = this.getOwnerComponent().getModel();

            var year = oTemp.getProperty("/FiscalYear");
            var doc = oTemp.getProperty("/PhysicalInventoryDocument");
            var item = oTemp.getProperty("/PhysicalInventoryDocumentItem");
            var draft = oTemp.getProperty("/DraftUUID");
            var unit = oTemp.getProperty("/UnitOfEntry") || "EA";
            var isActive = oTemp.getProperty("/IsActiveEntity");
            
            var sPath =
                "/C_PhysInvtryDocItemMngCountTP(FiscalYear='" +
                year + "',PhysicalInventoryDocument='" +
                doc + "',PhysicalInventoryDocumentItem='" +
                item + "',DraftUUID=guid'" +
                draft + "',IsActiveEntity=" +
                (isActive ? "true" : "false") + ")";

            var payload = {
                QuantityInUnitOfEntry: qty.toFixed(3),
                UnitOfEntry: unit
            };

            this._isUpdating = true;
            BusyIndicator.show(0);

            var that = this;
            var oTempLocal = oTemp;

            oOData.update(sPath, payload, {
                merge: true,

                success: function (data, response) {
                    that._handleUpdateSuccess(isFinal, qty, oTempLocal);
                },

                error: function (err) {
                    var text = that._extractErrorText(err);
                    if (that._isSoftErrorSignature(text)) {
                        console.warn("Soft signature in update error, verifying backend by re-reading item:", text);
                        that._confirmUpdateByRead(sPath, qty, isFinal, oTempLocal);
                        return;
                    }

                    if (err && (err.statusCode === 202 || err.statusCode === 204 || err.status === 202 || err.status === 204)) {
                        console.warn("Update returned 202/204 in error callback — treating as success and confirming by read");
                        that._confirmUpdateByRead(sPath, qty, isFinal, oTempLocal);
                        return;
                    }

                    console.warn("Update error — verifying backend by read:", text);
                    that._confirmUpdateByRead(sPath, qty, isFinal, oTempLocal);
                }
            });
        },

        _confirmUpdateByRead: function (sPath, expectedQty, isFinal, oTemp) {
            var that = this;
            var oModel = this.getOwnerComponent().getModel();

            try {
                oModel.read(sPath, {
                    success: function (data) {
                        BusyIndicator.hide();

                        var actual = null;
                        if (data && data.QuantityInUnitOfEntry !== undefined) {
                            actual = parseFloat(data.QuantityInUnitOfEntry);
                        } else if (data && data.Quantity !== undefined) {
                            actual = parseFloat(data.Quantity);
                        } else if (data && data.value !== undefined) {
                            actual = parseFloat(data.value);
                        }

                        var a = isNaN(actual) ? null : actual;
                        var b = parseFloat(expectedQty);
                        var equal = false;
                        if (a === null && b === null) equal = false;
                        else if (a === null || isNaN(b)) equal = false;
                        else {
                            equal = Math.abs(a - b) < 0.0005;
                        }

                        if (equal) {
                            that._handleUpdateSuccess(isFinal, expectedQty, oTemp);
                        } else {
                            that._isUpdating = false;
                            MessageToast.show("Update Failed");
                        }
                    },
                    error: function (err) {
                        BusyIndicator.hide();
                        that._isUpdating = false;
                        MessageToast.show("Update Failed (could not verify backend)");
                    }
                });
            } catch (e) {
                BusyIndicator.hide();
                this._isUpdating = false;
                MessageToast.show("Update Failed (verification error)");
                console.error("Exception during read-back verification:", e);
            }
        },

        _handleUpdateSuccess: function (isFinal, qty, oTemp) {

            try {
                oTemp.setProperty("/QuantityInUnitOfEntry", qty);
            } catch (e) {
                console.warn("Could not set temp model property:", e);
            }

            if (isFinal) {
                BusyIndicator.hide();
                this._isUpdating = false;

                var oComp = this.getOwnerComponent();

                MessageToast.show("Saved Successfully", {
                    duration: 2000 
                });

                setTimeout(function () {

                    oComp.currentIndex = (oComp.currentIndex || 0) + 1;

                    sap.ui.core.UIComponent
                        .getRouterFor(this)
                        .navTo("RouteView3", {
                            doc: oComp.lastDoc,
                            year: oComp.lastYear
                        }, true);

                }.bind(this), 2000);
            } else {
                var year = oTemp.getProperty("/FiscalYear");
                var doc = oTemp.getProperty("/PhysicalInventoryDocument");
                var draft = oTemp.getProperty("/DraftUUID");
                var isActive = oTemp.getProperty("/IsActiveEntity");

                this._callPrepare(year, doc, draft, isActive);
            }
        },

        _callPrepare: function (year, doc, draft, isActive) {

            var oModel = this.getOwnerComponent().getModel();

            var oTemp = this.getOwnerComponent().getModel("TempSelectedItem");
            var item = (oTemp && oTemp.getProperty("/PhysicalInventoryDocumentItem")) || "";

            var sPath = "/C_PhysInvtryDocItemMngCountTP(FiscalYear='" +
                year + "',PhysicalInventoryDocument='" +
                doc + "',PhysicalInventoryDocumentItem='" +
                item + "',DraftUUID=guid'" +
                draft + "',IsActiveEntity=" +
                (isActive ? "true" : "false") + ")";

            var that = this;

            oModel.callFunction("/C_PhysInvtryDocManageCountTPPrepare", {
                method: "POST",
                urlParameters: {
                    PhysicalInventoryDocument: doc,
                    FiscalYear: year,
                    DraftUUID: draft,
                    IsActiveEntity: isActive
                },

                success: function (data, response) {
                    BusyIndicator.hide();
                    that._isUpdating = false;
                    MessageToast.show("Draft Updated");
                },

                error: function (err) {
                    var text = that._extractErrorText(err);
                    if (that._isSoftErrorSignature(text) || (err && (err.statusCode === 202 || err.statusCode === 204 || err.status === 202 || err.status === 204))) {
                        console.warn("Soft prepare error or 202/204 in error — verifying by read:", text);
                        that._confirmPrepareByRead(sPath, that.totalCount);
                        return;
                    }

                    console.warn("Prepare error — verifying by read:", text);
                    that._confirmPrepareByRead(sPath, that.totalCount);
                }
            });
        },

        _confirmPrepareByRead: function (sPath, expectedQty) {
            var that = this;
            var oModel = this.getOwnerComponent().getModel();

            try {
                oModel.read(sPath, {
                    success: function (data) {
                        BusyIndicator.hide();
                        that._isUpdating = false;

                        var actual = null;
                        if (data && data.QuantityInUnitOfEntry !== undefined) actual = parseFloat(data.QuantityInUnitOfEntry);
                        else if (data && data.Quantity !== undefined) actual = parseFloat(data.Quantity);

                        var bEqual = false;
                        if (!isNaN(actual) && !isNaN(expectedQty)) {
                            bEqual = Math.abs(actual - expectedQty) < 0.0005;
                        }

                        if (bEqual) {
                            MessageToast.show("Draft Updated");
                        } else {
                            MessageToast.show("Prepare Failed (verification mismatch)");
                            console.error("Prepare verification mismatch", { expected: expectedQty, actual: actual, raw: data });
                        }
                    },
                    error: function (err) {
                        BusyIndicator.hide();
                        that._isUpdating = false;
                        MessageToast.show("Prepare Failed (could not verify)");
                        console.error("Prepare: read verification failed:", err);
                    }
                });
            } catch (e) {
                BusyIndicator.hide();
                this._isUpdating = false;
                MessageToast.show("Prepare Failed (verification error)");
                console.error("Exception during prepare verification read:", e);
            }
        },

        toMenu: function () {
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView1");
        },

        toClr: function () {
            this.byId("idQty").setValue("");
            this.totalCount = 0;
            this.byId("idCountQty").setText("0");

            var oTemp = this.getOwnerComponent().getModel("TempSelectedItem");
            if (oTemp) oTemp.setProperty("/QuantityInUnitOfEntry", 0);
        },

        toNxt:function(){
            this.byId("idNew").setVisible(false);
            this.byId("idClr").setVisible(false);
            this.byId("idSave").setVisible(false);
            this.byId("idNxt").setVisible(false);

            this.byId("idBack").setVisible(true);
            this.byId("idMenu").setVisible(true);
            this.byId("idPhyInvDoc").setVisible(true);
            this.byId("idNxtBtn").setVisible(true);
        },

        toNxtBtn:function(){
            this.byId("idNew").setVisible(true);
            this.byId("idClr").setVisible(true);
            this.byId("idSave").setVisible(true);
            this.byId("idNxt").setVisible(true);

            this.byId("idBack").setVisible(false);
            this.byId("idMenu").setVisible(false);
            this.byId("idPhyInvDoc").setVisible(false);
            this.byId("idNxtBtn").setVisible(false);
        },

        toNewItem: function () {

            var idx = this.getOwnerComponent().currentIndex;
            var items = this.getOwnerComponent().allItems;

            if (!items || idx === undefined) {
                MessageToast.show("No item data found");
                return;
            }

            var next = idx + 1;
            if (next >= items.length) {
                MessageToast.show("No more items");
                return;
            }

            this.getOwnerComponent().currentIndex = next;
            this._onObjectMatched(); 
        },

        toPhyInvDoc: function () {
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView2");
        },

        toScan: function () {
            BarcodeScanner.scan();
        },

        _handleKeyPress: function (e) {
            if (e.key === "F2") { e.preventDefault(); this.toNewItem(); }
            if (e.key === "F3") { e.preventDefault(); this.toClr(); }
            if (e.key === "F11") { e.preventDefault(); this.toSave(); }
        },

        toBack: function () {
            var oHistory = sap.ui.core.routing.History.getInstance();
            var sPrevHash = oHistory.getPreviousHash();
        
            if (sPrevHash !== undefined) {
                window.history.go(-1);  
            } else {
                sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView3", {
                    doc: this.getOwnerComponent().lastDoc,
                    year: this.getOwnerComponent().lastYear
                });
            }
        },

        onExit: function () {
            if (this._keyHandler) {
                document.removeEventListener("keydown", this._keyHandler);
                this._keyHandler = null;
            }
        }
    });
});
