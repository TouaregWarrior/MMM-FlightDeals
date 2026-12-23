"use strict";
const { DAY, isoDate, parseDay, normalize, compareDeals } = require("./search");
function demoDeals(c,window) {
  const sample = [
    ["Kraków","Poland","KRK",34,"Ryanair",150],
    ["Milan","Italy","BGY",42,"Ryanair",125],
    ["Dublin","Ireland","DUB",48,"Aer Lingus",70],
    ["Budapest","Hungary","BUD",56,"Wizz Air",155],
    ["Alicante","Spain","ALC",72,"easyJet",165],
    ["Porto","Portugal","OPO",89,"Ryanair",150],
    ["Prague","Czechia","PRG",91,"Jet2",130],
    ["Tallinn","Estonia","TLL",96,"Ryanair",170]
  ];
  const from=parseDay(window.from), to=parseDay(window.to), span=Math.floor((to-from)/DAY);
  const raw=sample.map((s,i)=>{
    let start=from+Math.min(span,6+i*4)*DAY;
    let days=Math.min(c.maxTripDays,Math.max(c.minTripDays,3));
    if(c.weekendOnly&&!window.pairs) {
      days=Math.min(c.maxTripDays, Math.max(c.minTripDays,2));
      while (new Date(start).getUTCDay()!==5 && start<to) start+=DAY;
    }
    const pair=window.pairs?window.pairs[i%window.pairs.length]:null;
    const departure=pair?pair.departureDate:isoDate(start);
    const back=pair?pair.returnDate:isoDate(start+days*DAY);
    return {destination_id:"demo-"+s[2],name:s[0],country:s[1],arrival_airport_code:s[2],
      departure_airport_code:c.departureAirports[i%c.departureAirports.length],price:s[3],airline:s[4],flight_duration:s[5],stops:0,
      outbound_date:departure, ...(c.tripType==="return"?{return_date:back}:{}),
      flight_link:"https://www.google.com/travel/flights",discount_percentage:20+i};
  });
  return compareDeals(normalize({deals:raw},c,window),null).map((d,i)=>({...d,isNew:i===1,priceChange:i===0?-8:i===3?4:null}));
}
module.exports={demoDeals};
