sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ndc/BarcodeScanner",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/model/json/JSONModel"
], function (Controller, BarcodeScanner, MessageToast,MessageBox,Filter,FilterOperator,JSONModel) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.RESView1", {

        onInit: function () {
            this._setDetailsVisible(false);
            this._bPostSuccess = false;

            var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            oRouter.getRoute("RouteRESView1")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this.byId("idRes").setValue("");
            this._setDetailsVisible(false);
            this._bPostSuccess = false;

            setTimeout(function () {
                this._openScanner();
            }.bind(this), 300);
        },

        _openScanner: function () {
            var that = this;

            BarcodeScanner.scan(
                function (oResult) {
                    if (!oResult.cancelled && oResult.text) {
                        that._handleReservation(oResult.text);
                    } else {
                        that._openScanner();
                    }
                },
                function () {
                    MessageToast.show("Scanner error");
                    that._openScanner();
                }
            );
        },

       _handleReservation: function (sReservation) {
            var oView = this.getView();
            var oModel = this.getOwnerComponent().getModel("ZUI_RESERVATIONLIST");
            var that = this;

            oView.byId("idRes").setValue(sReservation);

            var oPayload = {
                Reservation: sReservation
            };

            oModel.create("/ZR_RESERVATIONLIST", oPayload, {
                success: function () {
                    that._bPostSuccess = true;
                    that._readReservationDetails(sReservation);
                },
                error: function (oError) {
                    that._bPostSuccess = false;
                    that._showBackendError(oError);
                    that._setDetailsVisible(false);
                }
            });
        },

        _readReservationDetails: function (sReservation) {
            var oView = this.getView();
            var oModel = this.getOwnerComponent().getModel("ZUI_RESERVATIONLIST");
            var that = this;

            var sPath = "/ZR_RESERVATIONLIST('" + sReservation + "')";

            oModel.read(sPath, {
                success: function (oData) {
                    if (!oData) {
                        that._invalidReservation();
                        return;
                    }

                    function setField(lblId, txtId, value) {
                        var bVisible = !!value;

                        oView.byId(lblId).setVisible(bVisible);
                        oView.byId(txtId).setVisible(bVisible);
                        oView.byId(txtId).setText(value || "");
                    }

                    setField("lblGMType", "idGMType", oData.GoodsMovementType);
                    setField("lblCost", "idCost", oData.CostCenter);
                    setField("lblOrder", "idOrder", oData.OrderID);
                    setField("lblNetwork", "idNetwork", oData.Network);
                    setField("lblCrBy", "idCrBy", oData.CreatedByUser);

                    var sDate = that._formatDateTime(oData.CreationDateTime);
                    setField("lblCrOn", "idCrOn", sDate);

                    that._setDetailsVisible(true);
                },
                error: function (oError) {
                    that._showBackendError(oError);
                    that._setDetailsVisible(false);
                }
            });
        },

        _showBackendError: function (oError) {
            var sMsg = "Error occurred";

            try {
                var oResponse = JSON.parse(oError.responseText);
                if (oResponse.error && oResponse.error.message) {
                    sMsg = oResponse.error.message.value;
                }
            } catch (e) {}

            sap.m.MessageToast.show(sMsg);
        },

        _invalidReservation: function () {
            var that = this;
            this._setDetailsVisible(false);
            MessageBox.error("Please enter correct reservation no", {
                duration: 2000
            });

            setTimeout(function () {
                that._openScanner();
            }, 2000);
        },

        _setDetailsVisible: function (bVisible) {
            this.byId("idDetails").setVisible(bVisible);
        },

        onCancel: function () {
            // this._setDetailsVisible(false);
            // this._openScanner();
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView1");
        },

        onReservationEnter: function (oEvent) {
            var sReservation = oEvent.getSource().getValue().trim();

            if (!sReservation) {
                MessageToast.show("Please enter reservation number");
                return;
            }

            this._handleReservation(sReservation);
        },

        onReservationChange: function (oEvent) {
            var sReservation = oEvent.getSource().getValue().trim();

            if (!sReservation) {
                // MessageToast.show("Please enter reservation number");
                return;
            }

            this._handleReservation(sReservation);
        },

        //  onReserveSuggest: function (oEvent) {
        //     var sValue = oEvent.getParameter("suggestValue");
        //     var oBinding = oEvent.getSource().getBinding("suggestionItems");

        //     if (!oBinding) {
        //         return;
        //     }

        //     if (!sValue) {
        //         oBinding.filter([]);
        //         return;
        //     }

        //     oBinding.filter([
        //         new Filter("Reservation", FilterOperator.StartsWith, sValue)
        //     ]);
        // },

        // onReserveSuggestionItemSelect: function (oEvent) {
        //     var oItem = oEvent.getParameter("selectedItem");

        //     if (!oItem) {
        //         return;
        //     }

        //     var sText = oItem.getText();
        //     var aParts = sText.split(" - ");
        //     var sReservation = aParts[0].trim();
        //     var sMaterial = aParts[1].trim();

        //     this.byId("idRes").setValue(sReservation);

        //     sap.ui.getCore().setModel(new JSONModel({
        //             material: sMaterial
        //         }),
        //         "selMat"
        //     );

        //     this._handleReservation(sReservation);
        // },

        onNextPg: function () {
            if (!this._bPostSuccess) {
                MessageBox.error("Reservation not validated. Please scan or enter correct reservation.");
                return;
            }
            var sRes = this.getView().byId("idRes").getValue();
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteRESView2", {
                    reservation: sRes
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