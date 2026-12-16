import {SSV_DOCUMENTS,type DocId} from "./ssv-ui";

type PackageDocument={tipo:string;storage_path:string;mime_type:string;created_at:string;id:string};
export function selectSsvPackage<T extends PackageDocument>(docs:readonly T[]){
 const sorted=[...docs].sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));
 return SSV_DOCUMENTS.flatMap((requirement,index)=>{
  const doc=sorted.find(d=>d.tipo===requirement.id);
  if(!doc){if(requirement.required)throw Error("Falta "+requirement.title+".");return [];}
  const ext=requirement.format==="pdf"&&doc.mime_type==="application/pdf"?"pdf":requirement.format==="image"&&doc.mime_type==="image/jpeg"?"jpg":requirement.format==="image"&&doc.mime_type==="image/png"?"png":null;
  if(!ext)throw Error("Formato incorrecto: "+requirement.title+".");
  return [{doc,name:String(index+1).padStart(2,"0")+"_"+(requirement.id as DocId)+"."+ext}];
 });
}
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export function crc32(bytes:Uint8Array){let crc=0xffffffff;for(const byte of bytes)crc=table[(crc^byte)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
// Uncompressed ZIP: preserves original bytes, with no dependency or external service.
export function buildSsvZip(entries:readonly {name:string;bytes:Uint8Array}[]):Blob{
 if(!entries.length||entries.length>9)throw Error("Paquete de documentos inválido.");
 const parts:ArrayBuffer[]=[];const central:ArrayBuffer[]=[];let offset=0,centralSize=0;
 const names=new Set<string>();
 const encode=new TextEncoder();
 const header=(size:number)=>{const buffer=new ArrayBuffer(size);return {buffer,v:new DataView(buffer)};};
 for(const entry of entries){
  if(!/^[a-zA-Z0-9_.-]+$/.test(entry.name)||names.has(entry.name)||entry.bytes.length===0||entry.bytes.length>10485760)throw Error("Archivo de paquete inválido.");
  names.add(entry.name);
  const name=encode.encode(entry.name),crc=crc32(entry.bytes),size=entry.bytes.length;
  const local=header(30+name.length);
  local.v.setUint32(0,0x04034b50,true);local.v.setUint16(4,20,true);local.v.setUint16(12,33,true);local.v.setUint32(14,crc,true);local.v.setUint32(18,size,true);local.v.setUint32(22,size,true);local.v.setUint16(26,name.length,true);new Uint8Array(local.buffer).set(name,30);
  const copy=new Uint8Array(size);copy.set(entry.bytes);parts.push(local.buffer,copy.buffer);
  const c=header(46+name.length);
  c.v.setUint32(0,0x02014b50,true);c.v.setUint16(4,20,true);c.v.setUint16(6,20,true);c.v.setUint16(14,33,true);c.v.setUint32(16,crc,true);c.v.setUint32(20,size,true);c.v.setUint32(24,size,true);c.v.setUint16(28,name.length,true);c.v.setUint32(42,offset,true);new Uint8Array(c.buffer).set(name,46);
  central.push(c.buffer);centralSize+=c.buffer.byteLength;offset+=local.buffer.byteLength+size;
 }
 const end=header(22);end.v.setUint32(0,0x06054b50,true);end.v.setUint16(8,entries.length,true);end.v.setUint16(10,entries.length,true);end.v.setUint32(12,centralSize,true);end.v.setUint32(16,offset,true);
 return new Blob([...parts,...central,end.buffer],{type:"application/zip"});
}
