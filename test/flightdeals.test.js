"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),vm=require("node:vm");
const search=require("../lib/search");
const {SearchService,LIMIT_PERIOD}=require("../lib/service");
const {qrImage}=require("../lib/qr");
const NOW=Date.parse("2026-12-23T12:00:00Z");
const cfg=overrides=>search.configFrom({...overrides});
const window=c=>search.dateWindow(c,NOW);
const fixture=(overrides={})=>({destination_id:"/m/example",name:"Kraków",country:"Poland",price:44,average_price:100,discount_percentage:56,
    departure_airport_code:"MAN",arrival_airport_code:"KRK",outbound_date:"2027-01-15",return_date:"2027-01-18",
    stops:0,flight_duration:150,airline:"Ryanair",airline_code:"FR",flight_link:"https://www.google.com/travel/flights?tfs=example",...overrides});
const normalize=(items,c=cfg({}))=>search.normalize({deals:items},c,window(c));
const response=(items)=>({ok:true,status:200,json:async()=>({search_metadata:{status:"Success"},deals:items})});
function harness(t,{options={},fetcher}={}){
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),"flightdeals-"));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    let now=NOW,calls=[];
    const stateFile=path.join(dir,"state.json");
    const fake=async(url,opts)=>{calls.push({url,opts});return fetcher?fetcher(url,opts,calls.length):response([fixture()]);};
    const service=()=>new SearchService({stateFile,fetcher:fake,now:()=>now,env:{}});
    const c={apiKey:"fake-test-key",showQrCode:false,...options};
    return {service:service(),newService:service,c,calls,stateFile,advance:n=>now+=n};
}
test("flexible return request uses all origins, date window, custom trip length and filters",()=>{
    const c=cfg({maxFlightMinutes:240}),w=window(c),[q]=search.buildQueries(c,w);
    assert.equal(q.engine,"google_flights_deals");assert.equal(q.departure_id,"MAN,EMA,LBA");
    assert.equal(q.outbound_date,"2026-12-24,2027-03-23");assert.equal(q.trip_length,"2,4");
    assert.equal(q.type,"1");assert.equal(q.stops,"1");assert.equal(q.max_price,"100");
    assert.equal(q.currency,"GBP");assert.equal(q.max_duration,"240");
});
test("single outbound return date produces explicit return combinations, one-way omits return params",()=>{
    const c=cfg({departureDateFrom:"2027-01-15",departureDateTo:"2027-01-15"});
    const q=search.buildQueries(c,window(c));assert.equal(q.length,3);
    assert.deepEqual(q.map(x=>x.return_date),["2027-01-17","2027-01-18","2027-01-19"]);
    assert.ok(q.every(x=>!x.trip_length));
    const one=cfg({tripType:"one-way",departureDateFrom:"2027-01-15",departureDateTo:"2027-01-15"});
    const [oneq]=search.buildQueries(one,window(one));assert.equal(oneq.type,"2");assert.equal(oneq.outbound_date,"2027-01-15");
    assert.equal(oneq.return_date,undefined);assert.equal(oneq.trip_length,undefined);
});
test("invalid configuration and dates fail before network requests",()=>{
    assert.throws(()=>cfg({departureAirports:["BADCODE"]}),/IATA/);
    assert.throws(()=>cfg({departureDateFrom:"2027-02-31"}),/YYYY/);
    assert.throws(()=>cfg({minTripDays:5,maxTripDays:2}),/minTripDays/);
    assert.throws(()=>cfg({monthlyApiLimit:0}),/monthlyApiLimit/);
    assert.equal(window(cfg({departureDateFrom:"2025-01-01",departureDateTo:"2025-01-03"})),null);
});
test("filters price, flight dates, nights, stops, departure, duration and missing data",()=>{
    const c=cfg({maxFlightMinutes:180});
    const list=normalize([fixture(),fixture({price:101}),fixture({price:"44"}),fixture({return_date:undefined}),fixture({return_date:"2027-01-21"}),
      fixture({stops:1}),fixture({stops:undefined}),fixture({flight_duration:181}),fixture({flight_duration:null}),fixture({departure_airport_code:"LGW"}),
      fixture({outbound_date:"2028-01-15",return_date:"2028-01-18"}),fixture({price:0})],c);
    assert.equal(list.length,1);assert.equal(list[0].days,3);assert.equal(list[0].countryCode,"PL");
});
test("destination and country exclusion, region selection, weekend filters, one-way",()=>{
    assert.equal(normalize([fixture()],cfg({excludedCountries:["PL"]})).length,0);
    assert.equal(normalize([fixture()],cfg({excludedDestinations:["krakow"]})).length,0);
    assert.equal(normalize([fixture()],cfg({destinationRegion:"europe",destinationAirports:["KRK"],includedCountries:["Poland"],weekendOnly:true})).length,1);
    assert.equal(normalize([fixture()],cfg({destinationRegion:"asia"})).length,0);
    assert.equal(normalize([fixture({outbound_date:"2027-01-12",return_date:"2027-01-15"})],cfg({weekendOnly:true})).length,0);
    const single=normalize([fixture({return_date:undefined}),fixture()],cfg({tripType:"one-way"}));
    assert.equal(single.length,1);assert.equal(single[0].returnDate,"");
});
test("deduplicates exact deals and unique cities; price comparison uses same itinerary only",()=>{
    const c=cfg({});
    const initial=normalize([fixture({price:55}),fixture({price:44}),fixture({departure_airport_code:"EMA",price:50})],c);
    assert.equal(initial.length,2);
    const fresh=normalize([fixture({price:40}),fixture({outbound_date:"2027-01-16",return_date:"2027-01-19",price:33}),
      fixture({destination_id:"/m/dublin",name:"Dublin",country:"Ireland",arrival_airport_code:"DUB",price:37})],c);
    const compared=search.compareDeals(fresh,initial);
    assert.equal(compared[0].priceChange,-4);assert.equal(compared[1].priceChange,null);assert.equal(compared[2].isNew,true);
    assert.equal(compared[0].isNew,false);
    const display=search.displayDeals(compared,c,window(c));assert.equal(display.total,2);assert.equal(display.deals[0].price,33);
    assert.equal(search.compareDeals(initial,null).every(d=>!d.isNew),true);
});
test("only safe Google Flights URLs used for local QR; QR is packed and complete",()=>{
    assert.equal(search.safeFlightLink("https://evil.example/travel/flights"),"");
    assert.equal(search.safeFlightLink("https://www.google.com/travel/flightsbad"),"");
    const url="https://www.google.com/travel/flights?tfs="+ "A".repeat(420);
    const qr=qrImage(url);assert.ok(qr.size>=21);assert.equal(Buffer.from(qr.data,"base64").length,Math.ceil(qr.size**2/8));
    assert.equal(qrImage("https://bad.example"),"");
});
test("successful response persists quota, retains results without repeated calls on reboot",async t=>{
    const h=harness(t);const a=await h.service.get(h.c);assert.equal(a.status,"ok");assert.equal(a.deals.length,1);
    assert.equal(a.usage.used,1);assert.equal(h.calls.length,1);
    const b=await h.newService().get(h.c);assert.equal(b.status,"ok");assert.equal(h.calls.length,1);assert.equal(b.updated,a.updated);
    const stored=fs.readFileSync(h.stateFile,"utf8");assert.ok(!stored.includes("fake-test-key"));assert.ok(!stored.includes("api_key"));
});
test("new destinations and changed price tracked across live refreshes",async t=>{
    const h=harness(t,{fetcher:(url,opts,n)=>response(n===1?[fixture()]:[fixture({price:35}),fixture({name:"Dublin",country:"Ireland",destination_id:"/m/dublin",arrival_airport_code:"DUB",price:48})])});
    await h.service.get(h.c);h.advance(21600000+1000);const b=await h.service.get(h.c);
    assert.equal(b.deals.find(x=>x.destination==="Kraków").priceChange,-9);assert.equal(b.deals.find(x=>x.destination==="Dublin").isNew,true);
});
test("quota cap persists across restart and config changes, then allows a request after 31 days",async t=>{
    const h=harness(t,{options:{monthlyApiLimit:1}});await h.service.get(h.c);h.advance(21600000+1000);
    const b=await h.newService().get({...h.c,maxPrice:90});assert.equal(b.status,"quota");assert.equal(b.usage.used,1);assert.equal(h.calls.length,1);
    h.advance(LIMIT_PERIOD);const c=await h.newService().get({...h.c,maxPrice:90});assert.equal(c.status,"ok");assert.equal(h.calls.length,2);
});
test("exact single-day multi-query search refuses to overshoot quota",async t=>{
    const h=harness(t,{options:{monthlyApiLimit:2,departureDateFrom:"2027-01-15",departureDateTo:"2027-01-15"}});
    const a=await h.service.get(h.c);assert.equal(a.status,"quota");assert.equal(h.calls.length,0);
});
test("concurrent same-config requests share one API call",async t=>{
    const h=harness(t,{fetcher:async()=>{await new Promise(r=>setTimeout(r,30));return response([fixture()]);}});
    const [a,b]=await Promise.all([h.service.get(h.c),h.service.get(h.c)]);assert.equal(h.calls.length,1);assert.equal(a.status,"ok");assert.equal(b.status,"ok");
});
test("cache survives temporary failures and disappears when too old",async t=>{
    const h=harness(t,{fetcher:(url,opts,n)=>n===1?response([fixture()]):Promise.reject(new Error("secret should never escape"))});
    const a=await h.service.get(h.c);h.advance(21600000+1);const b=await h.service.get(h.c);assert.equal(b.status,"error");assert.equal(b.deals.length,1);
    assert.equal(b.updated,a.updated);assert.ok(!b.message.includes("secret"));
    h.advance(172800000);const d=await h.service.get(h.c);assert.equal(d.deals.length,0);assert.equal(d.updated,null);assert.match(d.message,/expired/);
});
test("empty successful search clears old results; malformed response does not",async t=>{
    const h=harness(t,{fetcher:(url,opts,n)=>n===1?response([fixture()]):n===2?{ok:true,status:200,json:async()=>({something:true})}:response([])});
    await h.service.get(h.c);h.advance(21600001);const b=await h.service.get(h.c);assert.equal(b.status,"error");assert.equal(b.deals.length,1);
    h.advance(21600001);const c=await h.service.get(h.c);assert.equal(c.status,"ok");assert.equal(c.deals.length,0);
});
test("demo without key does not use API or quota storage",async t=>{
    const h=harness(t);const a=await h.service.get({demoMode:true,showQrCode:true});assert.equal(a.status,"demo");assert.ok(a.deals.length);assert.ok(a.deals[0].qr);
    assert.equal(h.calls.length,0);assert.equal(fs.existsSync(h.stateFile),false);
});
test("cache failure prevents API use",async t=>{
    const h=harness(t);fs.writeFileSync(h.stateFile,"bad");
    const a=await h.service.get(h.c);assert.equal(a.status,"error");assert.equal(h.calls.length,0);
});
test("front end defaults and node helper defaults are identical",()=>{
    let mod;vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../MMM-FlightDeals.js"),"utf8"),{Module:{register:(name,definition)=>{mod=definition;}}});
    assert.equal(JSON.stringify(mod.defaults),JSON.stringify(search.defaults));
});
test("readonly table displays From airport, city and inline airline without QR, with optional arrival airport",async t=>{
    const h=harness(t);
    const data=await h.service.get(h.c);
    let mod;
    class Element{
      constructor(tag){this.tag=tag;this.children=[];this.style={};this.textContent="";this.className="";}
      appendChild(el){this.children.push(el);return el;}
      setAttribute(){}
      getContext(){return {fillRect(){},fillStyle:""};}
    }
    const context={Module:{register:(name,definition)=>mod=definition},document:{createElement:tag=>new Element(tag)},Intl,Date,atob,setTimeout,clearTimeout};
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../MMM-FlightDeals.js"),"utf8"),context);
    mod.config={...mod.defaults,showQrCode:false};mod.data={};mod.start();mod.state=data;
    const flatten=e=>[e.textContent,...e.children.flatMap(flatten)];
    const rendered=flatten(mod.getDom());
    assert.ok(rendered.includes("From"));assert.ok(rendered.includes("MAN"));assert.ok(rendered.includes("Kraków"));assert.ok(rendered.includes(" (Ryanair)"));assert.ok(!rendered.includes("KRK"));
    const walk=e=>[e,...e.children.flatMap(walk)];
    const name=walk(mod.getDom()).find(e=>e.className==="fd-name");
    assert.ok(name.children.some(e=>e.className==="fd-airline"&&e.textContent===" (Ryanair)"));
    const flag=name.children.find(e=>e.className==="fd-flag");
    assert.equal(flag.tag,"img");assert.match(flag.src,/flags\/pl\.png$/);
    mod.config.showCountryFlags=false;assert.ok(!walk(mod.getDom()).some(e=>e.className==="fd-flag"));mod.config.showCountryFlags=true;
    mod.config.showArrivalAirport=true;assert.ok(flatten(mod.getDom()).includes("KRK"));
    mod.config.showArrivalAirport=false;mod.config.showAirline=false;assert.ok(!flatten(mod.getDom()).includes(" (Ryanair)"));
    mod.config.showAirline=true;
    mod.state={...data,deals:data.deals.map(d=>({...d,airline:""}))};
    assert.ok(!walk(mod.getDom()).some(e=>e.className==="fd-airline"));
    mod.state=data;
    assert.ok(rendered.includes("Indicative fares · Confirm prices, baggage & airports"));
    const footer=walk(mod.getDom()).find(e=>e.className==="fd-footer");
    assert.equal(footer.children.length,2);
    assert.match(footer.children[0].textContent,/^1 deal · (?:Next update .*|Update due) · API 1\/250$/);
    mod.config.showDisclaimer=false;
    const hiddenFooter=walk(mod.getDom()).find(e=>e.className==="fd-footer");
    assert.equal(hiddenFooter.children.length,1);
    assert.equal(hiddenFooter.children[0].textContent,footer.children[0].textContent);
    assert.ok(!walk(mod.getDom()).some(e=>e.className==="fd-disclaimer"));
    mod.config.showDisclaimer=true;
    mod.config.showApiUsage=false;assert.ok(!walk(mod.getDom()).find(e=>e.className==="fd-status").textContent.includes("API "));
    mod.config.showFooter=false;assert.ok(!walk(mod.getDom()).some(e=>e.className==="fd-footer"));
    mod.config.showFooter=true;mod.config.showApiUsage=true;
    mod.state={...data,total:30,updated:Date.now(),nextSearch:Date.now()+351*60000,usage:{used:2,limit:250}};
    assert.equal(walk(mod.getDom()).find(e=>e.className==="fd-status").textContent,"30 deals (1 shown) · Next update 5h 51m · API 2/250");
    mod.state={...mod.state,demo:true};
    assert.ok(flatten(mod.getDom()).includes("Sample figures, not bookable fares"));
    mod.config.showDisclaimer=false;
    assert.ok(!flatten(mod.getDom()).includes("Sample figures, not bookable fares"));
    assert.ok(flatten(mod.getDom()).includes("DEMO — example fares only"));
    mod.config.showDisclaimer=true;
    mod.state=data;
    assert.ok(!rendered.includes("Scan to check flights"));
    mod.config.showQrCode=true;mod.state={...data,deals:data.deals.map(d=>({...d,qr:qrImage(d.link)}))};
    const qrText=flatten(mod.getDom());assert.ok(qrText.includes("Scan to check flights"));
    assert.ok(qrText.some(x=>x.includes("MAN ↔ KRK")));
});

test("fixed month Thursday to Sunday produces exact date pairs with all airports",()=>{
    const c=cfg({departureDateFrom:"2027-03-01",departureDateTo:"2027-03-31",returnDateTo:"2027-03-31",departureWeekdays:["Thursday"],returnWeekdays:["Sunday"],minTripDays:3,maxTripDays:3,weekendOnly:true});
    const w=window(c),q=search.buildQueries(c,w);
    assert.equal(w.mode,"weekdays");
    assert.deepEqual(q.map(x=>[x.outbound_date,x.return_date]),[["2027-03-04","2027-03-07"],["2027-03-11","2027-03-14"],["2027-03-18","2027-03-21"],["2027-03-25","2027-03-28"]]);
    assert.ok(q.every(x=>x.departure_id==="MAN,EMA,LBA"&&!x.trip_length));
    assert.equal(normalize([fixture({outbound_date:"2027-03-04",return_date:"2027-03-07"}),fixture({outbound_date:"2027-03-05",return_date:"2027-03-08"})],c).length,1);
});
test("specificDates overrides range, trip length and weekday filters, ignores past pairs and deduplicates",()=>{
    const c=cfg({departureDateFrom:"2027-02-01",departureDateTo:"2027-02-28",minTripDays:2,maxTripDays:4,weekendOnly:true,
      departureWeekdays:["Monday"],returnWeekdays:["Tuesday"],specificDates:[{departureDate:"2027-03-04",returnDate:"2027-03-09"},{departureDate:"2027-03-11",returnDate:"2027-03-14"},{departureDate:"2027-03-11",returnDate:"2027-03-14"},{departureDate:"2026-12-01",returnDate:"2026-12-04"}]});
    const w=window(c),q=search.buildQueries(c,w);assert.equal(w.mode,"specific");
    assert.deepEqual(q.map(q=>[q.outbound_date,q.return_date]),[["2027-03-04","2027-03-09"],["2027-03-11","2027-03-14"]]);
    assert.equal(normalize([fixture({outbound_date:"2027-03-04",return_date:"2027-03-09"}),fixture({outbound_date:"2027-03-04",return_date:"2027-03-14"})],c).length,1);
});
test("one-way exact dates and constrained weekday searches omit return arguments",()=>{
    const c=cfg({tripType:"one-way",specificDates:[{departureDate:"2027-03-04"},{departureDate:"2027-03-18"}]});
    const q=search.buildQueries(c,window(c));assert.equal(q.length,2);assert.ok(q.every(x=>x.type==="2"&&!x.return_date&&!x.trip_length));
    const w=cfg({tripType:"one-way",departureDateFrom:"2027-03-01",departureDateTo:"2027-03-10",departureWeekdays:["Thursday"]});
    assert.deepEqual(search.buildQueries(w,window(w)).map(x=>x.outbound_date),["2027-03-04"]);
});
test("invalid dates, impossible pairs, and over-limit combinations rejected safely",async t=>{
    assert.throws(()=>cfg({departureWeekdays:["Thurs"]}),/weekday/);
    assert.throws(()=>cfg({specificDates:[{departureDate:"2027-03-04",returnDate:"2027-03-03"}]}),/1–30 nights/);
    assert.throws(()=>cfg({specificDates:[{departureDate:"2027-02-30",returnDate:"2027-03-03"}]}),/YYYY-MM-DD/);
    assert.throws(()=>cfg({tripType:"one-way",specificDates:[{departureDate:"2027-03-04",returnDate:"2027-03-07"}]}),/omit returnDate/);
    const h=harness(t,{options:{departureDateFrom:"2027-03-01",departureDateTo:"2027-03-31",departureWeekdays:["Thursday"],returnWeekdays:["Sunday"],minTripDays:3,maxTripDays:3,maxDateQueries:2}});
    const r=await h.service.get(h.c);assert.equal(r.status,"config");assert.match(r.message,/maxDateQueries/);assert.equal(h.calls.length,0);
});
test("return deadline filters return dates and constrains the latest departure",()=>{
    const c=cfg({departureDateFrom:"2027-03-01",departureDateTo:"2027-03-31",returnDateTo:"2027-03-31"});
    assert.equal(window(c).to,"2027-03-29");assert.equal(normalize([fixture({outbound_date:"2027-03-29",return_date:"2027-03-31"}),fixture({outbound_date:"2027-03-29",return_date:"2027-04-01"})],c).length,1);
});
test("exact date batch reserves and counts each query; ignores unrelated date suggestions",async t=>{
    const h=harness(t,{options:{specificDates:[{departureDate:"2027-03-04",returnDate:"2027-03-07"},{departureDate:"2027-03-11",returnDate:"2027-03-14"}]},
      fetcher:(url)=>{const p=new URL(url).searchParams;return response([fixture({outbound_date:p.get("outbound_date"),return_date:p.get("return_date")}),fixture({outbound_date:"2027-03-05",return_date:"2027-03-08",price:10})]);}});
    const result=await h.service.get({...h.c,uniqueDestinations:false});
    assert.equal(h.calls.length,2);assert.equal(result.usage.used,2);assert.equal(result.deals.length,2);assert.equal(result.window.queryCount,2);
    assert.equal(result.deals.some(d=>d.departure==="2027-03-05"),false);
    assert.ok(result.deals.every(d=>d.price===44));
});
test("all supported country codes have genuine bundled local PNG files",()=>{
    const {regions}=require("../lib/countries");
    const codes=new Set(Object.values(regions).flatMap(s=>s.split(" ")));
    assert.ok(codes.size>=240);
    for(const code of codes){
      const f=fs.readFileSync(path.join(__dirname,"../flags",code.toLowerCase()+".png"));
      assert.equal(f.subarray(0,8).toString("hex"),"89504e470d0a1a0a",code);
      assert.ok(f.readUInt32BE(16)>0&&f.readUInt32BE(20)>0,code);
    }
});

test("regular summary uses two concise lines and cross-year departure range",()=>{
    let mod;class Element{
      constructor(tag){this.tag=tag;this.children=[];this.style={};this.className="";this.textContent="";}
      appendChild(el){this.children.push(el);return el;}
    }
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../MMM-FlightDeals.js"),"utf8"),{Module:{register:(name,definition)=>mod=definition},document:{createElement:tag=>new Element(tag)},Intl,Date});
    mod.config={...mod.defaults};const c=mod.config;
    const s={window:{from:"2026-12-24",to:"2027-06-21",mode:"flexible",queryCount:1}};
    const summary=mod.searchSummary(c,s);
    assert.equal(summary.children.length,2);
    assert.deepEqual(summary.children[0].children.map(el=>el.textContent),["MAN · EMA · LBA","Return · Nonstop"]);
    assert.deepEqual(summary.children[1].children.map(el=>el.textContent),["24 Dec 2026 – 21 Jun 2027","2–4 nights · Max £100 pp"]);
});
test("summary preserves exact dates and return deadline, and handles one-way and group pricing",()=>{
    let mod;class Element{
      constructor(tag){this.tag=tag;this.children=[];this.style={};this.className="";this.textContent="";}
      appendChild(el){this.children.push(el);return el;}
    }
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../MMM-FlightDeals.js"),"utf8"),{Module:{register:(name,definition)=>mod=definition},document:{createElement:tag=>new Element(tag)},Intl,Date});
    mod.config={...mod.defaults,minTripDays:3,maxTripDays:3,departureWeekdays:["Thursday"],returnWeekdays:["Sunday"]};
    let summary=mod.searchSummary(mod.config,{window:{from:"2027-03-01",to:"2027-03-28",mode:"weekdays",queryCount:4,returnBy:"2027-03-31"}});
    assert.equal(summary.children.length,3);
    assert.equal(summary.children[1].children[0].textContent,"1–28 Mar 2027");
    assert.equal(summary.children[2].textContent,"Thu → Sun · 4 exact date pairs · Return by 31 Mar 2027");
    mod.config={...mod.defaults,tripType:"one-way",adults:3,specificDates:[{departureDate:"2027-03-04"}],directFlightsOnly:false};
    summary=mod.searchSummary(mod.config,{window:{from:"2027-03-04",to:"2027-03-04",mode:"specific",queryCount:1}});
    assert.equal(summary.children[0].children[1].textContent,"One-way");
    assert.equal(summary.children[1].children[0].textContent,"4 Mar 2027");
    assert.equal(summary.children[1].children[1].textContent,"Max £100 quote · 3 adults");
    assert.equal(summary.children[2].textContent,"1 exact date");
});


test("showDisclaimer is an optional boolean and does not affect the search cache key",()=>{
    const defaults=cfg({}), hidden=cfg({showDisclaimer:false});
    assert.equal(defaults.showDisclaimer,true);
    assert.equal(hidden.showDisclaimer,false);
    assert.throws(()=>cfg({showDisclaimer:"false"}),/showDisclaimer must be true or false/);
    assert.equal(search.searchId(defaults,"example-key"),search.searchId(hidden,"example-key"));
    const schema=JSON.parse(fs.readFileSync(path.join(__dirname,"../config.schema.json"),"utf8"));
    assert.equal(schema.properties.showDisclaimer.default,true);
    assert.equal(schema.properties.showDisclaimer.type,"boolean");
});
test('individual searches each airport and merges distinct results',async t=>{
 const h=harness(t,{options:{airportSearchMode:'individual',uniqueDestinations:false},fetcher:async url=>{const origin=new URL(url).searchParams.get('departure_id');return response([fixture({departure_airport_code:origin})]);}});
 const r=await h.service.get(h.c);assert.equal(h.calls.length,3);assert.equal(r.total,3);assert.equal(r.usage.used,3);
});
test('rotating persists cursor and accumulates airport results across restarts',async t=>{
 const h=harness(t,{options:{airportSearchMode:'rotating',uniqueDestinations:false},fetcher:async url=>{const origin=new URL(url).searchParams.get('departure_id');return response([fixture({departure_airport_code:origin})]);}});
 assert.equal((await h.service.get(h.c)).total,1);h.advance(21600000);
 assert.equal((await h.newService().get(h.c)).total,2);h.advance(21600000);
 const r=await h.newService().get(h.c);assert.equal(r.total,3);assert.equal(r.usage.used,3);
 assert.deepEqual(h.calls.map(x=>new URL(x.url).searchParams.get('departure_id')),['MAN','EMA','LBA']);
});
test('individual exact date combinations multiply requests and respect quota',async t=>{
 const h=harness(t,{options:{airportSearchMode:'individual',monthlyApiLimit:5,specificDates:[{departureDate:'2027-01-15',returnDate:'2027-01-18'},{departureDate:'2027-01-22',returnDate:'2027-01-25'}]}});
 assert.equal((await h.service.get(h.c)).status,'quota');assert.equal(h.calls.length,0);
});

test("missing country resolves from GDN for new and cached deals",()=>{
 const c=cfg({}); const [d]=normalize([fixture({name:"Gdańsk",country:undefined,arrival_airport_code:"GDN"})],c);
 assert.equal(d.countryCode,"PL"); assert.equal(d.country,"Poland");
 assert.equal(search.displayDeals([{...d,country:"",countryCode:""}],c,window(c)).deals[0].countryCode,"PL");
 assert.equal(require("../lib/countries").resolveCountry({arrival:"ZZZ",country:""}).countryCode,"");
});
