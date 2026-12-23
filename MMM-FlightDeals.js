/* MagicMirror² — MMM-FlightDeals by TouaregWarrior. MIT License. */
Module.register("MMM-FlightDeals", {
  defaults: {
  "header": "Flight Deals",
  "width": "450px",
  "apiKey": "",
  "departureAirports": [
    "MAN",
    "EMA",
    "LBA"
  ],
  "airportSearchMode": "combined",
  "destinationRegion": "anywhere",
  "destinationAirports": [],
  "includedCountries": [],
  "excludedDestinations": [],
  "excludedCountries": [],
  "tripType": "return",
  "directFlightsOnly": true,
  "maxFlightMinutes": 0,
  "adults": 1,
  "currency": "GBP",
  "maxPrice": 100,
  "searchDaysAhead": 90,
  "departureDateFrom": "",
  "departureDateTo": "",
  "returnDateTo": "",
  "departureWeekdays": [],
  "returnWeekdays": [],
  "specificDates": [],
  "maxDateQueries": 12,
  "minTripDays": 2,
  "maxTripDays": 4,
  "weekendOnly": false,
  "maxResults": 30,
  "resultsPerPage": 5,
  "sortBy": "price",
  "uniqueDestinations": true,
  "showCountryFlags": true,
  "showCountry": false,
  "showDepartureAirport": true,
  "showArrivalAirport": false,
  "showAirline": true,
  "showFlightDuration": false,
  "showNewDeals": true,
  "showPriceChanges": true,
  "showDiscount": false,
  "showUpdateTime": true,
  "showSlideCounter": true,
  "showSearchSummary": true,
  "showFooter": true,
  "showDisclaimer": true,
  "showApiUsage": true,
  "showQrCode": true,
  "qrSize": 160,
  "useColour": true,
  "priceThresholds": [
    50,
    75
  ],
  "locale": "en-GB",
  "updateInterval": 21600000,
  "rotationInterval": 30000,
  "monthlyApiLimit": 250,
  "cacheMaxAge": 172800000,
  "requestTimeout": 25000,
  "demoMode": false,
  "debug": false,
  "qrRotationInterval": 12000
},
  getStyles() { return ["MMM-FlightDeals.css"]; },
  // Use our header even if the MagicMirror top-level header isn't configured.
  getHeader() { return ""; },
  start() {
    this.state={deals:[],total:0,status:"loading",message:"Waiting for flight deals…",updated:null};
    this.page=0;this.qrIndex=0;this.timer=null;this.poll=null;this.lastSentAt=0;
    this.id=this.identifier || "MMM-FlightDeals";
  },
  notificationReceived(notification) {
    if(notification==="DOM_OBJECTS_CREATED"&&!this.poll){
      this.requestDeals();
      this.poll=setInterval(()=>this.requestDeals(),60000);
      this.scheduleRotation();
    }
  },
  requestDeals() {
    this.sendSocketNotification("FLIGHTDEALS_REQUEST",{id:this.id,config:this.config});
  },
  socketNotificationReceived(notification,payload) {
    if(notification!=="FLIGHTDEALS_RESULT"||!payload||payload.id!==this.id)return;
    const incoming=Array.isArray(payload.deals)?payload.deals:[];
    const changed=payload.updated!==this.state.updated || JSON.stringify(incoming.map(this.dealIdentity))!==JSON.stringify(this.state.deals.map(this.dealIdentity));
    this.state={...payload,deals:Array.isArray(payload.deals)?payload.deals:[]};
    if(changed){this.page=0;this.qrIndex=0;this.scheduleRotation();}
    const pages=this.pageCount();this.page=Math.min(this.page,pages-1);
    this.updateDom(0);
  },
  dealIdentity(d){return [d.destination,d.origin,d.arrival,d.departure,d.returnDate,d.price].join("|");},
  pageSize(){return Math.max(1,Math.min(20,Number(this.config.resultsPerPage)||5));},
  pageCount(){return Math.max(1,Math.ceil(this.state.deals.length/this.pageSize()));},
  visibleDeals(){return this.state.deals.slice(this.page*this.pageSize(),(this.page+1)*this.pageSize());},
  scheduleRotation(){
    if(this.timer) clearTimeout(this.timer);
    const count=this.visibleDeals().length;
    if(!count)return;
    const qr=this.config.showQrCode;
    const pageTime=Math.max(5000,Number(this.config.rotationInterval)||30000);
    const qrTime=Math.max(5000,Number(this.config.qrRotationInterval)||12000);
    const wait=qr?Math.max(qrTime,Math.ceil(pageTime/count)):pageTime;
    if(!qr && this.pageCount()===1)return;
    this.timer=setTimeout(()=>{
      if(qr&&this.qrIndex<count-1){this.qrIndex++;}
      else{this.page=(this.page+1)%this.pageCount();this.qrIndex=0;}
      this.updateDom(0);this.scheduleRotation();
    },wait);
  },
  suspend(){if(this.timer)clearTimeout(this.timer); if(this.poll)clearInterval(this.poll);this.poll=null;},
  resume(){if(!this.poll){this.requestDeals();this.poll=setInterval(()=>this.requestDeals(),60000);}this.scheduleRotation();},
  locale(){try{new Intl.DateTimeFormat(this.config.locale);return this.config.locale;}catch{return "en-GB";}},
  money(n, signed=false){
    try {
      const format=new Intl.NumberFormat(this.locale(),{style:"currency",currency:this.config.currency,minimumFractionDigits:0,maximumFractionDigits:2,
        ...(signed?{signDisplay:"always"}:{})});
      return format.format(n);
    } catch { return `${signed&&n>0?"+":""}${n} ${this.config.currency}`; }
  },
  clock(ms){
    return new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(new Date(ms));
  },
  date(d,opts){
    return new Intl.DateTimeFormat(this.locale(),{timeZone:"UTC",...opts}).format(new Date(d+"T00:00:00Z"));
  },
  dates(d){
    const a=d.departure,b=d.returnDate;
    if(!b)return this.date(a,{day:"numeric",month:"short"});
    if(a.slice(0,7)===b.slice(0,7))return this.date(a,{day:"numeric"})+"–"+this.date(b,{day:"numeric",month:"short"});
    const year=a.slice(0,4)!==b.slice(0,4);
    const opts={day:"numeric",month:"short",...(year?{year:"2-digit"}:{})};
    return this.date(a,opts)+"–"+this.date(b,opts);
  },
  flag(code,country){
    if(!/^[A-Z]{2}$/.test(code||""))return null;
    const img=this.make("img","fd-flag");
    const relative="flags/"+code.toLowerCase()+".png";
    img.src=typeof this.file==="function"?this.file(relative):"modules/MMM-FlightDeals/"+relative;
    img.alt=country||code;
    img.title=country||code;
    img.onerror=()=>{img.style.display="none";};
    return img;
  },
  make(tag,cls,content){
    const el=document.createElement(tag);if(cls)el.className=cls;if(content!==undefined&&content!==null)el.textContent=content;return el;
  },
  priceClass(n){
    const t=Array.isArray(this.config.priceThresholds)?this.config.priceThresholds:[50,75];
    return !this.config.useColour?"":n<=t[0]?"fd-low":n<=t[1]?"fd-mid":"fd-high";
  },
  duration(minutes){
    if(!Number.isFinite(minutes))return "";
    const h=Math.floor(minutes/60),m=minutes%60;
    return h?h+"h "+String(m).padStart(2,"0")+"m":m+"m";
  },
  countdown(ts){
    if(!ts)return "";
    const minutes=Math.max(0,Math.ceil((ts-Date.now())/60000));
    if(minutes===0)return "Update due";
    const days=Math.floor(minutes/1440),hours=Math.floor((minutes%1440)/60),mins=minutes%60;
    return "Next update "+(days?days+"d ":"")+(hours?hours+"h ":"")+((!days&&mins)||(!days&&!hours)?mins+"m":"").trim();
  },
  qrCanvas(d){
    if(!d.qr || !Number.isInteger(d.qr.size) || typeof d.qr.data!=="string")return null;
    const n=d.qr.size;if(n<21||n>177)return null;
    try{
      const bits=atob(d.qr.data);if(bits.length<Math.ceil(n*n/8))return null;
      const side=n+8;
      const scale=Math.max(2,Math.ceil((Number(this.config.qrSize)||160)/side));
      const canvas=this.make("canvas","fd-qr-code");
      canvas.width=canvas.height=side*scale;
      canvas.setAttribute("role","img");canvas.setAttribute("aria-label","QR code for "+d.destination+" on Google Flights");
      const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#000";
      for(let i=0;i<n*n;i++)if(bits.charCodeAt(i>>3)&(1<<(7-(i&7))))ctx.fillRect((i%n+4)*scale,(Math.floor(i/n)+4)*scale,scale,scale);
      return canvas;
    }catch{return null;}
  },
  searchSummary(c,s){
    const summary=this.make("div","fd-summary");
    const summaryRow=(left,right)=>{
      const row=this.make("div","fd-summary-row");
      if(left)row.appendChild(this.make("span","fd-summary-left",left));
      if(right)row.appendChild(this.make("span","fd-summary-right",right));
      if(left||right)summary.appendChild(row);
    };
    const airports=Array.isArray(c.departureAirports)?c.departureAirports.join(" · "):"";
    const flightType=(c.tripType==="return"?"Return":"One-way")+(c.directFlightsOnly?" · Nonstop":"");
    summaryRow(airports,flightType);
    const specific=Array.isArray(c.specificDates)&&c.specificDates.length>0;
    const length=c.tripType==="return"&&!specific?`${c.minTripDays===c.maxTripDays?c.minTripDays:c.minTripDays+"–"+c.maxTripDays} ${c.minTripDays===1&&c.maxTripDays===1?"night":"nights"}`:"";
    const budget="Max "+this.money(c.maxPrice)+(c.adults===1?" pp":" quote · "+c.adults+" adults");
    let period="";
    if(s.window){
      const a=s.window.from,b=s.window.to;
      const showBothYears=a.slice(0,4)!==b.slice(0,4);
      if(a===b)period=this.date(a,{day:"numeric",month:"short",year:"numeric"});
      else if(a.slice(0,7)===b.slice(0,7))period=this.date(a,{day:"numeric"})+"–"+this.date(b,{day:"numeric",month:"short",year:"numeric"});
      else period=this.date(a,{day:"numeric",month:"short",...(showBothYears?{year:"numeric"}:{})})+" – "+this.date(b,{day:"numeric",month:"short",year:"numeric"});
    }
    summaryRow(period,[length,budget].filter(Boolean).join(" · "));
    if(s.window){
      const details=[];
      if(["specific","weekdays","exact"].includes(s.window.mode)){
        if(s.window.mode==="weekdays"){
          const short=days=>Array.isArray(days)?days.map(day=>day[0].toUpperCase()+day.slice(1,3).toLowerCase()).join("/"):"";
          const dep=short(c.departureWeekdays),ret=c.tripType==="return"?short(c.returnWeekdays):"";
          if(dep&&ret)details.push(dep+" → "+ret);
          else if(dep)details.push("Depart "+dep);
          else if(ret)details.push("Return "+ret);
        }
        const count=s.window.queryCount;
        details.push(`${count} exact ${c.tripType==="return"?"date pair":"date"}${count===1?"":"s"}`);
      }
      if(s.window.returnBy)details.push("Return by "+this.date(s.window.returnBy,{day:"numeric",month:"short",year:"numeric"}));
      if(details.length)summary.appendChild(this.make("div","fd-summary-detail",details.join(" · ")));
    }
    return summary;
  },
  getDom() {
    const c=this.config,s=this.state;
    const box=this.make("div","fd-wrap");
    box.style.width=typeof c.width==="number"?c.width+"px":c.width;
    const head=this.make("div","fd-header");
    const headerTitle=(this.data&&typeof this.data.header==="string"&&this.data.header.trim())||c.header||"Flight Deals";
    head.appendChild(this.make("span","fd-header-title",headerTitle+(c.showUpdateTime&&s.updated?" ("+this.clock(s.updated)+")":"")));
    if(c.showSlideCounter&&this.pageCount()>1)head.appendChild(this.make("span","fd-counter",`${this.page+1}/${this.pageCount()}`));
    box.appendChild(head);
    if(c.showSearchSummary)box.appendChild(this.searchSummary(c,s));
    if(s.demo)box.appendChild(this.make("div","fd-warning","DEMO — example fares only"));
    const deals=this.visibleDeals();
    if(deals.length){
      const table=this.make("table","fd-table");
      const thead=this.make("thead"), hr=this.make("tr");
      if(c.showDepartureAirport)hr.appendChild(this.make("th","fd-origin","From"));
      hr.appendChild(this.make("th","fd-destination","Destination"));
      hr.appendChild(this.make("th","fd-dates","Travel dates"));
      hr.appendChild(this.make("th","fd-price-col",c.tripType==="return"?"Return":"Fare"));
      thead.appendChild(hr);table.appendChild(thead);
      const tbody=this.make("tbody");
      deals.forEach((d,i)=>{
        const row=this.make("tr",c.showQrCode&&i===this.qrIndex?"fd-selected":"");
        if(c.showDepartureAirport)row.appendChild(this.make("td","fd-origin",d.origin));
        const cell=this.make("td","fd-destination");
        const name=this.make("div","fd-name");
        if(c.showCountryFlags&&d.countryCode){const flag=this.flag(d.countryCode,d.country);if(flag)name.appendChild(flag);}
        name.appendChild(this.make("span","",d.destination));
        if(c.showAirline&&d.airline&&d.airline.trim())name.appendChild(this.make("span","fd-airline"," ("+d.airline.trim()+")"));
        if(c.showNewDeals&&d.isNew)name.appendChild(this.make("span","fd-new","new"));
        cell.appendChild(name);
        const info=[c.showArrivalAirport?d.arrival:"",c.showCountry?d.country:""].filter(Boolean).join(" · ");
        if(info)cell.appendChild(this.make("div","fd-secondary",info));
        row.appendChild(cell);
        const dates=this.make("td","fd-dates",this.dates(d));
        if(c.showFlightDuration&&Number.isFinite(d.duration))dates.appendChild(this.make("div","fd-secondary",this.duration(d.duration)+(d.stops===0?" · Nonstop":d.stops?" · "+d.stops+" stop"+(d.stops===1?"":"s"):"")));
        row.appendChild(dates);
        const price=this.make("td","fd-price-col");
        price.appendChild(this.make("div","fd-fare "+this.priceClass(d.price),this.money(d.price)));
        if(c.showPriceChanges&&d.priceChange) price.appendChild(this.make("div","fd-secondary "+(c.useColour?(d.priceChange<0?"fd-low":"fd-high"):""),(d.priceChange<0?"↓ ":"↑ ")+this.money(Math.abs(d.priceChange))));
        if(c.showDiscount&&d.discount!==null)price.appendChild(this.make("div","fd-secondary",d.discount+"% below avg"));
        row.appendChild(price);tbody.appendChild(row);
      });
      table.appendChild(tbody);box.appendChild(table);
      if(c.showQrCode){
        const d=deals[Math.min(this.qrIndex,deals.length-1)];
        const panel=this.make("div","fd-qr-panel");
        const canvas=this.qrCanvas(d);
        if(canvas)panel.appendChild(canvas);
        const detail=this.make("div","fd-qr-detail");
        detail.appendChild(this.make("div","fd-qr-heading",s.demo?"Example QR":"Scan to check flights"));
        detail.appendChild(this.make("div","fd-qr-city",d.destination+" · "+this.money(d.price)));
        detail.appendChild(this.make("div","fd-secondary",d.origin+(c.tripType==="return"?" ↔ ":" → ")+d.arrival+" · "+this.dates(d)));
        if(d.airline)detail.appendChild(this.make("div","fd-secondary",d.airline));
        detail.appendChild(this.make("div","fd-secondary",canvas?(s.demo?"Opens Google Flights (demo)":"Google Flights · "+(this.qrIndex+1)+"/"+deals.length):"No direct booking link — search these dates manually"));
        panel.appendChild(detail);box.appendChild(panel);
      }
    } else {
      let message=s.message || (s.status==="ok"?"No deals matching your filters.":s.status==="demo"?"No example fares match your filters.":"Searching for flight deals…");
      box.appendChild(this.make("div","fd-empty",message));
    }
    if(deals.length&&["error","quota","refreshing"].includes(s.status))box.appendChild(this.make("div","fd-warning",s.status==="refreshing"?"Updating… showing previous fares":s.message+" · Showing cached fares"));
    if(c.showFooter){
      const footer=this.make("div","fd-footer");
      const count=s.updated?`${s.total||0} ${s.total===1?"deal":"deals"}${s.total>s.deals.length?" ("+s.deals.length+" shown)":""}`:"";
      const status=[count,this.countdown(s.nextSearch),c.showApiUsage&&s.usage?`API ${s.usage.used}/${s.usage.limit}`:""].filter(Boolean).join(" · ");
      if(status)footer.appendChild(this.make("div","fd-status",status));
      if(c.showDisclaimer)footer.appendChild(this.make("div","fd-disclaimer",s.demo?"Sample figures, not bookable fares":"Indicative fares · Confirm prices, baggage & airports"));
      if(footer.children.length)box.appendChild(footer);
    }
    return box;
  }
});
