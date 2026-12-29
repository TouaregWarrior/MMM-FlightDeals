"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { DAY, configFrom,dateWindow,buildQueries,requestUrl,normalize,mergeDeals,compareDeals,displayDeals,searchId,hash } = require("./search");
const { demoDeals } = require("./demo");
const { qrImage } = require("./qr");
const LIMIT_PERIOD=31*DAY;
class SearchService {
  constructor({stateFile,fetcher=globalThis.fetch,now=Date.now,env=process.env}){
    this.stateFile=stateFile;this.fetcher=fetcher;this.now=now;this.env=env;this.inflight=new Map();this.state=null;this.storageError=false;
  }
  read(){
    if(this.state)return this.state;
    try{
      const data=JSON.parse(fs.readFileSync(this.stateFile,"utf8"));
      if(data.version!==1 || !data.usage || typeof data.usage!=="object" || !data.searches || typeof data.searches!=="object") throw new Error("Invalid cache");
      for(const v of Object.values(data.usage)) if(!Array.isArray(v)||v.some(x=>typeof x!=="number"||!Number.isFinite(x)))throw new Error("Invalid usage history");
      this.state=data;
    }catch(e){
      if(e.code==="ENOENT") this.state={version:1,usage:{},searches:{}};
      else throw new Error("Local cache or API counter is unreadable; search paused. Check the cache file.", { cause: e });
    }
    return this.state;
  }
  write(){
    const dir=path.dirname(this.stateFile);
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    const tmp=this.stateFile+".tmp";
    fs.writeFileSync(tmp,JSON.stringify(this.state), {mode:0o600});
    fs.renameSync(tmp,this.stateFile);
  }
  attempts(apiHash,now) {
    const used=(this.state.usage[apiHash]||[]).filter(t=>t>now-LIMIT_PERIOD);
    this.state.usage[apiHash]=used;
    return used;
  }
  usage(apiHash,c,now) {
    return {used:this.attempts(apiHash,now).length, limit:c.monthlyApiLimit};
  }
  packet(c,window,entry,usage,status,message,nextSearch,now){
    const updated=entry?.updated || null;
    const tooOld=updated && (now-updated>c.cacheMaxAge);
    const active=entry && updated && !tooOld;
    const source=c.airportSearchMode==="rotating" && entry?.airportBatches ? Object.values(entry.airportBatches).filter(b=>now-b.updated<=c.cacheMaxAge).flatMap(b=>b.deals):entry?.deals||[];
    const result=active?displayDeals(source,c,window):{deals:[],total:0};
    if(c.showQrCode) result.deals=result.deals.map(d=>({...d,qr:qrImage(d.link)}));
    // No raw vendor response, search links to SerpApi, secret API key or raw errors leave the helper.
    return {...result,updated:active?updated:null,status,message:tooOld&&status!=="ok"?message+" · Cached fares expired":message,
      nextSearch,usage,window:{from:window.from,to:window.to,mode:window.mode,queryCount:window.pairs?.length||1,returnBy:window.returnBy||null},demo:c.demoMode};
  }
  blank(status,message,extra={}) {return {deals:[],total:0,updated:null,status,message,nextSearch:null,usage:null,demo:false,...extra};}
  async get(input,onUpdate=()=>{}){
    let c,window;
    const now=this.now();
    try { c=configFrom(input); window=dateWindow(c,now); }
    catch(e){return this.blank("config",e.message);}
    if(!window)return this.blank("config","The selected departure window has ended.");
    if(c.demoMode){
      return this.packet(c,window,{updated:Math.floor(now/c.updateInterval)*c.updateInterval,deals:demoDeals(c,window)},null,"demo","DEMO — example fares only",null,now);
    }
    const apiKey=(typeof c.apiKey==="string"&&c.apiKey.trim())||this.env.SERPAPI_API_KEY?.trim()||"";
    if(!apiKey||apiKey==="YOUR_API_KEY")return this.blank("config","Add a SerpApi API key (or enable demoMode).");
    try {this.read();} catch(e){return this.blank("error",e.message);}
    const apiHash=hash(apiKey), id=searchId(c,apiKey);
    if(this.storageError)return this.blank("error","API counter cannot be saved; paid requests paused.");
    let entry=this.state.searches[id] || (this.state.searches[id]={lastAttempt:0,updated:0,deals:[],status:"loading",message:""});
    if (!Array.isArray(entry.deals))return this.blank("error","Invalid local search cache; search paused.");
    if(this.inflight.has(id)){
      onUpdate(this.packet(c,window,entry,this.usage(apiHash,c,now),"refreshing","Searching for flight deals…",null,now));
      await this.inflight.get(id);
      return this.finalPacket(c,window,id,apiHash,this.now());
    }
    if(entry.lastAttempt && now < entry.lastAttempt+c.updateInterval && entry.status!=="quota"){
      return this.finalPacket(c,window,id,apiHash,now);
    }
    const queries=buildQueries(c,window,entry.cursor||0);
    const attempts=this.attempts(apiHash,now);
    if(attempts.length+queries.length>c.monthlyApiLimit){
      const needed=attempts.length+queries.length-c.monthlyApiLimit;
      const next=needed<=attempts.length ? attempts.slice().sort((a,b)=>a-b)[needed-1]+LIMIT_PERIOD+1000 : null;
      entry.status="quota";entry.message="Local 31-day API limit reached";entry.nextAllowed=next;
      return this.packet(c,window,entry,this.usage(apiHash,c,now),"quota",entry.message,next,now);
    }
    // Reserve every intended request before network access. Failed/aborted calls are
    // counted conservatively, even if SerpApi does not ultimately charge for them.
    this.state.usage[apiHash].push(...queries.map(()=>now));
    entry.lastAttempt=now;entry.status="refreshing";entry.message="Searching for flight deals…";entry.nextAllowed=null;
    try{this.prune(now,id);this.write();}
    catch{this.storageError=true;return this.blank("error","Cannot save API counter; search paused.");}
    onUpdate(this.packet(c,window,entry,this.usage(apiHash,c,now),"refreshing",entry.message,null,now));
    const work=this.fetchAll(queries,apiKey,c,window,entry).finally(()=>this.inflight.delete(id));
    this.inflight.set(id,work);
    await work;
    return this.finalPacket(c,window,id,apiHash,this.now());
  }
  prune(now,current) {
    for(const [id,e] of Object.entries(this.state.searches)) if(id!==current && !this.inflight.has(id) && now-(e.lastAttempt||0)>31*DAY)delete this.state.searches[id];
    for(const [id,list] of Object.entries(this.state.usage)) {
      this.state.usage[id]=list.filter(t=>t>now-LIMIT_PERIOD);
      if(!this.state.usage[id].length)delete this.state.usage[id];
    }
  }
  finalPacket(c,window,id,apiHash,now){
    const entry=this.state.searches[id], status=entry.status==="refreshing"?"error":entry.status;
    // If a previous process died mid-request, wait for the regular refresh interval.
    const message=status==="error"&&entry.status==="refreshing"?"Previous search interrupted":entry.message;
    const next=status==="quota"?entry.nextAllowed:entry.lastAttempt+c.updateInterval;
    return this.packet(c,window,entry,this.usage(apiHash,c,now),status,message,next,now);
  }
  async fetchAll(queries,apiKey,c,window,entry){
    try {
      const all=[];
      for(const q of queries) {
        let response;
        try{response=await this.fetcher(requestUrl(q,apiKey),{signal:AbortSignal.timeout(c.requestTimeout),redirect:"error",headers:{accept:"application/json"}});}
        catch{throw new Error("Unable to contact SerpApi (network or timeout).");}
        if(response.status===401||response.status===403) throw new Error("SerpApi rejected the API key or access.");
        if(response.status===429)throw new Error("SerpApi rate limit or account allowance reached.");
        if(!response.ok)throw new Error(`SerpApi returned HTTP ${response.status}.`);
        let raw;
        try{raw=await response.json();}catch{throw new Error("SerpApi returned invalid JSON.");}
        if(raw?.error){
          if(/no (flight )?(deals|results) (were )?found/i.test(String(raw.error))) {continue;}
          throw new Error("SerpApi returned an error. Check your account and search settings.");
        }
        if(raw?.search_metadata?.status && raw.search_metadata.status!=="Success") throw new Error("SerpApi search did not complete successfully.");
        // Exact queries must match the specific pair sent, not just any pair
        // in the overall batch. Reject unrelated suggestions from the provider.
        const queryWindow=window.pairs?{...window,pairs:[{departureDate:q.outbound_date,returnDate:q.return_date||""}]}:window;
        all.push(...normalize(raw,{...c,departureAirports:q.departure_id.split(",")},queryWindow));
      }
      let complete=mergeDeals(all);
      if(c.airportSearchMode==="rotating") {
        const origin=queries[0].departure_id;
        entry.airportBatches ||= {};
        for(const [airport,batch] of Object.entries(entry.airportBatches)) if(this.now()-batch.updated>c.cacheMaxAge) delete entry.airportBatches[airport];
        entry.airportBatches[origin]={updated:this.now(),deals:compareDeals(complete,entry.updated?entry.deals:null)};
        complete=mergeDeals(Object.values(entry.airportBatches).flatMap(b=>b.deals));
        entry.cursor=((entry.cursor||0)+1)%c.departureAirports.length;
        entry.deals=complete;
      } else entry.deals=compareDeals(complete,entry.updated?entry.deals:null);
      entry.updated=this.now();entry.status="ok";entry.message="";
    }catch(e){
      entry.status="error";entry.message=e.message;
      if(c.debug) console.warn("[MMM-FlightDeals] "+entry.message);
    }
    try{this.write();}
    catch{this.storageError=true;entry.status="error";entry.message="Cannot save local cache; further searches paused.";}
  }
}
module.exports={SearchService,LIMIT_PERIOD};
