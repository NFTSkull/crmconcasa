import assert from "node:assert/strict";
import {test} from "node:test";
import {PDFDocument} from "pdf-lib";
import {completedChecklistSections,generateCompletedChecklistPdf} from "./ssv-completed-checklist";
import {EMPTY_SSV,missingData,REQUIRED_DOCS} from "./ssv-ui";
const filled={...EMPTY_SSV,fecha:"2026-12-16",broker:"Gerencia QA",asesor:"Asesor QA",comision:"20",nombre:"María García López",nss:"12345678901",celular:"8112345678",direccion:"Calle de prueba 123",ocupacion:"Comerciante",laboral:"activo",referencia1:"Referencia Alfa",tel1:"8111111111",referencia2:"Referencia Beta",tel2:"8122222222",cuenta:"si",adeudo:"no",tarjeta:"si",tipo:"Otra",otra:"Cuenta QA",saldo:"250000",fechaSaldo:"2026-12-15",comentarios:"Observación QA"};
const values=(f:Partial<typeof filled>)=>completedChecklistSections(f).flatMap(s=>s.rows.flat()).map(c=>c.value);
test("all populated data maps to the supplied checklist, including selected options",async()=>{
 const vals=values({...filled,fijo:"8133333333"});
 for(const key of ["broker","asesor","comision","nombre","nss","celular","direccion","ocupacion","referencia1","tel1","referencia2","tel2","otra","saldo","comentarios"] as const)assert.ok(vals.includes(filled[key]),key);
 assert.ok(vals.includes("16/12/2026"));
 assert.ok(vals.includes("15/12/2026"));
 assert.ok(vals.includes("8133333333"));
 assert.ok(vals.some(v=>v.includes("[X] Activo")&&v.includes("[  ] Inactivo")));
 assert.ok(vals.includes("[  ] No     [X] Sí"));
 assert.ok(vals.includes("[X] No     [  ] Sí"));
 assert.ok(vals.some(v=>v.includes("[X] Otra")&&v.includes("[  ] Digital")));
 assert.doesNotMatch(JSON.stringify(completedChecklistSections(filled)),/contrase|credencial/i);
 const pdf=await PDFDocument.load(await generateCompletedChecklistPdf(filled));
 assert.equal(pdf.getPageCount(),1);
 assert.match(pdf.getTitle()??"",/Checklist de trámite/);
});
test("optional blanks do not prevent sending and no manual checklist is required",async()=>{
 const f={...filled,fijo:"",saldo:"",fechaSaldo:"",comentarios:"",cuenta:"no",tipo:"",otra:""};
 assert.deepEqual(missingData(f),[]);
 assert.equal(REQUIRED_DOCS.length,7);
 assert.equal(REQUIRED_DOCS.some(d=>String(d.id)==="checklist"),false);
 assert.ok(!completedChecklistSections(f).some(s=>s.title.includes("SALDO")));
 assert.equal((await PDFDocument.load(await generateCompletedChecklistPdf(f))).getPageCount(),1);
});
test("long data wraps and paginates without silently clipping or truncating source values",async()=>{
 const comentarios="Texto largo de prueba ".repeat(500);
 const f={...filled,direccion:"A".repeat(250),comentarios};
 assert.equal(values(f).at(-1),comentarios.trim());
 const pdf=await PDFDocument.load(await generateCompletedChecklistPdf(f));
 assert.ok(pdf.getPageCount()>1);
});
