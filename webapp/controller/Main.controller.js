sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox"
],
function (Controller, MessageBox) {
    "use strict";
    return Controller.extend("managephysicalinventorycount.controller.Main", {
        onInit: function () {
            this.oAppAccessModel = this.getOwnerComponent().getModel("ZSB_IM_APPACCESS");
            
            this.aAllowedApps = [];
            
            if (this.oAppAccessModel) {
                this._loadAllowedApplications();
            } else {
                console.error("ZSB_IM_APPACCESS model not found");
                MessageBox.error("Application access model not available. Please contact administrator.");
            }
        },
        
        _loadAllowedApplications: function() {
            var that = this;
            
            this.oAppAccessModel.metadataLoaded().then(function() {
                that.oAppAccessModel.read("/ZC_IM_APPACCESS", {
                    success: function(oData) {
                        that.aAllowedApps = oData.results.map(function(item) {
                            return item.Application;
                        });
                        console.log("Allowed Applications loaded:", that.aAllowedApps);
                    },
                    error: function(oError) {
                        console.error("Error loading application access:", oError);
                        console.error("Error details:", JSON.stringify(oError));
                        
                       
                        that.aAllowedApps = ["01", "02", "03", "04", "05", "06", "07"];
                        console.warn("Using default access - all apps allowed");
                        
                        MessageBox.warning("Could not load application access from server. Using default access.");
                    }
                });
            }).catch(function(oError) {
                console.error("Metadata loading failed:", oError);
                
                that.aAllowedApps = ["01", "02", "03", "04", "05", "06", "07"];
                console.warn("Metadata failed - Using default access");
                
                MessageBox.warning("Application access service unavailable. Using default access.");
            });
        },
        
        _checkApplicationAccess: function(sAppId) {
            if (!this.aAllowedApps || this.aAllowedApps.length === 0) {
                console.warn("No allowed apps loaded yet");
                return true; 
            }
            
            var bHasAccess = this.aAllowedApps.indexOf(sAppId) !== -1;
            return bHasAccess;
        },
        
        _navigateToRoute: function(sAppId, sRouteName) {
            
            if (this._checkApplicationAccess(sAppId)) {
                var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
                
                if (sAppId === "05") {
                    var oComp = this.getOwnerComponent();
                    oComp._navSource = "MENU";
                }
                
                console.log("Navigating to:", sRouteName);
                oRouter.navTo(sRouteName);
            } else {
                MessageBox.error("Access denied. You don't have permission to access this application.");
            }
        },
        
        nxtPage: function(oEvent) {
            var sButtonId = oEvent.getSource().getId();
            var sLocalId = sButtonId.split("--").pop(); 
            
            
            var oRouteMap = {
                "1": { appId: "01", route: "RouteView5" },
                "02": { appId: "02", route: "RouteView6" },
                "03": { appId: "03", route: "RouteOBDView1" },
                "04": { appId: "04", route: "RouteRESView1" },
                "05": { appId: "05", route: "RouteView2" },
                "06": { appId: "06", route: "RouteSBinView" },
                "07": { appId: "07", route: "RouteStockView" }
            };
            
            if (oRouteMap[sLocalId]) {
                this._navigateToRoute(oRouteMap[sLocalId].appId, oRouteMap[sLocalId].route);
            } else {
                console.error("Unknown button ID:", sLocalId);
                MessageBox.warning("Invalid option: " + sLocalId);
            }
        },
        
        onMenuEnter: function(oEvent) {
            var val = oEvent.getSource().getValue().trim();
            
            console.log("Menu input:", val);
            
            var oRouteMap = {
                "01": "RouteView5",
                "02": "RouteView6",
                "03": "RouteOBDView1",
                "04": "RouteRESView1",
                "05": "RouteView2",
                "06": "RouteSBinView",
                "07": "RouteStockView"
            };
            
            if (oRouteMap[val]) {
                this._navigateToRoute(val, oRouteMap[val]);
            } else {
                MessageBox.warning("Invalid option: " + val);
            }
        },
        
        onBack: function() {
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteMenu");
        }
    });
});