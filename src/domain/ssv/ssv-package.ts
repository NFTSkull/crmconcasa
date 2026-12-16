import {REQUIRED_DOCS} from "./ssv-ui";
export type PackageDoc={id:string;tipo:string;storage_path:string;mime_type:string;created_at:string;expediente_id:string};
const names:Record<string,string>={checklist:"01_Checklist",privacidad:"02_Aviso_Privacidad_Firmado",carta:"03_Carta_Compromiso_Firmada",ine:"04_INE",afore:"05_Afore",domicilio:"06_Comprobante_Domicilio",validacion_ine:"07_Validacion_INE",evidencia:"08_Evidencia",infonavit:"09_Informacion_Infonavit"};
export function packageDocuments<T extends PackageDoc>(docs:readonly T[],caseId:string,includeOptional=false){
 const types=["checklist",...REQUIRED_DOCS.map(d=>d.id),...(includeOptional?["infonavit"]:[])];
 return types.flatMap(tipo=>{
  const doc=docs.filter(d=>d.expediente_id===caseId&&d.tipo===tipo).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id))[0];
  if(!doc){if(tipo==="infonavit")return [];throw Error("Falta el archivo "+names[tipo]+".");}
  const ext=doc.mime_type==="application/pdf"?"pdf":tipo==="evidencia"&&doc.mime_type==="image/jpeg"?"jpg":tipo==="evidencia"&&doc.mime_type==="image/png"?"png":null;
  if(!ext)throw Error("Formato no válido: "+names[tipo]);
  return [{doc,name:names[tipo]+"."+ext}];
 });
}
const table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?(0xedb88320^(n>>>1)):(n>>>1);return n>>>0;});
function crc32(bytes:Uint8Array){let crc=0xffffffff;for(const b of bytes)crc=table[(crc^b)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
export function buildSsvZip(entries:readonly {name:string;bytes:Uint8Array}[]):Blob{
 if(!entries.length||entries.length>10)throw Error("Paquete vacío o no válido.");
 const parts:ArrayBuffer[]=[],central:ArrayBuffer[]=[];
 let offset=0,centralSize=0;
 for(const entry of entries){
  if(!/^[A-Za-z0-9_.-]+$/.test(entry.name)||entry.bytes.length>10485760)throw Error("Archivo no válido.");
  const name=new TextEncoder().encode(entry.name),size=entry.bytes.length,crc=crc32(entry.bytes);
  const local=new ArrayBuffer(30+name.length),l=new DataView(local);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,size,true);l.setUint32(22,size,true);l.setUint16(26,name.length,true);new Uint8Array(local).set(name,30);
  const copy=new Uint8Array(size);copy.set(entry.bytes);
  parts.push(local,copy.buffer);
  const header=new ArrayBuffer(46+name.length),c=new DataView(header);
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(14,33,true);c.setUint32(16,crc,true);c.setUint32(20,size,true);c.setUint32(24,size,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);new Uint8Array(header).set(name,46);
  central.push(header);centralSize+=header.byteLength;offset+=local.byteLength+size;
 }
 const end=new ArrayBuffer(22),e=new DataView(end);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...parts,...central,end],{type:"application/zip"});
}
