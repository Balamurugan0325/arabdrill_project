sap.ui.define(
  ["sap/ui/core/mvc/Controller", "sap/m/MessageToast"],
  function (Controller, MessageToast) {
    "use strict";
 
    return Controller.extend("managephysicalinventorycount.controller.Menu", {
 
      onInit: function () {},
 
      onNxtPage: function (e) {
        var oSource = e.getSource().getId();
        console.log(oSource);
        var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
 
        switch (oSource) {
          case this.byId("001").getId():
            oRouter.navTo("RouteView1");
            break;
 
          case this.byId("002").getId():
            this.onEWMPress();
            break;
 
          default:
            break;
        }
      },
 
      onEWMPress: function () {
        var sProtocol = window.location.protocol;
        var sHost     = window.location.host;
        var sCurrentUrl = window.location.href;
    
        var oUrlParams = new URLSearchParams(window.location.search);
        var sClient    = oUrlParams.get("sap-client");
    
        var sEWMPath  = "/sap/bc/gui/sap/its/zewm_mobgui?sap-client=" + sClient;
        var sEWMUrl   = sProtocol + "//" + sHost + sEWMPath;
            console.log(sClient)
        console.log("EWM URL: " + sEWMUrl);
        window.location.href = sEWMUrl;
    },
 
      onMenu: function (e) {
        var oValue = e.getSource().getValue().trim();
        var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
 
        switch (oValue) {
          case "1":
            oRouter.navTo("RouteView1");
            break;
 
          case "2":
            this.onEWMPress();
            break;
 
          default:
            MessageToast.show("Invalid option");
            break;
        }
      },
 
    });
  }
);