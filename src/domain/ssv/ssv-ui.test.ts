import assert from "node:assert/strict";
import {test} from "node:test";
import {SSV_DOCUMENTS,SSV_UPLOAD_DOCUMENTS,REQUIRED_DOCS,EMPTY_SSV,docProgress,missingData,canSend,type SsvCase} from "./ssv-ui";
const DEMO_CASE:SsvCase = {id:"SSV-DEMO-001",status:"borrador",note:"",consent:false,form:{...EMPTY_SSV,fecha:"2026-12-15",broker:"Gerencia de demostración",asesor:"Asesor demo",nombre:"Cliente ficticio A",nss:"00000000000",celular:"0000000000",direccion:"Domicilio ficticio, Nuevo León",ocupacion:"Empleado",laboral:"activo",referencia1:"Referencia ficticia 1",tel1:"0000000000",referencia2:"Referencia ficticia 2",tel2:"0000000000",cuenta:"no",adeudo:"no",tarjeta:"no",comision:"20",saldo:"250000",fechaSaldo:"2026-12-15"},docs:{}};

test("seven required uploads; checklist is digital and account information optional",()=>{
 assert.equal(SSV_DOCUMENTS.length,9); assert.equal(SSV_UPLOAD_DOCUMENTS.length,8); assert.equal(REQUIRED_DOCS.length,7); assert.ok(!SSV_UPLOAD_DOCUMENTS.some(d=>String(d.id)==="checklist"));
 assert.equal(SSV_DOCUMENTS.find(d=>d.id==="infonavit")?.required,false);
 assert.equal(SSV_DOCUMENTS.filter(d=>d.format==="image").length,1);
 assert.equal(SSV_DOCUMENTS.find(d=>d.format==="image")?.id,"evidencia");
});
test("submission requires documents, valid fields and consent",()=>{
 const docs=Object.fromEntries(REQUIRED_DOCS.map(d=>[d.id,{state:"cargado"}])) as SsvCase["docs"];
 const c={...DEMO_CASE,docs,consent:true};
 assert.equal(missingData(c.form).length,0);
 assert.equal(docProgress(docs),7);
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
