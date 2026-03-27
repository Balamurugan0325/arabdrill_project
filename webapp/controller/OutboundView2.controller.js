sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast"
], function (Controller, BarcodeScanner, MessageToast) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.OutboundView2", {

        onInit: function () {
            this._iIndex = 0;
            this._iTotal = 0;
            this._bScanCompleted = false;

            sap.ui.core.UIComponent
                .getRouterFor(this)
                .getRoute("RouteOBDView2")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            this._sDelivery = oEvent.getParameter("arguments").outboundid;

            
            var oCtxModel = sap.ui.getCore().getModel("OBDContext");
            oCtxModel.setProperty("/delivery", this._sDelivery);

            if (oCtxModel && oCtxModel.getProperty("/postingDate")) {
                this._postingDate = oCtxModel.getProperty("/postingDate");
            } else {
                this._postingDate = new Date(); 
            }

            if (oCtxModel && oCtxModel.getProperty("/jumpIndex") !== undefined) {
                this._iIndex = oCtxModel.getProperty("/jumpIndex");
                oCtxModel.setProperty("/jumpIndex", undefined); 
            } else {
                this._iIndex = 0;
            }
            this._loadItem();
            console.log(this._postingDate);
        },

        _loadItem: function () {
            var oModel = this.getOwnerComponent().getModel("ZSB_OUTBOUNDDELIVERY");
            var that = this;

            oModel.read(
                "/ZR_OUTBOUNDDELIVERY('" + this._sDelivery + "')/to_OBDitem",
                {
                    urlParameters: {
                        "$skip": this._iIndex,
                        "$top": 1,
                        "$inlinecount": "allpages",
                        "$select": [
                            "Item",
                            "Material",
                            "Batch",
                            "MaterialName",
                            "Plant",
                            "PlantName",
                            "StorageLocation",
                            "StorageLocationName",
                            "MovementType",
                            "ActualDeliveryQuantity",
                            "PickQuantity",
                            "Unit",
                            "OutboundDeliveryNumber"
                        ].join(",")
                    },
                    success: function (oData) {

                        if (!oData.results.length) {
                            MessageToast.show("All items completed");
                            return;
                        }

                        that._oItem = oData.results[0];
                        that._iTotal = parseInt(oData.__count || 0, 10);

                        that._bindItem();
                    },
                    error: function () {
                        MessageToast.show("Failed to load item");
                    }
                }
            );
        },

        _bindItem: function () {
            var oItem = this._oItem;

            this.byId("devNo").setText(
                "Delivery :" + oItem.OutboundDeliveryNumber
            );

            this.byId("idDevCount").setText("Items" + " " +
                (this._iIndex + 1) + " / " + this._iTotal
            );

            this.byId("itemId").setText(oItem.Item);
            this.byId("matInp").setValue(oItem.Material);
            this.byId("batchInp").setValue(oItem.Batch);
            this.byId("desMat").setText(oItem.MaterialName);

            this.byId("iMat").setValue("");
            this.byId("ibatch").setValue("");
            this.byId("boxDetails").setVisible(false);
            this.byId("idPQty").setEnabled(true);
            this.byId("idBtnNxt").setEnabled(true);
            this.byId("idBtnSave").setEnabled(true);
            this.byId("idBtnPost").setEnabled(true);
            this.byId("idBtnList").setEnabled(true);

            if (oItem.Batch) {
                this.byId("boxBatch").setVisible(true);
                this.byId("lblBatch").setVisible(true);
            } else {
                this.byId("boxBatch").setVisible(false);
                this.byId("lblBatch").setVisible(false);
            }

            this._bScanCompleted = false;

            this.byId("iMat").focus();
            this._scanMaterial();
        },

        _scanMaterial: function () {
            var that = this;

            BarcodeScanner.scan(
                function (oResult) {
                    if (oResult.cancelled) {
                        return;
                    }

                    that.byId("iMat").setValue(oResult.text);

                    that._validateMaterial(oResult.text);
                },
                function () {
                    MessageToast.show("Scanner error");
                }
            );
        },

        _validateMaterial: function (sMat) {
            var that = this;

            if (sMat === this._oItem.Material) {
                this.byId("iMat").setValue(sMat);
                MessageToast.show("Material scanned successfully");

                if (this._oItem.Batch) {
                    this.byId("ibatch").setValue("");
                    this.byId("ibatch").focus();

                    setTimeout(function () {
                        that._scanBatch();
                    }, 300);
                } else {
                    this._showDetails();
                }

            } else {
                this.byId("iMat").setValue(sMat);
                MessageToast.show("Invalid Material");

                setTimeout(function () {
                    that.byId("iMat").setValue("");
                    that.byId("iMat").focus();
                    that._scanMaterial();
                }, 300);
            }
        },

        _scanBatch: function () {
            var that = this;

            BarcodeScanner.scan(
                function (oResult) {
                    if (oResult.cancelled) {
                        return;
                    }

                    that.byId("ibatch").setValue(oResult.text);

                    that._validateBatch(oResult.text);
                },
                function () {
                    MessageToast.show("Batch scanner error");
                }
            );
        },

       _validateBatch: function (sBatch) {
            var that = this;

            if (sBatch === this._oItem.Batch) {
                this.byId("ibatch").setValue(sBatch);
                MessageToast.show("Batch scanned successfully");
                this._showDetails();
            } else {
                this.byId("ibatch").setValue(sBatch);
                MessageToast.show("Invalid Batch");

                setTimeout(function () {
                    that.byId("ibatch").setValue("");
                    that.byId("ibatch").focus();
                    that._scanBatch();
                }, 300);
            }
        },

        onMaterialEnter: function (oEvent) {
            var sValue = oEvent.getSource().getValue();
            this._validateMaterial(sValue);
        },

        onBatchEnter: function (oEvent) {
            var sValue = oEvent.getSource().getValue();
            this._validateBatch(sValue);
        },

        _showDetails: function () {
            var oItem = this._oItem;
            var sUnit = oItem.Unit || "";

            var sPlantText = oItem.PlantName;
            if (oItem.Plant && oItem.Plant.trim() !== "") {
                sPlantText += " (" + oItem.Plant + ")";
            }
            this.byId("idPlant").setText(sPlantText);
            var sSlocText = oItem.StorageLocationName;
            if (oItem.StorageLocation && oItem.StorageLocation.trim() !== "") {
                sSlocText += " (" + oItem.StorageLocation + ")";
            }
            this.byId("idStloc").setText(sSlocText);
            this.byId("idMtype").setText(oItem.MovementType);
            this.byId("idDQty").setText(oItem.ActualDeliveryQuantity + " " + sUnit);
            // this.byId("idIQty").setText(oItem.IssuedQuantity + " " + sUnit);
            this.byId("idPQty").setValue(oItem.PickQuantity);
            this.byId("idPUnit").setText(sUnit);

            this.byId("boxDetails").setVisible(true);
            this._bScanCompleted = true;
        },

        onCancel:function(){
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteOBDView1");
        },

        onSave: function () {

            if (!this._bScanCompleted) {
                MessageToast.show("Please complete the scan first");
                return;
            }
            
            var oModel = this.getOwnerComponent().getModel("ZSB_OUTBOUNDDELIVERY");
            var oItem = this._oItem;

            var fPickQty = parseFloat(this.byId("idPQty").getValue());
            var fActualQty = parseFloat(oItem.ActualDeliveryQuantity);

            
            if (fPickQty !== fActualQty) {
                sap.m.MessageBox.error("Pick Quantity and Delivery Quantity are not equal");
                return;
            }

        
            var sPickQty = fPickQty.toFixed(3); 

            var sItemPath =
                "/ZI_OUTBOUNDDLVITEM_TP(" +
                "OutboundDeliveryNumber='" + oItem.OutboundDeliveryNumber + "'," +
                "Item='" + oItem.Item + "'" +
                ")";

            var oItemPayload = {
                PickQuantity: sPickQty
            };

            oModel.update(sItemPath, oItemPayload, {
                method: "MERGE",
                success: function () {
                    sap.m.MessageBox.success("Pick quantity saved");
                },
                error: function (oError) {
                    let sErr = "Failed to save item quantity";

                try {
                    sErr = JSON.parse(oError.responseText).error.message.value;
                } catch (e) {}

                sap.m.MessageBox.success(sErr);
                }
            });
        },

        _updatePostingDate: function () {
            var that = this;

            return new Promise(function (resolve, reject) {

                var oModel = that.getOwnerComponent().getModel("ZSB_OUTBOUNDDELIVERY");
                var oCtxModel = sap.ui.getCore().getModel("OBDContext");
                var oPostingDate = oCtxModel.getProperty("/postingDate");

                var sHeaderPath =
                    "/ZR_OUTBOUNDDELIVERY('" + that._sDelivery + "')";

                var oHeaderPayload = {
                    PostingDate: oPostingDate
                };

                oModel.update(sHeaderPath, oHeaderPayload, {
                    method: "MERGE",
                    success: function () {
                        console.log("Posting Date MERGE success");
                        resolve();
                    },
                    error: function (oError) {
                        let sErr = "Posting Date update failed";

                    try {
                        sErr = JSON.parse(oError.responseText).error.message.value;
                    } catch (e) {}

                    reject(sErr);
                    }
                });
            });
        },

       onPost: function () {
            var that = this;
            var oModel = this.getOwnerComponent().getModel("ZSB_OUTBOUNDDELIVERY");
            // if (this._iIndex + 1 < this._iTotal) {
            //     sap.m.MessageBox.error(
            //         "Items pending for scan. Please complete all items before posting."
            //     );
            //     return; 
            // }

            oModel.read(
                "/ZR_OUTBOUNDDELIVERY('" + this._sDelivery + "')/to_OBDitem",
                {
                    success: function (oData) {
                        var aItems = oData.results || [];

                        var bPending = aItems.some(function (o) {
                            return (
                                parseFloat(o.PickQuantity || 0) !==
                                parseFloat(o.ActualDeliveryQuantity || 0)
                            );
                        });

                        if (bPending) {
                            sap.m.MessageBox.error(
                                "Items pending for scan. Please complete all items before posting."
                            );
                            return;
                        }

                        sap.m.MessageBox.confirm(
                            "Do you want to post this delivery?",
                            {
                                title: "Confirm GI Post",
                                actions: [
                                    sap.m.MessageBox.Action.YES,
                                    sap.m.MessageBox.Action.NO
                                ],
                                emphasizedAction: sap.m.MessageBox.Action.YES,

                                onClose: function (sAction) {
                                    if (sAction === sap.m.MessageBox.Action.YES) {
                                        that._updatePostingDate()
                                            .then(function () {
                                                that._callPostGI();
                                            })
                                            .catch(function (sError) {
                                                sap.m.MessageToast.show(
                                                    sError || "Posting Date update failed"
                                                );
                                            });
                                    }
                                }
                            }
                        );
                    },
                    error: function () {
                        sap.m.MessageToast.show("Failed to validate items");
                    }
                }
            );
        },

       _callPostGI: function () {
        var oModel = this.getOwnerComponent().getModel("ZSB_OUTBOUNDDELIVERY");
        var that = this;

        oModel.callFunction("/PostGI", {
            method: "POST",
            urlParameters: {
                OutboundDeliveryNumber: that._sDelivery   
            },
            success: function (oData, oResponse) {
                let sMsg = "";
                let bIsError = false;

                if (oResponse && oResponse.headers && oResponse.headers["sap-message"]) {
                    try {
                        const oSapMsg = JSON.parse(oResponse.headers["sap-message"]);
                        sMsg = oSapMsg.message || "";
                        
                        if (oSapMsg.severity === "error" || oSapMsg.code === "error") {
                            bIsError = true;
                        }
                        
                        if (sMsg.toLowerCase().includes("not created") || 
                            sMsg.toLowerCase().includes("failed") ||
                            sMsg.toLowerCase().includes("error")) {
                            bIsError = true;
                        }
                    } catch (e) {
                        console.error("Error parsing sap-message:", e);
                    }
                }

                if (!sMsg && oData) {
                    if (oData.Type === "E" || oData.Severity === "error") {
                        bIsError = true;
                        sMsg = oData.Message || "GI Post Failed";
                    }
                }

                if (!sMsg) {
                    sMsg = "GI Posted Successfully";
                }

                  if (bIsError) {
                    sap.m.MessageBox.error(sMsg, {
                        onClose: function () {
                            that._disableAfterPost();
                            sap.ui.core.UIComponent
                                .getRouterFor(that)
                                .navTo("RouteOBDView1");
                        }
                    });
                } else {
                    sap.m.MessageBox.success(sMsg, {
                        onClose: function () {
                            that._disableAfterPost();
                            sap.ui.core.UIComponent
                                .getRouterFor(that)
                                .navTo("RouteOBDView1");
                        }
                    });
                }
            },
            error: function (oError) {
                let sErr = "GI Post Failed";

                try {
                    sErr = JSON.parse(oError.responseText).error.message.value;
                } catch (e) {
                    console.error("Error parsing error response:", e);
                }

                sap.m.MessageBox.error(sErr, {
                    onClose: function () {
                        that._disableAfterPost();
                        sap.ui.core.UIComponent
                            .getRouterFor(that)
                            .navTo("RouteOBDView1");
                    }
                });
            }
        });
    },

        _disableAfterPost: function () {
            this.byId("idPQty").setEnabled(false);
            this.byId("idBtnNxt").setEnabled(false);
            this.byId("idBtnSave").setEnabled(false);
            this.byId("idBtnPost").setEnabled(false);
            this.byId("idBtnList").setEnabled(false);
        },

        onNextItem: function () {
            var that = this;

            // if (this._iIndex + 1 >= this._iTotal) {
            //     MessageToast.show("No more items");
            //     return;
            // }

            var sPickQtyVal = this.byId("idPQty").getValue();

            if (sPickQtyVal !== "" && sPickQtyVal !== null) {

                var oModel = this.getOwnerComponent().getModel("ZSB_OUTBOUNDDELIVERY");
                var oItem = this._oItem;

                var fPickQty = parseFloat(sPickQtyVal);
                var fActualQty = parseFloat(oItem.ActualDeliveryQuantity);

                if (fPickQty !== fActualQty) {
                    MessageToast.show("Pick Quantity and Delivery Quantity are not equal");
                    return;
                }

                var sPickQty = fPickQty.toFixed(3);

                var sItemPath =
                    "/ZI_OUTBOUNDDLVITEM_TP(" +
                    "OutboundDeliveryNumber='" + oItem.OutboundDeliveryNumber + "'," +
                    "Item='" + oItem.Item + "'" +
                    ")";

                oModel.update(sItemPath, { PickQuantity: sPickQty }, {
                    method: "MERGE",
                    success: function () {
                        // MessageToast.show("Item quantity saved");

                        that._iIndex++;
                        that._loadItem();
                    },
                    error: function (oError) {
                        let sErr = "Failed to save item quantity";
                        try {
                            sErr = JSON.parse(oError.responseText).error.message.value;
                        } catch (e) {}
                        MessageToast.show(sErr);
                    }
                });

            } else {
                if (this._iIndex + 1 >= this._iTotal) {
                MessageToast.show("No more items");
                return;
            }
                this._iIndex++;
                this._loadItem();
            }
        },

        onList: function () {
            sap.ui.core.UIComponent
                .getRouterFor(this)
                .navTo("RouteOBDView3", {
                    outboundid: this._sDelivery
                });
        },

        onMaterialLiveChange: function (oEvent) {
            var sVal = oEvent.getSource().getValue();
            if (!sVal) { return; }

            if (sVal === this._oItem.Material) {
                this._validateMaterial(sVal);
            }
        },

        onBatchLiveChange: function (oEvent) {
            var sVal = oEvent.getSource().getValue();
            if (!sVal) { return; }

            if (sVal === this._oItem.Batch) {
                this._validateBatch(sVal);
            }
        }

    });
});
