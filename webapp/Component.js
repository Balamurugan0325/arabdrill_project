sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/Device",
    "sap/ui/model/json/JSONModel",
    "managephysicalinventorycount/model/models",
    "sap/m/MessageToast",
    "sap/m/MessageBox"
], function (UIComponent, Device, JSONModel, models, MessageToast, MessageBox) {
    "use strict";

    return UIComponent.extend("managephysicalinventorycount.Component", {

        metadata: {
            manifest: "json"
        },

        init: function () {
            UIComponent.prototype.init.apply(this, arguments);

            var oUIModel = new JSONModel({
                scanStatus      : "INIT",
                index           : 0,
                total           : 0,
                fields          : {},
                scannedItems    : {},
                postEnabled     : false,
                hasDistribution : false
            });
            this.setModel(oUIModel, "ui");

            var oDistributionModel = new JSONModel({
                totalQty : 0,
                splits   : []
            });
            this.setModel(oDistributionModel, "distribution");

            this._getUserInfo();
            this.getRouter().initialize();
            this.setModel(models.createDeviceModel(), "device");

            sap.ui.getCore().getMessageManager().removeAllMessages();
        },

        _getUserInfo: function () {
            if (sap.ushell && sap.ushell.Container) {
                sap.ushell.Container.getServiceAsync("UserInfo")
                    .then(function (oUserInfo) {
                        var sUserId   = oUserInfo.getId();
                        var sFullName = oUserInfo.getFullName();
                        var sEmail    = oUserInfo.getEmail();

                        console.log("=== User Information ===");
                        console.log("User ID   : " + sUserId);
                        console.log("Full Name : " + sFullName);
                        console.log("Email     : " + sEmail);
                        console.log("=======================");

                        var oUserModel = new JSONModel({
                            userId   : sUserId,
                            fullName : sFullName,
                            email    : sEmail
                        });
                        this.setModel(oUserModel, "user");

                        MessageToast.show("Logged in as: " + sUserId);
                    }.bind(this))
                    .catch(function (oError) {
                        console.error("Error getting user info: ", oError);
                    });
            } else {
                console.warn("Not running in Fiori Launchpad - using mock user");

                var oMockUserModel = new JSONModel({
                    userId   : "TEST_USER",
                    fullName : "Test User",
                    email    : "test@example.com"
                });
                this.setModel(oMockUserModel, "user");
            }
        }

    });
});