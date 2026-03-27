sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageBox"
], function (Controller, BarcodeScanner, MessageToast, Filter, FilterOperator,MessageBox) {
    "use strict";
 
    return Controller.extend("managephysicalinventorycount.controller.RESView2", {
 
        onInit: function () {
            this._oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            this._oRouter.getRoute("RouteRESView2").attachPatternMatched(this._onRouteMatched, this);
 
            this._aItems = [];
            this._iIndex = 0;
            this._bScansCompleted = false;
            this._bAtLeastOneSaved = false;
 
            this._attachInputClickHandlers();
        },
 
        _onRouteMatched: function (oEvent) {
            this._sReservation = oEvent.getParameter("arguments").reservation;

            var oMatModel = sap.ui.getCore().getModel("selMat");
            this._sSelectedMaterial = oMatModel ? oMatModel.getProperty("/material") : "";
            this._sSelectedItem = oMatModel ? oMatModel.getProperty("/item") : "";

            this.byId("resNo").setText("Reservation : " + this._sReservation);
            this._loadItems();
        },
 
       _loadItems: function () {
            var oModel = this.getOwnerComponent().getModel("ZUI_RESERVATIONLIST");
            var that = this;

            var sPath = "/ZR_RESERVATIONLIST('" + this._sReservation + "')/to_Item";

            oModel.read(sPath, {
                urlParameters: {
                    "$select": [
                        "Reservation",
                        "ReservationItem",
                        "Material",
                        "MaterialName",
                        "Batch",
                        "StorageBin",
                        "Plant",
                        "PlantName",
                        "StorageLocation",
                        "StorageLocationName",
                        "Quantity",
                        "IssuedQuantity",
                        "PickQuantity",
                        "Unit",
                        "RequirementDate"
                    ].join(",")
                },
                success: function (oData) {
                    var aItems = oData.results || [];

                    if (that._sSelectedMaterial) {
                        var aFirst = [];
                        var aOthers = [];

                        aItems.forEach(function (oItem) {
                            if (oItem.Material === that._sSelectedMaterial) {
                                aFirst.push(oItem);
                            } else {
                                aOthers.push(oItem);
                            }
                        });

                        that._aItems = aFirst.concat(aOthers);
                    } else {
                        that._aItems = aItems;
                    }

                    that._iIndex = 0;
                    if (that._sSelectedItem) {
                        var iIndex = that._aItems.findIndex(function (oItem) {
                            return oItem.ReservationItem === that._sSelectedItem;
                        });
                        if (iIndex !== -1) {
                            that._iIndex = iIndex;
                        }
                    }

                    that.byId("btnPost").setEnabled(false);
                    that._loadCurrentItem();

                    sap.ui.getCore().setModel(null, "selMat");
                },
                error: function () {
                    sap.m.MessageBox.error("Failed to load reservation items");
                }
            });
        },
 
        _loadCurrentItem: function () {
            var oItem = this._aItems[this._iIndex];
 
            // if (!oItem) {
            //     this.byId("btnPost").setEnabled(true);
            //     return;
            // }

            if (!this._bAtLeastOneSaved) {
                this.byId("btnPost").setEnabled(false);
            }
 
            this._bScansCompleted = false;
            // this.byId("btnNxt").setEnabled(false);
            this.byId("detailsBox").setVisible(false);
 
            this.byId("idResCount").setText((this._iIndex + 1) + "/" + this._aItems.length + " Items Shown");
 
            this.byId("idItem").setText(oItem.ReservationItem);
            this.byId("inpMat").setValue(oItem.Material);
            this.byId("inpBatch").setValue(oItem.Batch);
            this.byId("matDes").setText(oItem.MaterialName);
            this.byId("idSBin").setText(oItem.StorageBin);
 
            this._clearIcons();
            if (oItem.Batch && oItem.Batch.trim() !== "") {
                this.byId("batchId").setVisible(true);
                this.byId("batchBox").setVisible(true);
                this._startMaterialScan();
            } else {
                this.byId("batchId").setVisible(false);
                this.byId("batchBox").setVisible(false);
                this._startMaterialOnlyScan();
            }
        },
 
        _startMaterialScan: function () {
            var that = this;
            this.byId("mInp").focus();
 
            setTimeout(function () {
                BarcodeScanner.scan(function (oRes) {
 
                    if (oRes.cancelled || !oRes.text) {
                        that._startMaterialScan();
                        return;
                    }
 
                    if (oRes.text === that.byId("inpMat").getValue()) {
                        that._setIcon("mInp", true, oRes.text);
                        that._startBatchScan();
                    } else {
                        that._setIcon("mInp", false, oRes.text);
                        that._startMaterialScan();
                    }
                });
            }, 300);
        },
 
       _startBatchScan: function () {
            var that = this;
            var sExpectedBatch = this.byId("inpBatch").getValue();
 
            this.byId("bInp").focus();
 
            setTimeout(function () {
                BarcodeScanner.scan(function (oRes) {
 
                    if (oRes.cancelled || !oRes.text) {
                        if (!sExpectedBatch) {
                            that._setIcon("bInp", true);
                            that._onScansCompleted(); 
                            return;
                        }
                        that._setIcon("bInp", false);
                        that._startBatchScan();
                        return;
                    }
 
                    if (oRes.text === sExpectedBatch) {
                        that._setIcon("bInp", true, oRes.text);
                        that._onScansCompleted();
                    } else {
                        that._setIcon("bInp", false, oRes.text);
                        that._startBatchScan();
                    }
                });
            }, 300);
        },
 
        onMaterialEnter: function (oEvent) {
            var sVal = oEvent.getSource().getValue();
            var sExpected = this.byId("inpMat").getValue();

            if (sVal === sExpected) {
                this._setIcon("mInp", true, sVal);
                this.byId("batchBox").getVisible()
                    ? this._startBatchScan()
                    : this._onScansCompleted();
            } else {
                this._setIcon("mInp", false, sVal);
            }
        },

        onBatchEnter: function (oEvent) {
            var sVal = oEvent.getSource().getValue();
            var sExpected = this.byId("inpBatch").getValue();

            if (sVal === sExpected) {
                this._setIcon("bInp", true, sVal);
                this._onScansCompleted();
            } else {
                this._setIcon("bInp", false, sVal);
            }
        },
        onNextItem: function () {

            // if (!this._bScansCompleted) {
            //     MessageToast.show(
            //         "Complete material and batch scan before next item"
            //     );
            //     return;
            // }

            var oItem = this._aItems[this._iIndex];
            var sPickQty = this.byId("idPick").getValue();
            var that = this;

            if (sPickQty === "0" || sPickQty === 0) {
                MessageBox.confirm(
                    "Quantity is 0, do you want to proceed?",
                    {
                        actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                        emphasizedAction: MessageBox.Action.YES,
                        onClose: function (sAction) {
                            if (sAction === MessageBox.Action.YES) {
                                that._proceedNextWithSave(oItem, sPickQty);
                            }
                        }
                    }
                );
                return;
            }

            this._proceedNextWithSave(oItem, sPickQty);
        },

        _proceedNextWithSave: function (oItem, sPickQty) {
            var that = this;

            if (sPickQty && !isNaN(sPickQty)) {
                var oModel = this.getOwnerComponent().getModel("ZUI_RESERVATIONLIST");

                var sPath =
                    "/ZC_RESITEM(Reservation='" +
                    oItem.Reservation +
                    "',ReservationItem='" +
                    oItem.ReservationItem +
                    "')";

                var oPayload = {
                    PickQuantity: sPickQty,
                    StorageLocation: oItem.StorageLocation
                };

                oModel.update(sPath, oPayload, {
                    merge: true,
                    success: function () {
                        oItem.PickQuantity = sPickQty;
                        that._moveToNextItem();
                    },
                    error: function () {
                        MessageToast.show("Pick Qty save failed");
                    }
                });
            } else {
                this._moveToNextItem();
            }
        },

        _moveToNextItem: function () {
            if (this._iIndex === this._aItems.length - 1) {
                MessageToast.show("All items are scanned");
                return;
            }

            this._iIndex++;
            this._loadCurrentItem();
        },
 
        _setIcon: function (sId, bOk, sValue) {
            var oInput = this.byId(sId);

            if (sValue !== undefined) {
                oInput.setValue(sValue); 
            }

            if (bOk) {
                MessageToast.show("Scan successful");
            } else {
                MessageToast.show("Scan failed");
            }
        },
        
        _clearIcons: function () {
            this.byId("mInp").setValue("");
            this.byId("bInp").setValue("");
        },
 
        onCancel: function () {
            this._oRouter.navTo("RouteRESView1");
        },

        _startMaterialOnlyScan: function () {
            var that = this;
            this.byId("mInp").focus();

            setTimeout(function () {
                BarcodeScanner.scan(function (oRes) {

                    if (oRes.cancelled || !oRes.text) {
                        that._startMaterialOnlyScan();
                        return;
                    }

                    if (oRes.text === that.byId("inpMat").getValue()) {
                        that._setIcon("mInp", true, oRes.text);
                        that._onScansCompleted();
                    } else {
                        that._setIcon("mInp", false, oRes.text);
                        that._startMaterialOnlyScan();
                    }
                });
            }, 300);
        },
 
       _onScansCompleted: function () {
            this._bScansCompleted = true;
 
            this.byId("detailsBox").setVisible(true);
            this._bindItemDetails();
            this.byId("btnNxt").setEnabled(true);
            this.byId("btnPost").setEnabled(true);
 
            // if (this._iIndex === this._aItems.length - 1) {
            //     this.byId("btnPost").setEnabled(true);
            // }
        },
 
        _bindItemDetails: function () {
            var oItem = this._aItems[this._iIndex];
            var sUnit = oItem.Unit || "";
 
            var sPlantText = oItem.PlantName;
            if (oItem.Plant && oItem.Plant.trim() !== "") {
                sPlantText += " (" + oItem.Plant + ")";
            }
            this.byId("plantId").setText(sPlantText);
 
            var sSlocText = oItem.StorageLocationName;
            if (oItem.StorageLocation && oItem.StorageLocation.trim() !== "") {
                sSlocText += " (" + oItem.StorageLocation + ")";
            }
            this.byId("slocId").setValue(sSlocText);
            this.byId("reqDate").setText(this._formatDate(oItem.RequirementDate));
 
            this.byId("idRequire").setText(oItem.Quantity + " " + sUnit);
            this.byId("idIssue").setText(oItem.IssuedQuantity + " " + sUnit);
 
            this.byId("idPick").setValue(oItem.PickQuantity);
            this.byId("idPickUnit").setText(sUnit);

            this.byId("idPick").setEnabled(true);
            this.byId("btnSave").setEnabled(true);
            this.byId("btnNxt").setEnabled(true);
            // this.byId("btnPost").setEnabled(true);
            this.byId("btnList").setEnabled(true);
        },
 
        _attachInputClickHandlers: function () {
            var that = this;
 
            this.byId("mInp").attachBrowserEvent("click", function () {
                if (!that._bScansCompleted) {
                    that._startMaterialScan();
                }
            });
 
            this.byId("bInp").attachBrowserEvent("click", function () {
                if (!that._bScansCompleted && that.byId("mInp").getValue() === "✔") {
                    that._startBatchScan();
                }
            });
        },

        _formatDate: function (sDate) {
            if (!sDate) {
                return "";
            }

            var oDate = new Date(sDate);

            return sap.ui.core.format.DateFormat
                .getDateInstance({
                    pattern: "dd-MM-yyyy"
                })
                .format(oDate);
        },

       onSave: function () {
            if (!this._bScansCompleted) {
                MessageToast.show("Please complete the scan first");
                return;
            }
            
            var oModel = this.getOwnerComponent().getModel("ZUI_RESERVATIONLIST");
            var oItem = this._aItems[this._iIndex];

            if (!oItem) {
                MessageToast.show("No item selected");
                return;
            }

            var sPickQty = this.byId("idPick").getValue();
            var sSlocValue = this.byId("slocId").getValue();
            var that = this;

            if (!sSlocValue || sSlocValue.trim() === "") {    // ADD THIS BLOCK
                MessageToast.show("Select Storage Location");
                return;
            }

            if (sPickQty === "0" || sPickQty === 0) {
                MessageBox.confirm(
                    "Quantity is 0, do you want to proceed?",
                    {
                        actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                        emphasizedAction: MessageBox.Action.YES,
                        onClose: function (sAction) {
                            if (sAction === MessageBox.Action.YES) {
                                that._savePickQty(oItem, sPickQty);
                            }
                        }
                    }
                );
                return;
            }

            if (!sPickQty || isNaN(sPickQty)) {
                MessageToast.show("Enter valid Pick Quantity");
                return;
            }

            this._savePickQty(oItem, sPickQty);
        },

        _savePickQty: function (oItem, sPickQty) {
            var that = this;
            var oModel = this.getOwnerComponent().getModel("ZUI_RESERVATIONLIST");

            var sPath =
                "/ZC_RESITEM(Reservation='" +
                oItem.Reservation +
                "',ReservationItem='" +
                oItem.ReservationItem +
                "')";

            var oPayload = {
                PickQuantity: sPickQty,
                StorageLocation: oItem.StorageLocation
            };

            oModel.update(sPath, oPayload, {
                merge: true,
                success: function () {
                    MessageToast.show("Pick Quantity saved");
                    oItem.PickQuantity = sPickQty;
                    that._bAtLeastOneSaved = true;          // ADD THIS
                    that.byId("btnPost").setEnabled(true); 
                },
                error: function () {
                    MessageToast.show("Save failed");
                }
            });
        },

        onPost: function () {
            var that = this;

            if (!this._sReservation) {
                MessageToast.show("Reservation not found");
                return;
            }

            MessageBox.confirm(
                "Do you want to post this reservation?",
                {
                    title: "Confirm Post",
                    actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                    emphasizedAction: MessageBox.Action.YES,
                    onClose: function (sAction) {
                        if (sAction === MessageBox.Action.YES) {
                            that._proceedPost(); 
                        }
                    }
                }
            );
        },

      _proceedPost: function () {
        var oModel = this.getOwnerComponent().getModel("ZUI_RESERVATIONLIST");
        var that = this;

        if (!this._sReservation) {
            MessageToast.show("Reservation not found");
            return;
        }

        this.getView().setBusy(true);

        oModel.callFunction("/PostGI", {
            method: "POST",
            urlParameters: {
                Reservation: this._sReservation
            },
            success: function (oData, oResponse) {
                that.getView().setBusy(false);

                var sMessage = "";
                var bIsError = false;

                if (oResponse && oResponse.headers && oResponse.headers["sap-message"]) {
                    try {
                        var oMsg = JSON.parse(oResponse.headers["sap-message"]);
                        sMessage = oMsg.message || "";
                        
                        if (oMsg.severity === "error" || oMsg.code === "error") {
                            bIsError = true;
                        }
                        
                        if (sMessage.toLowerCase().includes("not created") || 
                            sMessage.toLowerCase().includes("failed") ||
                            sMessage.toLowerCase().includes("error")) {
                            bIsError = true;
                        }
                    } catch (e) {
                        console.error("Error parsing sap-message:", e);
                    }
                }

                if (!sMessage && oData) {
                    if (oData.Type === "E" || oData.Severity === "error") {
                        bIsError = true;
                        sMessage = oData.Message || "Post failed";
                    }
                }

                if (!sMessage) {
                    sMessage = "Goods Issue posted successfully";
                }

                if (bIsError) {
                    MessageBox.error(sMessage, {
                        onClose: function () {
                            // that._disableAfterPost();
                            that._oRouter.navTo("RouteRESView1");
                        }
                    });
                } else {
                    MessageBox.success(sMessage, {
                        onClose: function () {
                            // that._disableAfterPost();
                            that._oRouter.navTo("RouteRESView1");
                        }
                    });
                }
            },
            error: function (oError) {
                that.getView().setBusy(false);

                var sMsg = "Post failed";
                try {
                    var oErr = JSON.parse(oError.responseText);
                    if (oErr.error && oErr.error.message) {
                        sMsg = oErr.error.message.value;
                    }
                } catch (e) {
                    console.error("Error parsing error response:", e);
                }

                MessageBox.error(sMsg, {
                    onClose: function () {
                        // that._disableAfterPost();
                        that._oRouter.navTo("RouteRESView1");
                    }
                });
            }
        });
    },

        onSlocValueHelp: function () {
            var oView = this.getView();
            var oItem = this._aItems[this._iIndex];

            if (!oItem || !oItem.Plant) {
                MessageBox.error("Plant not available");
                return;
            }

            if (!this._oSlocVH) {
                this._oSlocVH = new sap.m.SelectDialog({
                    title: "Select Storage Location",
                    liveChange: this._onSlocSearch.bind(this),
                    confirm: this._onSlocSelect.bind(this),
                    cancel: function () {}
                });

                this._oSlocVH.setModel(
                    this.getOwnerComponent().getModel("ZUI_RESERVATIONLIST")
                );

                this._oSlocVH.bindAggregation("items", {
                    path: "/I_StorageLocationStdVH",
                    template: new sap.m.StandardListItem({
                        title: "{StorageLocation}",
                        description: "{StorageLocationName}"
                    })
                });

                oView.addDependent(this._oSlocVH);
            }

            var oFilter = new Filter(
                "Plant",
                FilterOperator.EQ,
                oItem.Plant
            );

            this._oSlocVH.getBinding("items").filter([oFilter]);
            this._oSlocVH.open();
        },

        _onSlocSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var aFilters = [];

            if (sValue) {
                aFilters.push(
                    new Filter({
                        filters: [
                            new Filter("StorageLocation", FilterOperator.Contains, sValue),
                            new Filter("StorageLocationName", FilterOperator.Contains, sValue)
                        ],
                        and: false
                    })
                );
            }

            oEvent.getSource().getBinding("items").filter(aFilters);
        },

        _onSlocSelect: function (oEvent) {
            var oItem = oEvent.getParameter("selectedItem");
            if (!oItem) {
                return;
            }

            var oCtx = oItem.getBindingContext();
            var sSloc = oCtx.getProperty("StorageLocation");
            var sName = oCtx.getProperty("StorageLocationName");

            this.byId("slocId").setValue(
                sName ? sName + " (" + sSloc + ")" : sSloc
            );

            var oCurItem = this._aItems[this._iIndex];
            oCurItem.StorageLocation = sSloc;
            oCurItem.StorageLocationName = sName;
        },

        // _disableAfterPost: function () {
        //     this.byId("idPick").setEnabled(false);
        //     this.byId("btnSave").setEnabled(false);
        //     this.byId("btnNxt").setEnabled(false);
        //     this.byId("btnPost").setEnabled(false);
        //     this.byId("btnList").setEnabled(false);
        // },

        onList: function () {
            if (!this._sReservation) {
                MessageToast.show("Reservation not available");
                return;
            }

            sap.ui.getCore().setModel(
                new sap.ui.model.json.JSONModel({
                    reservation: this._sReservation
                }),
                "resCtx"
            );

            this._oRouter.navTo("RouteRESView3");
        },

        onMaterialLiveChange: function (oEvent) {
            var sVal = oEvent.getSource().getValue();
            var sExpected = this.byId("inpMat").getValue();

            if (sVal === sExpected) {
                this._setIcon("mInp", true, sVal);
                this.byId("batchBox").getVisible()
                    ? this._startBatchScan()
                    : this._onScansCompleted();
            } else {
                this._setIcon("mInp", false, sVal);
            }
        },

        onBatchLiveChange: function (oEvent) {
            var sVal = oEvent.getSource().getValue();
            var sExpected = this.byId("inpBatch").getValue();

            if (sVal === sExpected) {
                this._setIcon("bInp", true, sVal);
                this._onScansCompleted();
            } else {
                this._setIcon("bInp", false, sVal);
            }
        }
    });
});