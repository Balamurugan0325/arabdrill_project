sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast",
    "sap/m/MessageStrip",
], function (Controller, JSONModel, BarcodeScanner, MessageToast, MessageStrip) {

    return Controller.extend("managephysicalinventorycount.controller.GRItemList", {

        onInit: function () {
            this.getOwnerComponent()
                .getRouter()
                .getRoute("GRItemList")
                .attachPatternMatched(this._onMatched, this);
        },

        _onMatched: function (oEvent) {
            this._doc = oEvent.getParameter("arguments").doc;

            var oUI = this.getOwnerComponent().getModel("ui");
            var mScanned = oUI ? oUI.getProperty("/scannedItems") || {} : {};
            var mItemStates = oUI ? oUI.getProperty("/itemStates") || {} : {};
            var sMaterial = oUI ? oUI.getProperty("/scannedMaterial") : "";

            if (oUI) {
                oUI.setProperty("/scannedMaterial", "");
            }

            console.log("GRItemList - scannedItems:", JSON.stringify(mScanned));
            console.log("GRItemList - itemStates:", JSON.stringify(mItemStates));

            var oOData = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            oOData.setRefreshAfterChange(true);

            oOData.read(
                "/GR4PO_DL_Headers(InboundDelivery='" + this._doc + "',SourceOfGR='PURORD')/Header2Items",
                {
                    urlParameters: { "$format": "json" },
                    success: function (oData) {
                        var mItemStates = oUI ? oUI.getProperty("/itemStates") || {} : {};
                        var aFiltered = oData.results.filter(function (oItem) {
                            return !sMaterial || oItem.Material === sMaterial;
                        });

                        var aItems = aFiltered.map(function (oItem) {
                            var iOriginalIndex = oData.results.findIndex(function (o) {
                                return o.DeliveryDocumentItem === oItem.DeliveryDocumentItem;
                            });
                            var fOpenQty = parseFloat(oItem.OpenQuantity);
                            var bScanned = !!mScanned[oItem.DeliveryDocumentItem];

                            if (!bScanned && mItemStates[oItem.DeliveryDocumentItem]) {
                                bScanned = !!mItemStates[oItem.DeliveryDocumentItem].isScanned;
                            }

                            var oItemState = mItemStates[oItem.DeliveryDocumentItem];
                            var sRecvQty = (oItemState && oItemState.savedData && oItemState.savedData.QuantityInEntryUnit)
                                ? oItemState.savedData.QuantityInEntryUnit
                                : (oItem.QuantityInEntryUnit || "");

                            console.log("Item:", oItem.DeliveryDocumentItem,
                                "inScannedItems:", !!mScanned[oItem.DeliveryDocumentItem],
                                "inItemStates:", !!(mItemStates[oItem.DeliveryDocumentItem] && mItemStates[oItem.DeliveryDocumentItem].isScanned),
                                "final bScanned:", bScanned,
                                "ReceivingQty:", sRecvQty);

                            var sStatus = "Pending";
                            if (fOpenQty === 0) {
                                sStatus = "Completed";
                            } else if (bScanned) {
                                sStatus = "Scanned";
                            }

                            return {
                                index: iOriginalIndex,
                                InboundDelivery: oItem.InboundDelivery,
                                DeliveryDocumentItem: oItem.DeliveryDocumentItem,
                                Material: oItem.Material,
                                MaterialName: oItem.MaterialName,
                                Plant: oItem.Plant,
                                StorageLocation: oItem.StorageLocation,
                                Supplier: oItem.Supplier,
                                OpenQuantity: oItem.OpenQuantity,
                                QuantityInEntryUnit: sRecvQty,
                                UnitOfMeasure: oItem.UnitOfMeasure,
                                scanned: bScanned,
                                status: sStatus,
                                statusState: sStatus === "Completed" ? "Success" :
                                    sStatus === "Scanned" ? "Warning" : "None"
                            };
                        });

                        console.log("List items loaded:", aItems.length);
                        this.getView().setModel(new JSONModel({ items: aItems }), "list");
                    }.bind(this),
                    error: function () {
                        sap.m.MessageToast.show("Failed to load items");
                    }
                }
            );
        },

        onItemPress: function (oEvent) {
            var oItem = oEvent.getParameter("listItem")
                .getBindingContext("list")
                .getObject();

            this.getOwnerComponent().getRouter().navTo("GRCommon1", {
                doc: this._doc,
                index: oItem.index
            });
        },

        onBack: function () {
            var oUI = this.getOwnerComponent().getModel("ui");
            if (oUI) {
                oUI.setProperty("/scannedMaterial", "");
            }
            // No flag needed — _sNavSource is still "LIST" in PostGRForPurDoc
            // so _onRouteMatched will correctly restore the header (mid-flow back)
            this.getOwnerComponent().getRouter().navTo("RouteView6");
        },

        onPost: function () {
            var oUI = this.getOwnerComponent().getModel("ui");
            var mScanned = oUI ? oUI.getProperty("/scannedItems") || {} : {};

            if (!Object.keys(mScanned).length) {
                MessageToast.show("No items scanned");
                return;
            }

            sap.m.MessageBox.confirm("Post all scanned items?", {
                title: "Confirm",
                actions: [sap.m.MessageBox.Action.OK, sap.m.MessageBox.Action.CANCEL],
                emphasizedAction: sap.m.MessageBox.Action.OK,
                onClose: function (sAction) {
                    if (sAction === sap.m.MessageBox.Action.OK) {
                        this._postFromList();
                    }
                }.bind(this)
            });
        },

        _postFromList: function () {
            var oModel      = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
            var oHeader     = this.getOwnerComponent().getModel("GR_HEADER")?.getData();

            console.log("[GRItemList] _postFromList - GR_HEADER:", JSON.stringify(oHeader));

            if (!oHeader) {
                console.error("[GRItemList] GR_HEADER missing - header missing error will occur");
                MessageToast.show("Header missing");
                return;
            }

            var oUI         = this.getOwnerComponent().getModel("ui");
            var mScanned    = oUI.getProperty("/scannedItems") || {};
            var mItemStates = oUI.getProperty("/itemStates") || {};

            var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");
            var mAllDist = oAllDistributions ? oAllDistributions.getData() : {};

            var aListItems   = this.getView().getModel("list").getProperty("/items") || [];
            var aHeaderItems = [];
            var aSkipped     = [];

            aListItems.forEach(function (oItem) {
                if (!mScanned[oItem.DeliveryDocumentItem]) return;

                var sItemKey  = oItem.DeliveryDocumentItem;
                var oSavedData = (mItemStates[sItemKey] && mItemStates[sItemKey].savedData)
                    ? mItemStates[sItemKey].savedData : {};

                if (mAllDist[sItemKey] && mAllDist[sItemKey].subItems && mAllDist[sItemKey].subItems.length > 0) {
                    mAllDist[sItemKey].subItems.forEach(function (oSub, idx) {
                        aHeaderItems.push({
                            Material: oItem.Material,
                            InboundDelivery: oItem.InboundDelivery,
                            DeliveryDocumentItem: oItem.DeliveryDocumentItem,
                            DocumentItemText: "",
                            QuantityInEntryUnit: String(oSub.QuantityInEntryUnit),
                            EntryUnit: oItem.UnitOfMeasure,
                            CreateSerialNoAutomatic: false,
                            OpenQuantity: String(oItem.OpenQuantity),
                            UnitOfMeasure: oItem.UnitOfMeasure,
                            Plant: oItem.Plant || "",
                            StorageLocation: oSub.StorageLocation || "",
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
                            ShelfLifeExpirationDate: oSub.ShelfLifeExpirationDate
                                ? this._formatDateForSAP(oSub.ShelfLifeExpirationDate) : null,
                            ManufactureDate: oSub.ManufactureDate
                                ? this._formatDateForSAP(oSub.ManufactureDate) : null,
                            ReferenceLineID: oSub.ReferenceLineID || "000000"
                        });
                    }.bind(this));
                } else {
                    var sQty = oItem.QuantityInEntryUnit || (oSavedData && oSavedData.QuantityInEntryUnit);
                    if (!sQty || isNaN(parseFloat(sQty)) || parseFloat(sQty) <= 0) {
                        aSkipped.push(sItemKey);
                        return;
                    }
                    aHeaderItems.push({
                        Material: oItem.Material,
                        InboundDelivery: oItem.InboundDelivery,
                        DeliveryDocumentItem: oItem.DeliveryDocumentItem,
                        DocumentItemText: "",
                        QuantityInEntryUnit: String(sQty),
                        EntryUnit: oItem.UnitOfMeasure,
                        CreateSerialNoAutomatic: false,
                        OpenQuantity: String(oItem.OpenQuantity),
                        UnitOfMeasure: oItem.UnitOfMeasure,
                        Plant: oItem.Plant || "",
                        StorageLocation: oSavedData.StorageLocation || oItem.StorageLocation || "",
                        StockType: oSavedData.StockType || "",
                        GoodsMovementType: "101",
                        Batch: oSavedData.Batch || "",
                        BatchBySupplier: oSavedData.BatchBySupplier || "",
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
                        ShelfLifeExpirationDate: oSavedData.ShelfLifeExpirationDate
                            ? this._formatDateForSAP(oSavedData.ShelfLifeExpirationDate) : null,
                        ManufactureDate: oSavedData.ManufactureDate
                            ? this._formatDateForSAP(oSavedData.ManufactureDate) : null,
                        ReferenceLineID: "000000"
                    });
                }
            }.bind(this));

            if (!aHeaderItems.length) { MessageToast.show("No valid items to post"); return; }

            var oPayload = {
                InboundDelivery: this._doc,
                DocumentDate: this._formatDateForSAP(oHeader.DocumentDate),
                PostingDate: this._formatDateForSAP(oHeader.PostingDate),
                SourceOfGR: "PURORD",
                DeliveryDocumentByVendor: "",
                MaterialDocumentHeaderText: "",
                Temp_Key: this._doc + "GR" +
                    this._formatDateForKey(oHeader.PostingDate) + this._formatTimeForKey(),
                BillOfLading: "",
                VersionForPrintingSlip: "0",
                Header2Items: aHeaderItems,
                Header2Refs: [{}]
            };

            sap.ui.core.BusyIndicator.show(0);

            oModel.create("/GR4PO_DL_Headers", oPayload, {
                success: function (oData, oResponse) {
                    sap.ui.core.BusyIndicator.hide();
                    this._showSuccessMessage(oResponse);
                }.bind(this),
                error: function (oError) {
                    sap.ui.core.BusyIndicator.hide();
                    sap.m.MessageBox.error(this._parseSapMessage(oError), { title: "Posting Failed" });
                }.bind(this)
            });
        },

        // ── THE FIX: set _sNavSource to POST_DONE on the View6 controller ────
        // Called inside fnNavigate BEFORE navTo, so _onRouteMatched sees it first.
        _signalPostDone: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            // Access the already-instantiated View6 controller and call markPostDone()
            // which sets _sNavSource = "POST_DONE" directly — no model flag race condition.
            try {
                var oView6 = oRouter.getView("managephysicalinventorycount.view.PostGRForPurDoc", "XML");
                if (oView6 && oView6.getController) {
                    oView6.getController().markPostDone();
                    console.log("[GRItemList] markPostDone() called on View6 controller");
                    return;
                }
            } catch (e) {
                console.warn("[GRItemList] Could not get View6 controller directly:", e.message);
            }
            // Fallback: component model flag (PostGRForPurDoc._onRouteMatched must read this)
            this.getOwnerComponent().setModel(
                new JSONModel({ postDone: true }), "GR_NAV_FLAG"
            );
        },

        _showSuccessMessage: function (oResponse) {
            var sSapMessage;
            if (oResponse && oResponse.headers) {
                Object.keys(oResponse.headers).forEach(function (sKey) {
                    if (sKey.toLowerCase() === "sap-message") { sSapMessage = oResponse.headers[sKey]; }
                });
            }

            var sMessage  = "Posted successfully";
            var sSeverity = "success";

            if (sSapMessage) {
                try {
                    var oMsg = JSON.parse(sSapMessage);
                    if (oMsg.message) sMessage = oMsg.message;
                    if (oMsg.severity) sSeverity = oMsg.severity.toLowerCase();
                    if (oMsg.details && oMsg.details.length > 0) {
                        for (var i = 0; i < oMsg.details.length; i++) {
                            if (oMsg.details[i].severity &&
                                oMsg.details[i].severity.toLowerCase() === "error") {
                                sSeverity = "error";
                                if (oMsg.details[i].message) sMessage = oMsg.details[i].message;
                                break;
                            }
                        }
                    }
                } catch (e) { console.error("Error parsing SAP message:", e); }
            }

            var fnNavigate = function () {
                // 1. Clean up all session state
                var oUI = this.getOwnerComponent().getModel("ui");
                if (oUI) {
                    oUI.setProperty("/scannedItems", {});
                    oUI.setProperty("/itemStates", {});
                    oUI.setProperty("/scanStatus", "INIT");
                    oUI.setProperty("/postEnabled", false);
                }
                this.getOwnerComponent().setModel(null, "allDistributions");
                this.getOwnerComponent().setModel(null, "GR_HEADER");
                this.getOwnerComponent().setModel(null, "distribution");

                // 2. ── KEY FIX ── Signal POST_DONE BEFORE navTo fires _onRouteMatched.
                //    This overrides the stale "LIST" value that _sNavSource has
                //    from when the user first pressed the List button.
                this._signalPostDone();

                // 3. Navigate — _onRouteMatched will now see POST_DONE and reset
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

        _formatDateForSAP: function (vDate) {
            var oDate;
            if (vDate instanceof Date) { oDate = vDate; }
            else if (typeof vDate === "string" && vDate.includes("-")) {
                var p = vDate.split("-");
                oDate = p.length === 3
                    ? new Date(parseInt(p[2]), parseInt(p[1]) - 1, parseInt(p[0]))
                    : new Date(vDate);
            } else { oDate = new Date(vDate || undefined); }
            if (isNaN(oDate.getTime())) oDate = new Date();
            return oDate.getFullYear() + "-" +
                String(oDate.getMonth() + 1).padStart(2, "0") + "-" +
                String(oDate.getDate()).padStart(2, "0") + "T00:00:00";
        },

        _formatDateForKey: function (vDate) {
            var oDate;
            if (vDate instanceof Date) { oDate = vDate; }
            else if (typeof vDate === "string" && vDate.includes("-")) {
                var p = vDate.split("-");
                oDate = p.length === 3
                    ? new Date(parseInt(p[2]), parseInt(p[1]) - 1, parseInt(p[0]))
                    : new Date(vDate);
            } else { oDate = new Date(vDate || undefined); }
            if (isNaN(oDate.getTime())) oDate = new Date();
            return String(oDate.getDate()).padStart(2, "0") +
                String(oDate.getMonth() + 1).padStart(2, "0") +
                oDate.getFullYear();
        },

        _formatTimeForKey: function () {
            var n = new Date();
            return String(n.getHours()).padStart(2, "0") +
                String(n.getMinutes()).padStart(2, "0") +
                String(n.getSeconds()).padStart(2, "0");
        }
    });
});