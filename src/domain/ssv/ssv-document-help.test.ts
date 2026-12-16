import assert from "node:assert/strict";
import {test} from "node:test";
import {PDFDocument} from "pdf-lib";
import {SSV_DOCUMENT_HELP} from "./ssv-document-help";
import {SSV_DOCUMENTS,EMPTY_SSV} from "./ssv-ui";
import {generateSsvDraftPdf,ssvFormatSections} from "./ssv-format-pdf";
test("every document has guidance; external links target official portals only",()=>{
 assert.equal(Object.keys(SSV_DOCUMENT_HELP).length,SSV_DOCUMENTS.length);
 const hosts=new Set(["listanominal.ine.mx","micuenta.infonavit.org.mx"]);
 for(const d of SSV_DOCUMENTS){assert.ok(SSV_DOCUMENT_HELP[d.id].instruction);for(const l of SSV_DOCUMENT_HELP[d.id].links??[]){const u=new URL(l.url);assert.equal(u.protocol,"https:");assert.ok(hosts.has(u.hostname));assert.equal(u.search.includes("nss"),false);}}
});
test("privacy draft prefill changes only name/date and never signs or substitutes legal details",async()=>{
 const f={...EMPTY_SSV,nombre:"Cliente de prueba"};
 const sections=ssvFormatSections("privacidad",{form:f,privacyDate:"2026-12-15"});
 const blank=ssvFormatSections("privacidad");
 assert.deepEqual(sections.slice(0,-1),blank.slice(0,-1));
 assert.match(sections.at(-1)![1],/Cliente de prueba/);
 assert.match(sections.at(-1)![1],/Fecha: 2026-12-15/);
 assert.match(sections.at(-1)![1],/Firma del cliente: _+/);
 const pdf=await PDFDocument.load(await generateSsvDraftPdf("privacidad",{form:f,privacyDate:"2026-12-15"}));
 assert.match(pdf.getTitle()??"",/borrador/);
});
test("checklist draft uses existing data and keeps document checks manual",async()=>{
 const form={...EMPTY_SSV,nombre:"Persona de prueba",broker:"Equipo A",nss:"00000000000",comision:"20",comentarios:"Nota de prueba"};
 const sections=ssvFormatSections("checklist",{form});
 const all=JSON.stringify(sections);
 for(const v of [form.nombre,form.broker,form.nss,form.comentarios])assert.ok(all.includes(v));
 assert.match(all,/\[ \] INE a color/);
 assert.doesNotMatch(all,/Contraseña portal Infonavit:/i);
 const pdf=await PDFDocument.load(await generateSsvDraftPdf("checklist",{form}));assert.ok(pdf.getPageCount()>0);
});

test("Afore guidance has no external links",()=>{assert.equal(SSV_DOCUMENT_HELP.afore.links,undefined);assert.match(SSV_DOCUMENT_HELP.afore.instruction,/último trimestre/);});
