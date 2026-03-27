sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast",
    "sap/m/MessageBox" 
], function (Controller, Filter, FilterOperator, BarcodeScanner, MessageToast,MessageBox) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.OutboundView1", {

        onInit: function () {
            this._bPostSuccess = false;
            var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            oRouter.getRoute("RouteOBDView1").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this.byId("idDelivery").setValue("");
            this.byId("idDetail").setVisible(false);
            this._bPostSuccess = false;
            this._openScanner(); 
        },

        // onDeliverySuggest: function (oEvent) {
        //     var sValue = oEvent.getParameter("suggestValue");
        //     var oInput = oEvent.getSource();

        //     var oModel = this.getOwnerComponent().getModel("ZSB_OUTBOUNDDELIVERY");

        //     if (!oInput.getBinding("suggestionItems")) {
        //         oInput.bindAggregation("suggestionItems", {
        //             model: "ZSB_OUTBOUNDDELIVERY",
        //             path: "/ZI_OUTBOUNDDLVITEM_TP",
        //             template: new sap.m.SuggestionItem({
        //                 key: "{ZSB_OUTBOUNDDELIVERY>OutboundDeliveryNumber}",
        //                 text: "{= ${ZSB_OUTBOUNDDELIVERY>OutboundDeliveryNumber} + ' - ' + ${ZSB_OUTBOUNDDELIVERY>Material} }"
        //             })
        //         });
        //     }

        //     var aFilters = [];
        //     if (sValue) {
        //         aFilters.push(new Filter(
        //             "OutboundDeliveryNumber",
        //             FilterOperator.Contains,
        //             sValue
        //         ));
        //     }

        //     oInput.getBinding("suggestionItems").filter(aFilters);
        // },

        // onDeliverySuggestionItemSelect: function (oEvent) {
        //     var oItem = oEvent.getParameter("selectedItem");
        //     var sDelivery = oItem.getKey(); 

        //     this.byId("idDelivery").setValue(sDelivery); 
        //     this._loadHeaderDetails(sDelivery, false);
        // },

        onDeliveryEnter: function (oEvent) {
            var sDelivery = oEvent.getSource().getValue();
            if (!sDelivery) {
                return;
            }
            this._loadHeaderDetails(sDelivery, false); 
        },

        onDeliveryChange: function (oEvent) {
            var sDelivery = oEvent.getSource().getValue();

            if (!sDelivery) {
                return;
            }

            this._loadHeaderDetails(sDelivery, false);
        },

       _loadHeaderDetails: function (sDelivery, bFromScanner) {
            var oModel = this.getOwnerComponent().getModel("ZSB_OUTBOUNDDELIVERY");
            var that = this;

            var oPayload = {
                OutboundDeliveryNumber: sDelivery,
                PostingDate: new Date(), 
                __metadata: {
                    type: "cds_zsd_outbounddelivery.ZR_OUTBOUNDDELIVERYType"
                }
            };

            oModel.create("/ZR_OUTBOUNDDELIVERY", oPayload, {
               success: function (oData) {
                    that._bPostSuccess = true;

                    function setField(lblId, ctrlId, value, isDate) {
                        var bVisible = !!value;

                        that.byId(lblId).setVisible(bVisible);
                        that.byId(ctrlId).setVisible(bVisible);

                        if (!bVisible) {
                            return;
                        }

                        if (isDate) {
                            that.byId(ctrlId).setDateValue(new Date(value));
                        } else {
                            that.byId(ctrlId).setText(value);
                        }
                    }

                    setField(
                        "lblDelType",
                        "idDelType",
                        oData.DeliveryTypeName && oData.DeliveryType
                            ? oData.DeliveryTypeName + " (" + oData.DeliveryType + ")"
                            : ""
                    );

                    setField(
                        "lblSales",
                        "idSales",
                        oData.SalesOrganizationName && oData.SalesOrganization
                            ? oData.SalesOrganizationName + " (" + oData.SalesOrganization + ")"
                            : ""
                    );

                    setField("lblPostDate", "idPostDate", oData.PostingDate, true);

                    setField(
                        "lblCustomer",
                        "idCustomer",
                        oData.CustomerName && oData.Customer
                            ? oData.CustomerName + " (" + oData.Customer + ")"
                            : ""
                    );

                    setField("lblGMStatus", "idGMStatus", oData.GoodsMovementStatus);
                    setField("lblCreateBy", "idCreateBy", oData.Createdbyuser);

                    var sCreatedOn = that._formatDateTime(oData.Creationdatetime);
                    setField("lblCreateOn", "idCreateOn", sCreatedOn);

                    that.byId("idDetail").setVisible(true);
                    setTimeout(function () {
                        that.byId("idPostDate").focus();
                    }, 0);
                },


                error: function (oError) {
                    that._bPostSuccess = false;
                    var sMsg = "Error occurred";

                    try {
                        var oErr = JSON.parse(oError.responseText);
                        sMsg = oErr.error.message.value;
                    } catch (e) {}

                    sap.m.MessageToast.show(sMsg || "Delivery processing failed");

                    if (bFromScanner) {
                        that._openScanner();
                    }
                }
            });
        },

        _openScanner: function () {
            var that = this;

            BarcodeScanner.scan(
                function (oResult) {
                    if (oResult && oResult.text) {
                        that.byId("idDelivery").setValue(oResult.text);
                        that._loadHeaderDetails(oResult.text, true); 
                    }
                },
                function () {
                    MessageToast.show("Scanner error");
                    that._openScanner();
                }
            );
        },

        onCancel: function () {
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView1");
        },

        _formatDate: function (sDate) {
            if (!sDate) {
                return "";
            }
            var oDate = new Date(sDate);
            return sap.ui.core.format.DateFormat
                .getDateInstance({ pattern: "dd-MM-yyyy" })
                .format(oDate);
        },

        onNextPg: function () {
            if (!this._bPostSuccess) {
                MessageBox.error("Delivery not validated. Please scan or enter correct Delivery Number.");
                return;
            }
            
            var sDelivery = this.byId("idDelivery").getValue();

            if (!sDelivery) {
                sap.m.MessageToast.show("Please enter Delivery Number");
                return;
            }

            var oDate = this.byId("idPostDate").getDateValue();

            if (!oDate) {
                oDate = new Date();
            }

            var oCoreModel = new sap.ui.model.json.JSONModel({
                postingDate: oDate
            });
            sap.ui.getCore().setModel(oCoreModel, "OBDContext");

            sap.ui.core.UIComponent
                .getRouterFor(this)
                .navTo("RouteOBDView2", {
                    outboundid: sDelivery
                });
        },

        _formatDateTime: function (sDateTime) {
            if (!sDateTime) {
                return "";
            }

            var oDate = new Date(sDateTime);

            return sap.ui.core.format.DateFormat
                .getDateTimeInstance({
                    pattern: "dd-MM-yyyy HH:mm:ss"
                })
                .format(oDate);
        }
    });
});