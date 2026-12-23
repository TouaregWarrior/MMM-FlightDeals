"use strict";
const QRCode = require("../vendor/QRCode");
const levels = require("../vendor/QRCode/QRErrorCorrectLevel");
const { safeFlightLink } = require("./search");
const memory = new Map();
function qrImage(link) {
  const valid = safeFlightLink(link);
  if (!valid) return "";
  if (memory.has(valid)) return memory.get(valid);
  try {
    const qr = new QRCode(-1, levels.M);
    qr.addData(valid); qr.make();
    const n=qr.getModuleCount();
    const bits=Buffer.alloc(Math.ceil(n*n/8));
    for(let y=0;y<n;y++) for(let x=0;x<n;x++) if(qr.isDark(y,x)) { const i=y*n+x; bits[i>>3]|=1<<(7-(i&7)); }
    const result={size:n,data:bits.toString("base64")};
    if(memory.size>=100) memory.delete(memory.keys().next().value);
    memory.set(valid,result);
    return result;
  } catch {return "";}
}
module.exports={qrImage};
