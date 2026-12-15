import assert from "node:assert/strict";
import {test} from "node:test";
import {PDFDocument} from "pdf-lib";
import {SSV_FORMATS} from "./ssv-formats";
import {generateSsvDraftPdf} from "./ssv-format-pdf";
test("three distinct downloadable blank draft PDFs",async()=>{
 assert.equal(SSV_FORMATS.length,3);
 assert.equal(new Set(SSV_FORMATS.map(f=>f.filename)).size,3);
 for(const format of SSV_FORMATS){
  assert.match(format.filename,/BORRADOR\.pdf$/);
  const bytes=await generateSsvDraftPdf(format.id);
  const parsed=await PDFDocument.load(bytes);
  assert.ok(parsed.getPageCount()>=1);
  assert.match(parsed.getTitle()??"",/borrador de revisión interna/);
 }
});
test("privacy retains unresolved placeholders; checklist does not ask for credentials",()=>{
 const privacy=SSV_FORMATS.find(x=>x.id==="privacidad");
 assert.match(JSON.stringify(privacy),/\[indicar correo de contacto\]/);
 assert.match(JSON.stringify(privacy),/\[indicar sitio web\]/);
 const checklist=SSV_FORMATS.find(x=>x.id==="checklist");
 assert.doesNotMatch(JSON.stringify(checklist),/Contraseña portal Infonavit:/i);
});
