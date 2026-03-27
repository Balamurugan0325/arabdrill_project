sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/m/MessageToast",
  "sap/ui/model/json/JSONModel",
  "sap/ui/model/Filter",
  "sap/ui/model/FilterOperator"
], function (Controller, MessageToast, JSONModel, Filter, FilterOperator) {
  "use strict";

  return Controller.extend("managephysicalinventorycount.controller.GRCommon2", {

    onInit: function () {
      this.getView().setModel(new JSONModel({
        index             : 0,
        total             : 0,
        scanStep          : "INIT",
        materialScanStatus: "",
        batchScanStatus   : "",
        binScanStatus     : "",
        isPosted          : false,
        isEditable        : true,
        hasScannedItems   : false,
        scannedCount      : 0,
        isSaved           : false,
        isDistributed     : false,
        splitCount        : 0,
        showDetails       : false,
        splitAllowed      : false,
        currentItemNo     : "",
        distributionText  : "",
        isBatchFieldsLocked: false
      }), "ui");

      this.getOwnerComponent()
        .getRouter()
        .getRoute("GRCommon2")
        .attachPatternMatched(this._onMatched, this);
    },

    /* ================================================================== */
    /*  Route matched                                                      */
    /* ================================================================== */

    _onMatched: function (oEvent) {
      var oArgs    = oEvent.getParameter("arguments");
      this._sDoc   = oArgs.doc;
      this._iIndex = parseInt(oArgs.index, 10) || 0;

      var oItemCtx = this.getOwnerComponent().getModel("ITEM_CTX");
      if (oItemCtx) {
        this._sTargetItem      = oItemCtx.getProperty("/Item")      || "";
        this._sTargetBatchItem = oItemCtx.getProperty("/BatchItem") || "";
        this.getOwnerComponent().setModel(null, "ITEM_CTX");
      } else {
        this._sTargetItem      = "";
        this._sTargetBatchItem = "";
      }

      this._aItems = [];
      this.getView().setModel(new JSONModel({ InboundDlv: this._sDoc }), "GR_HEADER_CTX");
      this._resetPageState();
      this._loadItems();
    },

    /* ================================================================== */
    /*  Reset UI + item models                                             */
    /* ================================================================== */

    _resetPageState: function () {
      this.getView().getModel("ui").setData({
        index              : 0,
        total              : 0,
        scanStep           : "INIT",
        materialScanStatus : "",
        batchScanStatus    : "",
        binScanStatus      : "",
        isPosted           : false,
        isEditable         : true,
        hasScannedItems    : false,
        scannedCount       : 0,
        isSaved            : false,
        isDistributed      : false,
        splitCount         : 0,
        showDetails        : false,
        splitAllowed       : false,
        currentItemNo      : "",
        distributionText   : "",
        isBatchFieldsLocked: false
      });

      this.getView().setModel(new JSONModel({
        Item              : "",
        PurchaseOrder     : "",
        PurchaseItem      : "",
        Material          : "",
        MaterialName      : "",
        Plant             : "",
        PlantName         : "",
        Supplier          : "",
        SupplierName      : "",
        Openquantity      : "",
        OrderQuantity     : "",
        DeliveryQuantity  : "",
        ReceivingQuantity : "",
        Unit              : "",
        Batch             : "",
        SupplierBatch     : "",
        StorageLocation   : "",
        StorageLocationText: "",
        IsBatchManaged    : false,
        SplitCount        : 0,
        PartialIndicator  : false
      }), "item");

      var oMaterialInput = this.byId("inpMaterialScan");
      if (oMaterialInput) { oMaterialInput.setValue(""); }
    },

    /* ================================================================== */
    /*  Load items — always fresh from OData                              */
    /* ================================================================== */

    _loadItems: function () {
      var sDoc = this._sDoc;
      if (!sDoc) { MessageToast.show("Inbound Delivery missing"); return; }

      var sPaddedDoc = (sDoc || "").padStart(10, "0");
      var oModel     = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

      sap.ui.core.BusyIndicator.show(0);

      oModel.read("/ZI_GR_INBOUND_ITEM", {
        filters: [ new Filter("InboundDlv", FilterOperator.EQ, sPaddedDoc) ],
        success: function (oData) {
          sap.ui.core.BusyIndicator.hide();
          var aItems = oData.results || [];

          if (!aItems.length) {
            sap.m.MessageBox.information("No items available for this document", {
              title  : "No Items",
              onClose: function () { this._performBack(); }.bind(this)
            });
            return;
          }

          aItems.sort(function (a, b) {
            return parseInt(a.Item, 10) - parseInt(b.Item, 10);
          });

          this._aItems = aItems;
          this.getView().getModel("ui").setProperty("/total", aItems.length);

          this.getOwnerComponent().setModel(
            new JSONModel({ items: aItems }),
            "gr2Items"
          );

          var iTarget = this._iIndex;
          if (this._sTargetItem) {
            var iFound = aItems.findIndex(function (o) {
              return String(o.Item      || "") === String(this._sTargetItem) &&
                     String(o.BatchItem || "") === String(this._sTargetBatchItem);
            }.bind(this));
            if (iFound !== -1) { iTarget = iFound; }
            this._sTargetItem      = "";
            this._sTargetBatchItem = "";
          }

          this._bindItem(iTarget);
        }.bind(this),
        error: function (oError) {
          sap.ui.core.BusyIndicator.hide();
          sap.m.MessageBox.error(this._parseSapMessage(oError), { title: "Failed to Load Items" });
        }.bind(this)
      });
    },

    /* ================================================================== */
    /*  Bind a single item to the view                                    */
    /* ================================================================== */

    _bindItem: function (i) {
      if (!this._aItems || !this._aItems[i]) {
        MessageToast.show("Item not found at index " + i);
        return;
      }

      var oItem = Object.assign({}, this._aItems[i]);

      oItem.IsBatchManaged = oItem.Batchmanaged === true || oItem.BatchManaged === true;
      oItem._OriginalItem  = String(oItem.Item || "").padStart(6, "0");

      if (oItem.BatchItem) { oItem.Item = oItem.BatchItem; }

      oItem.PurchaseOrder       = oItem.PurchaseOrder   || "";
      oItem.PurchaseItem        = oItem.PurchaseItem    || "";
      oItem.Plant               = oItem.Plant           || "";
      oItem.PlantName           = oItem.PlantName       || "";
      oItem.Supplier            = oItem.Supplier        || "";
      oItem.SupplierName        = oItem.SupplierName    || "";
      oItem.Material            = oItem.Material        || "";
      oItem.MaterialName        = oItem.MaterialName    || "";
      oItem.Unit                = oItem.Unit            || "";
      oItem.Openquantity        = oItem.Openquantity    || oItem.OpenQuantity    || "0";
      oItem.DeliveryQuantity    = (oItem.DeliveryQuantity !== undefined && oItem.DeliveryQuantity !== null)
                                    ? oItem.DeliveryQuantity : oItem.Openquantity;
      oItem.SupplierBatch       = oItem.SupplierBatch   || "";
      oItem.StorageLocation     = oItem.StorageLocation || "";
      oItem.StorageLocationText = oItem.StorageLocation || "";
      oItem.StorageBin          = oItem.StorageBin      || oItem.Storagebin || "";
      oItem.OrderQuantity       = oItem.OrderQuantity   || "0";
      oItem.PartialIndicator    = oItem.PartialIndicator === true;

      var fnConvertToDate = function (vDate) {
        if (!vDate) { return null; }
        if (vDate instanceof Date) { return vDate; }
        if (typeof vDate === "string" && vDate.indexOf("/Date(") === 0) {
          return new Date(parseInt(vDate.replace(/\D/g, ""), 10));
        }
        var oParsed = new Date(vDate);
        return isNaN(oParsed.getTime()) ? null : oParsed;
      };

      oItem.ProductionDate = fnConvertToDate(oItem.ProductionDate || oItem.ProductioDate);
      oItem.ExpiryDate     = fnConvertToDate(oItem.ExpiryDate);
      oItem.NoBatch        = oItem.IsBatchManaged && !oItem.Batch;

      this.getView().setModel(new JSONModel(oItem), "item");

      var oUI = this.getView().getModel("ui");
      oUI.setProperty("/index",              i);
      oUI.setProperty("/currentItemNo",      oItem.Item);
      oUI.setProperty("/isBatchFieldsLocked", oItem.IsBatchManaged && oItem.PartialIndicator === true);
      oUI.setProperty("/splitAllowed",        oItem.IsBatchManaged === true);

      var fOpenQty  = parseFloat(oItem.Openquantity || oItem.OpenQuantity || 0);
      var bIsPosted = fOpenQty === 0;
      oUI.setProperty("/isPosted",   bIsPosted);
      oUI.setProperty("/isEditable", !bIsPosted);

      var bAlreadyProcessed = bIsPosted || oItem.ScanIndicator === true;

      oUI.setProperty("/scanStep",           "READY");
      oUI.setProperty("/materialScanStatus", "");
      oUI.setProperty("/batchScanStatus",    "");
      oUI.setProperty("/binScanStatus",      "");
      oUI.setProperty("/isSaved",            bIsPosted);
      oUI.setProperty("/showDetails",        true);
      oUI.setProperty("/isDistributed",      false);
      oUI.setProperty("/splitCount",         0);
      oUI.setProperty("/distributionText",   "");

      var oMaterialInput = this.byId("inpMaterialScan");
      if (oMaterialInput) { oMaterialInput.setValue(""); }

      if (bIsPosted) {
        MessageToast.show("This item is already completed");
      } else if (bAlreadyProcessed) {
        MessageToast.show("Item already scanned — showing details");
      } else {
        setTimeout(this._setFocusToMaterial.bind(this), 300);
      }

      this._fetchDistributionState(oItem, oUI);
    },

    /* ================================================================== */
    /*  Fetch distribution state                                           */
    /* ================================================================== */

    _fetchDistributionState: function (oItem, oUI) {
      if (!oItem.IsBatchManaged) {
        oUI.setProperty("/isDistributed",    false);
        oUI.setProperty("/splitCount",       0);
        oUI.setProperty("/distributionText", "");
        return;
      }

      var sPaddedDoc  = (this._sDoc || "").padStart(10, "0");
      var sItemNo     = oItem._OriginalItem || String(oItem.Item || "").padStart(6, "0");
      var sPaddedItem = sItemNo.padStart(6, "0");
      var oModel      = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

      console.log(
        "[GRCommon2] _fetchDistributionState",
        "| InboundDlv:", sPaddedDoc,
        "| InboundItem:", sPaddedItem,
        "| _OriginalItem:", oItem._OriginalItem
      );

      oModel.read("/ZI_GR_INBOUND_BATCH", {
        filters: [
          new Filter("InboundDlv",  FilterOperator.EQ, sPaddedDoc),
          new Filter("InboundItem", FilterOperator.EQ, sPaddedItem)
        ],
        success: function (oData) {
          var aBatch       = oData.results || [];
          var bDistributed = aBatch.length > 0;
          var iTotalQty    = aBatch.reduce(function (s, r) {
            return s + parseFloat(r.ReceivingQuantity || 0);
          }, 0);

          console.log(
            "[GRCommon2] _fetchDistributionState result",
            "| splits found:", aBatch.length,
            "| totalQty:", iTotalQty
          );

          oUI.setProperty("/isDistributed", bDistributed);
          oUI.setProperty("/splitCount",    aBatch.length);

          if (bDistributed) {
            var oItemModel = this.getView().getModel("item");
            oItemModel.setProperty("/ReceivingQuantity", String(iTotalQty));
            oItemModel.setProperty("/SplitCount",        aBatch.length);
            oUI.setProperty(
              "/distributionText",
              aBatch.length + " split(s) created. Total receiving qty: " +
              parseFloat(iTotalQty.toFixed(3)) + " " +
              (oItemModel.getProperty("/Unit") || "")
            );
          } else {
            oUI.setProperty("/distributionText", "");
          }
        }.bind(this),
        error: function (oErr) {
          console.error("[GRCommon2] _fetchDistributionState error", oErr);
          oUI.setProperty("/isDistributed",    false);
          oUI.setProperty("/splitCount",       0);
          oUI.setProperty("/distributionText", "");
        }
      });
    },

    _setFocusToMaterial: function () {
      var oInput = this.byId("inpMaterialScan");
      if (oInput) { oInput.focus(); }
    },

    onMaterialScan: function (oEvent) {
      var sScannedValue = oEvent.getParameter("value");
      var oItem         = this.getView().getModel("item").getData();
      var oUI           = this.getView().getModel("ui");
      var oInput        = this.byId("inpMaterialScan");

      if (sScannedValue !== oItem.Material) {
        oUI.setProperty("/materialScanStatus", "ERROR");
        MessageToast.show("Wrong material scanned");
        if (oInput) { oInput.setValue(""); }
        return;
      }

      if (oInput) { oInput.setValue(""); }
      oUI.setProperty("/materialScanStatus", "SUCCESS");
      oUI.setProperty("/showDetails",        true);
      oUI.setProperty("/scanStep",           "READY");
      MessageToast.show("Material scan successful");

      if (oItem.IsBatchManaged) {
        if (!oItem.Batch) {
          MessageToast.show("Batch-managed item: please use Distribution (+Dist) to assign batch");
        } else {
          oUI.setProperty("/batchScanStatus", "SUCCESS");
          MessageToast.show("Batch already assigned for this item");
        }
      }
    },

    onBatchVH: function () {
      var oView      = this.getView();
      var oItem      = oView.getModel("item").getData();
      var oItemModel = oView.getModel("item");
      var oModel     = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

      oModel.read("/MMIMBatchesVH", {
        filters: [
          new Filter("Material", FilterOperator.EQ, oItem.Material),
          new Filter("Plant",    FilterOperator.EQ, oItem.Plant)
        ],
        success: function (oData) {
          if (!oData.results || !oData.results.length) {
            MessageToast.show("No existing batches found — use Auto Create");
            return;
          }
          var oVH = new sap.m.SelectDialog({
            title: "Select Batch",
            items: {
              path    : "/",
              template: new sap.m.StandardListItem({ title: "{Batch}", description: "{Material}" })
            },
            confirm: function (oEvt) {
              var oSel = oEvt.getParameter("selectedItem").getBindingContext().getObject();
              oItemModel.setProperty("/Batch",             oSel.Batch);
              oItemModel.setProperty("/NoBatch",           false);
              oItemModel.setProperty("/_batchAutoCreated", false);
              if (oSel.ManufactureDate)         { oItemModel.setProperty("/ProductionDate", oSel.ManufactureDate); }
              if (oSel.ShelfLifeExpirationDate) { oItemModel.setProperty("/ExpiryDate",     oSel.ShelfLifeExpirationDate); }
            }.bind(this),
            cancel: function () {}
          });
          oVH.setModel(new JSONModel(oData.results));
          oView.addDependent(oVH);
          oVH.open();
        }.bind(this),
        error: function (oError) { sap.m.MessageBox.error(this._parseSapMessage(oError)); }.bind(this)
      });
    },

    onAutoCreateBatch: function () {
      var oItemModel = this.getView().getModel("item");
      var oItem      = oItemModel.getData();
      var oModel     = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

      if (oItem.Batch) {
        sap.m.MessageBox.warning(
          "Batch already exists. Please remove the existing batch before creating a new one.",
          {
            title            : "Batch Exists",
            actions          : ["Clear Batch", sap.m.MessageBox.Action.CANCEL],
            emphasizedAction : "Clear Batch",
            onClose: function (oAction) {
              if (oAction === "Clear Batch") {
                oItemModel.setProperty("/Batch",          "");
                oItemModel.setProperty("/SupplierBatch",  "");
                oItemModel.setProperty("/ProductionDate", null);
                oItemModel.setProperty("/ExpiryDate",     null);
                MessageToast.show("Batch cleared. You can now create a new batch.");
              }
            }
          }
        );
        return;
      }

      var oDP = this.byId("dpProductionDate");
      if (!oDP || !oDP.isValidValue() || !oDP.getDateValue()) {
        sap.m.MessageBox.warning(
          "Please enter the Date of Manufacture before auto-creating a batch.",
          { title: "Date Required", onClose: function () { if (oDP) { oDP.focus(); } } }
        );
        return;
      }

      var oLocalDate   = oDP.getDateValue();
      var oUTCProdDate = new Date(Date.UTC(
        oLocalDate.getFullYear(), oLocalDate.getMonth(), oLocalDate.getDate(), 0, 0, 0
      ));

      var sPaddedDoc  = (this._sDoc || "").padStart(10, "0");
      var sPaddedItem = (oItem._OriginalItem || oItem.Item || "").padStart(6, "0");
      var sPath       = "/ZI_GR_INBOUND_ITEM(InboundDlv='" + sPaddedDoc + "',Item='" + sPaddedItem + "')";

      sap.ui.core.BusyIndicator.show(0);
      var oPayload = {
          ProductionDate : oUTCProdDate,
          RemoveSplitInd : true   
        };

      oModel.update(sPath, oPayload, {

        success: function (oData, oResponse) {
          sap.ui.core.BusyIndicator.hide();

        
          var oSapMsg = this._parseSapMessageHeader(oResponse);

          if (oSapMsg && oSapMsg.severity === "error") {
            this._showParsedSapMessage(oSapMsg);
            return;
          }

          var sRawMsg = (oSapMsg && oSapMsg.message) ? oSapMsg.message : "";

          var sNewBatch   = "";
          var oBatchMatch = sRawMsg.match(/Batch[:\s]+(\d{6,12})/i);
          if (oBatchMatch && oBatchMatch[1]) { sNewBatch = oBatchMatch[1]; }

          var oExpiryDate  = null;
          var oExpiryMatch = sRawMsg.match(/Expiry\s+Date[:\s]+(\d{8})/i);
          if (oExpiryMatch && oExpiryMatch[1]) {
            var sRaw = oExpiryMatch[1];
            oExpiryDate = new Date(Date.UTC(
              parseInt(sRaw.substring(0, 4), 10),
              parseInt(sRaw.substring(4, 6), 10) - 1,
              parseInt(sRaw.substring(6, 8), 10),
              0, 0, 0
            ));
          }

          if (sNewBatch) {
            oItemModel.setProperty("/Batch",             sNewBatch);
            oItemModel.setProperty("/NoBatch",           false);
            oItemModel.setProperty("/_batchAutoCreated", true);
          }
          if (oExpiryDate) {
            oItemModel.setProperty("/ExpiryDate", oExpiryDate);
          }

          // Always show a simple toast — never the raw SAP message text here
          MessageToast.show(
            sNewBatch
              ? "Batch " + sNewBatch + " created successfully"
              : "Batch created successfully"
          );
        }.bind(this),

        error: function (oError) {
          sap.ui.core.BusyIndicator.hide();
          var oSapMsg = this._parseSapMessageHeader(oError);
          if (oSapMsg && oSapMsg.message) {
            this._showParsedSapMessage(oSapMsg);
          } else {
            sap.m.MessageBox.error(
              "Failed to create batch:\n" + this._parseSapMessage(oError),
              { title: "Auto Create Failed" }
            );
          }
        }.bind(this)
      });
    },

    onBatchScan: function (oEvent) {
      var sScannedValue = oEvent.getParameter("value");
      var oItem         = this.getView().getModel("item").getData();
      var oUI           = this.getView().getModel("ui");

      if (!oItem.IsBatchManaged) { oUI.setProperty("/scanStep", "READY"); return; }

      if (oItem.Batch && sScannedValue !== oItem.Batch) {
        oUI.setProperty("/batchScanStatus", "ERROR");
        MessageToast.show("Wrong batch scanned");
        this.byId("inpBatchScan").setValue("");
        return;
      }

      if (!oItem.Batch) {
        this.getView().getModel("item").setProperty("/Batch", sScannedValue);
      }

      oUI.setProperty("/batchScanStatus", "SUCCESS");
      MessageToast.show("Batch scan successful");
      oUI.setProperty("/scanStep", "READY");
    },

    onQuantityChange: function (oEvent) {
      var oItemModel = this.getView().getModel("item");
      if (oItemModel) { oItemModel.setProperty("/DeliveryQuantity", oEvent.getParameter("value")); }
    },

    onReceivingQuantityChange: function (oEvent) {
      var oItemModel = this.getView().getModel("item");
      if (oItemModel) { oItemModel.setProperty("/ReceivingQuantity", oEvent.getParameter("value")); }
    },

    onProductionDateChange: function (oEvent) {
      var oDP = oEvent.getSource();
      if (!oDP.isValidValue()) { return; }
      var oLocalDate = oDP.getDateValue();
      if (!oLocalDate) { return; }
      var oUTCDate = new Date(Date.UTC(
        oLocalDate.getFullYear(), oLocalDate.getMonth(), oLocalDate.getDate(), 0, 0, 0
      ));
      this.getView().getModel("item").setProperty("/ProductionDate", oUTCDate);
    },

    onExpiryDateChange: function (oEvent) {
      var oDP = oEvent.getSource();
      if (oDP.isValidValue()) {
        this.getView().getModel("item").setProperty("/ExpiryDate", oDP.getDateValue());
      }
    },

    onStorageLocationVH: function () {
      var oView  = this.getView();
      var oItem  = oView.getModel("item");
      var oModel = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

      oModel.read("/I_StorageLocationStdVH", {
        filters: [ new Filter("Plant", FilterOperator.EQ, oItem.getProperty("/Plant")) ],
        success: function (oData) {
          if (!oData.results || !oData.results.length) {
            MessageToast.show("No storage locations found"); return;
          }
          var oVH = new sap.m.SelectDialog({
            title: "Select Storage Location",
            items: {
              path    : "/",
              template: new sap.m.StandardListItem({
                title: "{StorageLocation}", description: "{StorageLocationName}"
              })
            },
            confirm: function (oEvt) {
              var oSel = oEvt.getParameter("selectedItem").getBindingContext().getObject();
              oItem.setProperty("/StorageLocation",     oSel.StorageLocation);
              oItem.setProperty("/StorageLocationText", oSel.StorageLocationName + " (" + oSel.StorageLocation + ")");
            }.bind(this),
            cancel: function () {}
          });
          oVH.setModel(new JSONModel(oData.results));
          oView.addDependent(oVH);
          oVH.open();
        }.bind(this),
        error: function (oError) { sap.m.MessageBox.error(this._parseSapMessage(oError)); }.bind(this)
      });
    },

    onSupplierBatchVH: function () {
      var oView  = this.getView();
      var oItem  = oView.getModel("item").getData();
      var oModel = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

      oModel.read("/MMIMSUPPLIERBATCHVH", {
        filters: [
          new Filter("Material", FilterOperator.EQ, oItem.Material),
          new Filter("Plant",    FilterOperator.EQ, oItem.Plant)
        ],
        success: function (oData) {
          if (!oData.results || !oData.results.length) {
            MessageToast.show("No supplier batches found"); return;
          }
          var oVH = new sap.m.SelectDialog({
            title: "Select Supplier Batch",
            items: {
              path    : "/",
              template: new sap.m.StandardListItem({ title: "{BatchBySupplier}", description: "{Batch}" })
            },
            confirm: function (oEvt) {
              var oSel = oEvt.getParameter("selectedItem").getBindingContext().getObject();
              oView.getModel("item").setProperty("/SupplierBatch", oSel.BatchBySupplier);
            }.bind(this),
            cancel: function () {}
          });
          oVH.setModel(new JSONModel(oData.results));
          oView.addDependent(oVH);
          oVH.open();
        }.bind(this),
        error: function (oError) { sap.m.MessageBox.error(this._parseSapMessage(oError)); }.bind(this)
      });
    },

    onViewDistribution: function () {
      var oUI      = this.getView().getModel("ui");
      var iCurrent = oUI.getProperty("/index");
      var scanStep = oUI.getProperty("/scanStep");

      if (scanStep !== "READY") {
        sap.m.MessageBox.warning("Please scan the material first before opening Distribution.", { title: "Scan Required" });
        return;
      }

      this.getOwnerComponent().getRouter().navTo("GRInboundDistribution", {
        doc  : this._sDoc,
        index: String(iCurrent)
      });
    },

    onDistribution: function () {
      var oUI      = this.getView().getModel("ui");
      var iCurrent = oUI.getProperty("/index");
      var scanStep = oUI.getProperty("/scanStep");

      if (scanStep !== "READY") {
        sap.m.MessageBox.warning("Please scan the material first before opening Distribution.", { title: "Scan Required" });
        return;
      }

      this.getOwnerComponent().getRouter().navTo("GRInboundDistribution", {
        doc  : this._sDoc,
        index: String(iCurrent)
      });
    },

    /* ================================================================== */
    /*  onSave                                                             */
    /* ================================================================== */

    onSave: function () {
      var oItemModel = this.getView().getModel("item");
      if (!oItemModel) { MessageToast.show("No item loaded"); return; }
      var oItem = oItemModel.getData();
      if (!oItem || !oItem.Item) { MessageToast.show("No item to save"); return; }

      var oUI         = this.getView().getModel("ui");
      var oModel      = this.getOwnerComponent().getModel("ZSB_GRINBOUND");
      var sPaddedDoc  = (this._sDoc || "").padStart(10, "0");
      var sPaddedItem = (oItem._OriginalItem || oItem.Item || "").padStart(6, "0");
      var sPath       = "/ZI_GR_INBOUND_ITEM(InboundDlv='" + sPaddedDoc + "',Item='" + sPaddedItem + "')";

      var oPayload = {
        "DeliveryQuantity" : String(parseFloat(oItem.DeliveryQuantity !== undefined ? oItem.DeliveryQuantity : oItem.Openquantity) || 0),
        "ReceivingQuantity": String(parseFloat(oItem.ReceivingQuantity || 0)),
        "StorageLocation"  : String(oItem.StorageLocation || ""),
        "SupplierBatch"    : String(oItem.SupplierBatch   || "")
      };

      if (oItem.IsBatchManaged) {
        if (oItem.Batch) { oPayload["Batch"] = String(oItem.Batch); }
        if (oItem.ProductionDate) {
          oPayload["ProductionDate"] = oItem.ProductionDate instanceof Date
            ? oItem.ProductionDate : new Date(oItem.ProductionDate);
        }
        if (oItem.ExpiryDate) {
          oPayload["ExpiryDate"] = oItem.ExpiryDate instanceof Date
            ? oItem.ExpiryDate : new Date(oItem.ExpiryDate);
        }
      }

      sap.ui.core.BusyIndicator.show(0);

      oModel.update(sPath, oPayload, {
        success: function (oData, oResponse) {
          sap.ui.core.BusyIndicator.hide();

          var oSapMsg = this._parseSapMessageHeader(oResponse);
          if (oSapMsg && oSapMsg.message) {
            this._showParsedSapMessage(oSapMsg);
            if (oSapMsg.severity === "error") { return; }
          } else {
            MessageToast.show("Item saved successfully");
          }

          oUI.setProperty("/isSaved", true);

          sap.ui.core.BusyIndicator.show(0);
          oModel.read("/ZI_GR_INBOUND_ITEM", {
            filters: [ new Filter("InboundDlv", FilterOperator.EQ, sPaddedDoc) ],
            success: function (oData2) {
              sap.ui.core.BusyIndicator.hide();
              var aItems   = oData2.results || [];
              var bAllDone = aItems.length > 0 && aItems.every(function (oItm) {
                return oItm.ScanIndicator === true ||
                       parseFloat(oItm.OpenQuantity || oItm.Openquantity || 0) === 0;
              });

              if (bAllDone) {
                sap.m.MessageBox.success("All items have been scanned and saved.", {
                  title            : "All Items Complete",
                  actions          : [sap.m.MessageBox.Action.OK],
                  emphasizedAction : sap.m.MessageBox.Action.OK,
                  onClose: function () {
                    this.getOwnerComponent().getRouter().navTo("GRInboundItemList", { doc: this._sDoc });
                  }.bind(this)
                });
              } else {
                this.getOwnerComponent().getRouter().navTo("RouteInboundMatScan", { doc: this._sDoc });
              }
            }.bind(this),
            error: function () {
              sap.ui.core.BusyIndicator.hide();
              this.getOwnerComponent().getRouter().navTo("RouteInboundMatScan", { doc: this._sDoc });
            }.bind(this)
          });
        }.bind(this),

        error: function (oError) {
          sap.ui.core.BusyIndicator.hide();
          var oSapMsg = this._parseSapMessageHeader(oError);
          if (oSapMsg && oSapMsg.message) {
            this._showParsedSapMessage(oSapMsg);
          } else {
            sap.m.MessageBox.error(
              "Failed to save item:\n" + this._parseSapMessage(oError),
              { title: "Save Failed" }
            );
          }
        }.bind(this)
      });
    },

    onPost: function () {
      var oUI             = this.getView().getModel("ui");
      var oItemModel      = this.getView().getModel("item");
      var bIsSaved        = oUI.getProperty("/isSaved");
      var bIsBatchManaged = oItemModel && oItemModel.getProperty("/IsBatchManaged");
      var bIsDistributed  = oUI.getProperty("/isDistributed");

      var bSkipSaveCheck = bIsBatchManaged && bIsDistributed;

      if (!bSkipSaveCheck && !bIsSaved) {
        sap.m.MessageBox.error("Please save the item first before posting.");
        return;
      }

      var oModel     = this.getOwnerComponent().getModel("ZSB_GRINBOUND");
      var sPaddedDoc = (this._sDoc || "").padStart(10, "0");

      sap.ui.core.BusyIndicator.show(0);

      oModel.read("/ZI_GR_INBOUND_ITEM", {
        filters: [ new Filter("InboundDlv", FilterOperator.EQ, sPaddedDoc) ],
        success: function (oData) {
          sap.ui.core.BusyIndicator.hide();
          var aItems   = oData.results || [];
          var bAnyScan = aItems.some(function (oItm) {
            return oItm.ScanIndicator === true ||
                   parseFloat(oItm.ReceivingQuantity || 0) > 0;
          });

          if (!bAnyScan) {
            sap.m.MessageBox.warning(
              "No items have been scanned or saved yet.\n\nPlease scan at least one item before posting.",
              { title: "Nothing to Post" }
            );
            return;
          }

          this._callPostGR();
        }.bind(this),
        error: function () {
          sap.ui.core.BusyIndicator.hide();
          this._callPostGR();
        }.bind(this)
      });
    },

    _callPostGR: function () {
      var oModel     = this.getOwnerComponent().getModel("ZSB_GRINBOUND");
      var sPaddedDoc = (this._sDoc || "").padStart(10, "0");

      sap.ui.core.BusyIndicator.show(0);

      oModel.callFunction("/PostGR", {
        method        : "POST",
        urlParameters : { "InboundDlv": sPaddedDoc },
        success: function (oData, oResponse) {
          sap.ui.core.BusyIndicator.hide();
          var oSapMsg = this._parseSapMessageHeader(oResponse);
          if (oSapMsg && oSapMsg.severity === "error") {
            sap.m.MessageBox.error(
              oSapMsg.message + (oSapMsg.details ? "\n\n" + oSapMsg.details : ""),
              { title: "Post Failed" }
            );
            return;
          }
          var sSuccessMsg = (oSapMsg && oSapMsg.message)
            ? oSapMsg.message : "Goods Receipt posted successfully.";
          sap.m.MessageBox.success(sSuccessMsg, {
            title  : "Posted",
            onClose: function () { this._performBack(); }.bind(this)
          });
        }.bind(this),
        error: function (oError) {
          sap.ui.core.BusyIndicator.hide();
          var oSapMsg = this._parseSapMessageHeader(oError);
          var sMsg    = (oSapMsg && oSapMsg.message)
            ? oSapMsg.message + (oSapMsg.details ? "\n\n" + oSapMsg.details : "")
            : this._parseSapMessage(oError);
          sap.m.MessageBox.error(sMsg, { title: "Posting Failed" });
        }.bind(this)
      });
    },

    onNext: function () {
      var oUI             = this.getView().getModel("ui");
      var oItemModel      = this.getView().getModel("item");
      var iCurrent        = oUI.getProperty("/index");
      var scanStep        = oUI.getProperty("/scanStep");
      var bIsBatchManaged = oItemModel && oItemModel.getProperty("/IsBatchManaged");

      var bAlreadyScanned   = !!(oItemModel && oItemModel.getProperty("/ScanIndicator") === true);
      var bNeedsSaveWarning = scanStep === "READY" && !bAlreadyScanned && !bIsBatchManaged;

      if (bNeedsSaveWarning) {
        sap.m.MessageBox.confirm(
          "This item has not been saved. Do you want to save and continue or continue without saving?",
          {
            title           : "Item Not Saved",
            actions         : ["Save & Continue", "Continue", sap.m.MessageBox.Action.CANCEL],
            emphasizedAction: "Save & Continue",
            onClose: function (oAction) {
              if (oAction === "Save & Continue") {
                this._saveAndThen(function () { this._navigateToIndex(iCurrent + 1); }.bind(this));
              } else if (oAction === "Continue") {
                this._navigateToIndex(iCurrent + 1);
              }
            }.bind(this)
          }
        );
      } else {
        this._navigateToIndex(iCurrent + 1);
      }
    },

    _navigateToIndex: function (iIndex) {
      if (this._aItems && iIndex < this._aItems.length) {
        this.getOwnerComponent().getRouter().navTo("GRCommon2", {
          doc  : this._sDoc,
          index: String(iIndex)
        });
      } else {
        sap.m.MessageBox.information("This is the last item.", {
          title            : "Last Item",
          actions          : [sap.m.MessageBox.Action.OK],
          emphasizedAction : sap.m.MessageBox.Action.OK,
          onClose: function () {
            this.getOwnerComponent().getRouter().navTo("GRInboundItemList", { doc: this._sDoc });
          }.bind(this)
        });
      }
    },

    /* ================================================================== */
    /*  _saveAndThen — show sap-message, then run callback                */
    /* ================================================================== */

    _saveAndThen: function (fnCallback) {
      var oItemModel = this.getView().getModel("item");
      if (!oItemModel) { return; }
      var oItem = oItemModel.getData();
      if (!oItem || !oItem.Item) { return; }

      var oModel      = this.getOwnerComponent().getModel("ZSB_GRINBOUND");
      var sPaddedDoc  = (this._sDoc || "").padStart(10, "0");
      var sPaddedItem = (oItem._OriginalItem || oItem.Item || "").padStart(6, "0");
      var sPath       = "/ZI_GR_INBOUND_ITEM(InboundDlv='" + sPaddedDoc + "',Item='" + sPaddedItem + "')";

      var oPayload = {
        "DeliveryQuantity" : String(parseFloat(oItem.DeliveryQuantity !== undefined ? oItem.DeliveryQuantity : oItem.Openquantity) || 0),
        "ReceivingQuantity": String(parseFloat(oItem.ReceivingQuantity || 0)),
        "StorageLocation"  : String(oItem.StorageLocation || ""),
        "SupplierBatch"    : String(oItem.SupplierBatch   || "")
      };

      if (oItem.IsBatchManaged && oItem.Batch) {
        oPayload["Batch"] = String(oItem.Batch);
      }

      sap.ui.core.BusyIndicator.show(0);
      oModel.update(sPath, oPayload, {
        success: function (oData, oResponse) {
          sap.ui.core.BusyIndicator.hide();

          var oSapMsg = this._parseSapMessageHeader(oResponse);
          if (oSapMsg && oSapMsg.message) {
            this._showParsedSapMessage(oSapMsg);
            if (oSapMsg.severity === "error") { return; }
          } else {
            MessageToast.show("Item saved");
          }

          this.getView().getModel("ui").setProperty("/isSaved", true);
          if (fnCallback) { fnCallback(); }
        }.bind(this),
        error: function (oError) {
          sap.ui.core.BusyIndicator.hide();
          var oSapMsg = this._parseSapMessageHeader(oError);
          if (oSapMsg && oSapMsg.message) {
            this._showParsedSapMessage(oSapMsg);
          } else {
            sap.m.MessageBox.error("Failed to save:\n" + this._parseSapMessage(oError), { title: "Save Failed" });
          }
        }.bind(this)
      });
    },

    onList: function () {
      this.getOwnerComponent().getRouter().navTo("GRInboundItemList", { doc: this._sDoc });
    },

    /* ================================================================== */
    /*  onBack — warn for ALL item types (batch + non-batch) when unsaved */
    /* ================================================================== */

    onBack: function () {
      var oUI        = this.getView().getModel("ui");
      var oItemModel = this.getView().getModel("item");

      var bIsSaved        = oUI.getProperty("/isSaved");
      var bIsPosted       = oUI.getProperty("/isPosted");
      var bIsDistributed  = oUI.getProperty("/isDistributed");
      var bIsBatchManaged = oItemModel && oItemModel.getProperty("/IsBatchManaged");
      var bAlreadyScanned = !!(oItemModel && oItemModel.getProperty("/ScanIndicator") === true);

      // ── Determine if there is anything unsaved ──────────────────────────
      //
      // No warning needed when ANY of these are true:
      //   1. Item is fully posted (open qty = 0) — nothing left to save
      //   2. ScanIndicator = true — backend already has this item saved
      //   3. isSaved = true — user already saved successfully on this session
      //   4. Batch-managed AND distributed — changes were persisted in
      //      the Distribution page; this page has no additional unsaved data
      //
      var bNoWarningNeeded =
        bIsPosted       ||
        bAlreadyScanned ||
        bIsSaved        ||
        (bIsBatchManaged && bIsDistributed);

      if (bNoWarningNeeded) {
        this.getOwnerComponent().getRouter().navTo("GRInboundItemList", { doc: this._sDoc });
        return;
      }

      // ── Unsaved changes exist for this item — prompt the user ──────────
      sap.m.MessageBox.confirm(
        "You have unsaved changes. If you go back now, your data will be lost.\n\nDo you want to save before leaving?",
        {
          title           : "Unsaved Data",
          actions         : ["Save & Back", "Discard & Back", sap.m.MessageBox.Action.CANCEL],
          emphasizedAction: "Save & Back",
          onClose         : function (oAction) {
            if (oAction === "Save & Back") {
              this._saveAndThen(function () {
                this.getOwnerComponent().getRouter().navTo("GRInboundItemList", { doc: this._sDoc });
              }.bind(this));
            } else if (oAction === "Discard & Back") {
              this.getOwnerComponent().getRouter().navTo("GRInboundItemList", { doc: this._sDoc });
            }
            // CANCEL — stay on page, do nothing
          }.bind(this)
        }
      );
    },

    _performBack: function () {
      if (this.getView().getModel("GR_HEADER_CTX")) {
        this.getView().setModel(null, "GR_HEADER_CTX");
      }
      this.getOwnerComponent().setModel(new JSONModel({ forceReset: true }), "POST_FLAG");
      this.getOwnerComponent().getRouter().navTo("RouteView5");
    },

    /* ================================================================== */
    /*  SAP message helpers                                                */
    /* ================================================================== */

    _parseSapMessageHeader: function (oResponse) {
      try {
        var sHeader = null;
        if (oResponse && oResponse.headers && oResponse.headers["sap-message"]) {
          sHeader = oResponse.headers["sap-message"];
        }
        if (!sHeader && oResponse && oResponse.response && oResponse.response.headers) {
          sHeader = oResponse.response.headers["sap-message"];
        }
        if (!sHeader && oResponse && oResponse["sap-message"]) {
          sHeader = oResponse["sap-message"];
        }
        if (!sHeader) { return null; }

        var oMsg     = JSON.parse(sHeader);
        var aDetails = [];
        if (oMsg.details && oMsg.details.length) {
          oMsg.details.forEach(function (d) {
            if (d.message && d.severity !== "success") { aDetails.push(d.message); }
          });
        }
        return {
          severity: oMsg.severity || "info",
          message : oMsg.message  || "",
          details : aDetails.length ? aDetails.join("\n") : null
        };
      } catch (e) { return null; }
    },

    _showParsedSapMessage: function (oSapMsg) {
      if (!oSapMsg || !oSapMsg.message) { return; }
      var sText = oSapMsg.message + (oSapMsg.details ? "\n\n" + oSapMsg.details : "");
      switch (oSapMsg.severity) {
        case "error"  : sap.m.MessageBox.error(sText,       { title: "Error" });       break;
        case "warning": sap.m.MessageBox.warning(sText,     { title: "Warning" });     break;
        case "success": sap.m.MessageBox.success(sText,     { title: "Success" });     break;
        default       : sap.m.MessageBox.information(sText, { title: "Information" }); break;
      }
    },

    _parseSapMessage: function (oError) {
      try {
        if (!oError) { return "Operation failed. Please try again."; }
        if (!oError.responseText) { return "Operation failed (HTTP " + (oError.statusCode || "?") + ")."; }
        var oResp = JSON.parse(oError.responseText);
        var oErr  = oResp.error;
        if (!oErr) { return "Operation failed. Please try again."; }
        var sTop     = oErr.message && oErr.message.value ? oErr.message.value : "";
        var aDetails = [];
        if (oErr.innererror && oErr.innererror.errordetails) {
          oErr.innererror.errordetails.forEach(function (d) {
            if (d.message && d.severity !== "success") { aDetails.push(d.message); }
          });
        }
        if (aDetails.length) { return aDetails.join("\n"); }
        if (sTop)            { return sTop; }
      } catch (e) { /* ignore */ }
      return "Operation failed. Check backend logs.";
    },

    _handleSapMessageFromResponse: function (oResponse) {
      try {
        var oSapMsg = this._parseSapMessageHeader(oResponse);
        if (!oSapMsg) { return true; }
        this._showParsedSapMessage(oSapMsg);
        return oSapMsg.severity !== "error";
      } catch (e) { return true; }
    }

  });
});