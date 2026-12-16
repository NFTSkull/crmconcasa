import assert from "node:assert/strict";
import {test} from "node:test";
import {createHash} from "node:crypto";
import {PDFDocument} from "pdf-lib";
import {checklistPlacement,generateCompletedChecklistPdf} from "./ssv-completed-checklist";
import {ORIGINAL_CHECKLIST_PDF_BASE64} from "./ssv-original-template";
import {EMPTY_SSV,missingData,REQUIRED_DOCS} from "./ssv-ui";
const filled={...EMPTY_SSV,fecha:"2026-12-16",broker:"Gerencia QA",asesor:"Asesor QA",comision:"20",nombre:"María García López",nss:"12345678901",celular:"8112345678",direccion:"Calle de prueba 123",ocupacion:"Comerciante",laboral:"activo",referencia1:"Referencia Alfa",tel1:"8111111111",referencia2:"Referencia Beta",tel2:"8122222222",cuenta:"si",adeudo:"no",tarjeta:"si",tipo:"Otra",otra:"Cuenta QA",saldo:"250000",fechaSaldo:"2026-12-15",comentarios:"Observación QA"};
test("original Word export is byte-identical to the supplied PDF conversion",async()=>{
 const bytes=Buffer.from(ORIGINAL_CHECKLIST_PDF_BASE64,"base64");
 assert.equal(createHash("sha256").update(bytes).digest("hex"),"a27872f6d9b83a2c65f8334d8eeead9a609c0c37884c27c5eb0c3509bfcf1836");
 const pdf=await PDFDocument.load(bytes);
 assert.equal(pdf.getPageCount(),1);
 assert.deepEqual(pdf.getPage(0).getSize(),{width:612,height:792});
});
test("every field and selection maps to the existing spaces on the original template",async()=>{
 const {boxes,marks}=checklistPlacement({...filled,fijo:"8133333333"});
 const vals=boxes.map(b=>b.value);
 for(const key of ["broker","asesor","comision","nombre","nss","celular","direccion","ocupacion","referencia1","tel1","referencia2","tel2","otra"] as const)assert.ok(vals.includes(filled[key]),key);
 assert.ok(vals.includes("16/12/2026"));
 assert.ok(vals.includes("8133333333"));
 assert.ok(vals.at(-1)?.includes("Observación QA\nSaldo SSV (MXN): 250000 · Consulta: 15/12/2026"));
 assert.deepEqual(marks,[{x:241.5,y:357},{x:312.7,y:495},{x:229.4,y:513.3},{x:312.7,y:531.3},{x:356.5,y:549.3}]);
 assert.doesNotMatch(JSON.stringify(boxes),/contrase|credencial/i);
 assert.equal((await PDFDocument.load(await generateCompletedChecklistPdf(filled))).getPageCount(),1);
});
test("optional blanks and all account types are supported without manual checklist upload",async()=>{
 const f={...filled,fijo:"",saldo:"",fechaSaldo:"",comentarios:"",cuenta:"no",tipo:"",otra:""};
 assert.deepEqual(missingData(f),[]);
 assert.equal(REQUIRED_DOCS.length,7);
 assert.equal(REQUIRED_DOCS.some(d=>String(d.id)==="checklist"),false);
 assert.equal(checklistPlacement(f).boxes.find(b=>b.label==="Teléfono fijo")?.value,"");
 assert.equal((await PDFDocument.load(await generateCompletedChecklistPdf(f))).getPageCount(),1);
 for(const tipo of ["Nómina","One","Flexible","Premier","Otra","Digital"])assert.equal(checklistPlacement({...filled,tipo}).marks.length,5);
});
test("overlong text is rejected explicitly rather than clipped or changing the original page",async()=>{
 await assert.rejects(generateCompletedChecklistPdf({...filled,comentarios:"Texto largo ".repeat(500)}),/Comentarios no cabe/);
});
