sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/Fragment",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast",
    "sap/ui/core/BusyIndicator"
], function (
    Controller,
    Fragment,
    JSONModel,
    Filter,
    FilterOperator,
    BarcodeScanner,
    MessageToast,
    BusyIndicator
) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.GRForInboundDelivery", {

        /* ================================================================== */
        /*  Lifecycle                                                          */
        /* ================================================================== */

        onInit: function () {
            this._bScanned    = false;
            this._bItemsReady = false;

            var oHeaderModel = new JSONModel({
                visible:      false,
                hasError:     false,
                InboundDlv:   "",
                Vendorname:   "",
                Billoflading: "",
                Deliverynote: "",
                Documentdate: "",
                Postingdate:  ""
            });

            this.getView().setModel(oHeaderModel, "header");

            var oRouter = this.getOwnerComponent().getRouter();
            var oRoute  = oRouter.getRoute("RouteView5");
            if (oRoute) {
                oRoute.attachPatternMatched(this._onRouteMatched, this);
            }
        },

       

        _onRouteMatched: function () {
            // Consume POST_FLAG (set by GRCommon2._performBack or GRInboundItemList after post)
            var oPostFlag = this.getOwnerComponent().getModel("POST_FLAG");
            if (oPostFlag && oPostFlag.getProperty("/forceReset")) {
                this.getOwnerComponent().setModel(null, "POST_FLAG");
                // Also clear BACK_NAV_FLAG in case it was set before post
                this.getOwnerComponent().setModel(null, "BACK_NAV_FLAG");
                console.log("[GRInbound] POST_FLAG detected — full reset + open scanner");
                this._resetPage();
                return;
            }

            // Consume BACK_NAV_FLAG (set by _mergeHeaderAndNavigate when going to List/Scan)
            var oBackFlag = this.getOwnerComponent().getModel("BACK_NAV_FLAG");
            var bIsBack   = !!(oBackFlag && oBackFlag.getProperty("/isBack"));
            if (oBackFlag) {
                this.getOwnerComponent().setModel(null, "BACK_NAV_FLAG");
            }

            console.log("[GRInbound] Route matched | isBack:", bIsBack);

            if (bIsBack) {
                // Returning from List or Scan — restore the input field, keep loaded data
                var oHeaderData = this.getView().getModel("header").getData();
                var oInput = this.byId("inpDel");
                if (oInput && oHeaderData.InboundDlv) {
                    oInput.setValue(oHeaderData.InboundDlv);
                }
                console.log("[GRInbound] Restored loaded doc:", oHeaderData.InboundDlv);
            } else {
                // First visit, Menu, or any unrecognised source → full reset
                console.log("[GRInbound] No back flag — full reset + open scanner");
                this._resetPage();
            }
        },

        /* ================================================================== */
        /*  Page reset                                                         */
        /* ================================================================== */

        _resetPage: function () {
            this._bScanned    = false;
            this._bItemsReady = false;

            var oHeaderModel = this.getView().getModel("header");
            if (oHeaderModel) {
                oHeaderModel.setData({
                    visible:      false,
                    hasError:     false,
                    InboundDlv:   "",
                    Vendorname:   "",
                    Billoflading: "",
                    Deliverynote: "",
                    Documentdate: "",
                    Postingdate:  ""
                });
            }

            ["GR_HEADER", "GR_PREFETCHED_ITEMS", "GR_CONTEXT"].forEach(function (s) {
                if (this.getOwnerComponent().getModel(s)) {
                    this.getOwnerComponent().setModel(null, s);
                }
            }.bind(this));

            var oInput = this.byId("inpDel");
            if (oInput) {
                oInput.setValue("");
                oInput.focus();
            }

            setTimeout(function () {
                this._openScanner();
            }.bind(this), 500);
        },

        _ddMMyyyyToODataDate: function (sDate) {
            if (!sDate) { return null; }
            var aParts = sDate.split("-");
            if (aParts.length !== 3) { return null; }
            var iDay   = parseInt(aParts[0], 10);
            var iMonth = parseInt(aParts[1], 10) - 1;
            var iYear  = parseInt(aParts[2], 10);
            var oUTCDate = new Date(Date.UTC(iYear, iMonth, iDay));
            return "/Date(" + oUTCDate.getTime() + ")/";
        },

        onBeforeRendering: function () {
            console.log("onBeforeRendering called");
        },

        onAfterRendering: function () {
            var oInput = this.byId("inpDel");
            if (oInput) { oInput.focus(); }
        },

        /* ================================================================== */
        /*  Scanner                                                            */
        /* ================================================================== */

        _openScanner: function () {
            console.log("Opening scanner");
            BarcodeScanner.scan(
                function (oResult) {
                    if (oResult && oResult.text) {
                        console.log("Scanned:", oResult.text);
                        this.byId("inpDel").setValue(oResult.text);
                        this._loadInboundDetails(oResult.text);
                    }
                }.bind(this),
                function () {
                    console.log("Scanner cancelled");
                    MessageToast.show("Scanner cancelled");
                    this._bScanned = false;
                }.bind(this)
            );
        },

        /* ================================================================== */
        /*  Live-change on manual input (debounced 500ms, min 3 chars)        */
        /* ================================================================== */

        onInboundLiveChange: function (oEvent) {
            var sValue = oEvent.getParameter("value");

            if (this._searchTimeout) {
                clearTimeout(this._searchTimeout);
            }

            if (!sValue || sValue.length < 3) { return; }

            this._searchTimeout = setTimeout(function () {
                this._loadInboundDetails(sValue);
            }.bind(this), 500);
        },

        /* ================================================================== */
        /*  Load inbound details                                               */
        /* ================================================================== */

        _loadInboundDetails: function (sValue) {
            var oModel       = this.getOwnerComponent().getModel("ZSB_GRINBOUND");
            var oHeaderModel = this.getView().getModel("header");
            var sCurrentDate = this._formatDateToDDMMYYYY(new Date());

            this._bItemsReady = false;

            oHeaderModel.setData({
                visible:      false,
                hasError:     false,
                InboundDlv:   "",
                Vendorname:   "",
                Billoflading: "",
                Deliverynote: "",
                Documentdate: "",
                Postingdate:  ""
            });

            BusyIndicator.show(0);

            var sPaddedDoc     = (sValue || "").padStart(10, "0");
            var sODataDocDate  = this._ddMMyyyyToODataDate(sCurrentDate);
            var sODataPostDate = this._ddMMyyyyToODataDate(sCurrentDate);

            var oPayload = {
                "InboundDlv":   sPaddedDoc,
                "Documentdate": sODataDocDate,
                "Postingdate":  sODataPostDate
            };

            oModel.create("/ZR_GRINBOUND", oPayload, {
                success: function (oData) {
                    var sDocToRead = (oData && oData.InboundDlv) ? oData.InboundDlv : sPaddedDoc;
                    this._readInboundHeader(sDocToRead, oModel, oHeaderModel, sCurrentDate);
                }.bind(this),
                error: function () {
                    this._readInboundHeader(sPaddedDoc, oModel, oHeaderModel, sCurrentDate);
                }.bind(this)
            });
        },

        /* ================================================================== */
        /*  GET header after CREATE                                            */
        /* ================================================================== */

        _readInboundHeader: function (sPaddedDoc, oModel, oHeaderModel, sCurrentDate) {
            oModel.read("/ZR_GRINBOUND", {
                filters: [ new Filter("InboundDlv", FilterOperator.EQ, sPaddedDoc) ],
                urlParameters: { "$top": 1 },

                success: function (oData) {
                    BusyIndicator.hide();

                    if (!oData.results || !oData.results.length) {
                        sap.m.MessageBox.error("Inbound Delivery not found");
                        return;
                    }

                    var oHeader = oData.results[0];

                    oHeaderModel.setData({
                        visible:      true,
                        hasError:     false,
                        InboundDlv:   oHeader.InboundDlv,
                        Vendorname:   oHeader.Vendorname   || "",
                        Billoflading: oHeader.Billoflading || "",
                        Deliverynote: oHeader.Deliverynote || "",
                        Documentdate: oHeader.Documentdate
                            ? this._formatDateToDDMMYYYY(new Date(oHeader.Documentdate))
                            : sCurrentDate,
                        Postingdate: oHeader.Postingdate
                            ? this._formatDateToDDMMYYYY(new Date(oHeader.Postingdate))
                            : sCurrentDate
                    });

                    this.getOwnerComponent().setModel(
                        new JSONModel({ InboundDlv: oHeader.InboundDlv }),
                        "GR_CONTEXT"
                    );

                    this._preFetchItems(oHeader.InboundDlv);
                }.bind(this),

                error: function (oError) {
                    BusyIndicator.hide();
                    sap.m.MessageBox.error(this._parseSapErrorMessage(oError), {
                        title: "Load Failed",
                        onClose: function () { this._resetPage(); }.bind(this)
                    });
                }.bind(this)
            });
        },

        _formatDateToDDMMYYYY: function (vDate) {
            if (!vDate) { return ""; }
            var oDate;
            if (typeof vDate === "string" && vDate.indexOf("/Date(") === 0) {
                oDate = new Date(parseInt(vDate.replace("/Date(", "").replace(")/", ""), 10));
            } else if (vDate instanceof Date) {
                oDate = vDate;
            } else {
                oDate = new Date(vDate);
            }
            var dd   = String(oDate.getDate()).padStart(2, "0");
            var mm   = String(oDate.getMonth() + 1).padStart(2, "0");
            var yyyy = oDate.getFullYear();
            return dd + "-" + mm + "-" + yyyy;
        },

        /* ================================================================== */
        /*  Pre-fetch items                                                    */
        /* ================================================================== */

        _preFetchItems: function (sInboundDlv) {
            var oModel     = this.getOwnerComponent().getModel("ZSB_GRINBOUND");
            var sPaddedDoc = (sInboundDlv || "").padStart(10, "0");

            BusyIndicator.show(0);

            oModel.read("/ZR_GRINBOUND('" + sPaddedDoc + "')", {
                urlParameters: { "$expand": "to_Item" },

                success: function (oData) {
                    BusyIndicator.hide();
                    var aItems = (oData.to_Item && oData.to_Item.results) || [];

                    if (!aItems.length) {
                        sap.m.MessageBox.information("No items available for this delivery", {
                            title: "No Items",
                            onClose: function () { this._resetPage(); }.bind(this)
                        });
                        return;
                    }

                    this._finalizePrefetch(oData, aItems, sPaddedDoc);
                }.bind(this),

                error: function (oError) {
                    BusyIndicator.hide();
                    sap.m.MessageBox.error(this._parseSapErrorMessage(oError), {
                        title: "Items Load Failed",
                        onClose: function () { this._resetPage(); }.bind(this)
                    });
                }.bind(this)
            });
        },

        _finalizePrefetch: function (oData, aItems, sPaddedDoc) {
            this.getOwnerComponent().setModel(
                new JSONModel({ items: aItems, header: oData, deliveryDoc: sPaddedDoc }),
                "GR_PREFETCHED_ITEMS"
            );
            this._bItemsReady = true;
            MessageToast.show(aItems.length + " item(s) ready");
        },

        /* ================================================================== */
        /*  Error parser                                                       */
        /* ================================================================== */

        _parseSapErrorMessage: function (oError) {
            try {
                if (!oError || !oError.responseText) { return "An unexpected error occurred."; }
                var oResp = JSON.parse(oError.responseText);
                if (oResp.error && oResp.error.message && oResp.error.message.value) {
                    return oResp.error.message.value;
                }
                if (oResp.error && oResp.error.innererror &&
                    oResp.error.innererror.errordetails &&
                    oResp.error.innererror.errordetails.length) {
                    return oResp.error.innererror.errordetails[0].message;
                }
            } catch (e) { console.error("Error parsing SAP message:", e); }
            return "An unexpected error occurred.";
        },

        /* ================================================================== */
        /*  Navigation — Back (to main menu)                                  */
        /* ================================================================== */

        prePage: function () {
            this._bScanned    = false;
            this._bItemsReady = false;
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView1");
        },

        /* ================================================================== */
        /*  Navigation — List button                                           */
        /* ================================================================== */

        onList: function () {
            var oHeaderModel = this.getView().getModel("header");
            if (!oHeaderModel) { MessageToast.show("Header not loaded"); return; }
            var oHeaderData = oHeaderModel.getData();
            if (!oHeaderData.InboundDlv) {
                MessageToast.show("Please load an Inbound Delivery first");
                return;
            }
            this._mergeHeaderAndNavigate(oHeaderData, "GRInboundItemList", {
                doc: oHeaderData.InboundDlv
            });
        },

        /* ================================================================== */
        /*  Navigation — Scan button                                           */
        /* ================================================================== */

        onScan: function () {
            var oHeaderModel = this.getView().getModel("header");
            if (!oHeaderModel) { MessageToast.show("Header not loaded"); return; }
            var oHeaderData = oHeaderModel.getData();
            if (!oHeaderData.InboundDlv) {
                MessageToast.show("Please load an Inbound Delivery first");
                return;
            }
            this._mergeHeaderAndNavigate(oHeaderData, "RouteInboundMatScan", {
                doc: oHeaderData.InboundDlv
            });
        },

      

        _mergeHeaderAndNavigate: function (oHeaderData, sRoute, oRouteParams) {
            var oModel     = this.getOwnerComponent().getModel("ZSB_GRINBOUND");
            var sPaddedDoc = (oHeaderData.InboundDlv || "").padStart(10, "0");

            var sODataDocDate  = this._ddMMyyyyToODataDate(oHeaderData.Documentdate);
            var sODataPostDate = this._ddMMyyyyToODataDate(oHeaderData.Postingdate);

            var oPayload = {
                "__metadata": {
                    "uri":  "/sap/opu/odata/sap/ZSB_GRINBOUND/ZR_GRINBOUND('" + sPaddedDoc + "')",
                    "type": "cds_zsd_grinbound.ZR_GRINBOUNDType"
                },
                "Billoflading": oHeaderData.Billoflading || "",
                "Deliverynote": oHeaderData.Deliverynote || "",
                "Documentdate": sODataDocDate,
                "Postingdate":  sODataPostDate
            };

            BusyIndicator.show(0);

            oModel.update("/ZR_GRINBOUND('" + sPaddedDoc + "')", oPayload, {
                merge: true,

                success: function () {
                    BusyIndicator.hide();
                    // Flag: coming back to this page should RESTORE, not reset
                    this.getOwnerComponent().setModel(
                        new JSONModel({ isBack: true }), "BACK_NAV_FLAG"
                    );
                    this.getOwnerComponent().getRouter().navTo(sRoute, oRouteParams);
                }.bind(this),

                error: function (oError) {
                    BusyIndicator.hide();
                    sap.m.MessageBox.warning(
                        "Header could not be saved:\n" + this._parseSapErrorMessage(oError) +
                        "\n\nYou can still proceed.",
                        {
                            title: "Save Warning",
                            actions: [sap.m.MessageBox.Action.OK],
                            onClose: function () {
                                // Still flag as back-nav even on save error
                                this.getOwnerComponent().setModel(
                                    new JSONModel({ isBack: true }), "BACK_NAV_FLAG"
                                );
                                this.getOwnerComponent().getRouter().navTo(sRoute, oRouteParams);
                            }.bind(this)
                        }
                    );
                }.bind(this)
            });
        },

        markAsPosted: function () {
        }

    });
});