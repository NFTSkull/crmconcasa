import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
const source=readFileSync("src/components/ssv/SsvWorkspace.tsx","utf8");
test("new SSV intake displays the complete form without a checkbox or wizard",()=>{
 assert.doesNotMatch(source,/type="checkbox"|creating&&!consent|step===|setStep\(/);
 for(const panel of ["Control del trámite","Datos generales del derechohabiente","Referencias personales","Información de cuenta HSBC","Documentos del expediente"])assert.ok(source.includes('title="'+panel+'"'),panel);
 assert.match(source,/SSV_UPLOAD_DOCUMENTS\.map\(d=>/);
 assert.match(source,/!detailOpen&&<>/);
});
test("first save explicitly confirms authorization; selected files remain local until save",()=>{
 assert.match(source,/Confirmar autorización y guardar/);
 assert.match(source,/aviso de privacidad vigente firmado y autorización del titular/);
 assert.match(source,/consentimiento:true/);
 assert.match(source,/queueFile\(d\.id,f\)/);
 const queue=source.slice(source.indexOf(" function queueFile("),source.indexOf(" async function save("));
 assert.doesNotMatch(queue,/\.upload\(|\.insert\(/);
 const save=source.slice(source.indexOf(" async function save("),source.indexOf(" async function download("));
 assert.ok(save.indexOf("verifyFile(")<save.indexOf('.from("ssv_expedientes").insert('));
 assert.ok(save.indexOf('.from("ssv_expedientes").insert(')<save.indexOf('.from("ssv-documentos").upload('));
 assert.ok(save.indexOf('.from("ssv-documentos").upload(')<save.indexOf('.from("ssv_documentos").insert('));
 assert.ok(save.indexOf('.from("ssv_documentos").insert(')<save.indexOf("delete next[entry.tipo]"));
 assert.match(save,/REQUIRED_DOCS\.some/);
 assert.ok(save.indexOf('.from("ssv_documentos").insert(')<save.indexOf('.update({estado:"en_revision"})'));
 assert.match(source,/beforeunload/);
});
