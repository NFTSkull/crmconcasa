import assert from "node:assert/strict";
import {test} from "node:test";
import {SSV_DOCUMENTS,REQUIRED_DOCS,DEMO_CASE,docProgress,missingData,canSend,type SsvCase} from "./ssv-ui";
test("nine documents, eight mandatory; account access is optional",()=>{
 assert.equal(SSV_DOCUMENTS.length,9); assert.equal(REQUIRED_DOCS.length,8);
 assert.equal(SSV_DOCUMENTS.find(d=>d.id==="infonavit")?.required,false);
 assert.equal(SSV_DOCUMENTS.filter(d=>d.format==="image").length,1);
 assert.equal(SSV_DOCUMENTS.find(d=>d.format==="image")?.id,"evidencia");
});
test("demo submission requires documents, valid fields and consent",()=>{
 const docs=Object.fromEntries(REQUIRED_DOCS.map(d=>[d.id,{state:"cargado"}])) as SsvCase["docs"];
 const c={...DEMO_CASE,docs,consent:true};
 assert.equal(missingData(c.form).length,0);
 assert.equal(docProgress(docs),8);
 assert.equal(canSend(c),true);
 assert.equal(canSend({...c,consent:false}),false);
 assert.equal(canSend({...c,docs:{...docs,ine:{state:"correccion"}}}),false);
 assert.equal(canSend({...c,form:{...c.form,nss:"123"}}),false);
 assert.equal(canSend({...c,status:"integrado"}),false);
 assert.equal(canSend({...c,form:{...c.form,comision:"101"}}),false);
 assert.equal(canSend({...c,form:{...c.form,cuenta:"si",tipo:"Otra",otra:""}}),false);
});
test("salient financial values are optional, and a declared balance needs a date",()=>{
 assert.equal(missingData({...DEMO_CASE.form,saldo:"",fechaSaldo:""}).length,0);
 assert.ok(missingData({...DEMO_CASE.form,saldo:"200000",fechaSaldo:""}).length>0);
});
