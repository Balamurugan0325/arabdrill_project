sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ndc/BarcodeScanner"
], function (Controller, Filter, FilterOperator,BarcodeScanner) {
    "use strict";

    return Controller.extend("managephysicalinventorycount.controller.SBinView", {

        onInit: function () {
            this._oModel = this.getOwnerComponent().getModel("ZSB_SBINALLOCATION");

            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("RouteSBinView").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this.onReset();
        },

        // onPlantSuggest: function (oEvent) {
        //     var sValue = oEvent.getParameter("suggestValue");
        //     var oInput = oEvent.getSource();

        //     if (!oInput.getBinding("suggestionItems")) {
        //         oInput.bindAggregation("suggestionItems", {
        //             model: "ZSB_SBINALLOCATION",
        //             path: "/I_PlantVH",
        //             template: new sap.m.SuggestionItem({
        //                 key: "{ZSB_SBINALLOCATION>Plant}",
        //                 text: "{ZSB_SBINALLOCATION>Plant}",
        //                 description: "{ZSB_SBINALLOCATION>PlantName}"
        //             })
        //         });
        //     }

        //     var aFilters = [];
        //     if (sValue) {
        //         aFilters.push(new Filter(
        //             "Plant",
        //             FilterOperator.Contains,
        //             sValue
        //         ));
        //     }

        //     oInput.getBinding("suggestionItems").filter(aFilters);
        // },

        // onPlantSelect: function (oEvent) {
        //     var oItem = oEvent.getParameter("selectedItem");

        //     if (!oItem) {
        //         return;
        //     }

        //     var sPlant = oItem.getText();
        //     var sPlantName = oItem.getDescription();

        //     this.byId("plantid").setValue(sPlant);
        //     this.byId("idPlDesc").setText(sPlantName);
        // },

        // onStLocSuggest: function (oEvent) {
        //     var sValue = oEvent.getParameter("suggestValue");
        //     var oInput = oEvent.getSource();
        //     var sPlant = this.byId("plantid").getValue();

        //     if (!oInput.getBinding("suggestionItems")) {
        //         oInput.bindAggregation("suggestionItems", {
        //             model: "ZSB_SBINALLOCATION",
        //             path: "/I_StorageLocationStdVH",
        //             template: new sap.m.SuggestionItem({
        //                 key: "{ZSB_SBINALLOCATION>StorageLocation}",
        //                 text: "{ZSB_SBINALLOCATION>StorageLocation}",
        //                 description: "{ZSB_SBINALLOCATION>StorageLocationName}"
        //             })
        //         });
        //     }

        //     var aFilters = [];

        //     if (sPlant) {
        //         aFilters.push(new Filter("Plant", FilterOperator.EQ, sPlant));
        //     }

        //     if (sValue) {
        //         aFilters.push(new Filter("StorageLocation", FilterOperator.Contains, sValue));
        //     }

        //     oInput.getBinding("suggestionItems").filter(aFilters);
        // },

        // onStLocSelect: function (oEvent) {
        //     var oItem = oEvent.getParameter("selectedItem");

        //     if (!oItem) {
        //         return;
        //     }

        //     this.byId("stlocid").setValue(oItem.getText());
        //     this.byId("idStlocDesc").setText(oItem.getDescription());
        // },

        // onMaterialSuggest: function (oEvent) {
        //     var sValue = oEvent.getParameter("suggestValue");
        //     var oInput = oEvent.getSource();

        //     var sPlant = this.byId("plantid").getValue();
        //     var sStLoc = this.byId("stlocid").getValue();

        //     if (!sPlant || !sStLoc) {
        //         sap.m.MessageToast.show("Please select Plant and Storage Location first");
        //         return;
        //     }

        //     var sPath = "/ZR_SBINALLOCATION(Plant='" + sPlant +
        //         "',StorageLocation='" + sStLoc + "')/to_sbinsub";

        //     if (!oInput.getBinding("suggestionItems")) {
        //         oInput.bindAggregation("suggestionItems", {
        //             model: "ZSB_SBINALLOCATION",
        //             path: sPath,
        //             template: new sap.m.SuggestionItem({
        //                 key: "{ZSB_SBINALLOCATION>Material}",
        //                 text: "{ZSB_SBINALLOCATION>Material}",
        //                 description: "{ZSB_SBINALLOCATION>Material}"
        //             })
        //         });
        //     }

        //     var aFilters = [];
        //     if (sValue) {
        //         aFilters.push(new Filter("Material", FilterOperator.Contains, sValue));
        //     }

        //     oInput.getBinding("suggestionItems").filter(aFilters);
        // },

        // onMaterialSelect: function (oEvent) {
        //     var oItem = oEvent.getParameter("selectedItem");

        //     if (!oItem) {
        //         return;
        //     }

        //     this._validateMaterial(oItem.getText());
        // },


        onSave: function () {
            var sPlant = this.byId("plantid").getValue();
            var sStLoc = this.byId("stlocid").getValue();
            var sMat   = this.byId("matid").getValue();
            var sSBin  = this.byId("inpSBin").getValue();

            if (!sPlant || !sStLoc || !sMat || !sSBin) {
                sap.m.MessageBox.error("Please fill Plant, Storage Location,Material and Storage Bin");
                return;
            }

            var oModel = this.getOwnerComponent().getModel("ZSB_SBINALLOCATION");

            var sPath = "/ZI_SBINALLOCATION_SUB(Plant='" + sPlant +
                "',StorageLocation='" + sStLoc +
                "',Material='" + sMat + "')";

            var oPayload = {
                StorageBin: sSBin
            };

            sap.ui.core.BusyIndicator.show();

            oModel.update(sPath, oPayload, {
                merge: true,

                success: function (oData, oResponse) {
                    sap.ui.core.BusyIndicator.hide();

                    var sMsg = "Saved Successfully";
                    if (oResponse && oResponse.headers && oResponse.headers["sap-message"]) {
                        var oMsg = JSON.parse(oResponse.headers["sap-message"]);
                        sMsg = oMsg.message;
                    }

                    sap.m.MessageToast.show(sMsg);
                },

                error: function (oError) {
                    sap.ui.core.BusyIndicator.hide();

                    var sErrMsg = "Save Failed";
                    try {
                        var oErr = JSON.parse(oError.responseText);
                        sErrMsg = oErr.error.message.value;
                    } catch (e) {}

                    sap.m.MessageToast.show(sErrMsg);
                }
            });
        },

        onPlantValueHelp: function () {
            var that = this;

            if (!this._oPlantVH) {
                this._oPlantVH = new sap.m.SelectDialog({
                    title: "Select Plant",
                    liveChange: this._onVHSearch.bind(this, ["Plant", "PlantName"]),
                    items: {
                        path: "ZSB_SBINALLOCATION>/I_PlantVH",
                        template: new sap.m.StandardListItem({
                            title: "{ZSB_SBINALLOCATION>Plant}",
                            description: "{ZSB_SBINALLOCATION>PlantName}"
                        })
                    },
                    confirm: function (oEvent) {
                        var oItem = oEvent.getParameter("selectedItem");
                        if (oItem) {
                            that.byId("plantid").setValue(oItem.getTitle());
                            that.byId("idPlDesc").setText(oItem.getDescription());
                        }
                    }
                });

                this.getView().addDependent(this._oPlantVH);
            }

            this._oPlantVH.getBinding("items").filter([]);
            this._oPlantVH.open();
        },

        onStLocValueHelp: function () {
            var sPlant = this.byId("plantid").getValue();
            var that = this;

            if (!sPlant) {
                sap.m.MessageToast.show("Please select Plant first");
                return;
            }

            if (!this._oStLocVH) {
                this._oStLocVH = new sap.m.SelectDialog({
                    title: "Select Storage Location",
                    liveChange: this._onVHSearch.bind(this, ["StorageLocation", "StorageLocationName"]),
                    items: {
                        path: "ZSB_SBINALLOCATION>/I_StorageLocationStdVH",
                        template: new sap.m.StandardListItem({
                            title: "{ZSB_SBINALLOCATION>StorageLocation}",
                            description: "{ZSB_SBINALLOCATION>StorageLocationName}"
                        })
                    },
                    confirm: function (oEvent) {
                        var oItem = oEvent.getParameter("selectedItem");
                        if (oItem) {
                            that.byId("stlocid").setValue(oItem.getTitle());
                            that.byId("idStlocDesc").setText(oItem.getDescription());
                        }
                    }
                });

                this.getView().addDependent(this._oStLocVH);
            }

            this._oStLocVH.getBinding("items").filter([
                new sap.ui.model.Filter("Plant", sap.ui.model.FilterOperator.EQ, sPlant)
            ]);

            this._oStLocVH.open();
        },

        // onMaterialValueHelp: function () {
        //     var sPlant = this.byId("plantid").getValue();
        //     var sStLoc = this.byId("stlocid").getValue();
        //     var that = this;

        //     if (!sPlant || !sStLoc) {
        //         sap.m.MessageToast.show("Please select Plant and Storage Location first");
        //         return;
        //     }

        //     if (!this._oMatVH) {
        //         this._oMatVH = new sap.m.SelectDialog({
        //             title: "Select Material",
        //             liveChange: this._onVHSearch.bind(this, ["Material", "MaterialName"]),
        //             items: {
        //                 path: "ZSB_SBINALLOCATION>/ZI_MATERIAL_VH",
        //                 template: new sap.m.StandardListItem({
        //                     title: "{ZSB_SBINALLOCATION>Material}",
        //                     description: "{ZSB_SBINALLOCATION>MaterialName}"
        //                 })
        //             },
        //             confirm: function (oEvent) {
        //                 var oItem = oEvent.getParameter("selectedItem");
        //                 if (oItem) {
        //                     that._validateMaterial(oItem.getTitle());
        //                 }
        //             }
        //         });

        //         this.getView().addDependent(this._oMatVH);
        //     }

        //     this._oMatVH.getBinding("items").filter([]);
        //     this._oMatVH.open();
        // },

        _onVHSearch: function (aFields, oEvent) {
            var sValue = oEvent.getParameter("value");
            var aFilters = [];

            if (sValue) {
                aFilters = aFields.map(function (sField) {
                    return new sap.ui.model.Filter(
                        sField,
                        sap.ui.model.FilterOperator.Contains,
                        sValue
                    );
                });

                aFilters = [new sap.ui.model.Filter(aFilters, false)];
            }

            oEvent.getSource().getBinding("items").filter(aFilters);
        },

        onMaterialValueHelp: function () {
            var sPlant = this.byId("plantid").getValue();
            var sStLoc = this.byId("stlocid").getValue();
            var that = this;

            if (!sPlant || !sStLoc) {
                sap.m.MessageToast.show("Please select Plant and Storage Location first");
                return;
            }

            if (!this._oMatVH) {
                this._oMatVH = new sap.m.SelectDialog({
                    title: "Select Material",
                    liveChange: this._onVHSearch.bind(this, ["Material", "MaterialName"]),
                    items: {
                        path: "ZSB_SBINALLOCATION>/ZI_MATERIAL_VH",
                        template: new sap.m.StandardListItem({
                            title: "{ZSB_SBINALLOCATION>Material}",
                            description: "{ZSB_SBINALLOCATION>MaterialName}"
                        })
                    },
                    confirm: function (oEvent) {
                        var oItem = oEvent.getParameter("selectedItem");
                        if (oItem) {
                            that.byId("matid").setValue(oItem.getTitle());
                            that.byId("idMatDesc").setText(oItem.getDescription());

                            that._readStorageBinIfExists();
                        }
                    }
                });

                this.getView().addDependent(this._oMatVH);
            }

            this._oMatVH.getBinding("items").filter([
                new sap.ui.model.Filter("Plant", sap.ui.model.FilterOperator.EQ, sPlant),
                new sap.ui.model.Filter("StorageLocation", sap.ui.model.FilterOperator.EQ, sStLoc)
            ]);

            this._oMatVH.open();
        },

        _readStorageBinIfExists: function () {
            var sPlant = this.byId("plantid").getValue();
            var sStLoc = this.byId("stlocid").getValue();
            var sMat   = this.byId("matid").getValue();

            if (!sPlant || !sStLoc || !sMat) {
                return;
            }

            var oModel = this.getOwnerComponent().getModel("ZSB_SBINALLOCATION");
            var that = this;

            var sPath = "/ZI_SBINALLOCATION_SUB(Plant='" + sPlant +
                "',StorageLocation='" + sStLoc +
                "',Material='" + sMat + "')";

            oModel.read(sPath, {
                success: function (oData) {
                    that.byId("idSBin").setText(oData.StorageBin || "");
                },
                error: function () {
                    that.byId("idSBin").setText("");
                }
            });
        },

        onPlantLiveChange: function (oEvent) {
            var sPlant = oEvent.getParameter("value");
            var that = this;

            if (!sPlant) {
                this.byId("idPlDesc").setText("");
                return;
            }

            var oModel = this.getOwnerComponent().getModel("ZSB_SBINALLOCATION");

            oModel.read("/I_PlantVH('" + sPlant + "')", {
                success: function (oData) {
                    that.byId("idPlDesc").setText(oData.PlantName || "");
                },
                error: function () {
                    that.byId("idPlDesc").setText("");
                }
            });
        },

        onStLocLiveChange: function (oEvent) {
            var sPlant = this.byId("plantid").getValue();
            var sStLoc = oEvent.getParameter("value");
            var that = this;

            if (!sPlant || !sStLoc) {
                this.byId("idStlocDesc").setText("");
                return;
            }

            var oModel = this.getOwnerComponent().getModel("ZSB_SBINALLOCATION");

            oModel.read("/I_StorageLocationStdVH(StorageLocation='" + sStLoc + "',Plant='" + sPlant + "')", {
                success: function (oData) {
                    that.byId("idStlocDesc").setText(oData.StorageLocationName || "");
                },
                error: function () {
                    that.byId("idStlocDesc").setText("");
                }
            });
        },

        onMaterialLiveChange: function (oEvent) {

            var sPlant = this.byId("plantid").getValue();
            var sStLoc = this.byId("stlocid").getValue();
            var sMat   = oEvent.getParameter("value");
            var that   = this;

            if (!sMat) {
                this.byId("idMatDesc").setText("");
                this.byId("idSBin").setText("");
                return;
            }

            if (!sPlant || !sStLoc) {
                this.byId("idMatDesc").setText("");
                this.byId("idSBin").setText("");
                return;
            }

            var oModel = this.getOwnerComponent().getModel("ZSB_SBINALLOCATION");

            oModel.read("/ZI_MATERIAL_VH", {
                filters: [
                    new sap.ui.model.Filter("Plant", sap.ui.model.FilterOperator.EQ, sPlant),
                    new sap.ui.model.Filter("StorageLocation", sap.ui.model.FilterOperator.EQ, sStLoc),
                    new sap.ui.model.Filter("Material", sap.ui.model.FilterOperator.EQ, sMat)
                ],

                success: function (oData) {

                    if (oData.results && oData.results.length > 0) {

                        var oMat = oData.results[0];

                        that.byId("idMatDesc").setText(oMat.MaterialName || "");

                        that._readStorageBinIfExists();

                    } else {

                        that.byId("idMatDesc").setText("");
                        that.byId("idSBin").setText("");

                    }
                },

                error: function () {

                    that.byId("idMatDesc").setText("");
                    that.byId("idSBin").setText("");

                }
            });
        },

        onReset: function () {
            this.byId("plantid").setValue("");
            this.byId("idPlDesc").setText("");
            this.byId("stlocid").setValue("");
            this.byId("idStlocDesc").setText("");
            this.byId("matid").setValue("");
            this.byId("idMatDesc").setText("");
            this.byId("idSBin").setText("");
            this.byId("inpSBin").setValue("");
        },

        onBack:function(){
            sap.ui.core.UIComponent.getRouterFor(this).navTo("RouteView1");
        }

    });
});
