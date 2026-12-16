import assert from "node:assert/strict";
import {test} from "node:test";
import {SSV_DOCUMENTS} from "./ssv-ui";
import {selectSsvPackage,buildSsvZip,crc32} from "./ssv-package";
const docs=SSV_DOCUMENTS.filter(d=>d.required).map(d=>({tipo:d.id,id:d.id,storage_path:"case/"+d.id,created_at:"2026-12-16T17:00:00Z",mime_type:d.format==="image"?"image/png":"application/pdf"}));
test("package requires generated checklist and seven documents, excludes drafts and old versions",()=>{
 const old={...docs[0],id:"old",created_at:"2026-12-15T00:00:00Z"};
 const draft={...docs[0],tipo:"privacidad_borrador",id:"draft"};
 const selected=selectSsvPackage([old,draft,...docs]);
 assert.equal(selected.length,8);
 assert.equal(selected[0].doc.id,"checklist");
 assert.equal(selected[0].name,"01_checklist.pdf");
 assert.equal(selected[7].name,"08_evidencia.png");
 assert.throws(()=>selectSsvPackage(docs.slice(1)),/Checklist/);
 assert.equal(selectSsvPackage([...docs,{...docs[0],tipo:"infonavit",id:"optional"}]).length,9);
});
test("ZIP contains original bytes, correct CRC and central directory",async()=>{
 const bytes=new TextEncoder().encode("123456789");
 assert.equal(crc32(bytes),0xcbf43926);
 const entries=[{name:"01_checklist.pdf",bytes},{name:"02_privacidad.pdf",bytes:new Uint8Array([1,2,3])}];
 const blob=buildSsvZip(entries);
 assert.equal(blob.type,"application/zip");
 const raw=new Uint8Array(await blob.arrayBuffer()),v=new DataView(raw.buffer);
 let offset=0;
 for(const entry of entries){
  assert.equal(v.getUint32(offset,true),0x04034b50);
  assert.equal(v.getUint32(offset+14,true),crc32(entry.bytes));
  assert.equal(v.getUint32(offset+18,true),entry.bytes.length);
  const nameLength=v.getUint16(offset+26,true);
  assert.equal(new TextDecoder().decode(raw.slice(offset+30,offset+30+nameLength)),entry.name);
  const start=offset+30+nameLength;
  assert.deepEqual(raw.slice(start,start+entry.bytes.length),entry.bytes);
  offset=start+entry.bytes.length;
 }
 assert.equal(v.getUint32(offset,true),0x02014b50);
 assert.equal(v.getUint32(raw.length-22,true),0x06054b50);
 assert.equal(v.getUint16(raw.length-12,true),2);
 assert.equal(v.getUint32(raw.length-6,true),offset);
 assert.throws(()=>buildSsvZip([{name:"../bad.pdf",bytes}]),/inválido/);
});
