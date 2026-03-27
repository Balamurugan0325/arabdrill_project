sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel",
  "sap/m/MessageToast"
], function (Controller, JSONModel, MessageToast) {
  "use strict";

  return Controller.extend(
    "managephysicalinventorycount.controller.GRInboundItemList", {

    onInit: function () {
      this.getOwnerComponent()
        .getRouter()
        .getRoute("GRInboundItemList")
        .attachPatternMatched(this._onMatched, this);
    },

    _onMatched: function (oEvent) {
      this._sDoc = oEvent.getParameter("arguments").doc;
      this._refreshItemList();
    },

    _refreshItemList: function () {

      var oModel = this.getOwnerComponent().getModel("ZSB_GRINBOUND");
      var sDoc   = this._sDoc;

      if (!sDoc) { return; }

      var sPaddedDoc = String(sDoc).padStart(10, "0");

      sap.ui.core.BusyIndicator.show(0);

      oModel.read("/ZR_GRINBOUND('" + sPaddedDoc + "')/to_Item", {

        success: function (oData) {

          sap.ui.core.BusyIndicator.hide();

          var aItems = oData.results || [];

          if (aItems.length) {
            console.log("[GRItemList] to_Item[0]:", JSON.stringify(aItems[0]));
          }

          console.log("[GRItemList] items:", aItems.length);

          var aFinal = [];

          aItems.forEach(function (oItem) {
            aFinal.push({
              Item              : oItem.Item,
              Inbounditem       : oItem.Item,
              BatchItem         : "",
              _rowKey           : oItem.Item + "||",
              _isBatchRow       : false,
              PurchaseOrder     : oItem.PurchaseOrder  || "",
              PurchaseItem      : oItem.PurchaseItem   || "",
              Material          : oItem.Material       || "",
              MaterialName      : oItem.MaterialName   || "",
              Plant             : oItem.Plant          || "",
              PlantName         : oItem.PlantName      || "",
              Supplier          : oItem.Supplier       || "",
              SupplierName      : oItem.SupplierName   || "",
              Batch             : oItem.Batch          || "",
              BatchDisplay      : oItem.Batch          || "-",
              SupplierBatch     : oItem.SupplierBatch  || "",
              Supplierbatch     : oItem.SupplierBatch  || "",
              BatchManaged      : oItem.BatchManaged,
              Batchmanaged      : oItem.BatchManaged,
              OpenQuantity      : oItem.OpenQuantity,
              Openquantity      : oItem.OpenQuantity,
              OrderQuantity     : oItem.OrderQuantity,
              ReceivingQuantity : oItem.ReceivingQuantity,
              DeliveryQuantity  : oItem.DeliveryQuantity,
              Deliveredquantity : oItem.DeliveryQuantity,
              Unit              : oItem.Unit || "",
              StorageLocation   : oItem.StorageLocation || "",
              Storagelocation   : oItem.StorageLocation || "",
              StorageBin        : oItem.StorageBin      || "",
              ScanIndicator     : oItem.ScanIndicator,
              ScanDisplay       : oItem.ScanIndicator ? "Yes" : "No"
            });
          });

          var oScanModel = this.getOwnerComponent().getModel("SCAN_CTX");

          if (oScanModel && oScanModel.getProperty("/ScannedMaterial")) {

            var sScannedMaterial = String(
              oScanModel.getProperty("/ScannedMaterial") || ""
            ).trim().toUpperCase();

            console.log("[GRItemList] Scanned Material:", sScannedMaterial);

            var bMaterialExists = aFinal.some(function (row) {
              return String(row.Material || "").trim().toUpperCase() === sScannedMaterial;
            });

            if (!bMaterialExists) {
              MessageToast.show("Wrong Material");
              return;
            }

            aFinal = aFinal.filter(function (row) {
              return String(row.Material || "").trim().toUpperCase() === sScannedMaterial;
            });

            console.log("[GRItemList] Filtered rows:", aFinal.length);
            this.getOwnerComponent().setModel(null, "SCAN_CTX");
          }

          if (!aFinal.length) {
            MessageToast.show("No items found");
            return;
          }

          console.log("[GRItemList] final rows:", aFinal.length);

          var oItemsModel = this.getOwnerComponent().getModel("gr2Items");
          if (!oItemsModel) {
            oItemsModel = new sap.ui.model.json.JSONModel();
            this.getOwnerComponent().setModel(oItemsModel, "gr2Items");
          }
          oItemsModel.setData({ items: aFinal });

        }.bind(this),

        error: function () {
          sap.ui.core.BusyIndicator.hide();
          MessageToast.show("Failed to load items");
        }
      });
    },

    formatItemDisplay: function (sItem, sBatchItem) {
      if (sBatchItem) { return sBatchItem; }
      return sItem;
    },

    onItemPress: function (oEvent) {
      var oSource = oEvent.getParameter("listItem") || oEvent.getSource();
      var oCtx    = oSource.getBindingContext("gr2Items");

      if (!oCtx) {
        MessageToast.show("Unable to get item details");
        return;
      }

      var oPressed = oCtx.getObject();
      var aItems   = this.getOwnerComponent().getModel("gr2Items").getProperty("/items");

      var iIndex = aItems.findIndex(function (row) {
        return row._rowKey === oPressed._rowKey;
      });

      if (iIndex === -1) {
        iIndex = aItems.findIndex(function (row) {
          return row.Item === oPressed.Item &&
                 String(row.BatchItem || "") === String(oPressed.BatchItem || "");
        });
      }

      if (iIndex === -1) {
        MessageToast.show("Could not locate item in list");
        return;
      }

      console.log("[GRItemList] Press: Item=" + oPressed.Item +
        " BatchItem=" + (oPressed.BatchItem || "-") +
        " → index=" + iIndex);

      this.getOwnerComponent().setModel(
        new JSONModel({
          Item     : oPressed.Item     || "",
          BatchItem: oPressed.BatchItem || ""
        }),
        "ITEM_CTX"
      );

      this.getOwnerComponent().getRouter().navTo("GRCommon2", {
        doc:   this._sDoc,
        index: iIndex
      });
    },

    onBack: function () {
      this.getOwnerComponent().getRouter().navTo("RouteView5");
    },

    onPost: function () {
      var that = this;
      sap.m.MessageBox.confirm(
        "Post Goods Receipt for Inbound Delivery " + this._sDoc + "?",
        {
          title            : "Confirm Post",
          actions          : [sap.m.MessageBox.Action.YES, sap.m.MessageBox.Action.NO],
          emphasizedAction : sap.m.MessageBox.Action.YES,
          onClose          : function (oAction) {
            if (oAction === sap.m.MessageBox.Action.YES) {
              that._callPostGR();
            }
          }
        }
      );
    },

    _callPostGR: function () {
      var oModel     = this.getOwnerComponent().getModel("ZSB_GRINBOUND");
      var sPaddedDoc = String(this._sDoc || "").padStart(10, "0");
      sap.ui.core.BusyIndicator.show(0);
      this._doPostGR(sPaddedDoc, oModel);
    },

    _doPostGR: function (sPaddedDoc, oModel) {
      oModel.callFunction("/PostGR", {
        method        : "POST",
        urlParameters : { "InboundDlv": sPaddedDoc },
        success: function (oData, oResponse) {
          sap.ui.core.BusyIndicator.hide();
          var oSapMsg = this._parseSapMessageHeader(oResponse);

          if (oSapMsg && oSapMsg.severity === "error") {
            var sErrMsg = this._deduplicateMessage(
              oSapMsg.message + (oSapMsg.details ? "\n\n" + oSapMsg.details : "")
            );
            sap.m.MessageBox.error(sErrMsg, {
              title  : "Post Failed",
              onClose: function () {
                this.getOwnerComponent().setModel(
                  new JSONModel({ forceReset: true }), "POST_FLAG"
                );
                this.getOwnerComponent().getRouter().navTo("RouteView5");
              }.bind(this)
            });
            return;
          }

          var sSuccessMsg = (oSapMsg && oSapMsg.message)
            ? oSapMsg.message : "Goods Receipt posted successfully.";
          sap.m.MessageBox.success(sSuccessMsg, {
            title  : "Posted",
            onClose: function () {
              ["GR_HEADER", "GR_CONTEXT", "GR_HEADER_CTX", "gr2Items", "itemStates", "distribution"]
                .forEach(function (s) {
                  if (this.getOwnerComponent().getModel(s)) {
                    this.getOwnerComponent().setModel(null, s);
                  }
                }.bind(this));
              this.getOwnerComponent().setModel(
                new JSONModel({ forceReset: true }),
                "POST_FLAG"
              );
              this.getOwnerComponent().getRouter().navTo("RouteView5");
            }.bind(this)
          });
        }.bind(this),

        error: function (oError) {
          sap.ui.core.BusyIndicator.hide();
          var oSapMsg = this._parseSapMessageHeader(oError);
          var sRaw = (oSapMsg && oSapMsg.message)
            ? oSapMsg.message + (oSapMsg.details ? "\n\n" + oSapMsg.details : "")
            : this._parseError(oError);
          var sMsg = this._deduplicateMessage(sRaw);
          sap.m.MessageBox.error(sMsg, {
            title  : "Post Failed",
            onClose: function () {
              this.getOwnerComponent().setModel(
                new JSONModel({ forceReset: true }), "POST_FLAG"
              );
              this.getOwnerComponent().getRouter().navTo("RouteView5");
            }.bind(this)
          });
        }.bind(this)
      });
    },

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
        var oMsg = JSON.parse(sHeader);
        var aDetails = [];
        if (oMsg.details && oMsg.details.length) {
          oMsg.details.forEach(function (d) {
            if (d.message && d.severity !== "success") { aDetails.push(d.message); }
          });
        }
        return {
          severity : oMsg.severity || "error",
          message  : oMsg.message  || "",
          details  : aDetails.length ? aDetails.join("\n") : null
        };
      } catch (e) {
        console.error("Failed to parse sap-message header:", e);
        return null;
      }
    },

    _deduplicateMessage: function (sMsg) {
      if (!sMsg) { return sMsg; }
      var aSeen = [];
      sMsg.split("\n").forEach(function (sLine) {
        var sTrimmed = sLine.trim();
        if (sTrimmed && aSeen.indexOf(sTrimmed) === -1) {
          aSeen.push(sTrimmed);
        }
      });
      return aSeen.join("\n");
    },

    _parseError: function (oError) {
      try {
        if (!oError) { return "Operation failed."; }
        if (!oError.responseText) {
          return "Operation failed (HTTP " + (oError.statusCode || "?") + ").";
        }
        var oResp = JSON.parse(oError.responseText);
        var oErr  = oResp.error;
        if (!oErr) { return "Operation failed."; }
        var aDetails = [];
        if (oErr.innererror && oErr.innererror.errordetails) {
          oErr.innererror.errordetails.forEach(function (d) {
            if (d.message && d.severity !== "success") { aDetails.push(d.message); }
          });
        }
        if (aDetails.length)                    { return aDetails.join("\n"); }
        if (oErr.message && oErr.message.value) { return oErr.message.value; }
      } catch (e) {
        console.error("Error parsing error response:", e);
      }
      return "Operation failed. Check backend logs.";
    },

    _padInbound    : function (sDoc) { return sDoc ? String(sDoc).padStart(10, "0") : ""; },
    formatStatusIcon  : function () { return ""; },
    formatStatusColor : function () { return "None"; },
    formatBoolean     : function (bValue) { return bValue === true ? "Yes" : "No"; }

  });
});