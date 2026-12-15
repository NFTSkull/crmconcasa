import assert from "node:assert/strict";
import {test} from "node:test";
import {PDFDocument} from "pdf-lib";
import {ssvFormatSections,generateSsvDraftPdf} from "./ssv-format-pdf";
import {preparedType,preparedFilename,preparedDate,validFormatDate} from "./ssv-prepared";
import {REQUIRED_DOCS,EMPTY_SSV} from "./ssv-ui";
test("prepared format types never satisfy signed document requirements",()=>{
 assert.equal(REQUIRED_DOCS.length,7);
 for(const type of ["privacidad","carta"] as const){assert.ok(!REQUIRED_DOCS.some(d=>String(d.id)===preparedType(type)));assert.equal(preparedDate(preparedFilename(type,"2026-12-15")),"2026-12-15");}
 assert.equal(validFormatDate("2026-02-31"),false);
});
test("letter prefill preserves terms and leaves real signatures blank",async()=>{
 const f={...EMPTY_SSV,nombre:"Cliente QA",asesor:"Consultor QA",comision:"20"};
 const sections=ssvFormatSections("carta",{form:f,letterDate:"2026-12-15"});
 assert.match(sections[0][1],/2026-12-15/);assert.match(sections[1][1],/20%/);
 assert.equal(sections[2][1],ssvFormatSections("carta")[2][1]);
 assert.match(sections.at(-1)![1],/Cliente QA/);assert.match(sections.at(-1)![1],/Consultor QA/);assert.match(sections.at(-1)![1],/firma pendiente/);
 const pdf=await PDFDocument.load(await generateSsvDraftPdf("carta",{form:f,letterDate:"2026-12-15"}));assert.match(pdf.getTitle()??"",/borrador/);
});
