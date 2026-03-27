sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast",
    "sap/m/MessageStrip",
], function (Controller, JSONModel, BarcodeScanner, MessageToast, MessageStrip) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.GRCommon1", {

        onInit: function () {
            this._oUI = this.getOwnerComponent().getModel("ui");
            this._bItemsLoaded = false;
            this._oUI.setProperty("/scanStatus", "INIT");
            this._oUI.setProperty("/postEnabled", false);

            this._oBatchVHModel = new JSONModel([]);
            this.getView().setModel(this._oBatchVHModel, "batchVH");

            this._oStockTypeModel = new JSONModel([
                { key: "Unrestricted", text: "Unrestricted" },
                { key: "Quality Inspection", text: "Quality Inspection" },
                { key: "Blocked", text: "Blocked" }
            ]);
            this.getView().setModel(this._oStockTypeModel, "stockType");
            this.getOwnerComponent()
                .getRouter()
                .getRoute("GRCommon1")
                .attachPatternMatched(this._onMatched, this);

            if (!this._oUI.getProperty("/scannedItems")) {
                this._oUI.setProperty("/scannedItems", {});
            }
            if (!this._oUI.getProperty("/itemStates")) {
                this._oUI.setProperty("/itemStates", {});
            }
        },

        _onMatched: function (oEvent) {
            var sNewDoc = oEvent.getParameter("arguments").doc;
            var sIndex = oEvent.getParameter("arguments").index;

            var iNewIndex = sIndex ? parseInt(sIndex, 10) : 0;
            
            var bComingFromList = (this._doc === sNewDoc && this._bItemsLoaded);
            var bComingFromDocList = (this._doc !== sNewDoc || !this._bItemsLoaded);

            this._doc = sNewDoc;

            if (bComingFromDocList && !bComingFromList) {
                this._bItemsLoaded = false;
                this._aItems = null;
                this._sItemPath = null;
                this._startIndex = 0;

                // CLEAR UI STATE
                this._oUI.setProperty("/scannedItems", {});
                this._oUI.setProperty("/itemStates", {});
                this._oUI.setProperty("/scanStatus", "SUCCESS"); 
                this._oUI.setProperty("/postEnabled", false);
                this._oUI.setProperty("/index", 0);

                this.getOwnerComponent().setModel(null, "allDistributions");
                // NOTE: Do NOT null out GR_HEADER here — it was set by onList/onScan
                // in PostGRForPurDoc and contains the correct DD-MM-YYYY dates.
                // _loadHeader will preserve those dates and only update other fields.
                this.getOwnerComponent().setModel(null, "distribution");

                var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
                oModel.resetChanges();
                oModel.refresh(true);
            }

            if (bComingFromList) {
                if (iNewIndex < 0 || iNewIndex >= this._aItems.length) {
                    console.error("Invalid index:", iNewIndex);
                    MessageToast.show("Invalid item index");
                    this._bindItem(0);
                    return;
                }
                this._bindItem(iNewIndex);
                return;
            }

            if (this._bItemsLoaded && this._aItems && this._aItems.length > 0) {
                if (iNewIndex < 0 || iNewIndex >= this._aItems.length) {
                    console.error("Invalid index:", iNewIndex, "Max:", this._aItems.length - 1);
                    MessageToast.show("Invalid item");
                    this._bItemsLoaded = false;
                    this._startIndex = 0;
                    this._loadHeader();
                    this._loadItems();
                    return;
                }

                this._startIndex = iNewIndex;

                var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");
                var oCurrentDistData = null;

                if (oAllDistributions && oAllDistributions.getData() && this._aItems[iNewIndex]) {
                    var mAllDist = oAllDistributions.getData();
                    var sItemKey = this._aItems[iNewIndex].DeliveryDocumentItem;
                    if (mAllDist[sItemKey]) {
                        oCurrentDistData = mAllDist[sItemKey];
                    }
                }

                if (oCurrentDistData && oCurrentDistData.distributedQty) {
                    this._bindItem(iNewIndex);
                    setTimeout(function () {
                        this._oUI.setProperty("/scanStatus", "SUCCESS");
                        this._oUI.setProperty("/postEnabled", true);

                        var oInput = this.byId("inpDeliveredQty");
                        if (oInput) {
                            oInput.setValue(oCurrentDistData.distributedQty);
                        }

                        var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
                        if (this._sItemPath) {
                            oModel.setProperty(this._sItemPath + "/QuantityInEntryUnit", oCurrentDistData.distributedQty);
                        }

                        this._updateDistributionButton();
                        this._updateDistributionStrip();
                    }.bind(this), 200);
                } else {
                    this._bindItem(iNewIndex);
                }

                return;
            }

            this._startIndex = iNewIndex;

            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            oModel.refresh(true);

            var oHeaderModel = this.getOwnerComponent().getModel("GR_HEADER");
            if (!oHeaderModel) {
                this.getOwnerComponent().setModel(
                    new JSONModel({
                        InboundDelivery: this._doc,
                        DocumentDate: new Date(),
                        PostingDate: new Date()
                    }),
                    "GR_HEADER"
                );
            }

            this._loadHeader();
            this._loadItems();
        },

        _loadHeader: function () {
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

            oModel.read(
                "/GR4PO_DL_Headers(InboundDelivery='" + this._doc + "',SourceOfGR='PURORD')",
                {
                    success: function (oData) {
                        this._oUI.setProperty("/supplierName", oData.VendorName);

                        var oHeaderModel = this.getOwnerComponent().getModel("GR_HEADER");
                        if (oHeaderModel) {
                            // ── KEY FIX ──────────────────────────────────────────────────
                            // Preserve DocumentDate and PostingDate that were already stored
                            // as "DD-MM-YYYY" strings by onList/onScan in PostGRForPurDoc.
                            // The OData response returns these as /Date(...)/ objects which
                            // _formatDateForSAP cannot parse, causing null dates at post time.
                            // Only update the non-date fields from the OData response.
                            var oExisting = oHeaderModel.getData();
                            oHeaderModel.setData({
                                InboundDelivery:            oData.InboundDelivery,
                                // Keep existing DD-MM-YYYY strings; fall back to OData only
                                // if they were never set (direct scan flow without onList).
                                DocumentDate:               oExisting.DocumentDate || oData.DocumentDate,
                                PostingDate:                oExisting.PostingDate  || oData.PostingDate,
                                PurchasingDocumentTypeName: oData.PurchasingDocumentTypeName,
                                VendorName:                 oData.VendorName,
                                BillOfLading:               oData.BillOfLading,
                                MaterialDocumentHeaderText: oData.MaterialDocumentHeaderText,
                                DeliveryDocumentBySupplier: oData.DeliveryDocumentBySupplier
                            });

                            console.log("[GRCommon1] _loadHeader - GR_HEADER after update:",
                                JSON.stringify(oHeaderModel.getData()));
                        }
                    }.bind(this)
                }
            );
        },

        _loadItems: function () {
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

            oModel.resetChanges();
            oModel.refresh(true);

            oModel.read("/GR4PO_DL_Headers", {
                urlParameters: {
                    "$expand": "Header2Items,Header2Items/Item2StockTypes"
                },
                filters: [
                    new sap.ui.model.Filter("SourceOfGR", sap.ui.model.FilterOperator.EQ, "PURORD"),
                    new sap.ui.model.Filter("InboundDelivery", sap.ui.model.FilterOperator.EQ, this._doc)
                ],
                success: function (oData, oResponse) {
                    var sSapMessage = this._extractSapMessage(oResponse);

                    if (sSapMessage) {
                        var oMsg = JSON.parse(sSapMessage);
                        if (oMsg.severity === "error" && (!oData.results || oData.results.length === 0)) {
                            sap.m.MessageBox.error(oMsg.message, {
                                title: "No Selectable Items",
                                details: this._formatMessageDetails(oMsg.details),
                                actions: [sap.m.MessageBox.Action.OK],
                                onClose: function () {
                                    this._performBack();
                                }.bind(this)
                            });
                            return;
                        }
                    }

                    if (oData.results && oData.results.length > 0) {
                        var oHeader = oData.results[0];
                        this._aItems = oHeader.Header2Items.results || [];
                    } else {
                        this._aItems = [];
                    }

                    this._bItemsLoaded = true;

                    this._aItems.forEach(function (item) {
                        var aStockTypes = item.Item2StockTypes?.results || [];
                        if (aStockTypes.length > 0) {
                            aStockTypes.forEach(function (st) {
                                console.log("    - StockType:", st.StockType,
                                    "Name:", st.StockTypeName,
                                    "BatchControl:", st.ControlOfBatchTableField);
                            });
                        }
                    });

                    if (this._aItems.length > 0) {
                        this._bindItem(this._startIndex);
                    } else {
                        sap.m.MessageBox.information("No items available for this document", {
                            title: "No Items",
                            onClose: function () {
                                this._performBack();
                            }.bind(this)
                        });
                    }
                }.bind(this),
                error: function (oError) {
                    var sErrorMsg = this._parseSapMessage(oError);
                    sap.m.MessageBox.error(sErrorMsg, {
                        title: "Failed to Load Items"
                    });
                }.bind(this)
            });
        },

        _formatMessageDetails: function (aDetails) {
            if (!aDetails || !aDetails.length) return "";
            return aDetails.map(function (oDetail) {
                return oDetail.message;
            }).join("\n");
        },

        _extractSapMessage: function (oResponse) {
            if (oResponse && oResponse.headers) {
                for (var sKey in oResponse.headers) {
                    if (sKey.toLowerCase() === "sap-message") {
                        return oResponse.headers[sKey];
                    }
                }
            }
            return null;
        },

        _bindItem: function (i) {
            if (!this._aItems || !Array.isArray(this._aItems)) {
                MessageToast.show("Items not loaded. Please try again.");
                return;
            }

            if (i < 0 || i >= this._aItems.length) return;

            var oItem = this._aItems[i];
            if (!oItem) {
                MessageToast.show("Item not found");
                return;
            }

            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

            var oMaterialScanInput = this.byId("inpMaterialScan");
            if (oMaterialScanInput) {
                oMaterialScanInput.setValue("");
                oMaterialScanInput.setValueState("None");
            }

            var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");
            var oCurrentDistData = null;

            if (oAllDistributions && oAllDistributions.getData()) {
                var mAllDist = oAllDistributions.getData();
                var sItemKey = oItem.DeliveryDocumentItem;
                if (mAllDist[sItemKey]) {
                    oCurrentDistData = mAllDist[sItemKey];
                }
            }

            oItem.SourceOfGR = "PURORD";

            var sBatchControl = this._getBatchControl(oItem);
            console.log(" Item:", oItem.DeliveryDocumentItem,
                "Material:", oItem.Material,
                "BatchControl:", sBatchControl);

            this._oUI.setProperty("/currentBatchControl", sBatchControl);
            this._oUI.setProperty("/isBatchManaged", sBatchControl !== "00000");

            oItem.IsBatchManaged = (sBatchControl !== "00000");

            this._sItemPath = oModel.createKey("/GR4PO_DL_Items", {
                InboundDelivery: oItem.InboundDelivery,
                DeliveryDocumentItem: oItem.DeliveryDocumentItem,
                SourceOfGR: "PURORD",
                AccountAssignmentNumber: oItem.AccountAssignmentNumber || "00",
                ReferenceLineID: oItem.ReferenceLineID || "000000"
            });

            oModel.setProperty(this._sItemPath + "/ControlOfBatchTableField", sBatchControl);

            var oItemState = this._getItemState(oItem.DeliveryDocumentItem);

            oModel.setProperty(this._sItemPath + "/OpenQuantity", oItem.OpenQuantity);
            oModel.setProperty(this._sItemPath + "/Material", oItem.Material);
            oModel.setProperty(this._sItemPath + "/MaterialName", oItem.MaterialName);
            oModel.setProperty(this._sItemPath + "/Plant", oItem.Plant);

            if (oItemState && oItemState.savedData) {
                oModel.setProperty(this._sItemPath + "/StorageLocation", oItemState.savedData.StorageLocation || oItem.StorageLocation);
                oModel.setProperty(this._sItemPath + "/StorageLocationName", oItemState.savedData.StorageLocationName || oItem.StorageLocationName);
                oModel.setProperty(this._sItemPath + "/Batch", oItemState.savedData.Batch || oItem.Batch);
                oModel.setProperty(this._sItemPath + "/BatchBySupplier", oItemState.savedData.BatchBySupplier || oItem.BatchBySupplier);
                oModel.setProperty(this._sItemPath + "/StockType", oItemState.savedData.StockType || oItem.StockType);
                oModel.setProperty(this._sItemPath + "/ShelfLifeExpirationDate", oItemState.savedData.ShelfLifeExpirationDate || oItem.ShelfLifeExpirationDate);
                oModel.setProperty(this._sItemPath + "/ManufactureDate", oItemState.savedData.ManufactureDate || oItem.ManufactureDate);
                oModel.setProperty(this._sItemPath + "/WarehouseStorageBin", oItemState.savedData.WarehouseStorageBin || oItem.WarehouseStorageBin);
            } else {
                oModel.setProperty(this._sItemPath + "/StorageLocation", oItem.StorageLocation);
                oModel.setProperty(this._sItemPath + "/StorageLocationName", oItem.StorageLocationName);
                oModel.setProperty(this._sItemPath + "/Batch", oItem.Batch);
                oModel.setProperty(this._sItemPath + "/BatchBySupplier", oItem.BatchBySupplier);
                oModel.setProperty(this._sItemPath + "/StockType", oItem.StockType);
                oModel.setProperty(this._sItemPath + "/ShelfLifeExpirationDate", oItem.ShelfLifeExpirationDate);
                oModel.setProperty(this._sItemPath + "/ManufactureDate", oItem.ManufactureDate);
                oModel.setProperty(this._sItemPath + "/WarehouseStorageBin", oItem.WarehouseStorageBin);
            }

            this.getView().unbindElement("MMIM_GR4PO_DL_SRV");
            this.getView().bindElement({
                path: this._sItemPath,
                model: "MMIM_GR4PO_DL_SRV"
            });

            setTimeout(function () {
                if (oCurrentDistData && oCurrentDistData.distributedQty) {
                    oModel.setProperty(this._sItemPath + "/QuantityInEntryUnit", oCurrentDistData.distributedQty);
                    var oInput = this.byId("inpDeliveredQty");
                    if (oInput) oInput.setValue(oCurrentDistData.distributedQty);
                } else if (oItemState && oItemState.savedData && oItemState.savedData.QuantityInEntryUnit) {
                    oModel.setProperty(this._sItemPath + "/QuantityInEntryUnit", oItemState.savedData.QuantityInEntryUnit);
                    var oInput = this.byId("inpDeliveredQty");
                    if (oInput) oInput.setValue(oItemState.savedData.QuantityInEntryUnit);
                } else {
                    oModel.setProperty(this._sItemPath + "/QuantityInEntryUnit", "");
                    var oInput = this.byId("inpDeliveredQty");
                    if (oInput) oInput.setValue("");
                }
            }.bind(this), 100);

            this.byId("LblDoc").setText("Document : " + this._doc);
            this.byId("LbCount").setText((i + 1) + " of " + this._aItems.length);

            this._oUI.setProperty("/index", i);

            var bHasDistribution = (oCurrentDistData && oCurrentDistData.subItems && oCurrentDistData.subItems.length > 0);
            this._oUI.setProperty("/hasDistribution", bHasDistribution);

            this._oUI.setProperty("/scanStatus", "SUCCESS");

            var bIsScanned = (oItemState && oItemState.isScanned);
            if (!bIsScanned) {
                var oUIModel = this.getOwnerComponent().getModel("ui");
                var mScannedCheck = oUIModel ? oUIModel.getProperty("/scannedItems") || {} : {};
                bIsScanned = !!mScannedCheck[oItem.DeliveryDocumentItem];
            }

            if (bHasDistribution) {
                this._markItemAsScanned(oItem.DeliveryDocumentItem);
            }

            if (bHasDistribution || bIsScanned) {
                this._oUI.setProperty("/postEnabled", true);
            } else {
                this._oUI.setProperty("/postEnabled", false);
            }

            this._updateDistributionButton();
            this._updateDistributionStrip();
        },

        _isBatchVisible: function (oItem) {
            var sCtrl = this._getSupplierBatchControl(oItem);
            return sCtrl.charAt(0) === "1";
        },

        _isBatchMandatory: function (oItem) {
            var sCtrl = this._getSupplierBatchControl(oItem);
            return sCtrl.charAt(1) === "1";
        },

        _getSupplierBatchControl: function (oItem) {
            var sCurrentStockType = oItem.StockType || "";
            var aStockTypes = oItem.Item2StockTypes?.results || [];

            var oMatch = aStockTypes.find(function (oST) {
                return oST.StockType === sCurrentStockType;
            });

            if (!oMatch && aStockTypes.length > 0) {
                oMatch = aStockTypes[0];
            }

            return oMatch ? oMatch.ControlOfSupplierBatch : "00000";
        },

        _getBatchControl: function (oItem) {
            if (!oItem.Item2StockTypes || !oItem.Item2StockTypes.results || oItem.Item2StockTypes.results.length === 0) {
                return "00000";
            }

            var sCurrentStockType = oItem.StockType || "";
            var aStockTypes = oItem.Item2StockTypes.results;

            aStockTypes.forEach(function (st) {
                console.log("   -", st.StockType, "(", st.StockTypeName, ") BatchControl:", st.ControlOfBatchTableField);
            });

            var oMatch = aStockTypes.find(function (oST) {
                return oST.StockType === sCurrentStockType;
            });

            if (!oMatch && aStockTypes.length > 0) {
                oMatch = aStockTypes[0];
            }

            var sControl = oMatch ? (oMatch.ControlOfBatchTableField || "00000") : "00000";
            console.log(" Returning BatchControl:", sControl);
            return sControl;
        },

        onMaterialScan: function (oEvent) {
            var sScannedValue = oEvent.getParameter("value");
            if (!sScannedValue) return;

            var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
            if (!oCtx) return;

            var oItem = oCtx.getObject();

            if (sScannedValue === oItem.Material) {
                this._oUI.setProperty("/scanStatus", "SUCCESS");
                this._markItemAsScanned(oItem.DeliveryDocumentItem);
                MessageToast.show("Material matched successfully");

                setTimeout(function () {
                    var oQty = this.byId("inpDeliveredQty");
                    if (oQty) oQty.focus();
                }.bind(this), 300);
            } else {
                this._oUI.setProperty("/scanStatus", "ERROR");
                MessageToast.show("Wrong material scanned. Expected: " + oItem.Material);
                oEvent.getSource().setValue("");
                setTimeout(function () {
                    oEvent.getSource().focus();
                }, 100);
            }
        },

        onScanPress: function () {
            this._syncDeliveredQtyFromInput();

            BarcodeScanner.scan(
                function (oRes) {
                    var sText = (oRes && oRes.text) ? oRes.text.trim() : "";
                    if (!sText) {
                        MessageToast.show("No barcode entered");
                        return;
                    }

                    var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
                    if (!oCtx) return;

                    var oItem = oCtx.getObject();

                    if (sText === oItem.Material) {
                        this._oUI.setProperty("/scanStatus", "SUCCESS");
                        this._markItemAsScanned(oItem.DeliveryDocumentItem);

                        setTimeout(function () {
                            var oQty = this.byId("inpDeliveredQty");
                            if (oQty) oQty.focus();
                        }.bind(this), 300);
                    } else {
                        this._oUI.setProperty("/scanStatus", "ERROR");
                        MessageToast.show("Wrong material scanned");
                    }
                }.bind(this),
                function () {
                    MessageToast.show("Scan cancelled");
                }
            );
        },

        onPost: function () {
            if (!this._validateProductionDate()) return;

            this._syncDeliveredQtyFromInput();

            var oUI = this.getOwnerComponent().getModel("ui");
            var mScanned = oUI.getProperty("/scannedItems") || {};
            var iScannedCount = Object.keys(mScanned).length;

            if (iScannedCount === 0) {
                MessageToast.show("No items scanned yet");
                return;
            }

            var sMsg = iScannedCount === 1
                ? "Post the current scanned item?"
                : "Post all " + iScannedCount + " scanned items now?";

            sap.m.MessageBox.confirm(sMsg, {
                title: "Confirm Posting",
                actions: [sap.m.MessageBox.Action.OK, sap.m.MessageBox.Action.CANCEL],
                emphasizedAction: sap.m.MessageBox.Action.OK,
                onClose: function (sAction) {
                    if (sAction === sap.m.MessageBox.Action.OK) {
                        this._syncDeliveredQtyFromInput();
                        this._postEntireDocument();
                    }
                }.bind(this)
            });
        },

        _postSingleItem: function () {
            var oInput = this.byId("inpDeliveredQty");
            if (oInput) {
                var sValue = oInput.getValue();
                var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
                oModel.setProperty(this._sItemPath + "/QuantityInEntryUnit", sValue);
            }

            var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
            if (!oCtx) {
                MessageToast.show("Item context missing");
                return;
            }

            var oItem = oCtx.getObject();
            if (!this._validateMandatoryFields(oItem)) return;

            var oPayload = this._buildSingleItemPayload(oItem);
            if (!oPayload) return;

            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            sap.ui.core.BusyIndicator.show(0);

            oModel.create("/GR4PO_DL_Headers", oPayload, {
                success: function (oData, oResponse) {
                    sap.ui.core.BusyIndicator.hide();
                    this._showSuccessMessage(oResponse);

                    var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");
                    if (oAllDistributions) {
                        var mAllDist = oAllDistributions.getData();
                        delete mAllDist[oItem.DeliveryDocumentItem];
                        oAllDistributions.setData(mAllDist);
                    }

                    var oUI = this.getOwnerComponent().getModel("ui");
                    var mScanned = oUI.getProperty("/scannedItems") || {};
                    delete mScanned[oItem.DeliveryDocumentItem];
                    oUI.setProperty("/scannedItems", mScanned);

                    this._updateDistributionButton();
                    this._updateDistributionStrip();

                    setTimeout(function () {
                        this._reloadCurrentItem();
                    }.bind(this), 500);
                }.bind(this),
                error: function (oError) {
                    sap.ui.core.BusyIndicator.hide();
                    var sErrorMsg = this._parseSapMessage(oError);
                    sap.m.MessageBox.error(sErrorMsg, { title: "Posting Failed" });
                }.bind(this)
            });
        },

        _reloadCurrentItem: function () {
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            var iCurrentIndex = this._oUI.getProperty("/index");

            sap.ui.core.BusyIndicator.show(0);
            oModel.setRefreshAfterChange(true);

            oModel.read("/GR4PO_DL_Headers", {
                urlParameters: { "$expand": "Header2Items,Header2Items/Item2StockTypes" },
                filters: [
                    new sap.ui.model.Filter("SourceOfGR", sap.ui.model.FilterOperator.EQ, "PURORD"),
                    new sap.ui.model.Filter("InboundDelivery", sap.ui.model.FilterOperator.EQ, this._doc)
                ],
                success: function (oData) {
                    sap.ui.core.BusyIndicator.hide();

                    if (oData.results && oData.results.length > 0) {
                        this._aItems = oData.results[0].Header2Items.results || [];
                    } else {
                        this._aItems = [];
                    }

                    if (this._aItems[iCurrentIndex]) {
                        var oCurrentItem = this._aItems[iCurrentIndex];
                        var fOpenQty = parseFloat(oCurrentItem.OpenQuantity);
                        this._markItemAsScanned(oCurrentItem.DeliveryDocumentItem);

                        if (fOpenQty > 0) {
                            this._bindItem(iCurrentIndex);
                            sap.m.MessageBox.information("Posted successfully. Remaining: " + fOpenQty + " " + oCurrentItem.UnitOfMeasure, {
                                title: "Partial Posting"
                            });
                        } else {
                            sap.m.MessageBox.success("Item fully posted. Moving to next item.", {
                                title: "Item Completed"
                            });
                            this.onNext();
                        }
                    }
                }.bind(this),
                error: function () {
                    sap.ui.core.BusyIndicator.hide();
                    MessageToast.show("Failed to reload items");
                }.bind(this)
            });
        },

        _markItemAsScanned: function (sDeliveryDocumentItem) {
            var oUI = this.getOwnerComponent().getModel("ui");
            if (!oUI) return;

            var mOld = oUI.getProperty("/scannedItems") || {};
            var mNew = {};
            Object.keys(mOld).forEach(function (k) { mNew[k] = mOld[k]; });
            mNew[sDeliveryDocumentItem] = true;
            oUI.setProperty("/scannedItems", mNew);

            this._updateItemState(sDeliveryDocumentItem, { isScanned: true });

            console.log("Item marked as scanned:", sDeliveryDocumentItem, "Total scanned:", Object.keys(mNew).length);
        },

        _getItemState: function (sItemId) {
            var oUI = this.getOwnerComponent().getModel("ui");
            if (!oUI) return null;
            var mStates = oUI.getProperty("/itemStates") || {};
            return mStates[sItemId] || null;
        },

        _updateItemState: function (sItemId, oState) {
            var oUI = this.getOwnerComponent().getModel("ui");
            if (!oUI) return;

            var mOld = oUI.getProperty("/itemStates") || {};
            var mNew = {};
            Object.keys(mOld).forEach(function (k) {
                mNew[k] = Object.assign({}, mOld[k]);
            });

            if (!mNew[sItemId]) mNew[sItemId] = {};
            Object.assign(mNew[sItemId], oState);
            oUI.setProperty("/itemStates", mNew);

            console.log("Item state updated for:", sItemId, oState);
        },

        _saveItemData: function () {
            var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
            if (!oCtx) return;

            var oItem = oCtx.getObject();
            var oSavedData = {
                QuantityInEntryUnit: oItem.QuantityInEntryUnit,
                StorageLocation: oItem.StorageLocation,
                StorageLocationName: oItem.StorageLocationName,
                Batch: oItem.Batch,
                BatchBySupplier: oItem.BatchBySupplier,
                StockType: oItem.StockType,
                ShelfLifeExpirationDate: oItem.ShelfLifeExpirationDate,
                ManufactureDate: oItem.ManufactureDate,
                WarehouseStorageBin: oItem.WarehouseStorageBin
            };

            this._updateItemState(oItem.DeliveryDocumentItem, { savedData: oSavedData });
            console.log("Saved item data for:", oItem.DeliveryDocumentItem, oSavedData);
        },

        _showSuccessMessage: function (oResponse) {
            var sSapMessage;

            if (oResponse && oResponse.headers) {
                Object.keys(oResponse.headers).forEach(function (sKey) {
                    if (sKey.toLowerCase() === "sap-message") {
                        sSapMessage = oResponse.headers[sKey];
                    }
                });
            }

            var sMessage = "Posted successfully";
            var sSeverity = "success";

            if (sSapMessage) {
                try {
                    var oMsg = JSON.parse(sSapMessage);
                    if (oMsg.message) sMessage = oMsg.message;
                    if (oMsg.severity) sSeverity = oMsg.severity.toLowerCase();

                    if (oMsg.details && oMsg.details.length > 0) {
                        for (var i = 0; i < oMsg.details.length; i++) {
                            if (oMsg.details[i].severity && oMsg.details[i].severity.toLowerCase() === "error") {
                                sSeverity = "error";
                                if (oMsg.details[i].message) sMessage = oMsg.details[i].message;
                                break;
                            }
                        }
                    }
                } catch (e) {
                    console.error("Error parsing SAP message:", e);
                }
            }

            var fnNavigate = function () {
                this.getOwnerComponent().setModel(null, "GR_HEADER");
                this.getOwnerComponent().setModel(null, "GR_CONTEXT");
                this.getOwnerComponent().setModel(null, "GR_HEADER_CTX");
                this.getOwnerComponent().setModel(null, "gr2Items");
                this.getOwnerComponent().setModel(null, "distribution");
                this.getOwnerComponent().setModel(null, "itemStates");
                this.getOwnerComponent().getRouter().navTo("RouteView6");
            }.bind(this);

            if (sSeverity === "error") {
                sap.m.MessageBox.error(sMessage, { title: "Error", onClose: fnNavigate });
            } else if (sSeverity === "warning") {
                sap.m.MessageBox.warning(sMessage, { title: "Warning", onClose: fnNavigate });
            } else {
                sap.m.MessageBox.success(sMessage, { title: "Success", onClose: fnNavigate });
            }
        },

        _validateMandatoryFields: function (oItem) {
            if (!oItem.QuantityInEntryUnit || oItem.QuantityInEntryUnit <= 0) {
                MessageToast.show("Enter delivered quantity");
                return false;
            }
            if (!oItem.StorageLocation) {
                MessageToast.show("Enter Storage Location");
                return false;
            }
            if (this._isBatchMandatory(oItem) && !oItem.Batch) {
                MessageToast.show("Batch is mandatory");
                return false;
            }
            return true;
        },

        _buildSingleItemPayload: function (oItem) {
            var oHeader = this.getOwnerComponent().getModel("GR_HEADER")?.getData();
            if (!oHeader) {
                MessageToast.show("Header data missing");
                return null;
            }

            var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
            if (oCtx) oItem = oCtx.getObject();

            var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");
            var aSubItems = null;

            if (oAllDistributions) {
                var mAllDist = oAllDistributions.getData();
                var sItemKey = oItem.DeliveryDocumentItem;

                if (mAllDist[sItemKey] && mAllDist[sItemKey].subItems && mAllDist[sItemKey].subItems.length > 0) {
                    aSubItems = mAllDist[sItemKey].subItems;
                }
            }

            var aHeaderItems = [];

            if (aSubItems && aSubItems.length > 0) {
                aHeaderItems = aSubItems.map(function (oSub, idx) {
                    return {
                        Material: oItem.Material,
                        InboundDelivery: oItem.InboundDelivery,
                        DeliveryDocumentItem: oItem.DeliveryDocumentItem,
                        DocumentItemText: "",
                        QuantityInEntryUnit: String(oSub.QuantityInEntryUnit),
                        EntryUnit: oItem.EntryUnit,
                        CreateSerialNoAutomatic: false,
                        OpenQuantity: String(oItem.OpenQuantity),
                        UnitOfMeasure: oItem.UnitOfMeasure,
                        Plant: oItem.Plant,
                        StorageLocation: oSub.StorageLocation,
                        StockType: oSub.StockType || "",
                        GoodsMovementType: "101",
                        Batch: oSub.Batch || "",
                        BatchBySupplier: oSub.BatchBySupplier || "",
                        InventoryValuationType: "",
                        AcctAssignmentCategory: "",
                        AcctAssignmentCategoryName: "",
                        Project: "",
                        ProjectDescription: "",
                        InventorySpecialStockType: "",
                        SalesOrder: "",
                        SalesOrderItem: "000000",
                        WBSElement: "",
                        WBSElementDescription: "",
                        Supplier: oItem.Supplier || "",
                        UnloadingPointName: "",
                        GoodsRecipientName: "",
                        IsReturnsItem: false,
                        SubItem: String(idx),
                        ShelfLifeExpirationDate: oSub.ShelfLifeExpirationDate ? this._formatDateForSAP(oSub.ShelfLifeExpirationDate) : null,
                        ManufactureDate: oSub.ManufactureDate ? this._formatDateForSAP(oSub.ManufactureDate) : null,
                        ReferenceLineID: oSub.ReferenceLineID || "000000"
                    };
                }.bind(this));
            } else {
                var sQtyToPost = oItem.QuantityInEntryUnit;
                if (!sQtyToPost || isNaN(parseFloat(sQtyToPost)) || parseFloat(sQtyToPost) <= 0) {
                    console.warn("No valid quantity entered for item " + oItem.DeliveryDocumentItem);
                    return null;
                }

                aHeaderItems = [{
                    Material: oItem.Material,
                    InboundDelivery: oItem.InboundDelivery,
                    DeliveryDocumentItem: oItem.DeliveryDocumentItem,
                    DocumentItemText: "",
                    QuantityInEntryUnit: String(oItem.QuantityInEntryUnit),
                    EntryUnit: oItem.EntryUnit,
                    CreateSerialNoAutomatic: false,
                    OpenQuantity: String(oItem.OpenQuantity),
                    UnitOfMeasure: oItem.UnitOfMeasure,
                    Plant: oItem.Plant,
                    StorageLocation: oItem.StorageLocation,
                    StockType: oItem.StockType || "",
                    GoodsMovementType: "101",
                    Batch: oItem.Batch || "",
                    BatchBySupplier: oItem.BatchBySupplier || "",
                    InventoryValuationType: "",
                    AcctAssignmentCategory: "",
                    AcctAssignmentCategoryName: "",
                    Project: "",
                    ProjectDescription: "",
                    InventorySpecialStockType: "",
                    SalesOrder: "",
                    SalesOrderItem: "000000",
                    WBSElement: "",
                    WBSElementDescription: "",
                    Supplier: oItem.Supplier || "",
                    UnloadingPointName: "",
                    GoodsRecipientName: "",
                    IsReturnsItem: false,
                    SubItem: "0",
                    ShelfLifeExpirationDate: oItem.ShelfLifeExpirationDate ? this._formatDateForSAP(oItem.ShelfLifeExpirationDate) : null,
                    ManufactureDate: oItem.ManufactureDate ? this._formatDateForSAP(oItem.ManufactureDate) : null,
                    ReferenceLineID: "000000"
                }];
            }

            return {
                InboundDelivery: oItem.InboundDelivery,
                DocumentDate: this._formatDateForSAP(oHeader.DocumentDate),
                PostingDate: this._formatDateForSAP(oHeader.PostingDate),
                SourceOfGR: "PURORD",
                DeliveryDocumentByVendor: "",
                MaterialDocumentHeaderText: "",
                Temp_Key: oItem.InboundDelivery + "GR" +
                    this._formatDateForKey(oHeader.PostingDate) +
                    this._formatTimeForKey(),
                BillOfLading: "",
                VersionForPrintingSlip: "0",
                Header2Items: aHeaderItems,
                Header2Refs: [{}]
            };
        },

        _formatDateForSAP: function (vDate) {
            var oDate;
            if (vDate instanceof Date) {
                oDate = vDate;
            } else if (typeof vDate === "string") {
                if (vDate.includes("-")) {
                    var aParts = vDate.split("-");
                    if (aParts.length === 3) {
                        oDate = new Date(parseInt(aParts[2]), parseInt(aParts[1]) - 1, parseInt(aParts[0]));
                    } else {
                        oDate = new Date(vDate);
                    }
                } else {
                    oDate = new Date(vDate);
                }
            } else {
                oDate = new Date();
            }

            if (isNaN(oDate.getTime())) {
                console.error("Invalid date:", vDate);
                oDate = new Date();
            }

            return oDate.getFullYear() + "-" +
                String(oDate.getMonth() + 1).padStart(2, "0") + "-" +
                String(oDate.getDate()).padStart(2, "0") + "T00:00:00";
        },

        _formatDateForKey: function (vDate) {
            var oDate;
            if (vDate instanceof Date) {
                oDate = vDate;
            } else if (typeof vDate === "string") {
                if (vDate.includes("-")) {
                    var aParts = vDate.split("-");
                    if (aParts.length === 3) {
                        oDate = new Date(parseInt(aParts[2]), parseInt(aParts[1]) - 1, parseInt(aParts[0]));
                    } else {
                        oDate = new Date(vDate);
                    }
                } else {
                    oDate = new Date(vDate);
                }
            } else {
                oDate = new Date();
            }

            if (isNaN(oDate.getTime())) oDate = new Date();

            return String(oDate.getDate()).padStart(2, "0") +
                String(oDate.getMonth() + 1).padStart(2, "0") +
                oDate.getFullYear();
        },

        _formatTimeForKey: function () {
            var now = new Date();
            return String(now.getHours()).padStart(2, "0") +
                String(now.getMinutes()).padStart(2, "0") +
                String(now.getSeconds()).padStart(2, "0");
        },

        _formatODataDateTime: function () {
            var oDate = new Date();
            oDate.setHours(0, 0, 0, 0);
            function pad(n) { return n < 10 ? "0" + n : n; }
            return oDate.getFullYear() + "-" + pad(oDate.getMonth() + 1) + "-" + pad(oDate.getDate()) + "T00:00:00";
        },

        onBatchChange: function (oEvent) {
            var sNewValue = oEvent.getSource().getValue()?.trim();
            if (!this._sItemPath) return;
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            oModel.setProperty(this._sItemPath + "/Batch", sNewValue || "");
            this._saveItemData();
        },

        onBatchAutoCreate: function () {
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

            if (!this._sItemPath) {
                MessageToast.show("Item not loaded");
                return;
            }

            var oItem = oModel.getProperty(this._sItemPath);
            if (!oItem) {
                MessageToast.show("Item data not found");
                return;
            }

            var sBatch = oModel.getProperty(this._sItemPath + "/Batch");

            if (sBatch && sBatch.trim() !== "") {
                sap.m.MessageBox.warning(
                    "Batch '" + sBatch + "' already exists. Do you want to remove it?",
                    {
                        title: "Batch Already Exists",
                        actions: ["Remove", sap.m.MessageBox.Action.CANCEL],
                        emphasizedAction: "Remove",
                        onClose: function (sAction) {
                            if (sAction === "Remove") {
                                oModel.setProperty(this._sItemPath + "/Batch", "");
                                this._saveItemData();
                                MessageToast.show("Batch removed");
                            }
                        }.bind(this)
                    }
                );
                return;
            }

            this._doAutoCreateBatch(oItem);
        },

        _doAutoCreateBatch: function (oItem) {
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

            oModel.callFunction("/BatchCreate", {
                method: "POST",
                urlParameters: {
                    Material: oItem.Material,
                    Plant: oItem.Plant,
                    Batch: "",
                    StorageLocation: oItem.StorageLocation
                },
                success: function (oData) {
                    var oResult = oData.BatchCreate || oData;
                    if (oResult && oResult.Batch) {
                        oModel.setProperty(this._sItemPath + "/Batch", oResult.Batch);
                        MessageToast.show("Batch " + oResult.Batch + " created");
                        this._saveItemData();
                    }
                }.bind(this),
                error: function () {
                    MessageToast.show("Batch auto-create failed");
                }
            });
        },

        onBatchValueHelp: function () {
            if (!this._oBatchVH) {
                this._oBatchVH = new sap.m.SelectDialog({
                    title: "Select Batch",
                    liveChange: this._onBatchSearch.bind(this),
                    confirm: this._onBatchConfirm.bind(this),
                    cancel: function () {}
                });

                this._oBatchVH.bindAggregation("items", {
                    path: "batchVH>/",
                    template: new sap.m.StandardListItem({
                        title: "{batchVH>Batch}",
                        description: "{batchVH>Material}"
                    })
                });

                this.getView().addDependent(this._oBatchVH);
            }

            this._loadBatchHelp();
            this._oBatchVH.open();
        },

        _loadBatchHelp: function () {
            var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
            var oItem = oCtx.getObject();
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

            var aFilters = [
                new sap.ui.model.Filter("Material", sap.ui.model.FilterOperator.EQ, oItem.Material),
                new sap.ui.model.Filter("Plant", sap.ui.model.FilterOperator.EQ, oItem.Plant),
                new sap.ui.model.Filter("StorageLocation", sap.ui.model.FilterOperator.EQ, oItem.StorageLocation),
                new sap.ui.model.Filter("DeliveryDocumentItem", sap.ui.model.FilterOperator.EQ, oItem.DeliveryDocumentItem),
                new sap.ui.model.Filter("InboundDelivery", sap.ui.model.FilterOperator.EQ, oItem.InboundDelivery)
            ];

            oModel.read("/MaterialBatchHelps", {
                filters: aFilters,
                success: function (oData) {
                    this._oBatchVHModel.setData(oData.results || []);
                }.bind(this),
                error: function () {
                    this._oBatchVHModel.setData([]);
                    MessageToast.show("Batch help failed");
                }.bind(this)
            });
        },

        _onBatchSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var oFilter = new sap.ui.model.Filter("Batch", sap.ui.model.FilterOperator.Contains, sValue);
            oEvent.getSource().getBinding("items").filter([oFilter]);
        },

        _onBatchConfirm: function (oEvent) {
            var oSelectedItem = oEvent.getParameter("selectedItem");
            if (!oSelectedItem) return;

            var sBatch = oSelectedItem.getBindingContext("batchVH").getProperty("Batch");
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            var sCurrentBatch = oModel.getProperty(this._sItemPath + "/Batch");

            if (sCurrentBatch && sCurrentBatch.trim() !== "" && sCurrentBatch !== sBatch) {
                sap.m.MessageBox.warning(
                    "Batch '" + sCurrentBatch + "' already exists. Do you want to remove it?",
                    {
                        title: "Batch Already Exists",
                        actions: ["Remove", sap.m.MessageBox.Action.CANCEL],
                        emphasizedAction: "Remove",
                        onClose: function (sAction) {
                            if (sAction === "Remove") {
                                oModel.setProperty(this._sItemPath + "/Batch", "");
                                this._saveItemData();
                                MessageToast.show("Batch removed");
                            }
                        }.bind(this)
                    }
                );
                return;
            }

            oModel.setProperty(this._sItemPath + "/Batch", sBatch);
            MessageToast.show("Batch " + sBatch + " selected");
            this._saveItemData();
        },

        onStoreLocHelp: function () {
            if (!this._oStorLocVH) {
                this._oStorLocVH = new sap.m.SelectDialog({
                    title: "Select Storage Location",
                    liveChange: this._onStorLocSearch.bind(this),
                    confirm: this._onStorLocConfirm.bind(this)
                });

                this._oStorLocVH.bindAggregation("items", {
                    path: "storLocVH>/",
                    template: new sap.m.StandardListItem({
                        title: "{storLocVH>StorageLocation}",
                        description: "{storLocVH>StorageLocationName}"
                    })
                });

                this.getView().addDependent(this._oStorLocVH);
            }

            if (!this._oStorLocVHModel) {
                this._oStorLocVHModel = new JSONModel([]);
                this.getView().setModel(this._oStorLocVHModel, "storLocVH");
            }

            this._loadStorageLocationHelp();
            this._oStorLocVH.open();
        },

        _loadStorageLocationHelp: function () {
            var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
            if (!oCtx) {
                MessageToast.show("Item context missing");
                return;
            }

            var oItem = oCtx.getObject();
            var oModel = this.getOwnerComponent().getModel("MMIM_MATERIAL_DATA_SRV");

            var aFilters = [
                new sap.ui.model.Filter("Material", sap.ui.model.FilterOperator.EQ, oItem.Material),
                new sap.ui.model.Filter("Plant", sap.ui.model.FilterOperator.EQ, oItem.Plant)
            ];

            if (oItem.Batch) {
                aFilters.push(new sap.ui.model.Filter("Batch", sap.ui.model.FilterOperator.EQ, oItem.Batch));
            }

            oModel.read("/MaterialStorLocHelps", {
                filters: aFilters,
                success: function (oData) {
                    this._oStorLocVHModel.setData(oData.results || []);
                    if (!oData.results || !oData.results.length) {
                        MessageToast.show("No storage locations found");
                    }
                }.bind(this),
                error: function () {
                    this._oStorLocVHModel.setData([]);
                    MessageToast.show("Storage location help failed");
                }.bind(this)
            });
        },

        _onStorLocSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var oFilter = new sap.ui.model.Filter({
                filters: [
                    new sap.ui.model.Filter("StorageLocation", sap.ui.model.FilterOperator.Contains, sValue),
                    new sap.ui.model.Filter("StorageLocationName", sap.ui.model.FilterOperator.Contains, sValue)
                ],
                and: false
            });
            oEvent.getSource().getBinding("items").filter([oFilter]);
        },

        _onStorLocConfirm: function (oEvent) {
            var oItem = oEvent.getParameter("selectedItem");
            if (!oItem) return;

            var oCtxVH = oItem.getBindingContext("storLocVH");
            var sLoc = oCtxVH.getProperty("StorageLocation");
            var sName = oCtxVH.getProperty("StorageLocationName");

            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            oModel.setProperty(this._sItemPath + "/StorageLocation", sLoc);
            oModel.setProperty(this._sItemPath + "/StorageLocationName", sName);

            MessageToast.show("Storage Location " + sLoc + " selected");
            this._saveItemData();
        },

        formatStorLoc: function (sLoc, sName) {
            if (!sLoc) return "";
            return sName ? (sLoc + " - " + sName) : sLoc;
        },

        onStockTypeValueHelp: function () {
            var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
            if (!oCtx) {
                MessageToast.show("Item context missing");
                return;
            }

            if (!this._oStockTypeVH) {
                this._oStockTypeVH = new sap.m.SelectDialog({
                    title: "Select Stock Type",
                    liveChange: this._onStockTypeSearch.bind(this),
                    confirm: this._onStockTypeConfirm.bind(this),
                    cancel: function () {}
                });

                this._oStockTypeVH.bindAggregation("items", {
                    path: "stockTypeVH>/",
                    template: new sap.m.StandardListItem({
                        title: "{stockTypeVH>StockTypeName}"
                    })
                });

                this.getView().addDependent(this._oStockTypeVH);
            }

            if (!this._oStockTypeVHModel) {
                this._oStockTypeVHModel = new JSONModel([]);
                this.getView().setModel(this._oStockTypeVHModel, "stockTypeVH");
            }

            var iCurrentIndex = this._oUI.getProperty("/index");
            var oFullItem = this._aItems[iCurrentIndex];
            var aStockTypes = [];

            if (oFullItem && oFullItem.Item2StockTypes && oFullItem.Item2StockTypes.results) {
                aStockTypes = oFullItem.Item2StockTypes.results;
            }

            this._oStockTypeVHModel.setData(aStockTypes);
            this._oStockTypeVH.open();
        },

        _onStockTypeSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var oFilter = new sap.ui.model.Filter({
                filters: [
                    new sap.ui.model.Filter("StockType", sap.ui.model.FilterOperator.Contains, sValue),
                    new sap.ui.model.Filter("StockTypeName", sap.ui.model.FilterOperator.Contains, sValue)
                ],
                and: false
            });
            oEvent.getSource().getBinding("items").filter([oFilter]);
        },

        _onStockTypeConfirm: function (oEvent) {
            var oSelectedItem = oEvent.getParameter("selectedItem");
            if (!oSelectedItem) return;

            var oStockType = oSelectedItem.getBindingContext("stockTypeVH").getObject();
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

            oModel.setProperty(this._sItemPath + "/StockType", oStockType.StockType);
            oModel.setProperty(this._sItemPath + "/StockTypeName", oStockType.StockTypeName);

            MessageToast.show("Stock Type " + oStockType.StockTypeName + " selected");
            this._saveItemData();
        },

        onManufactureDateChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oCtx = oSource.getBindingContext("MMIM_GR4PO_DL_SRV");
            if (!oCtx) return;

            var oDate = oSource.getDateValue();
            if (!oDate) return;

            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            oModel.setProperty(oCtx.getPath() + "/ManufactureDate", oDate);

            var oItem = oCtx.getObject();
            var sManDate = oDate.getFullYear() + "-" +
                String(oDate.getMonth() + 1).padStart(2, "0") + "-" +
                String(oDate.getDate()).padStart(2, "0") + "T00:00:00";

            oModel.read("/ShelfLifeExpirationDate", {
                urlParameters: {
                    DeliveryDocumentItem: "'" + oItem.DeliveryDocumentItem + "'",
                    InboundDelivery: "'" + oItem.InboundDelivery + "'",
                    ManufactureDate: "datetime'" + sManDate + "'",
                    Material: "'" + oItem.Material + "'",
                    MovementType: "'" + (oItem.GoodsMovementType || "101") + "'",
                    Plant: "'" + oItem.Plant + "'",
                    SourceOfGR: "'PURORD'",
                    StorageLocation: "'" + (oItem.StorageLocation || "") + "'"
                },
                success: function (oData) {
                    var oResult = oData.results && oData.results[0];
                    if (oResult && oResult.ShelfLifeExpirationDate) {
                        oModel.setProperty(oCtx.getPath() + "/ShelfLifeExpirationDate", oResult.ShelfLifeExpirationDate);
                        this._saveItemData();
                    }
                }.bind(this),
                error: function () {
                    MessageToast.show("Failed to calculate Shelf Life Expiration Date");
                }
            });
        },

        onDeliveredQtyChange: function (oEvent) {
            var oInput = oEvent.getSource();
            var sValue = oInput.getValue()?.trim();
            var fEnteredQty = parseFloat(sValue || 0);

            var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
            if (!oCtx) return;

            var oItem = oCtx.getObject();
            var fOpenQty = parseFloat(oItem.OpenQuantity || 0);
            if (fEnteredQty > fOpenQty) {
                oInput.setValueState("Error");
                oInput.setValueStateText("Quantity exceeds open quantity (" + fOpenQty + ")");
                return;
            } else {
                oInput.setValueState("None");
            }

            if (sValue && this._sItemPath) {
                var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
                oModel.setProperty(this._sItemPath + "/QuantityInEntryUnit", fEnteredQty);
                this._saveItemData();

                if (fEnteredQty > 0) {
                    this._markItemAsScanned(oItem.DeliveryDocumentItem);
                    this._oUI.setProperty("/postEnabled", true);
                } else {
                    this._oUI.setProperty("/postEnabled", false);
                }
            }
        },

        onOpenDistribution: function () {
            var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
            if (!oCtx) {
                sap.m.MessageToast.show("Item not loaded yet");
                return;
            }

            var oItem = oCtx.getObject();
            var fOpenQty = parseFloat(oItem.OpenQuantity);

            if (!fOpenQty || fOpenQty <= 0) {
                sap.m.MessageToast.show("No open quantity available for distribution");
                return;
            }

            var iCurrentIndex = this._oUI.getProperty("/index");
            var oFullItem = this._aItems[iCurrentIndex];

            if (!oFullItem) {
                sap.m.MessageToast.show("Item data not available");
                return;
            }

            var sBatchControl = this._getBatchControl(oFullItem);
            var bIsBatchManaged = (sBatchControl !== "00000");
            var aStockTypes = oFullItem.Item2StockTypes?.results || [];

            if (!aStockTypes || aStockTypes.length === 0) {
                aStockTypes = [
                    { StockType: "", StockTypeName: "Unrestricted", ControlOfBatchTableField: "00000" },
                    { StockType: "Q", StockTypeName: "Quality Inspection", ControlOfBatchTableField: "00000" },
                    { StockType: "B", StockTypeName: "Blocked", ControlOfBatchTableField: "00000" }
                ];
            }

            var oDistModel = this.getOwnerComponent().getModel("distribution");
            if (!oDistModel) {
                oDistModel = new JSONModel();
                this.getOwnerComponent().setModel(oDistModel, "distribution");
            }

            var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");
            var bHasExistingSplits = false;
            var oExistingData = null;

            if (oAllDistributions) {
                var mAllDist = oAllDistributions.getData();
                var sItemKey = oItem.DeliveryDocumentItem;
                if (mAllDist[sItemKey] && mAllDist[sItemKey].subItems && mAllDist[sItemKey].subItems.length > 0) {
                    bHasExistingSplits = true;
                    oExistingData = mAllDist[sItemKey];
                }
            }

            if (bHasExistingSplits && oExistingData) {
                oDistModel.setData({
                    header: oExistingData.header,
                    itemBatchControl: sBatchControl,
                    itemIsBatchManaged: bIsBatchManaged,
                    splits: oExistingData.subItems.map(function (oSub) {
                        return {
                            Quantity: oSub.QuantityInEntryUnit,
                            StorageLocation: oSub.StorageLocation,
                            StorageLocationName: oSub.StorageLocationName || "",
                            WarehouseStorageBin: oSub.WarehouseStorageBin || "",
                            StockType: oSub.StockType || "",
                            StockTypeName: this._getStockTypeName(aStockTypes, oSub.StockType),
                            StockTypes: aStockTypes,
                            Batch: oSub.Batch || "",
                            SupplierBatch: oSub.BatchBySupplier || "",
                            ManufactureDate: oSub.ManufactureDate || null,
                            ShelfLifeExpirationDate: oSub.ShelfLifeExpirationDate || null,
                            ReferenceLineID: oSub.ReferenceLineID || "000000",
                            ControlOfBatchTableField: sBatchControl,
                            IsBatchManaged: bIsBatchManaged
                        };
                    }.bind(this))
                });
            } else {
                oDistModel.setData({
                    header: {
                        InboundDelivery: oFullItem.InboundDelivery,
                        DeliveryDocumentItem: oFullItem.DeliveryDocumentItem,
                        Material: oFullItem.Material,
                        MaterialName: oFullItem.MaterialName,
                        Plant: oFullItem.Plant,
                        TotalQty: fOpenQty,
                        Vendor: oFullItem.Vendor,
                        VendorName: this.getOwnerComponent().getModel("ui").getProperty("/supplierName")
                    },
                    itemBatchControl: sBatchControl,
                    itemIsBatchManaged: bIsBatchManaged,
                    splits: [{
                        Quantity: fOpenQty,
                        StorageLocation: oFullItem.StorageLocation || oItem.StorageLocation,
                        StorageLocationName: oFullItem.StorageLocationName || oItem.StorageLocationName,
                        WarehouseStorageBin: oFullItem.WarehouseStorageBin || oItem.WarehouseStorageBin,
                        StockType: oFullItem.StockType || oItem.StockType || "",
                        StockTypeName: this._getStockTypeName(aStockTypes, oFullItem.StockType || oItem.StockType),
                        StockTypes: aStockTypes,
                        Batch: oFullItem.Batch || oItem.Batch || "",
                        SupplierBatch: oFullItem.BatchBySupplier || oItem.BatchBySupplier || "",
                        ManufactureDate: oFullItem.ManufactureDate || oItem.ManufactureDate || null,
                        ShelfLifeExpirationDate: oFullItem.ShelfLifeExpirationDate || oItem.ShelfLifeExpirationDate || null,
                        ReferenceLineID: "000000",
                        ControlOfBatchTableField: sBatchControl,
                        IsBatchManaged: bIsBatchManaged
                    }]
                });
            }

            this.getOwnerComponent().getRouter().navTo("GRDistribution", {
                doc: this._doc,
                index: this._oUI.getProperty("/index")
            });
        },

        _getStockTypeName: function (aStockTypes, sStockType) {
            if (!aStockTypes || !aStockTypes.length || !sStockType) return "";
            var oMatch = aStockTypes.find(function (oST) { return oST.StockType === sStockType; });
            return oMatch ? oMatch.StockTypeName : "";
        },

        onSupplierBatchValueHelp: function () {
            var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
            if (!oCtx) {
                MessageToast.show("Item context missing");
                return;
            }

            var oItem = oCtx.getObject();
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

            if (!this._oSuppBatchVH) {
                this._oSuppBatchVH = new sap.m.SelectDialog({
                    title: "Select Supplier Batch",
                    liveChange: this._onSupplierBatchSearch.bind(this),
                    confirm: this._onSupplierBatchConfirm.bind(this)
                });

                this._oSuppBatchVH.bindAggregation("items", {
                    path: "suppBatchVH>/",
                    template: new sap.m.StandardListItem({
                        title: "{suppBatchVH>BatchBySupplier}",
                        description: "{suppBatchVH>Batch}"
                    })
                });

                this.getView().addDependent(this._oSuppBatchVH);
            }

            if (!this._oSuppBatchVHModel) {
                this._oSuppBatchVHModel = new JSONModel([]);
                this.getView().setModel(this._oSuppBatchVHModel, "suppBatchVH");
            }

            oModel.read("/MMIMSUPPLIERBATCHVH", {
                filters: [
                    new sap.ui.model.Filter("Material", "EQ", oItem.Material),
                    new sap.ui.model.Filter("Plant", "EQ", oItem.Plant)
                ],
                success: function (oData) {
                    this._oSuppBatchVHModel.setData(oData.results || []);
                    this._oSuppBatchVH.open();
                }.bind(this),
                error: function () {
                    MessageToast.show("Supplier Batch help failed");
                }
            });
        },

        _onSupplierBatchSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var oFilter = new sap.ui.model.Filter({
                filters: [
                    new sap.ui.model.Filter("Batch", sap.ui.model.FilterOperator.Contains, sValue),
                    new sap.ui.model.Filter("BatchBySupplier", sap.ui.model.FilterOperator.Contains, sValue)
                ],
                and: false
            });
            oEvent.getSource().getBinding("items").filter([oFilter]);
        },

        _onSupplierBatchConfirm: function (oEvent) {
            var oItem = oEvent.getParameter("selectedItem");
            if (!oItem) return;

            var oObj = oItem.getBindingContext("suppBatchVH").getObject();
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            oModel.setProperty(this._sItemPath + "/BatchBySupplier", oObj.BatchBySupplier);
            MessageToast.show("Supplier Batch selected: " + oObj.BatchBySupplier);
            this._saveItemData();
        },

        onNext: function () {
            if (!this._validateProductionDate()) return;

            this._syncDeliveredQtyFromInput();
            this._saveItemData();

            var oUI = this.getOwnerComponent().getModel("ui");
            var mScanned = oUI.getProperty("/scannedItems") || {};
            var iTotalItems = this._aItems.length;
            var i = oUI.getProperty("/index") + 1;

            if (i < iTotalItems) {
                var bAllScanned = this._aItems.every(function (oItem) {
                    return !!mScanned[oItem.DeliveryDocumentItem];
                });

                if (bAllScanned) {
                    sap.m.MessageBox.confirm(
                        "All " + iTotalItems + " items have been scanned. Would you like to go to the item list?",
                        {
                            title: "All Items Scanned",
                            icon: sap.m.MessageBox.Icon.SUCCESS,
                            actions: [sap.m.MessageBox.Action.OK, sap.m.MessageBox.Action.CANCEL],
                            emphasizedAction: sap.m.MessageBox.Action.OK,
                            onClose: function (oAction) {
                                if (oAction === sap.m.MessageBox.Action.OK) {
                                    this.getOwnerComponent().getRouter().navTo("GRItemList", { doc: this._doc });
                                } else {
                                    this._bindItem(i);
                                }
                            }.bind(this)
                        }
                    );
                } else {
                    this._bindItem(i);
                }

            } else {
                var bAllScannedAtEnd = this._aItems.every(function (oItem) {
                    return !!mScanned[oItem.DeliveryDocumentItem];
                });

                if (bAllScannedAtEnd) {
                    sap.m.MessageBox.confirm(
                        "All " + iTotalItems + " items have been scanned. Would you like to go to the item list?",
                        {
                            title: "All Items Scanned",
                            icon: sap.m.MessageBox.Icon.SUCCESS,
                            actions: [sap.m.MessageBox.Action.OK, sap.m.MessageBox.Action.CANCEL],
                            emphasizedAction: sap.m.MessageBox.Action.OK,
                            onClose: function (oAction) {
                                if (oAction === sap.m.MessageBox.Action.OK) {
                                    this.getOwnerComponent().getRouter().navTo("GRItemList", { doc: this._doc });
                                }
                            }.bind(this)
                        }
                    );
                } else {
                    sap.m.MessageBox.confirm(
                        "You have reached the end of items. Would you like to post all scanned items now?",
                        {
                            title: "Post All Items",
                            actions: [sap.m.MessageBox.Action.YES, sap.m.MessageBox.Action.NO],
                            emphasizedAction: sap.m.MessageBox.Action.YES,
                            onClose: function (oAction) {
                                if (oAction === sap.m.MessageBox.Action.YES) {
                                    this._postEntireDocument();
                                }
                            }.bind(this)
                        }
                    );
                }
            }
        },

        _postEntireDocument: function () {
            var oUI = this.getOwnerComponent().getModel("ui");
            var mScanned = oUI.getProperty("/scannedItems") || {};

            var aScannedItems = this._aItems.filter(function (oItem) {
                return mScanned[oItem.DeliveryDocumentItem] === true;
            });

            if (!aScannedItems.length) {
                MessageToast.show("No items scanned");
                return;
            }

            this._syncDeliveredQtyFromInput();
            sap.ui.core.BusyIndicator.show(0);

            var oHeader = this.getOwnerComponent().getModel("GR_HEADER")?.getData();
            if (!oHeader) {
                sap.ui.core.BusyIndicator.hide();
                MessageToast.show("Header data missing");
                return;
            }

            var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");
            var mAllDist = oAllDistributions ? oAllDistributions.getData() : {};

            var aHeaderItems = [];
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            var aSkippedItems = [];

            aScannedItems.forEach(function (oItem) {
                var sItemKey = oItem.DeliveryDocumentItem;

                var sItemPath = oModel.createKey("/GR4PO_DL_Items", {
                    InboundDelivery: oItem.InboundDelivery,
                    DeliveryDocumentItem: oItem.DeliveryDocumentItem,
                    SourceOfGR: "PURORD",
                    AccountAssignmentNumber: oItem.AccountAssignmentNumber || "00",
                    ReferenceLineID: oItem.ReferenceLineID || "000000"
                });

                var oCurrentItem = oModel.getProperty(sItemPath) || oItem;

                if (mAllDist[sItemKey] && mAllDist[sItemKey].subItems && mAllDist[sItemKey].subItems.length > 0) {
                    mAllDist[sItemKey].subItems.forEach(function (oSub, subIdx) {
                        aHeaderItems.push({
                            Material: oCurrentItem.Material,
                            InboundDelivery: oCurrentItem.InboundDelivery,
                            DeliveryDocumentItem: oCurrentItem.DeliveryDocumentItem,
                            DocumentItemText: "",
                            QuantityInEntryUnit: String(oSub.QuantityInEntryUnit),
                            EntryUnit: oCurrentItem.EntryUnit,
                            CreateSerialNoAutomatic: false,
                            OpenQuantity: String(oCurrentItem.OpenQuantity),
                            UnitOfMeasure: oCurrentItem.UnitOfMeasure,
                            Plant: oCurrentItem.Plant,
                            StorageLocation: oSub.StorageLocation,
                            StockType: oSub.StockType || "",
                            GoodsMovementType: "101",
                            Batch: oSub.Batch || "",
                            BatchBySupplier: oSub.BatchBySupplier || "",
                            InventoryValuationType: "",
                            AcctAssignmentCategory: "",
                            AcctAssignmentCategoryName: "",
                            Project: "",
                            ProjectDescription: "",
                            InventorySpecialStockType: "",
                            SalesOrder: "",
                            SalesOrderItem: "000000",
                            WBSElement: "",
                            WBSElementDescription: "",
                            Supplier: oCurrentItem.Supplier || "",
                            UnloadingPointName: "",
                            GoodsRecipientName: "",
                            IsReturnsItem: false,
                            SubItem: String(subIdx),
                            ShelfLifeExpirationDate: oSub.ShelfLifeExpirationDate ? this._formatDateForSAP(oSub.ShelfLifeExpirationDate) : null,
                            ManufactureDate: oSub.ManufactureDate ? this._formatDateForSAP(oSub.ManufactureDate) : null,
                            ReferenceLineID: oSub.ReferenceLineID || "000000"
                        });
                    }.bind(this));
                } else {
                    var sQtyToPost = oCurrentItem.QuantityInEntryUnit;
                    if (!sQtyToPost || isNaN(parseFloat(sQtyToPost)) || parseFloat(sQtyToPost) <= 0) {
                        aSkippedItems.push(sItemKey);
                        return;
                    }

                    aHeaderItems.push({
                        Material: oCurrentItem.Material,
                        InboundDelivery: oCurrentItem.InboundDelivery,
                        DeliveryDocumentItem: oCurrentItem.DeliveryDocumentItem,
                        DocumentItemText: "",
                        QuantityInEntryUnit: String(sQtyToPost),
                        EntryUnit: oCurrentItem.EntryUnit,
                        CreateSerialNoAutomatic: false,
                        OpenQuantity: String(oCurrentItem.OpenQuantity),
                        UnitOfMeasure: oCurrentItem.UnitOfMeasure,
                        Plant: oCurrentItem.Plant,
                        StorageLocation: oCurrentItem.StorageLocation,
                        StockType: oCurrentItem.StockType || "",
                        GoodsMovementType: "101",
                        Batch: oCurrentItem.Batch || "",
                        BatchBySupplier: oCurrentItem.BatchBySupplier || "",
                        InventoryValuationType: "",
                        AcctAssignmentCategory: "",
                        AcctAssignmentCategoryName: "",
                        Project: "",
                        ProjectDescription: "",
                        InventorySpecialStockType: "",
                        SalesOrder: "",
                        SalesOrderItem: "000000",
                        WBSElement: "",
                        WBSElementDescription: "",
                        Supplier: oCurrentItem.Supplier || "",
                        UnloadingPointName: "",
                        GoodsRecipientName: "",
                        IsReturnsItem: false,
                        SubItem: "0",
                        ShelfLifeExpirationDate: oCurrentItem.ShelfLifeExpirationDate ? this._formatDateForSAP(oCurrentItem.ShelfLifeExpirationDate) : null,
                        ManufactureDate: oCurrentItem.ManufactureDate ? this._formatDateForSAP(oCurrentItem.ManufactureDate) : null,
                        ReferenceLineID: "000000"
                    });
                }
            }.bind(this));

            if (aHeaderItems.length === 0) {
                sap.ui.core.BusyIndicator.hide();
                MessageToast.show("No valid items to post");
                return;
            }

            var oPayload = {
                InboundDelivery: this._doc,
                DocumentDate: this._formatDateForSAP(oHeader.DocumentDate),
                PostingDate: this._formatDateForSAP(oHeader.PostingDate),
                SourceOfGR: "PURORD",
                DeliveryDocumentByVendor: "",
                MaterialDocumentHeaderText: "",
                Temp_Key: this._doc + "GR" +
                    this._formatDateForKey(oHeader.PostingDate) +
                    this._formatTimeForKey(),
                BillOfLading: "",
                VersionForPrintingSlip: "0",
                Header2Items: aHeaderItems,
                Header2Refs: [{}]
            };

            oModel.create("/GR4PO_DL_Headers", oPayload, {
                success: function (oData, oResponse) {
                    sap.ui.core.BusyIndicator.hide();

                    var oUI = this.getOwnerComponent().getModel("ui");
                    if (oUI) {
                        oUI.setProperty("/scannedItems", {});
                        oUI.setProperty("/scanStatus", "INIT");
                        oUI.setProperty("/postEnabled", false);
                    }

                    this.getOwnerComponent().setModel(null, "allDistributions");
                    this.getOwnerComponent().setModel(null, "GR_HEADER");
                    this.getOwnerComponent().setModel(null, "distribution");

                    this._bItemsLoaded = false;
                    this._aItems = null;
                    this._sItemPath = null;

                    this._showSuccessMessage(oResponse);
                }.bind(this),
                error: function (oError) {
                    sap.ui.core.BusyIndicator.hide();
                    var sErrorMsg = this._parseSapMessage(oError);
                    sap.m.MessageBox.error(sErrorMsg, { title: "Posting Failed" });
                }.bind(this)
            });
        },

        onList: function () {
            this._saveItemData();
            this.getOwnerComponent().getRouter().navTo("GRItemList", { doc: this._doc });
        },

        onBack: function () {
            var oUI = this.getOwnerComponent().getModel("ui");
            var mScanned = oUI ? oUI.getProperty("/scannedItems") : {};
            var iScannedCount = Object.keys(mScanned || {}).length;

            if (iScannedCount > 0) {
                sap.m.MessageBox.warning(
                    "You have " + iScannedCount + " scanned item(s) that haven't been posted. Do you want to exit without posting?",
                    {
                        title: "Unsaved Data",
                        actions: [sap.m.MessageBox.Action.YES, sap.m.MessageBox.Action.NO],
                        emphasizedAction: sap.m.MessageBox.Action.NO,
                        onClose: function (oAction) {
                            if (oAction === sap.m.MessageBox.Action.YES) {
                                this._performBack();
                            }
                        }.bind(this)
                    }
                );
            } else {
                this._performBack();
            }
        },

        _performBack: function () {
            console.log("Back pressed - navigating to GRItemList");
            var sDoc = this._doc;

            if (!sDoc) {
                sap.m.MessageToast.show("Document missing. Cannot navigate.");
                return;
            }

            this._bItemsLoaded = false;
            this._aItems = null;
            this._sItemPath = null;
            this._doc = null;
            this._startIndex = 0;

            var oUI = this.getOwnerComponent().getModel("ui");
            if (oUI) {
                oUI.setProperty("/scannedItems", {});
                oUI.setProperty("/itemStates", {});
                oUI.setProperty("/scanStatus", "INIT");
                oUI.setProperty("/postEnabled", false);
                oUI.setProperty("/index", 0);
            }

            this.getOwnerComponent().setModel(null, "allDistributions");
            this.getOwnerComponent().setModel(null, "GR_HEADER");
            this.getOwnerComponent().setModel(null, "distribution");

            this.getView().unbindElement("MMIM_GR4PO_DL_SRV");

            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            if (oModel) {
                oModel.resetChanges();
                oModel.refresh(true);
            }

            this.getOwnerComponent().getRouter().navTo("GRItemList", {
                doc: sDoc
            });
        },

        _parseSapMessage: function (oError) {
            try {
                var mHeaders = oError?.response?.headers || {};
                for (var k in mHeaders) {
                    if (k.toLowerCase() === "sap-message") {
                        return JSON.parse(mHeaders[k]).message;
                    }
                }

                var sBody = oError?.responseText;
                if (sBody) {
                    var oBody = JSON.parse(sBody);
                    if (oBody.error?.message?.value) return oBody.error.message.value;
                    var aDetails = oBody.error?.innererror?.errordetails;
                    if (aDetails && aDetails.length) return aDetails[0].message;
                }
            } catch (e) {}

            return "Posting failed";
        },

        onViewDistributionDetails: function () {
            var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");
            if (!oAllDistributions || !oAllDistributions.getData()) {
                MessageToast.show("No distribution found");
                return;
            }

            var iCurrentIndex = this._oUI.getProperty("/index");
            var sItemKey = this._aItems[iCurrentIndex].DeliveryDocumentItem;
            var mAllDist = oAllDistributions.getData();
            var oData = mAllDist[sItemKey];

            if (!oData || !oData.subItems || !oData.subItems.length) {
                MessageToast.show("No distribution splits found for this item");
                return;
            }

            if (!this._oDistDialog) {
                this._oDistDialog = new sap.m.Dialog({
                    title: "Distribution Splits",
                    contentWidth: "500px",
                    contentHeight: "400px",
                    resizable: true,
                    draggable: true,
                    content: [
                        new sap.m.List({
                            id: this.createId("distDetailsList"),
                            headerText: "Total Quantity: " + (oData.header?.TotalQty || ""),
                            items: []
                        })
                    ],
                    buttons: [
                        new sap.m.Button({
                            type: "Emphasized",
                            icon: "sap-icon://edit",
                            press: function () {
                                this._oDistDialog.close();
                                this.onOpenDistribution();
                            }.bind(this)
                        }),
                        new sap.m.Button({
                            type: "Reject",
                            icon: "sap-icon://delete",
                            press: function () {
                                this._oDistDialog.close();
                                this._confirmClearDistribution();
                            }.bind(this)
                        }),
                        new sap.m.Button({
                            text: "Close",
                            press: function () {
                                this._oDistDialog.close();
                            }.bind(this)
                        })
                    ]
                });

                this.getView().addDependent(this._oDistDialog);
            }

            var oList = sap.ui.getCore().byId(this.createId("distDetailsList"));
            if (oList) {
                oList.destroyItems();
                oList.setHeaderText("Total Quantity: " + (oData.header?.TotalQty || "N/A"));

                oData.subItems.forEach(function (oSub, idx) {
                    var aParts = [];
                    if (oSub.QuantityInEntryUnit) aParts.push("Qty: " + oSub.QuantityInEntryUnit);
                    if (oSub.StorageLocation) aParts.push("SLoc: " + oSub.StorageLocation);
                    if (oSub.StockType) aParts.push("Stock: " + oSub.StockType);
                    if (oSub.Batch) aParts.push("Batch: " + oSub.Batch);

                    oList.addItem(new sap.m.StandardListItem({
                        title: "Split " + (idx + 1),
                        description: aParts.join(" | "),
                        icon: "sap-icon://inventory",
                        type: "Active"
                    }));
                });
            }

            this._oDistDialog.open();
        },

        _confirmClearDistribution: function () {
            sap.m.MessageBox.confirm(
                "Are you sure you want to clear all distribution splits? This action cannot be undone.",
                {
                    title: "Clear Distribution",
                    icon: sap.m.MessageBox.Icon.WARNING,
                    actions: [sap.m.MessageBox.Action.YES, sap.m.MessageBox.Action.NO],
                    emphasizedAction: sap.m.MessageBox.Action.NO,
                    onClose: function (oAction) {
                        if (oAction === sap.m.MessageBox.Action.YES) {
                            var iCurrentIndex = this._oUI.getProperty("/index");
                            var sItemKey = this._aItems[iCurrentIndex].DeliveryDocumentItem;

                            var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");
                            if (oAllDistributions) {
                                var mAllDist = oAllDistributions.getData();
                                delete mAllDist[sItemKey];
                                oAllDistributions.setData(mAllDist);
                            }

                            this._oUI.setProperty("/hasDistribution", false);
                            MessageToast.show("Distribution splits cleared");
                            this._updateDistributionButton();
                            this._updateDistributionStrip();

                            var oInput = this.byId("inpDeliveredQty");
                            if (oInput) oInput.setValue("");
                        }
                    }.bind(this)
                }
            );
        },

        _updateDistributionButton: function () {
            var oButton = this.byId("btnDistribution");
            if (!oButton) return;

            var iCurrentIndex = this._oUI.getProperty("/index");
            if (!this._aItems || !this._aItems[iCurrentIndex]) return;

            var sItemKey = this._aItems[iCurrentIndex].DeliveryDocumentItem;
            var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");

            if (oAllDistributions) {
                var mAllDist = oAllDistributions.getData();
                var oDistData = mAllDist[sItemKey];
                if (oDistData && oDistData.subItems && oDistData.subItems.length > 0) {
                    oButton.setType("Emphasized");
                    return;
                }
            }

            oButton.setType("Default");
        },

        _updateDistributionStrip: function () {
            var oStrip = this.byId("distributionInfoStrip");
            if (!oStrip) return;

            var iCurrentIndex = this._oUI.getProperty("/index");
            if (!this._aItems || !this._aItems[iCurrentIndex]) {
                oStrip.setVisible(false);
                return;
            }

            var sItemKey = this._aItems[iCurrentIndex].DeliveryDocumentItem;
            var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");

            if (oAllDistributions) {
                var mAllDist = oAllDistributions.getData();
                var oDistData = mAllDist[sItemKey];
                if (oDistData && oDistData.subItems && oDistData.subItems.length > 0) {
                    oStrip.setText("✓ Item has " + oDistData.subItems.length + " distribution splits configured");
                    oStrip.setVisible(true);
                    return;
                }
            }

            oStrip.setVisible(false);
        },

        _syncDeliveredQtyFromInput: function () {
            var oInput = this.byId("inpDeliveredQty");
            if (!oInput) return;
            var sValue = oInput.getValue()?.trim();
            if (!sValue) return;
            var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            oModel.setProperty(this._sItemPath + "/QuantityInEntryUnit", sValue);
        },

        _validateProductionDate: function () {
            var oCtx = this.getView().getBindingContext("MMIM_GR4PO_DL_SRV");
            if (!oCtx) return true;

            var oItem = oCtx.getObject();

            var iCurrentIndex = this._oUI.getProperty("/index");
            var oFullItem = this._aItems && this._aItems[iCurrentIndex];
            var sBatchControl = oFullItem ? this._getBatchControl(oFullItem) : "00000";
            var bIsBatchManaged = (sBatchControl !== "00000");

            if (!bIsBatchManaged) return true;

            var oItemState = this._getItemState(oItem.DeliveryDocumentItem);
            var bHasManufactureDate = !!oItem.ManufactureDate ||
                !!(oItemState && oItemState.savedData && oItemState.savedData.ManufactureDate);

            if (!bHasManufactureDate) {
                var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");
                if (oAllDistributions) {
                    var mAllDist = oAllDistributions.getData() || {};
                    var oDistData = mAllDist[oItem.DeliveryDocumentItem];
                    if (oDistData && oDistData.subItems && oDistData.subItems.length > 0) {
                        bHasManufactureDate = oDistData.subItems.every(function (oSub) {
                            return !!oSub.ManufactureDate;
                        });
                    }
                }
            }

            if (!bHasManufactureDate) {
                sap.m.MessageBox.warning(
                    "Production Date is mandatory for batch-managed items. Please enter the Production Date before proceeding.",
                    {
                        title: "Production Date Missing",
                        actions: [sap.m.MessageBox.Action.OK],
                        emphasizedAction: sap.m.MessageBox.Action.OK
                    }
                );
                return false;
            }

            return true;
        }
    });
});