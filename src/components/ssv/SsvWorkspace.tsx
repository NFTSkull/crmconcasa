"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useCallback,useEffect,useRef,useState,type ReactNode} from "react";
import {useSessionRepo,type UserSession} from "@/domain/session";
import {useExpedientesRepo} from "@/domain/expedientes";
import {supabaseBrowser,isSupabaseAuthEnabled} from "@/lib/supabaseBrowser";
import {SSV_DOCUMENTS,SSV_UPLOAD_DOCUMENTS,REQUIRED_DOCS,SSV_STATUS,EMPTY_SSV,missingData,missingFields,groupMissing,type SsvFieldGroup,type SsvForm,type DocId,type CaseStatus} from "@/domain/ssv/ssv-ui";
import {SsvFormatLibrary} from "./SsvFormatLibrary";
import {SsvDocumentHelp} from "./SsvDocumentHelp";
import {SsvOriginalSignature} from "./SsvOriginalSignature";
import {SsvPrivatePreview} from "./SsvPrivatePreview";
import {SsvChecklistPreview} from "./SsvChecklistPreview";
import {PREPARED_DOCS,preparedType,partialPreparedFilename,type StoredDocId,type EditableFormat,type FormatDraft} from "@/domain/ssv/ssv-prepared";

type Profile={id:string;organization_id:string;full_name:string|null;email:string;app_role:string;active:boolean};
type CaseRow={id:string;asesor_nombre:string;datos:Partial<SsvForm>;estado:CaseStatus;observaciones_admin:string;created_at:string;updated_at:string;consentimiento:boolean};
type Doc={id:string;expediente_id:string;tipo:StoredDocId;storage_path:string;nombre_original:string;mime_type:string;size_bytes:number;created_at:string};
const input="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-teal-700 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50";
const primary="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-40";
const secondary="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40";
const REQUIRED_COUNT=REQUIRED_DOCS.length;
const labels:Record<CaseStatus,string>={borrador:"bg-slate-100 text-slate-700",en_revision:"bg-blue-50 text-blue-800",correccion:"bg-amber-50 text-amber-900",integrado:"bg-teal-50 text-teal-800"};
function Status({state}:{state:CaseStatus}){return <span className={"inline-flex rounded-full px-2.5 py-1 text-xs font-semibold "+labels[state]}>{SSV_STATUS[state]}</span>}
function Panel({title,children,description,sectionId,summary,startOpen=false}:{title:string;children:ReactNode;description?:string;sectionId?:string;summary?:string;startOpen?:boolean}){
 if(sectionId)return <details id={sectionId} open={startOpen} className="group scroll-mt-24 rounded-xl border border-slate-200 bg-white"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 focus-visible:outline-teal-700 [&::-webkit-details-marker]:hidden"><span className="min-w-0 text-sm font-semibold text-slate-950 sm:text-base">{title}</span><span className="flex shrink-0 items-center gap-3">{summary&&<span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">{summary}</span>}<span aria-hidden="true" className="text-slate-500 transition-transform group-open:rotate-180">⌄</span></span></summary><div className="border-t border-slate-100 p-4 sm:p-5">{description&&<p className="mb-3 text-sm text-slate-500">{description}</p>}{children}</div></details>;
 return <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="font-semibold text-slate-950">{title}</h2>{description&&<p className="mt-1 text-sm text-slate-500">{description}</p>}<div className="mt-4">{children}</div></section>
}
function jumpTo(id:string){
 const el=document.getElementById(id);
 if(!el)return;
 let current:HTMLElement|null=el;
 while(current){if(current instanceof HTMLDetailsElement)current.open=true;current=current.parentElement;}
 el.scrollIntoView({block:"start",behavior:"auto"});
 if(el instanceof HTMLInputElement||el instanceof HTMLSelectElement||el instanceof HTMLTextAreaElement){if(!el.disabled)el.focus({preventScroll:true});}
 else if(el instanceof HTMLDetailsElement)el.querySelector("summary")?.focus({preventScroll:true});
 else el.querySelector<HTMLElement>("button:not([disabled]), input:not([disabled])")?.focus({preventScroll:true});
}
function fmtDate(v:string){return new Date(v).toLocaleDateString("es-MX",{day:"2-digit",month:"short",year:"numeric",timeZone:"America/Monterrey"})}
function latest(docs:Doc[],id:string,tipo:StoredDocId){return docs.find(d=>d.expediente_id===id&&d.tipo===tipo)}
function count(docs:Doc[],id:string){return REQUIRED_DOCS.filter(d=>latest(docs,id,d.id)).length}
function normalized(f:SsvForm):SsvForm{return {...f,nss:f.nss.replace(/\D/g,""),celular:f.celular.replace(/\D/g,""),tel1:f.tel1.replace(/\D/g,""),tel2:f.tel2.replace(/\D/g,"")}}
async function verifyFile(file:File,photo:boolean){
 if(file.size===0||file.size>10485760)throw Error("Archivo vacío o superior a 10 MB.");
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const pdf=bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70&&bytes[4]===45;
 const jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 const png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&bytes[4]===13&&bytes[5]===10;
 if(!photo&&pdf)return {ext:"pdf",mime:"application/pdf"};
 if(photo&&jpg)return {ext:"jpg",mime:"image/jpeg"};
 if(photo&&png)return {ext:"png",mime:"image/png"};
 throw Error(photo?"Selecciona una fotografía JPG o PNG válida.":"Selecciona un PDF escaneado válido.");
}
type SessionDraft={key:string;form:SsvForm;queued:Partial<Record<StoredDocId,File>>;pendingDrafts:Partial<Record<EditableFormat,FormatDraft>>;dirty:boolean};
type WorkspaceProps={draftRequest?:{kind:"new";seq:number}|{kind:"saved";id:string;seq:number};visible?:boolean;initialMode:"asesor"|"mesa";initialCaseId?:string;sourceId?:string;directEntry?:boolean;onExit?:()=>void;dashboardSession?:UserSession};
export default function SsvWorkspace(props:WorkspaceProps){
 // The dashboard already resolved the session; the workspace still validates Auth and the active profile before writing.
 return props.dashboardSession?<SsvWorkspaceContent {...props} currentUser={props.dashboardSession}/>:<SsvSessionWorkspace {...props}/>;
}
function SsvSessionWorkspace(props:WorkspaceProps){const {currentUser}=useSessionRepo();return <SsvWorkspaceContent {...props} currentUser={currentUser}/>;}
function SsvWorkspaceContent({initialMode,initialCaseId,sourceId,directEntry=false,onExit,currentUser,draftRequest,visible=true}:WorkspaceProps&{currentUser:UserSession|null|undefined}){
 const router=useRouter();
 const expedientesRepo=useExpedientesRepo();
 const freshEntry=initialMode==="asesor"&&directEntry&&!initialCaseId&&!sourceId;
 const entryStarted=useRef(freshEntry);
 const freshResumed=useRef(false);
 const activeLocalKey=useRef("initial");
 const handledRequest=useRef(0);
 const wasVisible=useRef(visible);
 const [sessionDrafts,setSessionDrafts]=useState<SessionDraft[]>([]);
 const [entryError,setEntryError]=useState("");
 const saveLock=useRef(false);
 const admin=initialMode==="mesa",back=admin?"/mesa-control":"/asesor";
 const [profile,setProfile]=useState<Profile|null>(null);
 const [cases,setCases]=useState<CaseRow[]>([]);
 const [docs,setDocs]=useState<Doc[]>([]);
 const [loading,setLoading]=useState(true);
 const [failure,setFailure]=useState("");
 const [busy,setBusy]=useState("");
 const [notice,setNotice]=useState("");
 const [exitIntent,setExitIntent]=useState<"list"|"crm"|null>(null);
 const [selected,setSelected]=useState<string|null>(null);
 const [creating,setCreating]=useState(freshEntry);
 const [authorized,setAuthorized]=useState(false);
 const [queued,setQueued]=useState<Partial<Record<StoredDocId,File>>>({});
 const [form,setForm]=useState<SsvForm>({...EMPTY_SSV});
 const [dirty,setDirty]=useState(false);
 const [pendingDrafts,setPendingDrafts]=useState<Partial<Record<EditableFormat,FormatDraft>>>({});
 const [autoPaused,setAutoPaused]=useState(false);
 const pendingCount=Object.keys(queued).length;
 const hasChanges=dirty||pendingCount>0||Object.keys(pendingDrafts).length>0;
 const [query,setQuery]=useState("");
 const [filter,setFilter]=useState("todos");
 const visibleStatuses=(Object.keys(SSV_STATUS) as CaseStatus[]).filter(status=>!admin||status!=="borrador");
 const [note,setNote]=useState("");
 const [library,setLibrary]=useState(false);
 const [onlyPending,setOnlyPending]=useState(false);
 const c=cases.find(x=>x.id===selected);
 const editable=!admin&&(creating||Boolean(c&&["borrador","correccion"].includes(c.estado)));
 const allowed=admin?currentUser?.role==="mesa_control":currentUser?.role==="asesor";
 const canEdit=editable&&Boolean(profile)&&allowed&&!loading&&!failure;
 const canWrite=canEdit&&(!creating||authorized);
 const needsAuthorization=creating&&!authorized;
 const firstSaveLabel="Reintentar guardado";
 const firstSaveNote="Confirma únicamente si cuentas con el aviso de privacidad vigente firmado y autorización del titular.";
 const draftRows=cases.filter(row=>row.estado==="borrador"||row.estado==="correccion").sort((a,b)=>b.updated_at.localeCompare(a.updated_at)||b.id.localeCompare(a.id));
 const saveHint=needsAuthorization?"El avance se conserva en esta sesión. Confirma la autorización para guardarlo en el CRM.":"El borrador se guarda automáticamente. Envía a Mesa de Control únicamente cuando esté completo.";
 const client=supabaseBrowser;
 const enabled=process.env.NEXT_PUBLIC_SSV_PREVIEW_ENABLED==="true";
 const load=useCallback(async()=>{
  if(!client||!isSupabaseAuthEnabled()||!allowed||!enabled){setLoading(false);return;}
  setLoading(true);setFailure("");setProfile(null);
  try{
   const auth=await client.auth.getUser();
   if(auth.error||!auth.data.user)throw Error("Sesión no válida. Vuelve a iniciar sesión.");
   const p=await client.from("profiles").select("id,organization_id,full_name,email,app_role,active").eq("id",auth.data.user.id).single();
   if(p.error||!p.data?.active||!(admin?["mesa_admin","mesa_interno","mesa_externo"].includes(p.data.app_role):p.data.app_role==="asesor"))throw Error("No tienes permiso para esta sección.");
   // Only own editable case metadata and the current draft's files.
   if(freshEntry){
    const rows:CaseRow[]=[];
    for(let offset=0;;offset+=500){
     const result=await client.from("ssv_expedientes").select("id,asesor_nombre,datos,estado,observaciones_admin,created_at,updated_at,consentimiento").eq("asesor_id",p.data.id).in("estado",["borrador","correccion"]).order("updated_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+499);
     if(result.error)throw Error("No se pudieron consultar tus borradores.");
     rows.push(...((result.data??[]) as CaseRow[]));if((result.data?.length??0)<500)break;
    }
    if(!freshResumed.current){
     const row=rows[0];
     if(row){const files=await readCaseDocs(row.id);setDocs(files);hydrateRow(row);if(directEntry&&!onExit)replaceDraftRoute(row.id);}
     else setForm(f=>({...f,fecha:f.fecha||new Intl.DateTimeFormat("en-CA",{timeZone:"America/Monterrey",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()),asesor:p.data.full_name||p.data.email||""}));
     freshResumed.current=true;
    }
    setCases(rows);setProfile(p.data as Profile);return;
   }
   const allCases:CaseRow[]=[];const allDocs:Doc[]=[];
   for(let offset=0;;offset+=500){
    const [a,b]=await Promise.all([client.from("ssv_expedientes").select("id,asesor_nombre,datos,estado,observaciones_admin,created_at,updated_at,consentimiento").order("updated_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+499),client.from("ssv_documentos").select("id,expediente_id,tipo,storage_path,nombre_original,mime_type,size_bytes,created_at").order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+499)]);
    if(a.error||b.error)throw Error("No se pudo consultar el almacenamiento de SSV. Intenta actualizar.");
    allCases.push(...((a.data??[]) as CaseRow[]));allDocs.push(...((b.data??[]) as Doc[]));
    if((a.data?.length??0)<500&&(b.data?.length??0)<500)break;
   }
   setProfile(p.data as Profile);setCases(allCases);setDocs(allDocs);
  }catch(e){setProfile(null);setCases([]);setDocs([]);setFailure(e instanceof Error?e.message:"Error al cargar SSV.");}
  finally{setLoading(false);}
 },[client,allowed,admin,enabled,freshEntry]);
 useEffect(()=>{void load()},[load,currentUser?.email]);
 useEffect(()=>{if(!hasChanges&&!busy&&!sessionDrafts.length)return;const guard=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};window.addEventListener("beforeunload",guard);return ()=>window.removeEventListener("beforeunload",guard);},[hasChanges,busy,sessionDrafts.length]);
 function replaceDraftRoute(id?:string){try{window.history.replaceState(window.history.state,"",id?"/asesor/ssv?expediente="+encodeURIComponent(id):"/asesor/ssv");}catch{/* Saved drafts remain in the inbox. */}}
 async function readCaseDocs(id:string){
  if(!client)throw Error("No hay conexión.");
  const files:Doc[]=[];
  for(let offset=0;;offset+=500){
   const result=await client.from("ssv_documentos").select("id,expediente_id,tipo,storage_path,nombre_original,mime_type,size_bytes,created_at").eq("expediente_id",id).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+499);
   if(result.error)throw Error("No se pudieron consultar los documentos del borrador.");
   files.push(...((result.data??[]) as Doc[]));if((result.data?.length??0)<500)break;
  }
  return files;
 }
 function hydrateRow(row:CaseRow){setOnlyPending(false);setSelected(row.id);setCreating(false);setAuthorized(false);setForm({...EMPTY_SSV,...row.datos,asesor:row.asesor_nombre});setQueued({});setPendingDrafts({});setAutoPaused(false);setDirty(false);setNote(row.observaciones_admin);setNotice("");}
 const open=(row:CaseRow)=>{if(hasChanges||saveLock.current)return;hydrateRow(row);};
 function resetNew(prefill?:Partial<SsvForm>){activeLocalKey.current=crypto.randomUUID();setAuthorized(false);setOnlyPending(false);setPendingDrafts({});setAutoPaused(false);setCreating(true);setSelected(null);setQueued({});setForm({...EMPTY_SSV,fecha:new Intl.DateTimeFormat("en-CA",{timeZone:"America/Monterrey",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()),asesor:profile?.full_name||profile?.email||"",...prefill});setDirty(Boolean(prefill));setNotice("");}
 function newCase(prefill?:Partial<SsvForm>){if(hasChanges||saveLock.current)return false;resetNew(prefill);return true;}
 async function switchDraft(target:{kind:"new"}|{kind:"saved";id:string}|{kind:"session";key:string}){
  if(admin||!profile||!allowed||loading||busy||saveLock.current)return;
  if(target.kind==="saved"&&target.id===selected)return;
  const staged=creating&&needsAuthorization&&hasChanges?{key:activeLocalKey.current,form:{...form},queued:{...queued},pendingDrafts:{...pendingDrafts},dirty}:null;
  if(hasChanges&&!staged&&!(await save()))return;
  saveLock.current=true;setBusy("abrir");
  try{
   if(target.kind==="saved"){
    if(!client)throw Error("No hay conexión.");
    const row=await client.from("ssv_expedientes").select("id,asesor_nombre,datos,estado,observaciones_admin,created_at,updated_at,consentimiento").eq("id",target.id).eq("asesor_id",profile.id).single();
    if(row.error||!row.data||!["borrador","correccion"].includes(row.data.estado))throw Error("Este borrador ya no está disponible. Actualiza la bandeja.");
    const files=await readCaseDocs(target.id);
    setCases(prev=>[row.data as CaseRow,...prev.filter(x=>x.id!==target.id)]);
    setDocs(prev=>[...files,...prev.filter(d=>d.expediente_id!==target.id)]);
    hydrateRow(row.data as CaseRow);
    if(directEntry&&!onExit)replaceDraftRoute(target.id);
   }else if(target.kind==="session"){
    const draft=sessionDrafts.find(x=>x.key===target.key);if(!draft)throw Error("Borrador de sesión no disponible.");
    activeLocalKey.current=draft.key;setCreating(true);setSelected(null);setAuthorized(false);setOnlyPending(false);setForm(draft.form);setQueued(draft.queued);setPendingDrafts(draft.pendingDrafts);setDirty(draft.dirty);setAutoPaused(false);setNotice("");
    if(directEntry&&!onExit)replaceDraftRoute();
   }else {resetNew();if(directEntry&&!onExit)replaceDraftRoute();}
   setSessionDrafts(prev=>{const remaining=prev.filter(x=>x.key!==(target.kind==="session"?target.key:undefined)&&x.key!==staged?.key);return staged?[staged,...remaining]:remaining;});
   setExitIntent(null);window.scrollTo({top:0,behavior:"auto"});
  }catch(e){setNotice(e instanceof Error?e.message:"No se pudo abrir el borrador.");}
  finally{saveLock.current=false;setBusy("");}
 }
 useEffect(()=>{
  if(!draftRequest||handledRequest.current===draftRequest.seq||!visible||!profile||loading||busy)return;
  handledRequest.current=draftRequest.seq;void switchDraft(draftRequest);
 });
 useEffect(()=>{
  if(!visible){wasVisible.current=false;return;}
  if(wasVisible.current||!onExit||!profile||loading||busy)return;
  wasVisible.current=true;
  if(draftRequest&&handledRequest.current===draftRequest.seq)return;
  if(c&&!editable){const next=draftRows[0];void switchDraft(next?{kind:"saved",id:next.id}:{kind:"new"});}
 });
 useEffect(()=>{
  if(admin||!directEntry||!profile||loading||entryStarted.current)return;
  if(initialCaseId){entryStarted.current=true;const row=cases.find(x=>x.id===initialCaseId);if(row)open(row);else setEntryError("Expediente no encontrado o sin acceso.");return;}
  if(!sourceId){entryStarted.current=true;if(!newCase())router.replace(back);return;}
  let active=true;
  void(async()=>{try{
    const exp=await expedientesRepo.getById(sourceId);
    if(!active||entryStarted.current)return;
    entryStarted.current=true;
    if(!exp||exp.base.asesorProfileId!==profile.id||exp.base.programa.trim().toLowerCase()!=="subcuenta"||exp.operativo.cicloEstado==="cancelado")throw Error("La precalificación no pertenece a tu cuenta o no es de Subcuenta.");
    const nss=exp.base.nss.replace(/\D/g,"");
    if(!/^\d{11}$/.test(nss))throw Error("La precalificación no contiene un NSS válido.");
    const matches=cases.filter(row=>row.datos.nss?.replace(/\D/g,"")===nss);
    if(matches.length>1)throw Error("Hay varios expedientes SSV con este NSS. Abre el correcto desde Mis expedientes.");
    if(matches.length===1){open(matches[0]);return;}
    if(!newCase({nombre:exp.base.cliente_nombre||"",nss,celular:exp.base.telefono_cliente||"",direccion:exp.base.direccion_opcional||""}))router.replace(back);
   }catch(e){if(active){entryStarted.current=true;setEntryError(e instanceof Error?e.message:"No se pudo cargar la precalificación.");}}})();
  return()=>{active=false;};
 },[admin,directEntry,profile,loading,initialCaseId,sourceId,expedientesRepo,router,back,cases]);
 function offerExit(destination:"list"|"crm"){
  setExitIntent(destination);
  window.scrollTo({top:0,behavior:"auto"});
 }
 async function closeDetail(destination:"list"|"crm"="list",decision:"ask"|"save"|"discard"="ask"){
  if(busy||saveLock.current){setNotice("Hay una operación en curso. Vuelve a intentar cuando termine.");return false;}
  if(onExit&&decision==="ask"){
   // Preserve the mounted workspace while the dashboard is visible.
   if(hasChanges&&!needsAuthorization)await save();
   setExitIntent(null);onExit();return true;
  }
  if(sessionDrafts.length&&decision!=="discard"){offerExit(destination);return false;}
  if(hasChanges&&decision!=="discard"){
   // Leaving is not consent. A new, unconfirmed draft needs an explicit choice.
   if(needsAuthorization&&decision==="ask"){offerExit(destination);return false;}
   if(!(await save(false,undefined,decision==="save"&&needsAuthorization))){
    offerExit(destination);return false;
   }
  }
  setExitIntent(null);setSessionDrafts([]);setSelected(null);setCreating(false);setAuthorized(false);setQueued({});setPendingDrafts({});setAutoPaused(false);setDirty(false);setNotice("");
  if(onExit)onExit();else if(directEntry||destination==="crm")router.push(back);return true;
 }
 async function queueFile(tipo:DocId,file:File){
  if(!canEdit||busy||saveLock.current||tipo==="checklist")return;
  if(file.size===0||file.size>10485760){setNotice("Selecciona un archivo de hasta 10 MB.");return;}
  saveLock.current=true;setBusy("validar");
  try{await verifyFile(file,tipo==="evidencia");setQueued(q=>({...q,[tipo]:file}));if(tipo==="privacidad"&&needsAuthorization)setAuthorized(true);setAutoPaused(false);setNotice("");}
  catch(e){setNotice(e instanceof Error?e.message:"Archivo no válido.");}
  finally{saveLock.current=false;setBusy("");}
 }
 async function save(send=false,extra?:Partial<Record<StoredDocId,File>>,confirmAuthorization=false){
  if(!client||!profile||!canEdit||busy||saveLock.current)return false;
  if(needsAuthorization&&!confirmAuthorization){setNotice("El avance sigue en esta sesión. Confirma la autorización para guardarlo en el CRM.");jumpTo("ssv-first-save");return false;}
  const data=normalized(form);
  const filesToSave={...queued,...extra};
  const draftsToSave={...pendingDrafts};
  if(send&&!data.nombre.trim()){setNotice("Captura el nombre del derechohabiente antes de enviar.");return false;}
  if(send&&(missingData(data).length||REQUIRED_DOCS.some(d=>!queued[d.id]&&(!c||!latest(docs,c.id,d.id))))){setNotice("Completa el checklist digital y selecciona los siete documentos requeridos.");return false;}
  // Only an explicit authorization action or confirmed send enables writes; never autosave unconfirmed data.
  const consentConfirmed=authorized||confirmAuthorization;
  if(creating&&consentConfirmed)setAuthorized(true);
  saveLock.current=true;
  if(extra)setQueued(q=>({...q,...extra}));
  setBusy("guardar");setNotice("");setAutoPaused(false);
  let savedId:string|undefined;
  let savedAt:string|undefined;
  let savedForm:SsvForm=data;
  try{
   // Persist partially completed editor inputs as private, unsigned PDF versions.
   for(const tipo of ["privacidad","carta"] as const){
    const draft=draftsToSave[tipo],key=preparedType(tipo);
    if(!draft||extra?.[key])continue;
    const {generateSsvDraftPdf}=await import("@/domain/ssv/ssv-format-pdf");
    const bytes=await generateSsvDraftPdf(tipo,{form:data,privacyDate:draft.date,letterDate:draft.date,consultantName:draft.consultantName});
    const buffer=new Uint8Array(bytes.length);buffer.set(bytes);
    filesToSave[key]=new File([buffer.buffer],partialPreparedFilename(tipo,draft.date),{type:"application/pdf"});
   }
   // Check file signatures before creating or modifying the case.
   const files=await Promise.all([...SSV_DOCUMENTS,...PREPARED_DOCS].flatMap(d=>{const file=filesToSave[d.id];return file?[verifyFile(file,d.id==="evidencia").then(format=>({tipo:d.id,file,...format})).catch(error=>{throw Error(d.title+": "+(error instanceof Error?error.message:"Archivo no válido."));})]:[]}));
   if(creating){
    // The advisor confirmed authorization using the explicit first-save action.
    const r=await client.from("ssv_expedientes").insert({organization_id:profile.organization_id,asesor_id:profile.id,asesor_nombre:profile.full_name||profile.email,datos:data,consentimiento:consentConfirmed}).select("id,asesor_nombre,datos,estado,observaciones_admin,created_at,updated_at,consentimiento").single();
    if(r.error||!r.data)throw Error("No se pudo crear el expediente.");
    savedId=r.data.id;savedAt=r.data.updated_at;savedForm={...EMPTY_SSV,...r.data.datos,asesor:r.data.asesor_nombre};
    // Preserve the identity of the saved draft across a browser reload, without remounting the form.
    setCases(rows=>[r.data as CaseRow,...rows.filter(x=>x.id!==r.data.id)]);setSelected(savedId!);setCreating(false);
    if(directEntry&&!admin&&!onExit){try{window.history.replaceState(window.history.state,"","/asesor/ssv?expediente="+encodeURIComponent(savedId!));}catch{/* The saved draft is still available in Mis expedientes. */}}
   }else if(c){
    const r=await client.from("ssv_expedientes").update({datos:data}).eq("id",c.id).eq("estado",c.estado).eq("updated_at",c.updated_at).select("id,asesor_nombre,datos,estado,observaciones_admin,created_at,updated_at,consentimiento").single();
    if(r.error||!r.data)throw Error(send?"No se pudo enviar. Revisa requisitos y estado.":"No se guardó; actualiza el estado del expediente.");
    savedId=c.id;savedAt=r.data.updated_at;savedForm={...EMPTY_SSV,...r.data.datos,asesor:r.data.asesor_nombre};setCases(rows=>[r.data as CaseRow,...rows.filter(x=>x.id!==c.id)]);
   }
   if(!savedId)throw Error("No se pudo identificar el expediente.");
   setForm(savedForm);setDirty(false);
   // Generate the official integration sheet from the persisted data, not stale form state.
   // No manual checklist upload; each send/correction generates a new snapshot.
   if(send){
    const {generateCompletedChecklistPdf}=await import("@/domain/ssv/ssv-completed-checklist");
    const bytes=await generateCompletedChecklistPdf(savedForm);
    const buffer=new Uint8Array(bytes.length);buffer.set(bytes);
    const file=new File([buffer.buffer],"ConCasa_Checklist_SSV_Integrado.pdf",{type:"application/pdf"});
    files.push({tipo:"checklist",file,...await verifyFile(file,false)});
   }
   for(const entry of files){
    const path=savedId+"/"+entry.tipo+"/"+crypto.randomUUID()+"."+entry.ext;
    const r=await client.storage.from("ssv-documentos").upload(path,entry.file,{contentType:entry.mime,upsert:false});
    if(r.error)throw Error("No se pudo subir "+entry.file.name+". El archivo queda seleccionado para reintentar.");
    const d=await client.from("ssv_documentos").insert({expediente_id:savedId,tipo:entry.tipo,storage_path:path,nombre_original:entry.file.name.slice(0,255),mime_type:entry.mime,size_bytes:entry.file.size}).select("id,expediente_id,tipo,storage_path,nombre_original,mime_type,size_bytes,created_at").single();
    if(d.error||!d.data)throw Error("No se pudo registrar "+entry.file.name+". No se marcará como cargado.");
    setDocs(rows=>[d.data as Doc,...rows.filter(x=>x.id!==d.data.id)]);
    if(entry.tipo==="privacidad_borrador"||entry.tipo==="carta_borrador"){const tipo=entry.tipo==="privacidad_borrador"?"privacidad":"carta";setPendingDrafts(prev=>{const next={...prev};delete next[tipo];return next;});}
    setQueued(q=>{const next={...q};delete next[entry.tipo];return next;});
   }
   if(send){
    const sent=await client.from("ssv_expedientes").update({estado:"en_revision"}).eq("id",savedId).eq("estado",creating?"borrador":c!.estado).eq("updated_at",savedAt!).select("id,asesor_nombre,datos,estado,observaciones_admin,created_at,updated_at,consentimiento").single();
    if(sent.error||!sent.data)throw Error("No se pudo enviar a revisión. Los datos y archivos registrados se conservan; vuelve a intentar.");
    setCases(rows=>[sent.data as CaseRow,...rows.filter(x=>x.id!==savedId)]);
   }
   setNotice(send?"Checklist PDF completo y documentos enviados a Mesa de Control.":"Borrador guardado automáticamente.");
   return true;
  }catch(e){setAutoPaused(true);setNotice((savedId?"Los datos del expediente se guardaron. ":"")+(e instanceof Error?e.message:"Error al guardar.")+(send?" Corrige o reintenta el envío a Mesa de Control.":" Reintenta con Guardar borrador."));return false;}
  finally{saveLock.current=false;setBusy("");}
 }
 useEffect(()=>{
  if(!canWrite||!profile||loading||busy||autoPaused||!hasChanges||exitIntent)return;
  const timer=window.setTimeout(()=>{void save(false);},1600);
  return ()=>window.clearTimeout(timer);
 });

 async function download(doc:Doc){
  if(!client||busy)return;setBusy(doc.id);setNotice("");
  try{const r=await client.storage.from("ssv-documentos").download(doc.storage_path);if(r.error||!r.data)throw Error("No se pudo descargar el archivo.");const url=URL.createObjectURL(r.data);const a=document.createElement("a");a.href=url;a.download=doc.nombre_original;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  catch(e){setNotice(e instanceof Error?e.message:"Error de descarga.");}finally{setBusy("");}
 }
 async function downloadPackage(){
  if(!client||!admin||!allowed||!profile||!c||c.estado!=="integrado"||busy||saveLock.current)return;
  setBusy("paquete");setNotice("");
  try{
   const {selectSsvPackage,buildSsvZip}=await import("@/domain/ssv/ssv-package");
   // Refresh document metadata under RLS; use the latest submitted documents only.
   const current=await client.from("ssv_expedientes").select("id,estado,updated_at").eq("id",c.id).single();
   if(current.error||current.data?.estado!=="integrado"||current.data.updated_at!==c.updated_at)throw Error("El expediente cambió. Actualiza antes de descargar.");
   const list=await client.from("ssv_documentos").select("id,tipo,storage_path,mime_type,created_at").eq("expediente_id",c.id).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1000);
   if(list.error||!list.data)throw Error("No se pudieron consultar los documentos.");
   const selected=selectSsvPackage(list.data);
   const entries:{name:string;bytes:Uint8Array}[]=[];
   for(const item of selected){
    const result=await client.storage.from("ssv-documentos").download(item.doc.storage_path);
    if(result.error||!result.data)throw Error("No se pudo descargar "+item.name+". No se generó un paquete incompleto.");
    entries.push({name:item.name,bytes:new Uint8Array(await result.data.arrayBuffer())});
   }
   const blob=buildSsvZip(entries),url=URL.createObjectURL(blob);
   const a=document.createElement("a");a.href=url;a.download="ConCasa_SSV_"+c.id+".zip";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   setNotice("Expediente completo descargado. Comparte únicamente con destinatarios autorizados.");
  }catch(e){setNotice(e instanceof Error?e.message:"No se pudo descargar el expediente.");}
  finally{setBusy("");}
 }
 async function review(state:"correccion"|"integrado"){
  if(!client||!admin||!allowed||!profile||!c||c.estado!=="en_revision"||busy)return;
  if(state==="correccion"&&!note.trim()){setNotice("Indica los documentos o datos que deben corregirse.");return;}
  if(state==="integrado"&&count(docs,c.id)!==REQUIRED_COUNT){setNotice("Faltan documentos requeridos.");return;}
  if(!window.confirm(state==="integrado"?"¿Marcar únicamente la documentación como integrada?":"¿Devolver el expediente al asesor?"))return;
  setBusy("revision");
  try{const r=await client.from("ssv_expedientes").update({estado:state,observaciones_admin:note.trim()}).eq("id",c.id).eq("estado","en_revision").eq("updated_at",c.updated_at).select("id").single();if(r.error||!r.data)throw Error("No se pudo actualizar la revisión. Otro integrante de Mesa puede haberla atendido; actualiza la bandeja.");await load();setNotice("Revisión registrada.");}catch(e){setNotice(e instanceof Error?e.message:"Error de revisión.");}finally{setBusy("");}
 }
 function field(key:keyof SsvForm,label:string,opt:{type?:string;options?:[string,string][];wide?:boolean;readOnly?:boolean}={}){
  const disabled=!canEdit||!!busy||Boolean(opt.readOnly);
  return <label key={key} className={"block text-sm font-medium text-slate-700 "+(opt.wide?"sm:col-span-2":"")}>{label}{opt.options?<select id={"ssv-field-"+key} className={input+" scroll-mt-24"} disabled={disabled} value={form[key]} onChange={e=>{setForm(f=>({...f,[key]:e.target.value}));setDirty(true);setAutoPaused(false)}}><option value="">Seleccionar</option>{opt.options.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select>:<input id={"ssv-field-"+key} className={input+" scroll-mt-24"} disabled={disabled} value={form[key]} type={opt.type??"text"} onChange={e=>{setForm(f=>({...f,[key]:e.target.value}));setDirty(true);setAutoPaused(false)}} maxLength={key==="nss"?11:undefined} inputMode={["nss","celular","fijo","tel1","tel2"].includes(key)?"numeric":undefined}/>}</label>
 }
 const yn:[string,string][]=[["si","Sí"],["no","No"]];
 const filtered=cases.filter(x=>(!admin||x.estado!=="borrador")&&(filter==="todos"||x.estado===filter)&&[x.datos.nombre,x.datos.nss,x.asesor_nombre,x.id].join(" ").toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>admin?Number(b.estado==="en_revision")-Number(a.estado==="en_revision")||b.updated_at.localeCompare(a.updated_at):0);
 const n=c?count(docs,c.id):0,issues=missingFields(normalized(form)),missing=issues.map(issue=>issue.label);
 const groupSummary=(group:SsvFieldGroup,optional=false)=>{const remaining=groupMissing(issues,group);return remaining?remaining+" pendiente(s)":optional?"Opcional":"Completo";};
 const missingDocs=REQUIRED_DOCS.filter(d=>!queued[d.id]&&(!c||!latest(docs,c.id,d.id)));
 const checklistSnapshot=c?latest(docs,c.id,"checklist"):undefined;
 const readyFiles=REQUIRED_DOCS.filter(d=>queued[d.id]||(c&&latest(docs,c.id,d.id))).length;
 const detailOpen=creating||selected!==null;
 if(!enabled)return <main className="p-8"><Link href={back}>Volver al panel</Link><p>Recuperación SSV no está habilitada.</p></main>;
 if(currentUser===undefined&&!freshEntry)return <main className="p-8">Verificando sesión…</main>;
 if((currentUser!==undefined&&!allowed)||!client||!isSupabaseAuthEnabled())return <main className="p-8"><Link href={back}>Volver al panel</Link><p>Se requiere una sesión autorizada de ConCasa.</p></main>;
 if(directEntry&&!detailOpen)return <main className="mx-auto max-w-3xl p-6"><Link href={back} className="font-semibold text-teal-800">← Mis expedientes</Link><p className="mt-4 text-sm" role={entryError||failure?"alert":"status"}>{entryError||failure||"Abriendo expediente SSV…"}</p></main>;
 return <main className="min-h-screen bg-slate-50 pb-16 text-slate-900">
 <header className="border-b bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4"><Link href={back} onClick={event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;if(detailOpen||onExit){event.preventDefault();void closeDetail("crm");}}} className="text-sm font-semibold text-teal-800">← Volver al CRM</Link><span className="text-sm font-semibold">ConCasa / {admin?"Mesa de Control":"Asesor"}</span></div></header>
 <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
 <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-teal-800">Gestión de expedientes</p><h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{admin?"Subcuenta de vivienda":"Recuperación de subcuenta de vivienda"}</h1><p className="mt-1 text-sm text-slate-500">{admin?"Bandeja compartida de expedientes enviados por los asesores. Revisa el checklist y sus documentos.":"Integra los datos del checklist y adjunta los documentos del cliente."}</p></div><div className="flex flex-wrap gap-2">{!directEntry&&<button className={secondary} disabled={loading||!!busy} onClick={()=>{if(detailOpen){void closeDetail().then(ok=>{if(ok)void load();});}else void load();}}>Actualizar</button>}{!admin&&!detailOpen&&<button className={primary} disabled={!profile||loading||!!busy} onClick={()=>newCase()}>+ Nuevo expediente</button>}{detailOpen&&<button className={secondary} disabled={!!busy} onClick={()=>void closeDetail()}>{admin?"Volver a la bandeja":"Mis expedientes"}</button>}</div></div>
 {exitIntent&&detailOpen&&<section aria-label="Cambios sin guardar" className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm"><h2 className="text-sm font-semibold text-slate-950">¿Guardar antes de volver?</h2><p className="mt-1 text-sm text-slate-600">Puedes guardar tu avance y retomarlo después, o volver sin guardar los cambios pendientes.</p>{sessionDrafts.length>0&&<p className="mt-2 text-sm text-amber-800">También tienes {sessionDrafts.length} borrador(es) de esta sesión sin autorización. Antes de salir de esta página, retómalos y confirma su autorización, o elige explícitamente volver sin guardarlos.</p>}{needsAuthorization&&<p className="mt-2 text-xs text-slate-600">{firstSaveNote}</p>}<div className="mt-3 flex flex-wrap gap-2"><button type="button" className={primary} disabled={!canEdit||!!busy||sessionDrafts.length>0} onClick={()=>void closeDetail(exitIntent,"save")}>{needsAuthorization?"Confirmar, guardar y volver":"Guardar y volver"}</button><button type="button" className={secondary} disabled={!!busy} onClick={()=>void closeDetail(exitIntent,"discard")}>Volver sin guardar</button><button type="button" className="px-3 py-2 text-sm font-semibold text-slate-600 underline" disabled={!!busy} onClick={()=>setExitIntent(null)}>Continuar editando</button></div></section>}
 {detailOpen&&notice&&<p role="status" className="rounded-lg border border-slate-200 bg-white p-3 text-sm" aria-live="polite">{notice}</p>}
 {failure&&<div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-white p-4 text-sm text-red-800"><p>{failure}</p><button type="button" className={secondary} disabled={loading||!!busy} onClick={()=>void load()}>Reintentar</button></div>}
 {!detailOpen&&<><div className={"grid grid-cols-2 gap-3 "+(admin?"md:grid-cols-3":"md:grid-cols-4")}>{visibleStatuses.map(s=><button key={s} className={"rounded-xl border bg-white p-4 text-left "+(filter===s?"border-teal-700":"border-slate-200")} onClick={()=>setFilter(filter===s?"todos":s)}><p className="text-xs font-medium text-slate-500">{SSV_STATUS[s]}</p><p className="mt-1 text-2xl font-bold">{loading||failure?"—":cases.filter(x=>x.estado===s).length}</p></button>)}</div>
 <Panel title={admin?"Expedientes recibidos":"Mis expedientes SSV"}><div className="mb-4 flex flex-wrap gap-2"><input className={input+" mt-0 max-w-md flex-1"} placeholder="Buscar cliente, NSS, asesor o folio" aria-label="Buscar expedientes" value={query} onChange={e=>setQuery(e.target.value)}/><select className="rounded-lg border border-slate-300 bg-white px-3 text-sm" aria-label="Estado" value={filter} onChange={e=>setFilter(e.target.value)}><option value="todos">Todos los estados</option>{visibleStatuses.map(s=><option key={s} value={s}>{SSV_STATUS[s]}</option>)}</select></div>
 {loading?<p className="py-8 text-center text-sm">Cargando expedientes…</p>:failure?<p className="py-6 text-center text-sm">No se pudo consultar la bandeja.</p>:filtered.length===0?<div className="rounded-xl border border-dashed py-10 text-center"><p className="font-semibold">{cases.length===0?"Aún no hay expedientes":"Sin resultados"}</p><p className="mt-1 text-sm text-slate-500">{admin?"Los expedientes aparecerán aquí cuando un asesor los envíe a Mesa de Control.":"Crea tu primer expediente para comenzar la integración documental."}</p></div>:<div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="border-b text-xs text-slate-500"><tr>{["Derechohabiente","Asesor","Documentos","Estado","Actualización","Acción"].map(x=><th key={x} className="p-2">{x}</th>)}</tr></thead><tbody>{filtered.map(x=><tr key={x.id} className="border-b border-slate-100"><td className="p-2 font-semibold">{x.datos.nombre||"Sin nombre"}<span className="mt-1 block text-xs font-normal text-slate-500">{x.datos.nss?"NSS: "+x.datos.nss:"NSS no registrado"}</span></td><td className="p-2">{x.asesor_nombre}</td><td className="p-2">{count(docs,x.id)}/{REQUIRED_COUNT}<div className="mt-1 h-1.5 w-20 rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-600" style={{width:count(docs,x.id)/REQUIRED_COUNT*100+"%"}}/></div></td><td className="p-2"><Status state={x.estado}/></td><td className="p-2 text-xs">{fmtDate(x.updated_at)}</td><td className="p-2"><button className="font-semibold text-teal-800 underline" disabled={!!busy} onClick={()=>open(x)}>{admin?"Revisar":"Abrir"}</button>{admin&&(()=>{const pdf=latest(docs,x.id,"checklist");return pdf?<div className="mt-1"><SsvPrivatePreview path={pdf.storage_path} name={pdf.nombre_original} mime={pdf.mime_type} label="Ver checklist PDF"/></div>:<span className="mt-1 block text-xs text-amber-700">Sin PDF registrado</span>})()}</td></tr>)}</tbody></table></div>}</Panel></>}
 {(creating||c)&&(profile||freshEntry)&&<section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-bold">{creating?"Nuevo expediente":form.nombre||"Borrador sin nombre"}</h2>{c&&<p className="text-xs text-slate-500">Folio: {c.id}</p>}</div>{c&&<Status state={c.estado}/>}</div>
 {c?.observaciones_admin&&<div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm"><strong>Observaciones de Mesa de Control:</strong> {c.observaciones_admin}</div>}
 {admin&&c&&<section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-white p-4 shadow-sm"><div><h3 className="font-semibold text-teal-950">Checklist de trámite recibido</h3><p className="mt-1 text-xs text-slate-600">{checklistSnapshot?"PDF generado por el CRM al enviar el expediente.":"No hay un PDF registrado en este expediente histórico."}</p></div><div className="flex flex-wrap items-center gap-3">{checklistSnapshot&&<><SsvPrivatePreview path={checklistSnapshot.storage_path} name={checklistSnapshot.nombre_original} mime={checklistSnapshot.mime_type} label="Ver checklist PDF"/><button type="button" className={secondary} disabled={!!busy} onClick={()=>void download(checklistSnapshot)}>Descargar PDF</button></>}<button type="button" className={secondary} onClick={()=>jumpTo("ssv-documentos-panel")}>Ver todos los documentos</button></div></section>}
 <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]"><div className="space-y-4">
 <><section className="rounded-xl border border-teal-200 bg-teal-50 p-4"><h2 className="font-semibold text-teal-950">Checklist digital ConCasa</h2><p className="mt-1 text-sm text-teal-900">{admin?"Estos son los datos registrados por el asesor.":needsAuthorization?"Llena los datos y adjunta los documentos. Confirma la autorización para activar el guardado automático.":"Completa los datos, adjunta los documentos y envía a Mesa de Control. Los avances se guardan automáticamente."}</p><div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-teal-800"><span className="rounded-full bg-white px-3 py-1">{missing.length===0?"Datos completos":missing.length+" datos pendientes"}</span><span className="rounded-full bg-white px-3 py-1">{n}/{REQUIRED_COUNT} documentos guardados</span><button type="button" onClick={()=>jumpTo("ssv-documentos-panel")} className="rounded-full bg-white px-3 py-1 underline">Ir a documentos ↓</button></div></section><Panel title="Datos generales del derechohabiente" sectionId="ssv-cliente-panel" summary={groupSummary("cliente")} startOpen><div className="grid gap-3 sm:grid-cols-2">{field("nombre","Nombre completo",{wide:true})}{field("nss","Número de Seguridad Social")}{field("celular","Número celular")}{field("fijo","Teléfono fijo (opcional)")}{field("ocupacion","Ocupación")}{field("laboral","Situación laboral",{options:[["activo","Activo"],["inactivo","Inactivo"]]})}{field("direccion","Dirección",{wide:true})}</div></Panel><Panel title="Control del trámite" sectionId="ssv-tramite-panel" summary={groupSummary("tramite")} startOpen><div className="grid gap-3 sm:grid-cols-2">{field("fecha","Fecha de entrega",{type:"date"})}<div>{field("broker","Gerencia o responsable comercial")}<p className="mt-1 text-xs leading-5 text-slate-500">Gerencia o responsable que canalizó al cliente.</p></div>{field("asesor","Asesor asignado",{readOnly:true})}{field("comision","Comisión pactada (%)",{type:"number"})}</div></Panel><Panel title="Saldo informado (opcional)" sectionId="ssv-saldo-panel" summary={groupSummary("saldo",true)}><div className="grid gap-3 sm:grid-cols-2">{field("saldo","Saldo informado de SSV",{type:"number"})}{field("fechaSaldo","Fecha de consulta",{type:"date"})}</div></Panel></>
 <><Panel title="Referencias personales" sectionId="ssv-referencias-panel" summary={groupSummary("referencias")} startOpen><div className="grid gap-3 sm:grid-cols-2">{field("referencia1","Referencia 1 · Nombre")}{field("tel1","Teléfono")}{field("referencia2","Referencia 2 · Nombre")}{field("tel2","Teléfono")}</div></Panel><Panel title="Información de cuenta HSBC" sectionId="ssv-banco-panel" summary={groupSummary("banco")} startOpen><div className="grid gap-3 sm:grid-cols-2">{field("cuenta","¿Tuvo o tiene cuenta?",{options:yn})}{field("adeudo","¿Tuvo o tiene adeudo?",{options:yn})}{field("tarjeta","¿Cuenta con tarjeta física?",{options:yn})}{form.cuenta==="si"&&field("tipo","Tipo de cuenta",{options:["Nómina","One","Flexible","Premier","Otra","Digital"].map(x=>[x,x])})}{form.tipo==="Otra"&&form.cuenta==="si"&&field("otra","Especificar otra cuenta")}</div></Panel><Panel title="Comentarios (opcional)" sectionId="ssv-comentarios-panel" summary={groupSummary("comentarios",true)}><textarea className={input} rows={3} disabled={!canEdit||!!busy} value={form.comentarios} aria-label="Comentarios opcionales" onChange={e=>{setForm(f=>({...f,comentarios:e.target.value}));setDirty(true);setAutoPaused(false)}}/></Panel></>
 <Panel title="Documentos del expediente" sectionId="ssv-documentos-panel" startOpen summary={n+"/"+REQUIRED_COUNT+" guardados"} description="Descarga los formatos originales, obtén las firmas y adjunta los archivos. Hasta 10 MB por archivo."><div className="mb-4 rounded-xl border border-teal-200 bg-teal-50/50 p-3 sm:p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-semibold text-slate-950">Checklist de trámite</h3><p className="mt-1 text-xs text-slate-600">{editable?"Se llena con tus datos y se adjunta al enviar. No tienes que subirlo.":checklistSnapshot?"PDF guardado en el expediente.":"Este expediente anterior no tiene un PDF guardado."}</p></div><span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-teal-800">{editable?"Automático":checklistSnapshot?"Guardado":"Histórico"}</span></div>{(editable||!checklistSnapshot)&&<SsvChecklistPreview form={form} historical={!editable}/>}{checklistSnapshot&&<div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-teal-100 pt-3"><div className="min-w-0"><p className="text-xs font-semibold">{editable?"Último PDF guardado":"Checklist PDF"}</p><p className="break-all text-xs text-slate-600">{checklistSnapshot.nombre_original} · {fmtDate(checklistSnapshot.created_at)}</p></div><div className="flex gap-3"><SsvPrivatePreview path={checklistSnapshot.storage_path} name={checklistSnapshot.nombre_original} mime={checklistSnapshot.mime_type}/><button type="button" className="text-xs font-semibold text-teal-800 underline" disabled={!!busy} onClick={()=>void download(checklistSnapshot)}>Descargar PDF</button></div></div>}</div><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-600">{editable?(needsAuthorization?"Puedes seleccionar archivos en cualquier orden.":"Los archivos se guardan automáticamente."):"Consulta los archivos guardados."}</p><button type="button" aria-pressed={onlyPending} onClick={()=>setOnlyPending(v=>!v)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-teal-800">{onlyPending?"Ver todos":"Solo pendientes"}</button></div>{onlyPending&&missingDocs.length===0&&<p className="mb-3 text-sm text-teal-800">No hay documentos obligatorios pendientes de seleccionar.</p>}{SSV_UPLOAD_DOCUMENTS.map(d=>{const versions=docs.filter(x=>x.expediente_id===c?.id&&x.tipo===d.id);const doc=versions[0];const pending=queued[d.id];return <article key={d.id} id={"ssv-doc-"+d.id} className={"mb-2 scroll-mt-24 rounded-xl border border-slate-200 p-3 sm:p-4 "+(onlyPending&&(!d.required||Boolean(doc||pending))?"hidden":"")}><div className="flex flex-wrap justify-between gap-2"><div className="min-w-0 flex-1"><p className="font-semibold">{d.title}</p><p className="mt-1 text-xs leading-5 text-slate-500">{d.hint}</p>{d.id==="privacidad"||d.id==="carta"?(editable?<SsvOriginalSignature key={d.id+":"+String(c?.id??activeLocalKey.current)} kind={d.id} form={form} disabled={!canEdit||!!busy||loading}/>:null):<SsvDocumentHelp key={d.id} tipo={d.id} form={form} disabled={!!busy}/>}</div><span className={"self-start rounded-full px-2 py-1 text-xs font-semibold "+(pending?"bg-blue-50 text-blue-800":doc?"bg-teal-50 text-teal-800":"bg-slate-100 text-slate-600")}>{pending?"Por guardar":doc?"Cargado":d.required?"Pendiente":"Opcional"}</span></div>{(d.id==="privacidad"||d.id==="carta")&&c&&(()=>{const drafts=docs.filter(x=>x.expediente_id===c.id&&x.tipo===preparedType(d.id));return drafts.length>0?<details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer">Borradores históricos (no usar para firmar)</summary>{drafts.map(v=><button key={v.id} type="button" className="mt-2 block underline" disabled={!!busy} onClick={()=>void download(v)}>{fmtDate(v.created_at)} · {v.nombre_original}</button>)}</details>:null;})()}{doc&&<div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3"><span className="min-w-0 break-all text-xs">{doc.nombre_original} · {fmtDate(doc.created_at)}</span><div className="flex flex-wrap items-center gap-3"><SsvPrivatePreview path={doc.storage_path} name={doc.nombre_original} mime={doc.mime_type}/><button className="text-xs font-semibold text-teal-800 underline" disabled={!!busy} onClick={()=>void download(doc)}>Descargar</button></div></div>}{versions.length>1&&<details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer">Versiones anteriores ({versions.length-1})</summary>{versions.slice(1).map(v=><div key={v.id} className="mt-2 flex justify-between gap-2"><span className="break-all">{v.nombre_original} · {fmtDate(v.created_at)}</span><button disabled={!!busy} className="underline" onClick={()=>void download(v)}>Descargar</button></div>)}</details>}{pending&&<div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-blue-50 p-3 text-xs"><span className="break-all">{pending.name} · pendiente de guardar</span><button type="button" className="shrink-0 font-semibold text-blue-800 underline" disabled={!!busy} onClick={()=>{setQueued(q=>{const next={...q};delete next[d.id];return next;});setAutoPaused(false);}}>Quitar</button></div>}{editable&&d.id==="privacidad"&&needsAuthorization&&<p id="ssv-privacy-upload-consent" className="mt-2 text-xs leading-5 text-slate-600">Al adjuntar el aviso vigente firmado, confirmas que cuentas con la autorización del titular y activas el guardado automático.</p>}{editable&&<label onDragOver={e=>{e.preventDefault();}} onDrop={e=>{e.preventDefault();if(!canEdit||busy)return;if(e.dataTransfer.files.length!==1){setNotice("Arrastra un archivo por requisito.");return;}const f=e.dataTransfer.files[0];if(f)void queueFile(d.id,f);}} className={"mt-3 inline-flex cursor-pointer rounded-lg border border-dashed border-teal-300 px-3 py-2 text-sm font-semibold text-teal-800 "+(!canEdit||busy?"pointer-events-none opacity-50":"")}>{pending||doc?"Cambiar archivo":d.id==="privacidad"||d.id==="carta"?"Subir PDF firmado":"Seleccionar o arrastrar "+(d.format==="image"?"foto":"PDF")}<input type="file" className="sr-only" aria-label={"Archivo: "+d.title} aria-describedby={d.id==="privacidad"&&needsAuthorization?"ssv-privacy-upload-consent":undefined} accept={d.format==="image"?"image/jpeg,image/png":"application/pdf,.pdf"} disabled={!canEdit||!!busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)queueFile(d.id,f);}}/></label>}</article>})}{c&&docs.filter(d=>d.expediente_id===c.id&&d.tipo==="checklist").length>1&&<details className="mt-3 text-xs text-slate-500"><summary>Versiones anteriores del checklist</summary>{docs.filter(d=>d.expediente_id===c.id&&d.tipo==="checklist").slice(1).map(d=><button key={d.id} className="mt-2 block underline" disabled={!!busy} onClick={()=>void download(d)}>{d.nombre_original}</button>)}</details>}</Panel>
 <Panel title={admin?"Revisión de Mesa de Control":"Enviar a revisión"} description="Mesa de Control recibe el checklist original lleno y todos los documentos guardados. La integración documental no equivale a aprobación de un retiro."><p className="text-sm font-semibold">{editable?readyFiles:n}/{REQUIRED_COUNT} documentos {editable?"listos para enviar":"guardados"}.</p>{editable&&<p className="mt-1 text-xs text-slate-600">El checklist original se adjunta automáticamente. {missing.length===0&&readyFiles===REQUIRED_COUNT?"Expediente listo para enviar.":"Completa los pendientes antes de enviar."}</p>}{(issues.length>0||missingDocs.length>0)&&<details className="mt-3 rounded-lg bg-slate-50 p-3"><summary className="cursor-pointer text-sm font-semibold">Ver pendientes ({issues.length+missingDocs.length})</summary><div className="mt-2 grid gap-1 sm:grid-cols-2">{issues.map(issue=><button key={issue.key} type="button" onClick={()=>jumpTo("ssv-field-"+issue.key)} className="rounded-md px-2 py-2 text-left text-xs font-medium text-teal-800 hover:bg-teal-50">{issue.label} →</button>)}{missingDocs.map(d=><button key={d.id} type="button" onClick={()=>{setOnlyPending(false);requestAnimationFrame(()=>jumpTo("ssv-doc-"+d.id));}} className="rounded-md px-2 py-2 text-left text-xs font-medium text-teal-800 hover:bg-teal-50">{d.title} →</button>)}</div></details>}{admin&&c&&<><label className="mt-4 block text-sm font-medium">Observaciones para el asesor<textarea className={input} rows={4} disabled={c.estado!=="en_revision"||!!busy} value={note} onChange={e=>setNote(e.target.value)}/></label><div className="mt-3 flex flex-wrap gap-2"><button className={secondary} disabled={c.estado!=="en_revision"||!!busy||!note.trim()} onClick={()=>void review("correccion")}>Solicitar corrección</button><button className={primary} disabled={c.estado!=="en_revision"||!!busy||n!==REQUIRED_COUNT} onClick={()=>void review("integrado")}>Documentación integrada</button></div>{c.estado==="integrado"&&<div className="mt-4 border-t border-slate-200 pt-4"><button type="button" className={primary+" w-full sm:w-auto"} disabled={!!busy||!checklistSnapshot||n!==REQUIRED_COUNT} onClick={()=>void downloadPackage()}>{busy==="paquete"?"Preparando expediente…":"Descargar expediente completo (ZIP)"}</button><p className="mt-2 text-xs text-slate-600">Incluye el checklist y la última versión de cada documento, sin borradores. Uso interno; compartir solo con destinatarios autorizados.</p>{!checklistSnapshot&&<p className="mt-1 text-xs text-amber-800">Este expediente histórico no tiene checklist PDF registrado.</p>}</div>}{notice&&<p role="status" className="mt-2 text-sm text-slate-700">{notice}</p>}</>}{editable&&<><button className={primary+" mt-4"} disabled={!canEdit||!!busy||loading||readyFiles!==REQUIRED_COUNT||missing.length>0} onClick={()=>void save(true,undefined,true)} aria-describedby={needsAuthorization?"ssv-send-consent":undefined}>{busy==="guardar"?"Guardando y enviando…":needsAuthorization?"Confirmar y enviar a Mesa de Control":"Enviar expediente a Mesa de Control"}</button>{needsAuthorization&&<p id="ssv-send-consent" className="mt-2 text-xs text-slate-600">Al enviar confirmas que cuentas con el aviso de privacidad vigente firmado y autorización del titular.</p>}</>}</Panel>
 {editable&&<p className="px-2 text-xs text-slate-500">{saveHint}</p>}
 </div>
 <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">{!admin&&<Panel title="Mis borradores"><button type="button" className={primary+" w-full"} disabled={!profile||loading||!!busy} onClick={()=>void switchDraft({kind:"new"})}>+ Crear expediente nuevo</button><div className="mt-3 max-h-64 space-y-1 overflow-y-auto">{creating&&<div className="rounded-lg bg-teal-50 px-2 py-2 text-xs font-semibold text-teal-900">{form.nombre||"Nuevo expediente"} · Actual</div>}{sessionDrafts.map(d=><button key={d.key} type="button" disabled={!!busy} onClick={()=>void switchDraft({kind:"session",key:d.key})} className="block w-full rounded-lg border border-slate-200 px-2 py-2 text-left text-xs hover:bg-slate-50"><span className="block truncate font-semibold">{d.form.nombre||"Sin nombre"}</span><span className="text-slate-500">Solo en esta sesión</span></button>)}{draftRows.map(row=><button key={row.id} type="button" aria-current={row.id===selected?"true":undefined} disabled={!!busy||row.id===selected} onClick={()=>void switchDraft({kind:"saved",id:row.id})} className={"block w-full rounded-lg px-2 py-2 text-left text-xs "+(row.id===selected?"bg-teal-50 text-teal-900":"border border-slate-200 hover:bg-slate-50")}><span className="block truncate font-semibold">{row.datos.nombre||"Borrador sin nombre"}</span><span className="text-slate-500">{row.id===selected?"Actual · ":""}{SSV_STATUS[row.estado]} · {fmtDate(row.updated_at)}</span></button>)}</div>{loading&&<p className="mt-2 text-xs text-slate-500">Consultando borradores…</p>}</Panel>}<Panel title="Avance del expediente"><p className="text-2xl font-bold">{editable?readyFiles:n}/{REQUIRED_COUNT} <span className="text-xs font-medium text-slate-500">documentos</span></p><div className="mt-3 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-teal-600" style={{width:(editable?readyFiles:n)/REQUIRED_COUNT*100+"%"}}/></div><p className="mt-2 text-xs text-slate-500">{missing.length} datos pendientes · {missingDocs.length} archivos por seleccionar</p>{issues.length>0&&<button type="button" className="mt-3 block text-left text-xs font-semibold text-teal-800 underline" onClick={()=>jumpTo("ssv-field-"+issues[0].key)}>Siguiente dato: {issues[0].label} →</button>}{missingDocs.length>0&&<button type="button" className="mt-2 block text-left text-xs font-semibold text-teal-800 underline" onClick={()=>{setOnlyPending(false);requestAnimationFrame(()=>jumpTo("ssv-doc-"+missingDocs[0].id));}}>Siguiente documento: {missingDocs[0].title} →</button>}{pendingCount>0&&<p className="mt-2 text-xs font-semibold text-blue-800">{pendingCount} archivo(s) por guardar</p>}{editable&&<p role="status" aria-live="polite" className="mt-2 text-xs font-semibold text-slate-600">{!canEdit?(loading?"Verificando acceso…":"No se pudo habilitar la edición"):needsAuthorization?"Avance en esta sesión · falta autorización":busy==="guardar"?"Guardando borrador…":autoPaused?"Guardado pendiente · Reintentar":hasChanges?"Guardado automático pendiente":c?"Borrador guardado":"Guardado automático activo"}</p>}{editable&&<><div id="ssv-first-save" className="mt-3 scroll-mt-24">{needsAuthorization?<><p id="ssv-first-save-note" className="text-xs leading-5 text-slate-600">{firstSaveNote}</p><button type="button" className={secondary+" mt-2 w-full"} disabled={!canEdit||!!busy} aria-describedby="ssv-first-save-note" onClick={()=>{setAuthorized(true);setAutoPaused(false);}}>Confirmar autorización</button><p className="mt-1 text-xs text-slate-500">No necesitas guardar manualmente. Antes de confirmar, el avance solo se conserva al navegar entre el checklist y el dashboard en esta pestaña.</p></>:autoPaused?<button type="button" className={secondary+" w-full"} disabled={!canEdit||!!busy} onClick={()=>void save()}>{firstSaveLabel}</button>:null}</div>{notice&&<p className="mt-3 text-xs text-slate-700">{notice}</p>}</>}</Panel><details className="rounded-xl border border-slate-200 bg-white p-4"><summary className="cursor-pointer text-xs font-semibold text-slate-600">Privacidad y seguridad</summary><p className="mt-2 text-xs leading-5 text-slate-600">Archivos privados, accesibles por el asesor propietario y administración autorizada. No solicitar claves de Infonavit ni bancarias.</p></details></aside></div></section>}
 {admin&&<section className="rounded-xl border border-slate-200 bg-white p-4"><button className="flex w-full justify-between gap-2 text-left text-sm font-semibold" aria-expanded={library} onClick={()=>setLibrary(x=>!x)}>Formatos de referencia para revisión interna <span>{library?"−":"+"}</span></button>{library&&<div className="mt-3"><SsvFormatLibrary/></div>}</section>}
 </div></main>
}

