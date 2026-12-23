/* MagicMirror² — MMM-FlightDeals by TouaregWarrior. MIT License. */
"use strict";
const NodeHelper = require("node_helper");
const path = require("node:path");
const { SearchService } = require("./lib/service");
module.exports = NodeHelper.create({
  start() {
    this.service = new SearchService({stateFile:path.join(__dirname,".flightdeals-cache","state.json")});
  },
  async socketNotificationReceived(notification,payload) {
    if(notification!=="FLIGHTDEALS_REQUEST" || !payload || typeof payload.id!=="string" || !payload.config) return;
    const send = data => this.sendSocketNotification("FLIGHTDEALS_RESULT",{id:payload.id,...data});
    try{send(await this.service.get(payload.config,send));}
    catch{send({status:"error",message:"Unexpected local search error",deals:[],total:0,updated:null});}
  }
});
