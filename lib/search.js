"use strict";
const defaults = require("./defaults.json");
const { resolveCountry, canonical, countryCode, countryMatch, inRegion, regions } = require("./countries");
const crypto = require("node:crypto");
const DAY = 86400000;
const WEEKDAYS = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
const ENDPOINT = "https://serpapi.com/search.json";
const isoDate = d => new Date(d).toISOString().slice(0, 10);
const parseDay = s => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
  const d = Date.parse(s + "T00:00:00Z");
  return Number.isFinite(d) && isoDate(d) === s ? d : NaN;
};
const localDay = d => {
  const date = new Date(d);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
};
const hash = s => crypto.createHash("sha256").update(s).digest("hex");
const text = (s, max = 180) => typeof s === "string" ? s.trim().slice(0, max) : "";
const code = s => typeof s === "string" && /^[A-Z]{3}$/.test(s) ? s : "";
const validNumber = n => typeof n === "number" && Number.isFinite(n) && n >= 0;
const finiteInteger = n => Number.isInteger(n) && n >= 0;
const key = d => [d.destinationId || canonical(d.destination), d.origin, d.arrival, d.departure, d.returnDate || "", d.airlineCode || canonical(d.airline)].join("|");
const cityKey = d => d.destinationId || `${canonical(d.destination)}|${canonical(d.country)}`;
function safeFlightLink(value) {
  if (typeof value !== "string" || value.length > 1800) return "";
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && ["www.google.com","google.com"].includes(url.hostname) && !url.username && !url.password && (url.pathname === "/travel/flights" || url.pathname.startsWith("/travel/flights/")) && !url.port) return url.href;
  } catch {
  // Ignore invalid flight URLs.
}
  return "";
}
function configFrom(input) {
  const c = { ...defaults, ...input };
  const fail = msg => { throw new Error(msg); };
  const list = (name, airport = false) => {
    if (!Array.isArray(c[name]) || c[name].length > 100 || c[name].some(v => typeof v !== "string" || !v.trim())) fail(`Invalid ${name}: expected a list of strings.`);
    c[name] = [...new Set(c[name].map(v => airport ? v.trim().toUpperCase() : v.trim()))];
    if (airport && c[name].some(v => !code(v))) fail(`Invalid ${name}: use three-letter IATA airport codes.`);
  };
  list("departureAirports", true); list("destinationAirports", true);
  ["includedCountries", "excludedCountries", "excludedDestinations"].forEach(n => list(n));
  if (!["combined","individual","rotating"].includes(c.airportSearchMode)) fail("Invalid airportSearchMode.");
  const airportLimit=c.airportSearchMode==="combined"?5:20;
  if (!c.departureAirports.length || c.departureAirports.length > airportLimit) fail(`Choose between 1 and ${airportLimit} departure airports.`);
  const integer = (n, min, max) => { if (!Number.isInteger(c[n]) || c[n] < min || c[n] > max) fail(`Invalid ${n}: expected an integer from ${min} to ${max}.`); };
  integer("searchDaysAhead",1,330); integer("minTripDays",1,30); integer("maxTripDays",1,30); integer("maxDateQueries",1,30);
  integer("adults",1,9); integer("maxFlightMinutes",0,10080); integer("maxResults",1,100);
  integer("resultsPerPage",1,20); integer("monthlyApiLimit",1,100000);
  integer("updateInterval",3600000,604800000); integer("rotationInterval",5000,3600000);
  integer("cacheMaxAge",3600000,604800000); integer("requestTimeout",5000,120000); integer("qrSize",120,300); integer("qrRotationInterval",5000,120000);
  if (typeof c.maxPrice !== "number" || !Number.isFinite(c.maxPrice) || c.maxPrice <= 0) fail("maxPrice must be a positive number.");
  if (c.minTripDays > c.maxTripDays) fail("minTripDays must not exceed maxTripDays.");
  if (!["return","one-way"].includes(c.tripType)) fail("tripType must be return or one-way.");
  if (!["price","date","destination","duration","discount"].includes(c.sortBy)) fail("Invalid sortBy.");
  c.currency = typeof c.currency === "string" ? c.currency.toUpperCase() : "";
  if (!/^[A-Z]{3}$/.test(c.currency)) fail("Use a three-letter currency code (e.g. GBP).");
  c.destinationRegion = canonical(c.destinationRegion);
  if (c.destinationRegion !== "anywhere" && !Object.hasOwn(regions,c.destinationRegion)) fail("Invalid destinationRegion. See the README.");
  for (const n of ["departureDateFrom","departureDateTo","returnDateTo"]) {
    if (c[n] !== "" && !Number.isFinite(parseDay(c[n]))) fail(`${n} must be YYYY-MM-DD or empty.`);
  }
  if (c.departureDateFrom && c.departureDateTo && c.departureDateFrom > c.departureDateTo) fail("Departure start date must be before or equal to end date.");
  for (const n of ["departureWeekdays","returnWeekdays"]) {
    if (!Array.isArray(c[n]) || c[n].length>7 || c[n].some(v=>typeof v!=="string"||!WEEKDAYS.includes(v.toLowerCase().trim()))) fail(`${n} must contain full weekday names, e.g. ["Thursday"].`);
    c[n]=[...new Set(c[n].map(v=>v.toLowerCase().trim()))].sort();
  }
  if(!Array.isArray(c.specificDates)||c.specificDates.length>30)fail("specificDates must be a list of up to 30 date objects.");
  const pairs=new Map();
  for(const item of c.specificDates) {
    if(!item||typeof item!=="object"||Array.isArray(item)||!Number.isFinite(parseDay(item.departureDate)))fail("Each specificDates item needs departureDate in YYYY-MM-DD format.");
    const departureDate=item.departureDate, returnDate=item.returnDate||"";
    if(c.tripType==="return"){
      if(!Number.isFinite(parseDay(returnDate)))fail("Each return trip in specificDates must have returnDate in YYYY-MM-DD format.");
      const nights=(parseDay(returnDate)-parseDay(departureDate))/DAY;
      if(nights<1||nights>30)fail("Each specific return trip must last 1–30 nights.");
    }else if(returnDate)fail("One-way specificDates must omit returnDate.");
    pairs.set(departureDate+"|"+returnDate,{departureDate,returnDate});
  }
  c.specificDates=[...pairs.values()].sort((a,b)=>a.departureDate.localeCompare(b.departureDate)||a.returnDate.localeCompare(b.returnDate));

  for (const n of Object.keys(defaults).filter(n => typeof defaults[n] === "boolean")) if (typeof c[n] !== "boolean") fail(`${n} must be true or false.`);
  if (!Array.isArray(c.priceThresholds) || c.priceThresholds.length !== 2 || !c.priceThresholds.every(validNumber) || c.priceThresholds[0] > c.priceThresholds[1]) fail("priceThresholds must be two ascending positive or zero amounts.");
  return c;
}
function weekdayMatches(list,day) {
  return !list.length || list.includes(WEEKDAYS[new Date(day).getUTCDay()]);
}
function checkPairLimit(c,pairs) {
  if(!pairs.length) throw new Error("No date combinations match the selected dates and trip length.");
  if(pairs.length>c.maxDateQueries)throw new Error(`${pairs.length} date searches exceed maxDateQueries (${c.maxDateQueries}). Narrow the dates or raise the limit.`);
}
function dateWindow(c, now = Date.now()) {
  const today = localDay(now);
  const todayString=isoDate(today);
  // Explicit date pairs take precedence over every other date or weekday preference.
  if(c.specificDates.length){
    const pairs=c.specificDates.filter(p=>parseDay(p.departureDate)>=today);
    if(!pairs.length)return null;
    if(pairs.some(p=>parseDay(p.departureDate)>today+330*DAY)) throw new Error("Specific departure dates must be within the next 330 days.");
    checkPairLimit(c,pairs);
    return {from:pairs[0].departureDate,to:pairs[pairs.length-1].departureDate,today:todayString,mode:"specific",pairs};
  }
  const from = Math.max(today, c.departureDateFrom ? parseDay(c.departureDateFrom) : today + DAY);
  let to = c.departureDateTo ? parseDay(c.departureDateTo) : today + c.searchDaysAhead * DAY;
  const returnBy=c.tripType==="return"&&c.returnDateTo?parseDay(c.returnDateTo):null;
  // No departure can qualify if even the minimum return length would exceed the deadline.
  if(returnBy!==null)to=Math.min(to,returnBy-c.minTripDays*DAY);
  if (from > to) return null;
  if (from > today + 330 * DAY || to > today + 330 * DAY) throw new Error("Departure date range must be within the next 330 days.");
  const w={from:isoDate(from),to:isoDate(to),today:todayString,mode:"flexible",...(returnBy!==null?{returnBy:isoDate(returnBy)}:{})};
  const explicitWeekdays=c.departureWeekdays.length>0 || (c.tripType==="return"&&c.returnWeekdays.length>0);
  if(explicitWeekdays||(from===to&&c.tripType==="return")){
    const pairs=[];
    // Enumerate exact itineraries when weekday filters apply. Google receives
    // the actual dates, rather than a broad date range subsequently filtered.
    for(let out=from;out<=to;out+=DAY){
      if(!weekdayMatches(c.departureWeekdays,out))continue;
      if(c.tripType==="one-way") {pairs.push({departureDate:isoDate(out),returnDate:""});continue;}
      for(let nights=c.minTripDays;nights<=c.maxTripDays;nights++){
        const back=out+nights*DAY;
        if(returnBy!==null&&back>returnBy)continue;
        if(!weekdayMatches(c.returnWeekdays,back))continue;
        if(!explicitWeekdays&&c.weekendOnly&&!weekendMatch(c,{departure:isoDate(out),returnDate:isoDate(back),days:nights}))continue;
        pairs.push({departureDate:isoDate(out),returnDate:isoDate(back)});
      }
    }
    checkPairLimit(c,pairs);
    w.mode=explicitWeekdays?"weekdays":"exact";w.pairs=pairs;
  }
  return w;
}
function buildQueries(c, window, cursor=0) {
  if(c.airportSearchMode!=="combined") {
    const airports=c.airportSearchMode==="rotating"?[c.departureAirports[cursor%c.departureAirports.length]]:c.departureAirports;
    return airports.flatMap(origin=>buildQueries({...c,airportSearchMode:"combined",departureAirports:[origin]},window));
  }
  const params = { engine:"google_flights_deals", departure_id:c.departureAirports.join(","), gl:"uk", hl:"en", currency:c.currency,
    type:c.tripType === "return" ? "1" : "2", travel_class:"1", adults:String(c.adults), stops:c.directFlightsOnly?"1":"0", max_price:String(c.maxPrice) };
  if (c.maxFlightMinutes > 0) params.max_duration = String(c.maxFlightMinutes);
  if(window.pairs) return window.pairs.map(p=>({...params,outbound_date:p.departureDate,...(c.tripType==="return"?{return_date:p.returnDate}:{})}));
  params.outbound_date = window.from === window.to ? window.from : `${window.from},${window.to}`;
  if (c.tripType === "one-way") return [params];
  params.trip_length = c.minTripDays === c.maxTripDays ? String(c.minTripDays) : `${c.minTripDays},${c.maxTripDays}`;
  return [params];
}
function requestUrl(params, apiKey) { return ENDPOINT + "?" + new URLSearchParams({...params, api_key: apiKey}); }
function weekendMatch(c, d) {
  if (!c.weekendOnly) return true;
  const outbound = new Date(parseDay(d.departure)).getUTCDay();
  if (c.tripType === "one-way") return [0,5,6].includes(outbound);
  const back = new Date(parseDay(d.returnDate)).getUTCDay();
  return [5,6].includes(outbound) && [0,1].includes(back) && d.days <= 3;
}
function matches(c, window, d) {
  if (d.departure < window.from || d.departure > window.to || d.departure < window.today || d.price > c.maxPrice || !c.departureAirports.includes(d.origin)) return false;
  if (window.pairs) {
    if(!window.pairs.some(p=>p.departureDate===d.departure&&p.returnDate===d.returnDate))return false;
  } else {
    if (c.tripType === "return" && (!d.returnDate || d.days < c.minTripDays || d.days > c.maxTripDays)) return false;
    if(window.returnBy&&d.returnDate>window.returnBy)return false;
  }
  if (c.tripType === "one-way" && d.returnDate) return false;
  if (c.directFlightsOnly && d.stops !== 0) return false;
  if (c.maxFlightMinutes && (!d.duration || d.duration > c.maxFlightMinutes)) return false;
  if (c.destinationAirports.length && !c.destinationAirports.includes(d.arrival)) return false;
  if (!inRegion(d.country, c.destinationRegion)) return false;
  if (c.includedCountries.length && !countryMatch(d.country,c.includedCountries)) return false;
  if (countryMatch(d.country,c.excludedCountries)) return false;
  if (c.excludedDestinations.some(x=>[d.destination,d.arrival,d.destinationId].some(v=>canonical(x)===canonical(v)))) return false;
  return Boolean(window.pairs) || weekendMatch(c,d);
}
function normalize(raw, c, window) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.deals)) throw new Error("Unexpected flight deals response (missing deals array).");
  const found = new Map();
  for (const r of raw.deals) {
    if (!r || !validNumber(r.price) || r.price === 0) continue;
    const start = parseDay(r.outbound_date), end = parseDay(r.return_date);
    if (!Number.isFinite(start) || (r.return_date && (!Number.isFinite(end) || end <= start))) continue;
    const d = resolveCountry({
      destination: text(r.name), country:text(r.country), countryCode:countryCode(r.country), destinationId:text(r.destination_id),
      price:r.price, departure:r.outbound_date, returnDate:r.return_date || "", days:Number.isFinite(end)?(end-start)/DAY:null,
      origin:code(r.departure_airport_code) || (c.departureAirports.length === 1 ? c.departureAirports[0] : ""),
      arrival:code(r.arrival_airport_code), duration:finiteInteger(r.flight_duration)?r.flight_duration:null,
      stops:finiteInteger(r.stops)?r.stops:null, airline:text(r.airline), airlineCode:text(r.airline_code,5),
      discount:validNumber(r.discount_percentage) && r.discount_percentage <= 100 ? r.discount_percentage : null,
      averagePrice:validNumber(r.average_price)?r.average_price:null, link:safeFlightLink(r.flight_link)
    });
    if (!d.destination || !d.origin || !d.arrival || !matches(c,window,d)) continue;
    if (!found.has(key(d)) || d.price < found.get(key(d)).price) found.set(key(d),d);
  }
  return [...found.values()].slice(0,1000);
}
function mergeDeals(all) {
  const result = new Map();
  for (const d of all) if (!result.has(key(d)) || result.get(key(d)).price > d.price) result.set(key(d),d);
  return [...result.values()];
}
function compareDeals(current, previous) {
  const before = new Map((previous || []).map(d=>[key(d),d.price]));
  const cities = new Set((previous || []).map(cityKey));
  return current.map(d=>({...d, isNew: Array.isArray(previous) && !cities.has(cityKey(d)),
    priceChange: before.has(key(d)) ? Math.round((d.price-before.get(key(d)))*100)/100 : null}));
}
function displayDeals(deals,c,window) {
  let list = deals.map(resolveCountry).filter(d=>matches(c,window,d));
  const price = (a,b)=>a.price-b.price || a.departure.localeCompare(b.departure) || a.destination.localeCompare(b.destination);
  list.sort(price);
  if(c.uniqueDestinations) { const seen=new Set(); list=list.filter(d=>{const id=cityKey(d); if(seen.has(id))return false; seen.add(id);return true;}); }
  const sorters={price,date:(a,b)=>a.departure.localeCompare(b.departure)||price(a,b),
    destination:(a,b)=>a.destination.localeCompare(b.destination)||price(a,b),
    duration:(a,b)=>(a.duration??Infinity)-(b.duration??Infinity)||price(a,b),
    discount:(a,b)=>(b.discount??-1)-(a.discount??-1)||price(a,b)};
  list.sort(sorters[c.sortBy]);
  return { deals:list.slice(0,c.maxResults), total:list.length };
}
function searchId(c,apiKey) {
  const fields = ["airportSearchMode","departureAirports","destinationRegion","destinationAirports","includedCountries","excludedDestinations","excludedCountries","tripType",
    "directFlightsOnly","maxFlightMinutes","adults","currency","maxPrice","searchDaysAhead","departureDateFrom","departureDateTo","returnDateTo","departureWeekdays","returnWeekdays","specificDates","minTripDays","maxTripDays","weekendOnly"];
  return hash(JSON.stringify([hash(apiKey), ...fields.map(f=>c[f])]));
}
module.exports = { DAY, defaults, configFrom,dateWindow,buildQueries,requestUrl,normalize,mergeDeals,compareDeals,displayDeals,searchId,hash,isoDate,parseDay,matches,key,safeFlightLink };
