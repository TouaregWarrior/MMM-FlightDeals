"use strict";
// ISO 3166-1 codes. English country names are resolved using the runtime's ICU data.
const regions = {
  europe: "AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM TR UA VA XK",
  asia: "AE AF AM AZ BD BH BN BT CN CY GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE",
  africa: "AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW",
  "north america": "AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV SX TC TT US VC VG VI",
  "south america": "AR BO BR CL CO EC FK GF GY PE PY SR UY VE",
  oceania: "AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV VU WF WS",
  antarctica: "AQ BV GS HM TF"
};
const codes = new Set(Object.values(regions).flatMap(x => x.split(" ")));
const names = new Map();
const display = new Intl.DisplayNames(["en"], { type: "region" });
const canonical = s => String(s ?? "").normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
for (const c of codes) { names.set(canonical(c), c); names.set(canonical(display.of(c)), c); }
for (const [name, code] of Object.entries({
  UK: "GB", "United Kingdom": "GB", USA: "US", "United States of America": "US", "Czech Republic": "CZ",
  "Republic of Ireland": "IE", "Turkey": "TR", "Türkiye": "TR", "Viet Nam": "VN", "South Korea": "KR",
  "North Korea": "KP", "Cape Verde": "CV", "Ivory Coast": "CI", "Côte d'Ivoire": "CI",
  "Bosnia and Herzegovina": "BA", "Bosnia & Herzegovina": "BA", "North Macedonia": "MK", "Kosovo": "XK",
  "Russian Federation": "RU", "United Republic of Tanzania": "TZ", "DR Congo": "CD", "Democratic Republic of the Congo": "CD"
})) names.set(canonical(name), code);
function countryCode(name) { return names.get(canonical(name)) || ""; }
function countryMatch(name, list) {
  const code = countryCode(name);
  return list.some(entry => canonical(entry) === canonical(name) || (code && countryCode(entry) === code));
}
function inRegion(name, region) {
  return region === "anywhere" || (regions[region] || "").split(" ").includes(countryCode(name));
}
// Conservative airport fallback for common European destinations when the provider omits country.
const airportCountries = Object.fromEntries(Object.entries({
  PL: "GDN WAW WMI KRK KTW WRO POZ RZE LUZ SZZ BZG LCJ", GB: "MAN EMA LBA BHX LPL LHR LGW STN LTN DSA EDI GLA BFS BHD BRS SOU LDY NCL", IE: "DUB ORK SNN NOC KIR", FR: "LIG CDG ORY BVA NCE MRS LYS BOD TLS NTE", DE: "CGN BER FRA HHN MUC DUS NRN HAM STR", ES: "ALC AGP MAD BCN GRO PMI IBZ VLC SVQ TFS TFN LPA ACE FUE", PT: "OPO LIS FAO FNC", IT: "BGY MXP LIN FCO CIA NAP VCE TSF PSA BLQ BRI", HU: "BUD DEB", CZ: "PRG BRQ", NL: "AMS EIN RTM", BE: "BRU CRL", DK: "CPH BLL", NO: "OSL TRF BGO", SE: "ARN GOT", FI: "HEL", EE: "TLL", LV: "RIX", LT: "VNO KUN", RO: "OTP CLJ IAS", BG: "SOF PDV VAR BOJ", GR: "ATH SKG HER RHO CFU", MA: "AGA RBA RAK FEZ CMN TNG", HR: "ZAG SPU DBV ZAD", AL: "TIA", BA: "SJJ", RS: "BEG", SK: "BTS KSC", AT: "VIE SZG", CH: "ZRH GVA", MT: "MLA", CY: "LCA PFO", TR: "IST SAW AYT DLM"
}).flatMap(([country, airports]) => airports.split(" ").map(airport => [airport, country])));
function resolveCountry(deal) {
  const code = countryCode(deal.country) || countryCode(deal.countryCode) || airportCountries[String(deal.arrival || "").toUpperCase()] || "";
  return {...deal, countryCode:code, country:countryCode(deal.country) ? deal.country : code ? display.of(code) : deal.country};
}
module.exports = { resolveCountry, countryCode, countryMatch, inRegion, canonical, regions };
