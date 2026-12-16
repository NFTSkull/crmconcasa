// SSV document catalog and field validation. Never request login credentials.
export const SSV_DOCUMENTS = [
  {id:"checklist",title:"Checklist ConCasa",group:"Formatos firmados",hint:"Checklist completo con fecha, asesor, gerencia y comisión. Sin contraseñas.",format:"pdf",required:true},
  {id:"privacidad",title:"Aviso de privacidad",group:"Formatos firmados",hint:"Documento completo, con nombre, fecha y firma del cliente.",format:"pdf",required:true},
  {id:"carta",title:"Carta compromiso",group:"Formatos firmados",hint:"Comisión pactada, fecha y firmas de cliente y consultor.",format:"pdf",required:true},
  {id:"ine",title:"INE a color",group:"Identidad y soporte",hint:"Vigente, ambos lados, 100% legible. Escaneo PDF.",format:"pdf",required:true},
  {id:"afore",title:"Estado de cuenta Afore",group:"Identidad y soporte",hint:"Actualizado, correspondiente al último trimestre.",format:"pdf",required:true},
  {id:"domicilio",title:"Comprobante de domicilio",group:"Identidad y soporte",hint:"Antigüedad máxima de 3 meses.",format:"pdf",required:true},
  {id:"validacion_ine",title:"Validación de INE",group:"Identidad y soporte",hint:"Constancia de validación, legible.",format:"pdf",required:true},
  {id:"evidencia",title:"Fotografía del cliente",group:"Evidencia fotográfica",hint:"Sosteniendo la carta compromiso firmada y el INE. Porcentaje de comisión manuscrito o a computadora.",format:"image",required:true},
  {id:"infonavit",title:"Información de Mi Cuenta Infonavit",group:"Identidad y soporte",hint:"Captura autorizada de datos pertinentes, sin contraseña, códigos ni credenciales. No bloquea el envío si no se entrega.",format:"pdf",required:false},
] as const;
export type DocId = typeof SSV_DOCUMENTS[number]["id"];
export type DocState = "pendiente" | "cargado" | "validado" | "correccion";
export type CaseStatus = "borrador" | "en_revision" | "correccion" | "integrado";
export const SSV_STATUS: Record<CaseStatus,string> = {borrador:"Borrador",en_revision:"En revisión",correccion:"Requiere corrección",integrado:"Documentación integrada"};
export const SSV_STEPS = ["Control y cliente","Referencias y HSBC","Documentos","Confirmar envío"] as const;
export type SsvForm = {
  fecha:string; broker:string; asesor:string; comision:string; nombre:string; nss:string; celular:string; fijo:string; direccion:string; ocupacion:string; laboral:string;
  referencia1:string; tel1:string; referencia2:string; tel2:string;
  cuenta:string; adeudo:string; tarjeta:string; tipo:string; otra:string;
  saldo:string; fechaSaldo:string; comentarios:string;
};
export const EMPTY_SSV:SsvForm = {fecha:"",broker:"",asesor:"",comision:"",nombre:"",nss:"",celular:"",fijo:"",direccion:"",ocupacion:"",laboral:"",referencia1:"",tel1:"",referencia2:"",tel2:"",cuenta:"",adeudo:"",tarjeta:"",tipo:"",otra:"",saldo:"",fechaSaldo:"",comentarios:""};
export type SsvDoc = {state:DocState;name?:string;note?:string};
export type SsvCase = {id:string;form:SsvForm;status:CaseStatus;docs:Partial<Record<DocId,SsvDoc>>;note:string;consent:boolean};
// Checklist PDF is generated automatically on send; only the other seven documents are manual requirements.
export const SSV_UPLOAD_DOCUMENTS = SSV_DOCUMENTS.filter(x=>x.id!=="checklist");
export const REQUIRED_DOCS = SSV_UPLOAD_DOCUMENTS.filter(x=>x.required);
export function docProgress(docs:SsvCase["docs"]){return REQUIRED_DOCS.filter(d=>["cargado","validado"].includes(docs[d.id]?.state??"")).length;}
export type SsvFieldIssue={key:keyof SsvForm;label:string};
export function missingFields(f:SsvForm){
 const missing:SsvFieldIssue[]=[];
 for(const [key,label] of [["fecha","Fecha de entrega"],["broker","Gerencia o responsable comercial"],["asesor","Asesor"],["nombre","Nombre completo"],["direccion","Dirección"],["ocupacion","Ocupación"],["laboral","Situación laboral"],["referencia1","Referencia 1"],["referencia2","Referencia 2"],["cuenta","Cuenta HSBC"],["adeudo","Adeudo HSBC"],["tarjeta","Tarjeta física"]] as const) if(!f[key].trim())missing.push({key,label});
 if(!/^\d{11}$/.test(f.nss))missing.push({key:"nss",label:"NSS de 11 dígitos"});
 for(const [key,label] of [["celular","Celular"],["tel1","Teléfono referencia 1"],["tel2","Teléfono referencia 2"]] as const) if(!/^\d{10}$/.test(f[key].replace(/\D/g,""))) missing.push({key,label:label+" de 10 dígitos"});
 if(!f.comision.trim()||!Number.isFinite(Number(f.comision))||Number(f.comision)<0||Number(f.comision)>100)missing.push({key:"comision",label:"Comisión entre 0 y 100%"});
 if(f.cuenta==="si"&&!f.tipo)missing.push({key:"tipo",label:"Tipo de cuenta HSBC"});
 if(f.cuenta==="si"&&f.tipo==="Otra"&&!f.otra.trim())missing.push({key:"otra",label:"Especificar otra cuenta"});
 if(f.saldo.trim()&&(!Number.isFinite(Number(f.saldo))||Number(f.saldo)<0||!f.fechaSaldo))missing.push({key:(!Number.isFinite(Number(f.saldo))||Number(f.saldo)<0)?"saldo":"fechaSaldo",label:"Saldo y fecha de consulta válidos"});
 const order=Object.values(SSV_FIELD_GROUPS).flat() as (keyof SsvForm)[];
 return missing.sort((a,b)=>order.indexOf(a.key)-order.indexOf(b.key));
}
export function missingData(f:SsvForm){return missingFields(f).map(issue=>issue.label);}
export function canSend(c:SsvCase){return ["borrador","correccion"].includes(c.status)&&c.consent&&missingData(c.form).length===0&&docProgress(c.docs)===REQUIRED_DOCS.length;}

export const SSV_FIELD_GROUPS={
 cliente:["nombre","nss","celular","fijo","direccion","ocupacion","laboral"],
 tramite:["fecha","broker","asesor","comision"],
 saldo:["saldo","fechaSaldo"],
 referencias:["referencia1","tel1","referencia2","tel2"],
 banco:["cuenta","adeudo","tarjeta","tipo","otra"],
 comentarios:["comentarios"]
} as const satisfies Record<string,readonly (keyof SsvForm)[]>;
export type SsvFieldGroup=keyof typeof SSV_FIELD_GROUPS;
export function groupMissing(issues:readonly SsvFieldIssue[],group:SsvFieldGroup){return issues.filter(issue=>(SSV_FIELD_GROUPS[group] as readonly (keyof SsvForm)[]).includes(issue.key)).length;}
