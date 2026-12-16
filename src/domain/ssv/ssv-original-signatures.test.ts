import assert from "node:assert/strict";
import {test} from "node:test";
import {createHash} from "node:crypto";
import {PDFDocument} from "pdf-lib";
import {LETTER_PDF,PRIVACY_PDF} from "./ssv-signature-templates";
import {generateOriginalSignaturePdf,signatureFields} from "./ssv-original-signatures";
import {EMPTY_SSV} from "./ssv-ui";
const form={...EMPTY_SSV,nombre:"Cliente ficticio de prueba",asesor:"Consultor de prueba",comision:"20",fecha:"2026-12-16"};
test("embedded templates are identical to the original Word exports",async()=>{
 for(const [encoded,hash] of [[LETTER_PDF,"98b8eaf00e355f034217fa67f1651cd077513849bb7a7cce29b68a3f87503ccd"],[PRIVACY_PDF,"43de1ba832db6d963fde5830236d8e900b3c7c70d8b4465cbe4bcf56c51ad490"]]){
  assert.equal(createHash("sha256").update(Buffer.from(encoded,"base64")).digest("hex"),hash);
  const pdf=await PDFDocument.load(encoded);assert.equal(pdf.getPageCount(),2);assert.ok(pdf.getPages().every(p=>p.getWidth()===612&&p.getHeight()===792));
 }
});
test("prefill only the existing blank date, commission and name fields, without signatures",async()=>{
 assert.deepEqual(signatureFields("privacidad",form).map(f=>f.text),[form.nombre,"16/12/2026"]);
 assert.deepEqual(signatureFields("carta",form,"Consultor completo").map(f=>f.text),["16","diciembre","6","20",form.nombre,"Consultor completo"]);
 for(const kind of ["privacidad","carta"] as const){
  const bytes=await generateOriginalSignaturePdf(kind,form);
  const pdf=await PDFDocument.load(bytes);assert.equal(pdf.getPageCount(),2);
  assert.ok(pdf.getPages().every(p=>p.getWidth()===612&&p.getHeight()===792));
 }
 assert.deepEqual(signatureFields("privacidad",EMPTY_SSV).map(f=>f.text),["",""]);
});
