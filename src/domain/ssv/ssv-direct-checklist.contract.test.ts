import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
const source=readFileSync("src/components/ssv/SsvWorkspace.tsx","utf8");
test("new SSV intake displays the complete form without a popup or wizard",()=>{
 assert.doesNotMatch(source,/step===|setStep\(/);
 const entry=source.slice(source.indexOf(" function newCase("),source.indexOf(" async function closeDetail("));
 assert.doesNotMatch(entry,/window\.confirm/);
 assert.doesNotMatch(source,/type="checkbox" checked=\{authorized\}/);
 assert.doesNotMatch(source,/Iniciar captura|ssv-authorize-capture/);
 assert.match(source,/id="ssv-first-save"/);
 for(const panel of ["Control del trámite","Datos generales del derechohabiente","Referencias personales","Información de cuenta HSBC","Documentos del expediente"])assert.ok(source.includes('title="'+panel+'"'),panel);
 assert.match(source,/SSV_UPLOAD_DOCUMENTS\.map\(d=>/);
 assert.match(source,/!detailOpen&&<>/);
});
test("first save explicitly confirms authorization; selected files remain local until save",()=>{
 assert.match(source,/const canEdit=editable&&Boolean\(profile\)&&allowed&&!loading&&!failure/);
 assert.match(source,/const canWrite=canEdit&&\(!creating\|\|authorized\)/);
 assert.match(source,/if\(!client\|\|!profile\|\|!canEdit/);
 assert.match(source,/if\(needsAuthorization&&!confirmAuthorization\)/);
 assert.match(source,/if\(!canWrite\|\|!profile\|\|loading/);
 assert.match(source,/aviso de privacidad vigente firmado y autorización del titular/);
 assert.match(source,/consentimiento:consentConfirmed/);
 assert.match(source,/const consentConfirmed=authorized\|\|confirmAuthorization/);
 assert.match(source,/queueFile\(d\.id,f\)/);
 const queue=source.slice(source.indexOf(" async function queueFile("),source.indexOf(" async function save("));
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

test("autosave stays in draft, flushes on navigation, and never writes personal data to browser storage",()=>{
 assert.match(source,/window\.setTimeout\(\(\)=>\{void save\(false\)/);
 assert.match(source,/if\(hasChanges&&decision!=="discard"\)/);
 assert.match(source,/await save\(false,undefined,decision==="save"&&needsAuthorization\)/);
 assert.match(source,/saveLock\.current=true/);
 assert.match(source,/setAutoPaused\(true\)/);
 assert.match(source,/pendingDrafts/);
 assert.doesNotMatch(source,/localStorage|sessionStorage/);
 assert.match(source,/if\(send\)\{/);
});

test("SSV opens directly, validates precalification ownership and resumes existing NSS",()=>{
 assert.match(source,/if\(directEntry&&!detailOpen\)/);
 assert.match(source,/exp\.base\.asesorProfileId!==profile\.id/);
 assert.match(source,/exp\.base\.programa\.trim\(\)\.toLowerCase\(\)!=="subcuenta"/);
 assert.match(source,/matches\.length===1\)\{open\(matches\[0\]\)/);
 assert.match(source,/if\(directEntry\|\|destination==="crm"\)router\.push\(back\)/);
 const inbox=readFileSync("src/components/ssv/SsvInbox.tsx","utf8");
 assert.match(inbox,/\.eq\("asesor_id",auth\.data\.user\.id\)/);
 assert.match(inbox,/\/asesor\/ssv\?expediente=/);
 assert.match(inbox,/REQUIRED_DOCS\.map/);
 const dashboard=readFileSync("src/app/asesor/page.tsx","utf8");
 assert.match(dashboard,/aria-label="Filtrar por programa"/);
 assert.match(dashboard,/<SsvInbox/);
 assert.match(dashboard,/\/asesor\/ssv\?origen=/);
});

test("source NSS validation uses actual digit expressions",()=>{
 assert.ok(source.includes(String.raw`const nss=exp.base.nss.replace(/\D/g,"");`));
 assert.ok(source.includes(String.raw`if(!/^\d{11}$/.test(nss))`));
});

test("UX jumps to canonical field and document IDs and retains saved draft route",()=>{
 assert.match(source,/id=\{"ssv-field-"\+key\}/);
 assert.match(source,/id=\{"ssv-doc-"\+d\.id\}/);
 assert.match(source,/jumpTo\("ssv-field-"\+issue\.key\)/);
 assert.match(source,/current instanceof HTMLDetailsElement\)current\.open=true/);
 assert.match(source,/window\.history\.replaceState\(window\.history\.state,"","\/asesor\/ssv\?expediente="/);
 assert.match(source,/onlyPending/);
 assert.match(source,/<SsvPrivatePreview/);
 const preview=readFileSync("src/components/ssv/SsvPrivatePreview.tsx","utf8");
 assert.match(preview,/storage\.from\("ssv-documentos"\)\.download\(path\)/);
 assert.match(preview,/URL\.revokeObjectURL\(objectUrl\)/);
 assert.doesNotMatch(preview,/getPublicUrl|createSignedUrl/);
});

test("new checklist renders its blank form before profile hydration and avoids inbox queries",()=>{
 assert.match(source,/const freshEntry=initialMode==="asesor"&&directEntry&&!initialCaseId&&!sourceId/);
 assert.match(source,/useState\(freshEntry\)/);
 assert.match(source,/useRef\(freshEntry\)/);
 assert.match(source,/\(creating\|\|c\)&&\(profile\|\|freshEntry\)/);
 assert.match(source,/currentUser===undefined&&!freshEntry/);
 assert.match(source,/const canEdit=editable&&Boolean\(profile\)&&allowed&&!loading&&!failure/);
 assert.match(source,/const canWrite=canEdit&&\(!creating\|\|authorized\)/);
 assert.ok(source.indexOf("if(freshEntry){")<source.indexOf("const allCases:CaseRow[]"));
 const dashboard=readFileSync("src/app/asesor/page.tsx","utf8");
 assert.match(dashboard,/href="\/asesor\/ssv" prefetch=\{true\}/);
});

test("dashboard opens SSV in place without waiting for a route request",()=>{
 const dashboard=readFileSync("src/app/asesor/page.tsx","utf8");
 assert.match(dashboard,/import SsvWorkspace from/);
 assert.match(dashboard,/ssvCaptureMounted&&<div key=\{currentUser.email\} hidden=\{!ssvCaptureOpen\}><SsvWorkspace/);
 assert.match(dashboard,/event\.preventDefault\(\);openSsvCapture\(\);/);
 assert.match(dashboard,/onExit=\{closeSsvCapture\} dashboardSession=\{currentUser\}/);
 assert.match(source,/props\.dashboardSession\?<SsvWorkspaceContent/);
 assert.match(source,/client\.auth\.getUser\(\)/);
 assert.match(source,/if\(onExit\)onExit\(\);else if\(directEntry\|\|destination==="crm"\)router\.push\(back\)/);
 assert.match(source,/if\(directEntry&&!admin&&!onExit\)/);
});


test("all fields and file selection are available before the first explicit save",()=>{
 assert.match(source,/const disabled=!canEdit\|\|!!busy\|\|Boolean\(opt.readOnly\)/);
 assert.match(source,/if\(!canEdit\|\|busy\|\|saveLock.current\|\|tipo==="checklist"\)/);
 assert.match(source,/disabled=\{!canEdit\|\|!!busy\}/);
 assert.match(source,/<SsvOriginalSignature/);
 assert.match(source,/if\(needsAuthorization&&!confirmAuthorization\)/);
 assert.match(source,/onClick=\{\(\)=>\{setAuthorized\(true\);setAutoPaused\(false\);\}\}/);
 assert.match(source,/if\(!canWrite\|\|!profile\|\|loading/);
 assert.doesNotMatch(source,/Iniciar captura|Confirmar y adjuntar|authorizeCapture/);
 const editor=readFileSync("src/components/ssv/SsvInlineEditor.tsx","utf8");
 assert.match(editor,/stagedOnly\?"Preparar PDF"/);
 assert.doesNotMatch(editor,/activationRequired|Confirmar y preparar/);
});

test("send snapshots persisted checklist fields before transitioning to review",()=>{
 const save=source.slice(source.indexOf(" async function save("),source.indexOf(" async function download("));
 assert.match(save,/savedForm=\{\.\.\.EMPTY_SSV,\.\.\.r\.data\.datos,asesor:r\.data\.asesor_nombre\}/);
 assert.match(save,/if\(send\)\{\s+const \{generateCompletedChecklistPdf\}/);
 assert.match(save,/generateCompletedChecklistPdf\(savedForm\)/);
 assert.match(save,/files\.push\(\{tipo:"checklist",file,\.\.\.await verifyFile/);
 assert.ok(save.indexOf("generateCompletedChecklistPdf(savedForm)")<save.indexOf('.from("ssv-documentos").upload('));
 assert.ok(save.indexOf('.from("ssv_documentos").insert(')<save.indexOf('.update({estado:"en_revision"})'));
 assert.match(source,/<SsvChecklistPreview form=\{form\}/);
 assert.match(source,/<SsvPrivatePreview path=\{checklistSnapshot.storage_path\}/);
 assert.match(source,/queueFile\(tipo:DocId,file:File\)[\s\S]*?tipo==="checklist"/);
});

test("both signed forms use originals and require physical signatures",()=>{const original=readFileSync("src/components/ssv/SsvOriginalSignature.tsx","utf8");assert.match(original,/Firma presencial obligatoria/);assert.match(original,/Aviso_Privacidad_Original_REFERENCIA.pdf/);assert.match(original,/Carta_Compromiso_Original.pdf/);assert.match(original,/No firmar hasta su aprobación/);assert.match(source,/Subir PDF firmado/);assert.match(source,/Mesa de Control recibe el checklist original lleno/);assert.doesNotMatch(source,/<SsvInlineEditor/);});

test("complete first send avoids a separate save and admin package is restricted",()=>{
 assert.match(source,/onClick=\{\(\)=>void save\(true,undefined,true\)\}/);
 assert.match(source,/ssv-send-consent/);
 assert.match(source,/if\(!client\|\|!admin\|\|!allowed\|\|!profile\|\|!c\|\|c\.estado!=="integrado"/);
 assert.match(source,/selectSsvPackage\(list\.data\)/);
 assert.match(source,/storage\.from\("ssv-documentos"\)\.download\(item\.doc\.storage_path\)/);
 assert.match(source,/Descargar expediente completo \(ZIP\)/);
});

test("both return actions share the same guarded exit; no forced consent or silent discard",()=>{
 assert.match(source,/void closeDetail\("crm"\)/);
 assert.match(source,/onClick=\{\(\)=>void closeDetail\(\)\}>\{admin\?"Volver a la bandeja":"Mis expedientes"\}/);
 assert.match(source,/if\(needsAuthorization&&decision==="ask"\)\{offerExit\(destination\);return false;\}/);
 assert.match(source,/await save\(false,undefined,decision==="save"&&needsAuthorization\)/);
 assert.match(source,/closeDetail\(exitIntent,"discard"\)/);
 assert.match(source,/closeDetail\(exitIntent,"save"\)/);
 assert.match(source,/onClick=\{\(\)=>setExitIntent\(null\)\}/);
 assert.match(source,/autoPaused\|\|!hasChanges\|\|exitIntent/);
 assert.match(source,/if\(onExit\)onExit\(\);else if\(directEntry\|\|destination==="crm"\)router\.push\(back\)/);
});

test("SSV resumes the latest saved draft and queries its files only",()=>{
 assert.match(source,/\.eq\("asesor_id",p\.data\.id\)\.in\("estado",\["borrador","correccion"\]\)\.order\("updated_at",\{ascending:false\}\)/);
 assert.match(source,/const row=rows\[0\]/);
 assert.match(source,/await readCaseDocs\(row\.id\);setDocs\(files\);hydrateRow\(row\)/);
 assert.match(source,/\.eq\("expediente_id",id\)/);
 assert.match(source,/Mis borradores/);
 assert.match(source,/Crear expediente nuevo/);
 assert.match(source,/setSessionDrafts\(prev=>/);
 assert.match(source,/activeLocalKey\.current=draft\.key/);
 assert.match(source,/if\(onExit&&decision==="ask"\)/);
 assert.match(source,/if\(hasChanges&&!needsAuthorization\)await save\(\)/);
 assert.match(source,/if\(sessionDrafts\.length&&decision!=="discard"\)/);
 assert.match(source,/if\(!hasChanges&&!busy&&!sessionDrafts\.length\)return/);
 assert.match(source,/if\(tipo==="privacidad"&&needsAuthorization\)setAuthorized\(true\)/);
 assert.match(source,/Al adjuntar el aviso vigente firmado, confirmas/);
 assert.doesNotMatch(source,/Confirmar y guardar borrador/);
 const dashboard=readFileSync("src/app/asesor/page.tsx","utf8");
 const inbox=readFileSync("src/components/ssv/SsvInbox.tsx","utf8");
 assert.match(dashboard,/draftRequest=\{ssvDraftRequest\}/);
 assert.match(dashboard,/onNew=\{newSsvCapture\} onOpen=\{openSsvDraft\}/);
 assert.match(inbox,/event\.preventDefault\(\);onOpen\(r\.id\)/);
});


test("SSV destination is a shared Mesa inbox, not super admin",()=>{
 const mesa=readFileSync("src/app/mesa-control/page.tsx","utf8");
 const page=readFileSync("src/app/mesa-control/ssv/page.tsx","utf8");
 const old=readFileSync("src/app/admin/ssv/page.tsx","utf8");
 const adminTabs=readFileSync("src/components/admin/AdminTabs.tsx","utf8");
 assert.match(mesa,/href="\/mesa-control\/ssv"/);
 assert.match(mesa,/Subcuenta de vivienda/);
 assert.match(page,/initialMode="mesa"/);
 assert.match(old,/redirect\("\/admin"\)/);
 assert.doesNotMatch(adminTabs,/\/admin\/ssv/);
 assert.match(source,/currentUser\?\.role==="mesa_control"/);
 assert.match(source,/\["mesa_admin","mesa_interno","mesa_externo"\]/);
 assert.doesNotMatch(source,/super_admin/);
 assert.match(source,/Ver checklist PDF/);
 assert.match(source,/Enviar expediente a Mesa de Control/);
 assert.match(source,/status!=="borrador"/);
 assert.match(source,/\.eq\("updated_at",c.updated_at\)/);
});
