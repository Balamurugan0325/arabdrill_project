sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/m/MessageToast",
  "sap/ui/model/json/JSONModel",
  "sap/ui/model/Filter"
], function (Controller, MessageToast, JSONModel, Filter) {
  "use strict";

  return Controller.extend("managephysicalinventorycount.controller.GRDistribution", {

   onInit: function () {
    this._oUI = this.getOwnerComponent().getModel("ui");
    
    this.getOwnerComponent()
        .getRouter()
        .getRoute("GRDistribution")
        .attachPatternMatched(this._onMatched, this);
},

   _onMatched: function (oEvent) {
    this._doc = oEvent.getParameter("arguments").doc;
    this._index = oEvent.getParameter("arguments").index;

    var oModel = this.getOwnerComponent().getModel("distribution");

    if (!oModel) {
        oModel = new JSONModel({
            header: {},
            splits: []
        });
        this.getOwnerComponent().setModel(oModel, "distribution");
    }

    this._oDistModel = oModel;
    this.getView().setModel(oModel, "distribution");

    var bIsBatchManaged = oModel.getProperty("/itemIsBatchManaged");
    var sBatchControl = oModel.getProperty("/itemBatchControl");
    console.log("📋 GRDistribution matched - IsBatchManaged:", bIsBatchManaged, "BatchControl:", sBatchControl);

    var aSplits = oModel.getProperty("/splits");
    if (aSplits && aSplits.length) {
        aSplits.forEach(function(oSplit, idx) {
            console.log("Split", idx, "- IsBatchManaged:", oSplit.IsBatchManaged, "Batch:", oSplit.Batch);
            
            if (!oSplit.StockTypes || !oSplit.StockTypes.length) {
                this._loadStockTypesFromItem(oSplit);
            }
        }.bind(this));
    }
},

 onAddRow: function () {
    var oData = this._oDistModel.getData();

    if (!oData.splits.length) {
        sap.m.MessageBox.error("Create first split first");
        return;
    }

    var iTotal = Number(oData.header.TotalQty);
    var iSum = oData.splits.reduce(function (s, r) {
        return s + Number(r.Quantity || 0);
    }, 0);

    if (iSum >= iTotal) {
        sap.m.MessageBox.error(
            "Cannot add new split. Total distributed quantity (" + iSum + ") has reached or exceeded available quantity (" + iTotal + ")",
            { title: "Cannot Add Split" }
        );
        return;
    }

    var oFirst = oData.splits[0];
    
    var bIsBatchManaged = oData.itemIsBatchManaged || false;
    var sBatchControl = oData.itemBatchControl || "00000";

    oData.splits.push({
        Quantity: 0,
        StorageLocation: "",
        StorageLocationName: "",
        WarehouseStorageBin: oFirst.WarehouseStorageBin,
        StockType: "",
        StockTypeName: "",
        StockTypes: "",
        Batch: "",
        SupplierBatch: "",
        ManufactureDate: null,
        ShelfLifeExpirationDate: null,
        ControlOfBatchTableField: sBatchControl,
        IsBatchManaged: bIsBatchManaged
    });

    console.log(" New split added - IsBatchManaged:", bIsBatchManaged);
    this._oDistModel.refresh(true);
},

    onRemoveSplit: function (oEvent) {
      var oCtx = oEvent.getSource().getBindingContext("distribution");
      if (!oCtx) {
        return;
      }

      var sPath = oCtx.getPath();
      var iIndex = parseInt(sPath.split("/")[2], 10);

      var aSplits = this._oDistModel.getProperty("/splits");

      if (aSplits.length === 1) {
        sap.m.MessageToast.show("At least one split is required");
        return;
      }

      aSplits.splice(iIndex, 1);
      this._oDistModel.refresh(true);
    },

    /* STORAGE LOCATION VH */
    onStorageLocVH: function (oEvent) {
      var oSplit = oEvent.getSource()
        .getBindingContext("distribution")
        .getObject();

      var oHdr = this._oDistModel.getProperty("/header");

      var oModel = this.getOwnerComponent().getModel("MMIM_MATERIAL_DATA_SRV");

      oModel.read("/MaterialStorLocHelps", {
        filters: [
          new sap.ui.model.Filter("Material", "EQ", oHdr.Material),
          new sap.ui.model.Filter("Plant", "EQ", oHdr.Plant)
        ],
        success: function (oData) {
          var oVH = new sap.m.SelectDialog({
            title: "Select Storage Location",
            items: {
              path: "/",
              template: new sap.m.StandardListItem({
                title: "{StorageLocation}",
                description: "{StorageLocationName}"
              })
            },
            confirm: function (oEvt) {
              var oSel = oEvt.getParameter("selectedItem")
                .getBindingContext()
                .getObject();

              oSplit.StorageLocation = oSel.StorageLocation;
              oSplit.StorageLocationName = oSel.StorageLocationName;
              oSplit.WarehouseStorageBin = oSel.WarehouseStorageBin || "";

              this._loadStockTypesFromItem(oSplit);

              this._oDistModel.refresh(true);
            }.bind(this)
          });

          oVH.setModel(new sap.ui.model.json.JSONModel(oData.results));
          this.getView().addDependent(oVH);
          oVH.open();
        }.bind(this)
      });
    },

 onQtyChange: function (oEvent) {
    var oSource = oEvent.getSource();
    var iEnteredQty = parseFloat(oEvent.getParameter("value") || 0);
    var iTotal = parseFloat(this._oDistModel.getProperty("/header/TotalQty") || 0);

    var sPath = oSource.getBindingContext("distribution").getPath();
    this._oDistModel.setProperty(sPath + "/Quantity", iEnteredQty);

    if (iEnteredQty > iTotal) {
        oSource.setValueState("Error");
        oSource.setValueStateText("Quantity (" + iEnteredQty + ") exceeds open quantity (" + iTotal + ")");
    } else if (iEnteredQty <= 0) {
        oSource.setValueState("Error");
        oSource.setValueStateText("Quantity must be greater than 0");
    } else {
        oSource.setValueState("None");
        oSource.setValueStateText("");
    }
},

    formatStorLoc: function (sLoc, sName) {
      if (!sLoc) {
        return "";
      }
      return sName ? (sLoc + " - " + sName) : sLoc;
    },

  _loadStockTypesFromItem: function (oSplit) {
    var oHdr = this._oDistModel.getProperty("/header");
    
    var oMainModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");
    
    var sItemPath = oMainModel.createKey("/GR4PO_DL_Items", {
        InboundDelivery: oHdr.InboundDelivery,
        DeliveryDocumentItem: oHdr.DeliveryDocumentItem,
        SourceOfGR: "PURORD",
        AccountAssignmentNumber: "00",
        ReferenceLineID: "000000"
    });

    oMainModel.read(sItemPath, {
        urlParameters: {
            "$expand": "Item2StockTypes"
        },
        success: function (oData) {
            console.log("Stock types loaded from item:", oData.Item2StockTypes);
            
            var aStockTypes = oData.Item2StockTypes?.results || [];
            
            if (aStockTypes.length > 0) {
                oSplit.StockTypes = aStockTypes;

                var bStockTypeValid = aStockTypes.some(function(oST) {
                    return oST.StockType === oSplit.StockType;
                });
                
                if (!bStockTypeValid) {
                    oSplit.StockType = aStockTypes[0].StockType;
                    oSplit.StockTypeName = aStockTypes[0].StockTypeName;
                } else {
                    var oMatch = aStockTypes.find(function(oST) {
                        return oST.StockType === oSplit.StockType;
                    });
                    if (oMatch) {
                        oSplit.StockTypeName = oMatch.StockTypeName;
                    }
                }
                
                console.log("Stock type set:", oSplit.StockType, oSplit.StockTypeName);
            } else {
                console.warn("No stock types found in item data, using defaults");
                oSplit.StockTypes = [
                    { StockType: "", StockTypeName: "Unrestricted" },
                    { StockType: "Q", StockTypeName: "Quality Inspection" },
                    { StockType: "B", StockTypeName: "Blocked" }
                ];
                
                if (!oSplit.StockType) {
                    oSplit.StockType = "";
                    oSplit.StockTypeName = "Unrestricted";
                }
            }

            this._oDistModel.refresh(true);
        }.bind(this),
        error: function(oError) {
            console.error("Failed to load stock types from item:", oError);
            
            oSplit.StockTypes = [
                { StockType: "", StockTypeName: "Unrestricted" },
                { StockType: "Q", StockTypeName: "Quality Inspection" },
                { StockType: "B", StockTypeName: "Blocked" }
            ];
            
            if (!oSplit.StockType) {
                oSplit.StockType = "";
                oSplit.StockTypeName = "Unrestricted";
            }
            
            this._oDistModel.refresh(true);
        }.bind(this)
    });
},

onStockTypeChange: function (oEvent) {
    var oSplit = oEvent.getSource()
        .getBindingContext("distribution")
        .getObject();

    var aStockTypes = oSplit.StockTypes || [];

    var sBatchControl = this._getBatchControlFromStockTypes(aStockTypes, oSplit.StockType);
    oSplit.ControlOfBatchTableField = sBatchControl;
    oSplit.IsBatchManaged = (sBatchControl !== "00000");

    console.log("Stock type changed to:", oSplit.StockType, "BatchControl:", sBatchControl);

    this._oDistModel.refresh(true);
},

    onProductionDateChange: function (oEvent) {
      var oSplit = oEvent.getSource()
        .getBindingContext("distribution")
        .getObject();

      var oHdr = this._oDistModel.getProperty("/header");

      if (!oSplit.ManufactureDate || !oSplit.StorageLocation) {
        return;
      }

      var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

      oModel.callFunction("/ShelfLifeExpirationDate", {
        method: "GET",
        urlParameters: {
          DeliveryDocumentItem: oHdr.DeliveryDocumentItem,
          InboundDelivery: oHdr.InboundDelivery,
          ManufactureDate: oSplit.ManufactureDate,
          Material: oHdr.Material,
          MovementType: "101",
          Plant: oHdr.Plant,
          SourceOfGR: "INBDELIV",
          StorageLocation: oSplit.StorageLocation
        },
        success: function (oData) {
          if (oData.results?.length) {
            oSplit.ShelfLifeExpirationDate =
              oData.results[0].ShelfLifeExpirationDate;
            this._oDistModel.refresh(true);
          }
        }.bind(this)
      });
    },

   onBatchChange: function(oEvent) {
    var oInput = oEvent.getSource();
    var oSplit = oInput.getBindingContext("distribution").getObject();
    var sNewValue = oInput.getValue()?.trim();
    
    oSplit.Batch = sNewValue || "";
    
    this._oDistModel.refresh(true);
    
    console.log("Distribution batch changed to:", sNewValue || "(empty)");
},

onBatchAutoCreate: function (oEvent) {
    var oCtx = oEvent.getSource().getBindingContext("distribution");
    var oSplit = oCtx.getObject();
    var oHdr = this._oDistModel.getProperty("/header");

    if (oSplit.Batch && oSplit.Batch.trim() !== "") {
        sap.m.MessageBox.warning(
            "Batch '" + oSplit.Batch + "' already exists. Do you want to remove it?",
            {
                title: "Batch Already Exists",
                actions: ["Remove", sap.m.MessageBox.Action.CANCEL],
                emphasizedAction: "Remove",
                onClose: function (sAction) {
                    if (sAction === "Remove") {
                        oSplit.Batch = "";
                        this._oDistModel.refresh(true);
                        sap.m.MessageToast.show("Batch removed");
                    }
                }.bind(this)
            }
        );
        return;
    }

    var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

    oModel.callFunction("/BatchCreate", {
        method: "POST",
        urlParameters: {
            Material: oHdr.Material,
            Plant: oHdr.Plant,
            Batch: "",
            StorageLocation: oSplit.StorageLocation
        },
        success: function (oData) {
            var oRes = oData.BatchCreate || oData;
            if (oRes?.Batch) {
                oSplit.Batch = oRes.Batch;
                this._oDistModel.refresh(true);
                sap.m.MessageToast.show("Batch " + oRes.Batch + " created");
            }
        }.bind(this)
    });
},

_onBatchConfirm: function (oEvent) {
    var oSelectedItem = oEvent.getParameter("selectedItem");
    if (!oSelectedItem) return;

    var sBatch = oSelectedItem.getBindingContext("batchVH").getProperty("Batch");

    if (this._oCurrentSplit) {
        if (this._oCurrentSplit.Batch &&
            this._oCurrentSplit.Batch.trim() !== "" &&
            this._oCurrentSplit.Batch !== sBatch) {

            sap.m.MessageBox.warning(
                "Batch '" + this._oCurrentSplit.Batch + "' already exists. Do you want to remove it?",
                {
                    title: "Batch Already Exists",
                    actions: ["Remove", sap.m.MessageBox.Action.CANCEL],
                    emphasizedAction: "Remove",
                    onClose: function (sAction) {
                        if (sAction === "Remove") {
                            this._oCurrentSplit.Batch = "";
                            this._oDistModel.refresh(true);
                            sap.m.MessageToast.show("Batch removed");
                        }
                    }.bind(this)
                }
            );
            return;
        }

        this._oCurrentSplit.Batch = sBatch;
        this._oDistModel.refresh(true);
        sap.m.MessageToast.show("Batch " + sBatch + " selected");
    }
},

   onBatchVH: function (oEvent) {
    var oSplit = oEvent.getSource()
        .getBindingContext("distribution")
        .getObject();

    var oHdr = this._oDistModel.getProperty("/header");
    var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

    if (!this._oBatchVHModel) {
        this._oBatchVHModel = new JSONModel([]);
    }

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

        this._oBatchVH.setModel(this._oBatchVHModel, "batchVH");
        this.getView().addDependent(this._oBatchVH);
    }

    this._oCurrentSplit = oSplit;

    var aFilters = [
        new sap.ui.model.Filter("Material", "EQ", oHdr.Material),
        new sap.ui.model.Filter("Plant", "EQ", oHdr.Plant),
        new sap.ui.model.Filter("StorageLocation", "EQ", oSplit.StorageLocation),
        new sap.ui.model.Filter("InboundDelivery", "EQ", oHdr.InboundDelivery),
        new sap.ui.model.Filter("DeliveryDocumentItem", "EQ", oHdr.DeliveryDocumentItem)
    ];

    oModel.read("/MaterialBatchHelps", {
        filters: aFilters,
        success: function (oData) {
            this._oBatchVHModel.setData(oData.results || []);
            this._oBatchVH.open();
        }.bind(this),
        error: function () {
            this._oBatchVHModel.setData([]);
            sap.m.MessageToast.show("Batch help failed");
        }.bind(this)
    });
},

_onBatchSearch: function (oEvent) {
    var sValue = oEvent.getParameter("value");
    var oFilter = new sap.ui.model.Filter(
        "Batch",
        sap.ui.model.FilterOperator.Contains,
        sValue
    );
    oEvent.getSource().getBinding("items").filter([oFilter]);
},

    onSupplierBatchVH: function (oEvent) {
      var oInput = oEvent.getSource();
      var oSplit = oInput.getBindingContext("distribution").getObject();
      var oHdr = this._oDistModel.getProperty("/header");

      if (!oHdr.Material || !oHdr.Plant) {
        sap.m.MessageToast.show("Material / Plant missing");
        return;
      }

      var oModel = this.getOwnerComponent().getModel("MMIM_GR4PO_DL_SRV");

      oModel.read("/MMIMSUPPLIERBATCHVH", {
        filters: [
          new sap.ui.model.Filter("Material", "EQ", oHdr.Material),
          new sap.ui.model.Filter("Plant", "EQ", oHdr.Plant)
        ],
        success: function (oData) {
          var oVH = new sap.m.SelectDialog({
            title: "Select Supplier Batch",
            items: {
              path: "/",
              template: new sap.m.StandardListItem({
                title: "{BatchBySupplier}",
                description: "{Batch}"
              })
            },
            confirm: function (oEvt) {
              var oSel = oEvt.getParameter("selectedItem");
              if (!oSel) {
                return;
              }

              var oObj = oSel.getBindingContext().getObject();

              oSplit.SupplierBatch = oObj.BatchBySupplier;

              this._oDistModel.refresh(true);
            }.bind(this)
          });

          oVH.setModel(new sap.ui.model.json.JSONModel(oData.results));
          this.getView().addDependent(oVH);
          oVH.open();
        }.bind(this)
      });
    },

    formatSplitTitle: function (oSplit) {
      var oCtx = this.getView().getModel("distribution");
      var aSplits = oCtx.getProperty("/splits") || [];

      var iIndex = aSplits.indexOf(oSplit);

      return "Split " + (iIndex + 1);
    },

    onBack: function () {
        var oDistData = this._oDistModel.getData();

        var iTotal = Number(oDistData.header.TotalQty);
        var iSum = oDistData.splits.reduce(function (s, r) {
            return s + Number(r.Quantity || 0);
        }, 0);

        if (iSum === 0) {
            sap.m.MessageToast.show("Enter split quantities");
            return;
        }

        if (iSum > iTotal) {
            sap.m.MessageBox.error(
                "Split quantity (" + iSum + ") exceeds available quantity (" + iTotal + "). Please correct before saving.",
                { title: "Quantity Error" }
            );
            return;
        }

        // ✅ Production Date — OK only, blocks navigation until date is entered
        var aSplits = oDistData.splits || [];
        var aMissingProdDate = [];

        aSplits.forEach(function (oSplit, idx) {
            var bIsBatchManaged = oSplit.IsBatchManaged ||
                (oSplit.ControlOfBatchTableField && oSplit.ControlOfBatchTableField !== "00000");

            if (bIsBatchManaged && !oSplit.ManufactureDate) {
                aMissingProdDate.push("Split " + (idx + 1));
            }
        });

        if (aMissingProdDate.length > 0) {
            sap.m.MessageBox.warning(
                "Production Date is missing for: " + aMissingProdDate.join(", ") + ".\n\nPlease enter the Production Date before proceeding.",
                {
                    title: "Production Date Missing",
                    actions: [sap.m.MessageBox.Action.OK],
                    emphasizedAction: sap.m.MessageBox.Action.OK
                    // No navigation on close — user stays on page to fill the date
                }
            );
            return;
        }

        if (iSum < iTotal) {
            sap.m.MessageBox.confirm(
                "Only " + iSum + " of " + iTotal + " is distributed. Remaining: " + (iTotal - iSum) + ". Continue anyway?",
                {
                    title: "Incomplete Distribution",
                    onClose: function (oAction) {
                        if (oAction === sap.m.MessageBox.Action.OK) {
                            this._saveAndNavigateBack(iSum);
                        }
                    }.bind(this)
                }
            );
            return;
        }

        this._saveAndNavigateBack(iSum);
    },

_saveAndNavigateBack: function(iDistributedQty) {
    var oDistData = this._oDistModel.getData();
    
    var aSubItems = oDistData.splits.map(function (oSplit, i) {
        return {
            ReferenceLineID: String(i).padStart(6, "0"),
            QuantityInEntryUnit: oSplit.Quantity,
            StorageLocation: oSplit.StorageLocation,
            StorageLocationName: oSplit.StorageLocationName || "",
            WarehouseStorageBin: oSplit.WarehouseStorageBin || "",
            StockType: oSplit.StockType || "",
            Batch: oSplit.Batch || "",
            BatchBySupplier: oSplit.SupplierBatch || "",
            ManufactureDate: oSplit.ManufactureDate,
            ShelfLifeExpirationDate: oSplit.ShelfLifeExpirationDate
        };
    });

    var oAllDistributions = this.getOwnerComponent().getModel("allDistributions");
    if (!oAllDistributions) {
        oAllDistributions = new sap.ui.model.json.JSONModel({});
        this.getOwnerComponent().setModel(oAllDistributions, "allDistributions");
    }
    
    var mAllDist = oAllDistributions.getData();
    var sItemKey = oDistData.header.DeliveryDocumentItem;
    
    mAllDist[sItemKey] = {
        header: oDistData.header,
        subItems: aSubItems,
        distributedQty: iDistributedQty
    };
    
    oAllDistributions.setData(mAllDist);

    console.log("Distribution saved for item:", sItemKey);
    console.log("Total distributed qty:", iDistributedQty);
    console.log("All distributions:", mAllDist);

    this.getOwnerComponent().getRouter().navTo("GRCommon1", {
        doc: this._doc,
        index: this._index
    }, true);
},

onStockTypeValueHelp: function (oEvent) {
    var oInput = oEvent.getSource();
    var oCtx = oInput.getBindingContext("distribution");

    if (!oCtx) {
        sap.m.MessageToast.show("Split context missing");
        return;
    }

    var oSplit = oCtx.getObject();
    this._oCurrentSplit = oSplit;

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
                title: "{stockTypeVH>StockTypeName}",
                // description: "Stock Type: {stockTypeVH>StockType}"
            })
        });

        this.getView().addDependent(this._oStockTypeVH);
    }

    if (!this._oStockTypeVHModel) {
        this._oStockTypeVHModel = new sap.ui.model.json.JSONModel([]);
        this.getView().setModel(this._oStockTypeVHModel, "stockTypeVH");
    }

    var aStockTypes = oSplit.StockTypes || [];

    if (!aStockTypes.length) {
        sap.m.MessageToast.show("No stock types available");
        return;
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
    if (!oSelectedItem || !this._oCurrentSplit) {
        return;
    }

    var oStockType = oSelectedItem
        .getBindingContext("stockTypeVH")
        .getObject();

    this._oCurrentSplit.StockType = oStockType.StockType;
    this._oCurrentSplit.StockTypeName = oStockType.StockTypeName;

    var sCtrl = oStockType.ControlOfBatchTableField || oStockType.ControlOfSupplierBatch || "00000";
    this._oCurrentSplit.ControlOfBatchTableField = sCtrl;
    this._oCurrentSplit.IsBatchManaged = sCtrl.charAt(0) === "1";

    console.log("✅ Stock Type selected:", oStockType.StockType, "Name:", oStockType.StockTypeName);
    console.log("✅ Split updated - StockType:", this._oCurrentSplit.StockType, "StockTypeName:", this._oCurrentSplit.StockTypeName);

    this._oDistModel.refresh(true);

    sap.m.MessageToast.show(
        "Stock Type " + oStockType.StockTypeName + " selected"
    );
},

_getBatchControlFromStockTypes: function(aStockTypes, sCurrentStockType) {
    if (!aStockTypes || !aStockTypes.length) {
        return "00000";
    }
    
    var oMatch = aStockTypes.find(function(oST) {
        return oST.StockType === sCurrentStockType;
    });
    
    if (!oMatch && aStockTypes.length > 0) {
        oMatch = aStockTypes[0];
    }
    
    return oMatch ? (oMatch.ControlOfBatchTableField || "00000") : "00000";
}
  });
});