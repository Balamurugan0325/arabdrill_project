sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/m/MessageToast",
  "sap/m/MessageBox",
  "sap/ui/model/json/JSONModel",
  "sap/ui/model/Filter",
  "sap/ui/model/FilterOperator"
], function (Controller, MessageToast, MessageBox, JSONModel, Filter, FilterOperator) {
  "use strict";

  return Controller.extend(
    "managephysicalinventorycount.controller.GRInboundDistribution", {

    onInit: function () {
      this.getOwnerComponent()
        .getRouter()
        .getRoute("GRInboundDistribution")
        .attachPatternMatched(this._onMatched, this);
    },

    _onMatched: function (oEvent) {
      var oArgs   = oEvent.getParameter("arguments");
      this._doc   = oArgs.doc;
      this._index = parseInt(oArgs.index, 10) || 0;

      this._oDistModel = new JSONModel({ busy: true, header: {}, splits: [] });
      this.getView().setModel(this._oDistModel, "inboundDist");

      this._loadFromOData();
    },

    _resolveItemNo: function (oItemRow) {
      if (!oItemRow) { return ""; }
      return String(oItemRow.InboundItem || oItemRow.Item || "").padStart(6, "0");
    },

    _toBool: function (v) {
      return (v === true || v === "true" || v === "X");
    },

    _buildHeader: function (sPaddedDoc, oItemRow, sResolvedItem) {
      if (!oItemRow) { return { InboundDlv: sPaddedDoc }; }
      return {
        InboundDlv      : sPaddedDoc,
        Inbounditem     : sResolvedItem || String(oItemRow.Item || "").padStart(6, "0"),
        Material        : oItemRow.Material       || "",
        MaterialName    : oItemRow.MaterialName   || "",
        Purchaseorder   : oItemRow.PurchaseOrder  || "",
        Openquantity    : String(oItemRow.Openquantity     || oItemRow.OpenQuantity    || "0"),
        OrderQuantity   : String(oItemRow.OrderQuantity    || oItemRow.Orderedquantity || "0"),
        DeliveryQuantity: String(oItemRow.DeliveryQuantity || oItemRow.Openquantity    || "0"),
        Uom             : oItemRow.Unit  || "",
        Plant           : oItemRow.Plant || "",
        Batchmanaged    : this._toBool(oItemRow.BatchManaged) || this._toBool(oItemRow.Batchmanaged),
        Splitindicator  : this._toBool(oItemRow.Splitindicator)
      };
    },

    _loadFromOData: function () {
      var sPaddedDoc = (this._doc || "").padStart(10, "0");
      var oGr2Items  = this.getOwnerComponent().getModel("gr2Items");
      var aItems     = oGr2Items ? (oGr2Items.getProperty("/items") || []) : [];
      var oItemRow   = aItems[this._index] || null;
      var sRefItem   = this._resolveItemNo(oItemRow);
      var oHeader    = this._buildHeader(sPaddedDoc, oItemRow, sRefItem);

      this._oDistModel.setProperty("/header", oHeader);

      console.log("[GRInboundDist] _loadFromOData | index:", this._index,
        "| sRefItem:", sRefItem, "| Batchmanaged:", oHeader.Batchmanaged,
        "| Splitindicator:", oHeader.Splitindicator);

      var sItemReceivingQty = oItemRow ? String(oItemRow.ReceivingQuantity || "0") : "0";
      var sItemDeliveryQty  = oItemRow ? String(oItemRow.DeliveryQuantity  || oItemRow.Openquantity || "0") : "0";
      var sItemOpenQty      = oItemRow ? String(oItemRow.OpenQuantity      || oItemRow.Openquantity || "0") : "0";

      if (!sPaddedDoc.trim() || !sRefItem.trim() ||
          sPaddedDoc === "0000000000" || sRefItem === "000000") {
        this._oDistModel.setData({
          busy: false, header: oHeader,
          splits: [{ _idx: 0, _isExisting: false, _isRemoved: false,
            PostIndicator    : false,
            GRPostedIndicator: false,
            OpenQuantity     : sItemOpenQty,
            DeliveryQuantity : sItemDeliveryQty,
            ReceivingQuantity: sItemReceivingQty,
            Storagelocation: "", StoragelocationName: "",
            Batch: "", Supplierbatch: "", ProductionDate: "", ExpiryDate: "" }]
        });
        return;
      }

      this._oDistModel.setProperty("/busy", true);
      var oModel = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

      oModel.read("/ZI_GR_INBOUND_BATCH", {
        filters: [
          new Filter("InboundDlv",  FilterOperator.EQ, sPaddedDoc),
          new Filter("InboundItem", FilterOperator.EQ, sRefItem)
        ],
        success: function (oData) {
          var aBatch = oData.results || [];
          console.log("[GRInboundDist] ZI_GR_INBOUND_BATCH returned", aBatch.length, "record(s)");

          var aSplits = aBatch.length
            ? aBatch.map(function (r, iIdx) {
                return {
                  _idx               : iIdx,
                  _isExisting        : true,
                  _isRemoved         : false,
                  PostIndicator      : r.PostIndicator === true,
                  GRPostedIndicator  : r.GRPostedIndicator === true,   // FIX: map field from backend
                  OpenQuantity       : String(r.OpenQuantity      || sItemOpenQty    || "0"),
                  DeliveryQuantity   : String(r.DeliveryQuantity  || sItemDeliveryQty || "0"),
                  ReceivingQuantity  : String(r.ReceivingQuantity || "0"),
                  Storagelocation    : r.StorageLocation     || "",
                  StoragelocationName: r.StorageLocationName || r.StorageLocation || "",
                  Batch              : r.Batch               || "",
                  Supplierbatch      : r.SupplierBatch       || "",
                  ProductionDate     : this._toDateStr(r.ProductioDate || r.ProductionDate),
                  ExpiryDate         : this._toDateStr(r.ExpiryDate),
                  InboundDlv         : r.InboundDlv,
                  InboundItem        : r.InboundItem,
                  BatchItem          : r.BatchItem
                };
              }.bind(this))
            : [{ _idx: 0, _isExisting: false, _isRemoved: false,
                 PostIndicator    : false,
                 GRPostedIndicator: false,
                 OpenQuantity     : sItemOpenQty,
                 DeliveryQuantity : sItemDeliveryQty,
                 ReceivingQuantity: sItemReceivingQty,
                 Storagelocation: "", StoragelocationName: "",
                 Batch: "", Supplierbatch: "", ProductionDate: "", ExpiryDate: "" }];

          this._oDistModel.setData({ busy: false, header: oHeader, splits: aSplits });
          this._stampSplitIndexes();
        }.bind(this),

        error: function (oErr) {
          console.error("[GRInboundDist] read error", oErr);
          this._oDistModel.setData({
            busy: false, header: oHeader,
            splits: [{ _idx: 0, _isExisting: false, _isRemoved: false,
              PostIndicator    : false,
              GRPostedIndicator: false,
              OpenQuantity     : sItemOpenQty,
              DeliveryQuantity : sItemDeliveryQty,
              ReceivingQuantity: sItemReceivingQty,
              Storagelocation: "", StoragelocationName: "",
              Batch: "", Supplierbatch: "", ProductionDate: "", ExpiryDate: "" }]
          });
          this._stampSplitIndexes();
          MessageToast.show("Could not load existing splits from backend.");
        }.bind(this)
      });
    },

    _stampSplitIndexes: function () {
      var aSplits = this._oDistModel.getProperty("/splits") || [];
      aSplits.forEach(function (s, i) { s._idx = i; });
      this._oDistModel.setProperty("/splits", aSplits);
      this._oDistModel.refresh(true);
    },

    _toDateStr: function (vDate) {
      if (!vDate) { return ""; }
      var oDate;
      if (typeof vDate === "string" && vDate.indexOf("/Date(") === 0) {
        oDate = new Date(parseInt(vDate.replace(/\/Date\((-?\d+)\)\//, "$1"), 10));
      } else if (vDate instanceof Date) {
        oDate = vDate;
      } else {
        oDate = new Date(vDate);
      }
      if (isNaN(oDate.getTime())) { return ""; }
      return oDate.getFullYear() + "-" +
             ("0" + (oDate.getMonth() + 1)).slice(-2) + "-" +
             ("0" + oDate.getDate()).slice(-2);
    },

    _toODataDate: function (vDate) {
      if (!vDate) { return null; }
      if (vDate instanceof Date) { return vDate; }
      var o = new Date(vDate);
      return isNaN(o.getTime()) ? null : o;
    },

    _showSapMessageHeader: function (oResponse) {
      try {
        if (!oResponse) { return; }
        var sHeader = oResponse.headers && oResponse.headers["sap-message"];
        if (!sHeader) { return; }
        var oMsg = JSON.parse(sHeader);
        var sMsg = oMsg.message || "";
        if (!sMsg) { return; }
        switch (oMsg.severity || "info") {
          case "error"  : MessageBox.error(sMsg,       { title: "Error" });       break;
          case "warning": MessageBox.warning(sMsg,     { title: "Warning" });     break;
          case "success": MessageBox.success(sMsg,     { title: "Success" });     break;
          default       : MessageBox.information(sMsg, { title: "Information" }); break;
        }
      } catch (e) { console.error("_showSapMessageHeader parse error", e); }
    },

    /* ── Formatters ─────────────────────────────────────────────────── */

    formatSplitTitleByIndex: function (iIndex) {
      return "Split " + ((iIndex || 0) + 1);
    },

    formatTotalReceivingQty: function (aSplits) {
      if (!aSplits || !aSplits.length) { return "0"; }
      return parseFloat(aSplits.reduce(function (s, r) {
        return r._isRemoved ? s : s + parseFloat(r.ReceivingQuantity || 0);
      }, 0).toFixed(3)).toString();
    },

    formatStorLoc: function (sLoc, sName) {
      if (!sLoc) { return ""; }
      return sName ? sLoc + " \u2013 " + sName : sLoc;
    },

    /* ── Add Split ──────────────────────────────────────────────────── */

    onAddSplit: function () {
      var oData   = this._oDistModel.getData();
      var aSplits = oData.splits || [];

      if (aSplits.some(function (s) { return s._isRemoved === true; })) {
        MessageToast.show("Please save your changes before adding a new split.");
        return;
      }
      if (oData.header.Splitindicator === true) {
        MessageBox.error("This item is split-locked and cannot be distributed further.",
          { title: "Split Not Allowed" });
        return;
      }
      var iTotal = parseFloat(oData.header.Openquantity || 0);
      var iSum   = aSplits.reduce(function (s, r) {
        return r._isRemoved ? s : s + parseFloat(r.ReceivingQuantity || 0);
      }, 0);
      if (iSum >= iTotal) {
        MessageBox.error("Cannot add split. Total (" + iSum + ") already equals open qty (" + iTotal + ").",
          { title: "Cannot Add Split" });
        return;
      }
      aSplits.push({ _idx: aSplits.length, _isExisting: false, _isRemoved: false,
        PostIndicator    : false,
        GRPostedIndicator: false,
        OpenQuantity     : String(oData.header.Openquantity || "0"),
        DeliveryQuantity : "0",
        ReceivingQuantity: "0",
        Storagelocation: "", StoragelocationName: "",
        Batch: "", Supplierbatch: "", ProductionDate: "", ExpiryDate: "" });
      this._oDistModel.setProperty("/splits", aSplits);
      this._stampSplitIndexes();
    },

    onRemoveSplit: function (oEvent) {
      var sPath  = oEvent.getSource().getBindingContext("inboundDist").getPath();
      var iIndex = parseInt(sPath.split("/").pop(), 10);
      var aSplits = this._oDistModel.getProperty("/splits") || [];
      var oSplit  = aSplits[iIndex];

      console.warn("[GRInboundDist] onRemoveSplit | index:", iIndex,
        "| _isExisting:", oSplit._isExisting, "| BatchItem:", oSplit.BatchItem);

      if (!oSplit._isExisting) {
        aSplits.splice(iIndex, 1);
        this._oDistModel.setProperty("/splits", aSplits);
        this._stampSplitIndexes();
        MessageToast.show("Split removed.");
        return;
      }

      aSplits[iIndex]._isRemoved = true;
      this._oDistModel.setProperty("/splits", aSplits);
      this._oDistModel.refresh(true);

      console.warn("[GRInboundDist] onRemoveSplit Case B — _isRemoved set to TRUE on splits[" + iIndex + "]",
        "| BatchItem:", oSplit.BatchItem, "| Batch:", oSplit.Batch,
        "| verify:", this._oDistModel.getProperty("/splits/" + iIndex + "/_isRemoved"));

      MessageToast.show("Tap Save to confirm.");
    },


    onDeliveryQtyChange: function (oEvent) {
      var sPath = oEvent.getSource().getBindingContext("inboundDist").getPath();
      this._oDistModel.setProperty(sPath + "/DeliveryQuantity", oEvent.getParameter("value"));
    },

    onQtyChange: function (oEvent) {
    var oSource = oEvent.getSource();
    var iEnteredQty = parseFloat(oEvent.getParameter("value") || 0);
    var iTotal = parseFloat(this._oDistModel.getProperty("/header/TotalQty") || 0);

    if (iEnteredQty <= iTotal) {
        // oSource.setValueState("Error");
        oSource.setValueStateText("Quantity exceeds open quantity (" + iTotal + ")");
    } else {
        // oSource.setValueState("None");
    }

    var sPath = oSource.getBindingContext("distribution").getPath();
    this._oDistModel.setProperty(sPath + "/Quantity", iEnteredQty);
},

    /* ── Value Helps ────────────────────────────────────────────────── */

    onStorageLocationVH: function (oEvent) {
      var sPath  = oEvent.getSource().getBindingContext("inboundDist").getPath();
      var oHdr   = this._oDistModel.getProperty("/header");
      var oModel = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

      oModel.read("/I_StorageLocationStdVH", {
        filters: [ new Filter("Plant", FilterOperator.EQ, oHdr.Plant) ],
        success: function (oData) {
          if (!oData.results || !oData.results.length) { MessageToast.show("No storage locations found."); return; }
          var oVH = new sap.m.SelectDialog({
            title: "Select Storage Location", rememberSelections: false,
            items: { path: "/", template: new sap.m.StandardListItem({ title: "{StorageLocation}", description: "{StorageLocationName}" }) },
            confirm: function (oEvt) {
              var oSel = oEvt.getParameter("selectedItem").getBindingContext().getObject();
              this._oDistModel.setProperty(sPath + "/Storagelocation",     oSel.StorageLocation);
              this._oDistModel.setProperty(sPath + "/StoragelocationName", oSel.StorageLocationName);
            }.bind(this),
            cancel: function () {}
          });
          oVH.setModel(new JSONModel(oData.results));
          this.getView().addDependent(oVH);
          oVH.open();
        }.bind(this),
        error: function (oError) { MessageBox.error(this._parseSapMessage(oError)); }.bind(this)
      });
    },

    onBatchVH: function (oEvent) {
      var sPath  = oEvent.getSource().getBindingContext("inboundDist").getPath();
      var oHdr   = this._oDistModel.getProperty("/header");
      var oModel = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

      oModel.read("/MMIMBatchesVH", {
        filters: [
          new Filter("Material", FilterOperator.EQ, oHdr.Material),
          new Filter("Plant",    FilterOperator.EQ, oHdr.Plant)
        ],
        success: function (oData) {
          if (!oData.results || !oData.results.length) { MessageToast.show("No existing batches \u2014 use Auto Create."); return; }
          var oVH = new sap.m.SelectDialog({
            title: "Select Batch", rememberSelections: false,
            items: { path: "/", template: new sap.m.StandardListItem({ title: "{Batch}", description: "{Material}" }) },
            confirm: function (oEvt) {
              var oSel = oEvt.getParameter("selectedItem").getBindingContext().getObject();
              this._oDistModel.setProperty(sPath + "/Batch", oSel.Batch);
              if (oSel.ManufactureDate)         { this._oDistModel.setProperty(sPath + "/ProductionDate", this._toDateStr(oSel.ManufactureDate)); }
              if (oSel.ShelfLifeExpirationDate) { this._oDistModel.setProperty(sPath + "/ExpiryDate",     this._toDateStr(oSel.ShelfLifeExpirationDate)); }
            }.bind(this),
            cancel: function () {}
          });
          oVH.setModel(new JSONModel(oData.results));
          this.getView().addDependent(oVH);
          oVH.open();
        }.bind(this),
        error: function (oError) { MessageBox.error(this._parseSapMessage(oError)); }.bind(this)
      });
    },

    onBatchChange: function (oEvent) {
      var sPath = oEvent.getSource().getBindingContext("inboundDist").getPath();
      this._oDistModel.setProperty(sPath + "/Batch",
        (oEvent.getSource().getValue() || "").trim().toUpperCase());
    },

    onBatchAutoCreate: function (oEvent) {
      var oCtx   = oEvent.getSource().getBindingContext("inboundDist");
      var sPath  = oCtx.getPath();
      var oHdr   = this._oDistModel.getProperty("/header");
      var oSplit = this._oDistModel.getProperty(sPath);

      var sBatch = this._oDistModel.getProperty(sPath + "/Batch");
      if (sBatch && sBatch.trim() !== "") {
        MessageBox.warning("A batch already exists. Clear it first.", {
          title: "Batch Already Exists",
          actions: ["Clear Batch", MessageBox.Action.CANCEL],
          emphasizedAction: "Clear Batch",
          onClose: function (oAction) {
            if (oAction === "Clear Batch") {
              this._oDistModel.setProperty(sPath + "/Batch",          "");
              this._oDistModel.setProperty(sPath + "/Supplierbatch",  "");
              this._oDistModel.setProperty(sPath + "/ProductionDate", "");
              this._oDistModel.setProperty(sPath + "/ExpiryDate",     "");
              MessageToast.show("Batch cleared. You can now auto-create.");
            }
          }.bind(this)
        });
        return;
      }

      var sProdDate = this._oDistModel.getProperty(sPath + "/ProductionDate");
      if (!sProdDate) {
        MessageBox.warning("Please enter the Production Date before auto-creating a batch.", {
          title: "Date Required"
        });
        return;
      }

      var sPaddedDoc  = (this._doc || "").padStart(10, "0");
      var sPaddedItem = (oHdr.Inbounditem || "").padStart(6, "0");

      var sBatchItem = oSplit.BatchItem
        ? String(oSplit.BatchItem).padStart(6, "0")
        : "000001";

      var sEntityPath = "/ZI_GR_INBOUND_BATCH(InboundDlv='" + sPaddedDoc +
                        "',InboundItem='" + sPaddedItem +
                        "',BatchItem='"   + sBatchItem  + "')";

      var oPayload = { ProductioDate: this._toODataDate(sProdDate) };

      console.log("[GRInboundDist] onBatchAutoCreate MERGE | path:", sEntityPath,
        "| payload:", JSON.stringify(oPayload));

      sap.ui.core.BusyIndicator.show(0);

      this.getOwnerComponent().getModel("ZSB_GRINBOUND").update(sEntityPath, oPayload, {
        merge: true,
        success: function (oData, oResponse) {
          sap.ui.core.BusyIndicator.hide();

          var sBatchNew  = "";
          var sExpiryRaw = "";
          var sMsg       = "";

          try {
            var sHeader = oResponse && oResponse.headers && oResponse.headers["sap-message"];
            if (sHeader) {
              var oSM = JSON.parse(sHeader);
              sMsg = oSM.message || "";
              console.log("[GRInboundDist] onBatchAutoCreate sap-message:", sMsg);

              var aBatchMatch = sMsg.match(/Batch[:\s]+(\d+)/i);
              if (aBatchMatch) { sBatchNew = aBatchMatch[1]; }

              var aExpiryMatch = sMsg.match(/Expiry\s+Date[:\s]+(\d{8})/i);
              if (aExpiryMatch) { sExpiryRaw = aExpiryMatch[1]; }
            }
          } catch (e) {
            console.error("[GRInboundDist] sap-message parse error", e);
          }

          if (sBatchNew) {
            this._oDistModel.setProperty(sPath + "/Batch", sBatchNew);
            console.log("[GRInboundDist] Batch set to:", sBatchNew);
          }

          if (sExpiryRaw && sExpiryRaw.length === 8) {
            var sExpiryFormatted = sExpiryRaw.substring(0, 4) + "-" +
                                   sExpiryRaw.substring(4, 6) + "-" +
                                   sExpiryRaw.substring(6, 8);
            this._oDistModel.setProperty(sPath + "/ExpiryDate", sExpiryFormatted);
            console.log("[GRInboundDist] ExpiryDate set to:", sExpiryFormatted);
          }

          this._oDistModel.refresh(true);
          MessageToast.show("Batch created successfully.");
        }.bind(this),

        error: function (oError) {
          sap.ui.core.BusyIndicator.hide();
          var sErrMsg = "";
          try {
            var oResp = JSON.parse(oError.responseText);
            sErrMsg = oResp.error && oResp.error.message && oResp.error.message.value
              ? oResp.error.message.value : "";
            if (!sErrMsg && oResp.error.innererror && oResp.error.innererror.errordetails) {
              var aDet = oResp.error.innererror.errordetails.filter(function (d) {
                return d.severity !== "success";
              });
              if (aDet.length) { sErrMsg = aDet.map(function (d) { return d.message; }).join("\n"); }
            }
          } catch (e) {
            sErrMsg = this._parseSapMessage(oError);
          }
          MessageBox.error(sErrMsg || "Failed to create batch. Check backend logs.", {
            title: "Auto Create Failed"
          });
        }.bind(this)
      });
    },

    onSupplierBatchVH: function (oEvent) {
      var sPath  = oEvent.getSource().getBindingContext("inboundDist").getPath();
      var oHdr   = this._oDistModel.getProperty("/header");
      var oModel = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

      oModel.read("/MMIMSUPPLIERBATCHVH", {
        filters: [
          new Filter("Material", FilterOperator.EQ, oHdr.Material),
          new Filter("Plant",    FilterOperator.EQ, oHdr.Plant)
        ],
        success: function (oData) {
          if (!oData.results || !oData.results.length) { MessageToast.show("No supplier batches found."); return; }
          var oVH = new sap.m.SelectDialog({
            title: "Select Supplier Batch", rememberSelections: false,
            items: { path: "/", template: new sap.m.StandardListItem({ title: "{BatchBySupplier}", description: "{Batch}" }) },
            confirm: function (oEvt) {
              var oSel = oEvt.getParameter("selectedItem").getBindingContext().getObject();
              this._oDistModel.setProperty(sPath + "/Supplierbatch", oSel.BatchBySupplier);
            }.bind(this),
            cancel: function () {}
          });
          oVH.setModel(new JSONModel(oData.results));
          this.getView().addDependent(oVH);
          oVH.open();
        }.bind(this),
        error: function (oError) { MessageBox.error(this._parseSapMessage(oError)); }.bind(this)
      });
    },

    onProductionDateChange: function (oEvent) {
      var oDP   = oEvent.getSource();
      var sPath = oDP.getBindingContext("inboundDist").getPath();
      var oHdr  = this._oDistModel.getProperty("/header");
      if (!oDP.isValidValue()) { return; }

      this._oDistModel.setProperty(sPath + "/ProductionDate", oDP.getValue() || "");

      var sBatchItem = this._oDistModel.getProperty(sPath + "/BatchItem");
      if (!sBatchItem) { return; }

      var sPaddedDoc  = (this._doc || "").padStart(10, "0");
      var sPaddedItem = (oHdr.Inbounditem || "").padStart(6, "0");
      var sEntityPath = "/ZI_GR_INBOUND_BATCH(InboundDlv='" + sPaddedDoc +
                        "',InboundItem='" + sPaddedItem +
                        "',BatchItem='"   + String(sBatchItem).padStart(6, "0") + "')";

      sap.ui.core.BusyIndicator.show(0);
      this.getOwnerComponent().getModel("ZSB_GRINBOUND").update(sEntityPath,
        { ProductioDate: this._toODataDate(oDP.getValue()) },
        {
          merge  : true,
          success: function (oData, oResponse) { sap.ui.core.BusyIndicator.hide(); this._showSapMessageHeader(oResponse); }.bind(this),
          error  : function (oError)           { sap.ui.core.BusyIndicator.hide(); MessageBox.error(this._parseSapMessage(oError)); }.bind(this)
        }
      );
    },

    onExpiryDateChange: function (oEvent) {
      var oDP = oEvent.getSource();
      if (oDP.isValidValue()) {
        this._oDistModel.setProperty(
          oDP.getBindingContext("inboundDist").getPath() + "/ExpiryDate",
          oDP.getValue() || "");
      }
    },

    /* ================================================================== */
    /*  onSave                                                              */
    /* ================================================================== */
    onSave: function () {
      var oData    = this._oDistModel.getData();
      var aSplits  = oData.splits || [];
      var aActive  = aSplits.filter(function (s) { return !s._isRemoved; });
      var aRemoved = aSplits.filter(function (s) { return  s._isRemoved; });

      if (aActive.length === 0 && aRemoved.length > 0) {
        this._persistSplits(); return;
      }

      var iTotal = parseFloat(oData.header.Openquantity || 0);
      var iSum   = aActive.reduce(function (s, r) { return s + parseFloat(r.ReceivingQuantity || 0); }, 0);

      if (iSum === 0) { MessageToast.show("Please enter receiving quantities."); return; }
      if (iSum > iTotal) {
        MessageBox.error("Total (" + parseFloat(iSum.toFixed(3)) + ") exceeds open qty (" + iTotal + ").",
          { title: "Quantity Error" }); return;
      }

      if (oData.header.Batchmanaged === true &&
          oData.header.Splitindicator !== true &&
          aActive.some(function (r) { return !r.Batch; })) {
        MessageBox.warning("One or more splits are missing a Batch.",
          { title: "Batch Required" }); return;
      }

      this._persistSplits();
    },

    _persistSplits: function () {
      var oHdr        = this._oDistModel.getProperty("/header");
      var sPaddedDoc  = (this._doc || "").padStart(10, "0");
      var sPaddedItem = (oHdr.Inbounditem || "").padStart(6, "0");
      var oModel      = this.getOwnerComponent().getModel("ZSB_GRINBOUND");

      var aSplits = this._oDistModel.getProperty("/splits") || [];

      console.warn("[GRInboundDist] _persistSplits — FULL SPLIT STATE:",
        JSON.stringify(aSplits.map(function (s) {
          return { _idx: s._idx, _isExisting: s._isExisting, _isRemoved: s._isRemoved,
                   BatchItem: s.BatchItem, Batch: s.Batch, RecvQty: s.ReceivingQuantity };
        }))
      );

      var aToProcess = aSplits.filter(function (s) {
        return s._isExisting === true || (!s._isExisting && s._isRemoved !== true);
      });

      console.warn("[GRInboundDist] _persistSplits — aToProcess:",
        JSON.stringify(aToProcess.map(function (s) {
          return { BatchItem: s.BatchItem, _isExisting: s._isExisting, _isRemoved: s._isRemoved };
        }))
      );

      var iTotal  = aToProcess.length;
      var iDone   = 0;
      var aErrors = [];

      if (iTotal === 0) { MessageToast.show("No changes to save."); return; }

      oModel.resetChanges();
      sap.ui.core.BusyIndicator.show(0);

      var fnAllDone = function () {
        sap.ui.core.BusyIndicator.hide();
        if (aErrors.length) {
          MessageBox.warning(aErrors.length + " operation(s) failed:\n" + aErrors.join("\n"),
            { title: "Partial Save" });
        } else {
          MessageToast.show("All splits saved successfully.");
          this.getOwnerComponent().getRouter().navTo("GRCommon2",
            { doc: this._doc, index: String(this._index) });
        }
      }.bind(this);

      var iNewKey = 0;

      aToProcess.forEach(function (oSplit) {

        var sBatchItem = oSplit.BatchItem
          ? String(oSplit.BatchItem).padStart(6, "0")
          : (++iNewKey, String(iNewKey).padStart(6, "0"));

        var sPath = "/ZI_GR_INBOUND_BATCH(InboundDlv='" + sPaddedDoc +
                    "',InboundItem='" + sPaddedItem +
                    "',BatchItem='"   + sBatchItem  + "')";

        var oPayload;

        if (oSplit._isRemoved === true) {
          oPayload = {
            RemoveSplitInd   : "X",
            DeliveryQuantity : String(parseFloat(oSplit.DeliveryQuantity  || 0)),
            ReceivingQuantity: String(parseFloat(oSplit.ReceivingQuantity || 0)),
            StorageLocation  : String(oSplit.Storagelocation || ""),
            Batch            : String(oSplit.Batch           || ""),
            SupplierBatch    : String(oSplit.Supplierbatch   || "")
          };
          if (oSplit.ProductionDate) { oPayload.ProductioDate = this._toODataDate(oSplit.ProductionDate); }
          if (oSplit.ExpiryDate)     { oPayload.ExpiryDate    = this._toODataDate(oSplit.ExpiryDate); }
          console.warn(">>> REMOVE PATCH (RemoveSplitInd:'X') <<<", "| path:", sPath, "| payload:", JSON.stringify(oPayload));
        } else {
          oPayload = {
            RemoveSplitInd   : "",
            DeliveryQuantity : String(parseFloat(oSplit.DeliveryQuantity  || 0)),
            ReceivingQuantity: String(parseFloat(oSplit.ReceivingQuantity || 0)),
            StorageLocation  : String(oSplit.Storagelocation || ""),
            Batch            : String(oSplit.Batch           || ""),
            SupplierBatch    : String(oSplit.Supplierbatch   || "")
          };
          if (oSplit.ProductionDate) { oPayload.ProductioDate = this._toODataDate(oSplit.ProductionDate); }
          if (oSplit.ExpiryDate)     { oPayload.ExpiryDate    = this._toODataDate(oSplit.ExpiryDate); }
          console.warn(">>> UPSERT PATCH (RemoveSplitInd:'') <<<", "| path:", sPath, "| payload:", JSON.stringify(oPayload));
        }

        oModel.update(sPath, oPayload, {
          merge  : true,
          success: function (oRespData, oResponse) {
            console.warn("PATCH SUCCESS | BatchItem:", sBatchItem, "| wasRemoved:", oSplit._isRemoved);
            this._showSapMessageHeader(oResponse);
            if (oSplit._isRemoved !== true) {
              oSplit.BatchItem   = sBatchItem;
              oSplit.InboundDlv  = sPaddedDoc;
              oSplit.InboundItem = sPaddedItem;
              oSplit._isExisting = true;
            }
            iDone++;
            if (iDone === iTotal) { fnAllDone(); }
          }.bind(this),

          error: function (oError) {
            console.error("PATCH FAILED | BatchItem:", sBatchItem,
              "| wasRemoved:", oSplit._isRemoved,
              "| status:", oError.statusCode,
              "| response:", oError.responseText);
            this._showSapMessageHeader(oError.response || oError);
            aErrors.push((oSplit._isRemoved ? "Remove " : "Upsert ") +
              sBatchItem + ": " + this._parseSapMessage(oError));
            iDone++;
            if (iDone === iTotal) { fnAllDone(); }
          }.bind(this)
        });

      }.bind(this));
    },

    /* ── Navigation ─────────────────────────────────────────────────── */

    onBack: function () {
      var oData    = this._oDistModel.getData();
      var aSplits  = oData.splits || [];

      var bHasPendingRemovals = aSplits.some(function (s) { return s._isRemoved === true; });
      var bHasNewSplits       = aSplits.some(function (s) { return s._isExisting === false; });
      var iSum = aSplits.reduce(function (acc, s) {
        return s._isRemoved ? acc : acc + parseFloat(s.ReceivingQuantity || 0);
      }, 0);
      var bHasQtyEntered = iSum > 0;

      var bHasUnsavedChanges = bHasPendingRemovals || bHasNewSplits || bHasQtyEntered;

      if (!bHasUnsavedChanges) {
        this._navBack();
        return;
      }

      MessageBox.warning(
        "You have unsaved changes. Data will be lost.\nDo you want to save before leaving?",
        {
          title           : "Unsaved Changes",
          actions         : ["Save", "Leave", MessageBox.Action.CANCEL],
          emphasizedAction: "Save",
          onClose         : function (sAction) {
            if (sAction === "Save") {
              this.onSave();
            } else if (sAction === "Leave") {
              this._navBack();
            }
          }.bind(this)
        }
      );
    },

    _navBack: function () {
      this.getOwnerComponent().getRouter().navTo("GRCommon2",
        { doc: this._doc, index: String(this._index) });
    },

    /* ── Error helpers ──────────────────────────────────────────────── */

    _parseSapMessage: function (oError) {
      try {
        if (!oError) { return "Operation failed. Please try again."; }
        if (!oError.responseText) { return "Operation failed (HTTP " + (oError.statusCode || "?") + ")."; }
        var oResp = JSON.parse(oError.responseText);
        var oErr  = oResp.error;
        if (!oErr) { return "Operation failed. Please try again."; }
        var sTop = oErr.message && oErr.message.value ? oErr.message.value : "";
        var aDet = [];
        if (oErr.innererror && oErr.innererror.errordetails) {
          oErr.innererror.errordetails.forEach(function (d) {
            if (d.message && d.severity !== "success") { aDet.push(d.message); }
          });
        }
        return aDet.length ? aDet.join("\n") : (sTop || "Operation failed.");
      } catch (e) { console.error("_parseSapMessage error", e); }
      return "Operation failed. Check backend logs.";
    }

  });
});