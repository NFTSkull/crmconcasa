import type {SsvForm} from "./ssv-ui";
import type {PDFFont} from "pdf-lib";
import {ORIGINAL_CHECKLIST_PDF_BASE64} from "./ssv-original-template";

// Coordinates measured directly on the original Word-to-PDF export (US Letter).
// All coordinates below are from the top-left of the original sheet in points.
type Box={label:string;value:string;x:number;y:number;w:number;h:number};
type Mark={x:number;y:number};
const value=(v?:string)=>v?.trim()??"";
const date=(v?:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v??"")?v!.split("-").reverse().join("/"):value(v);
export function checklistPlacement(f:Partial<SsvForm>){
 const boxes:Box[]=[];
 const marks:Mark[]=[];
 const add=(label:string,v:string|undefined,x:number,y:number,w:number,h=17)=>boxes.push({label,value:value(v),x,y,w,h});
 add("Fecha de entrega",date(f.fecha),194,84,372);
 add("Gerencia / Broker",f.broker,194,103,372);
 add("Asesor",f.asesor,194,122,372);
 add("Comisión",f.comision,194,141,372);
 add("Nombre completo",f.nombre,194,201,372);
 add("NSS",f.nss,194,220,372);
 // The original password row and note remain intact but no credential is populated.
 add("Número celular",f.celular,194,288,121);
 add("Teléfono fijo",f.fijo,425,288,141);
 add("Dirección",f.direccion,194,307,372,20);
 add("Ocupación",f.ocupacion,194,329,372);
 add("Referencia 1",f.referencia1,137,409,223);
 add("Teléfono referencia 1",f.tel1,425,409,141);
 add("Referencia 2",f.referencia2,137,428,223);
 add("Teléfono referencia 2",f.tel2,425,428,141);
 if(f.laboral==="activo")marks.push({x:241.5,y:357});
 if(f.laboral==="inactivo")marks.push({x:429,y:357});
 for(const [answer,y] of [[f.cuenta,495],[f.adeudo,513.3],[f.tarjeta,531.3]] as const){
  if(answer==="no")marks.push({x:229.4,y});
  if(answer==="si")marks.push({x:312.7,y});
 }
 if(f.cuenta==="si"){
  const types:Record<string,Mark>={"Nómina":{x:356.5,y:513.3},"One":{x:479,y:513.3},"Flexible":{x:356.5,y:531.3},"Premier":{x:479,y:531.3},"Otra":{x:356.5,y:549.3},"Digital":{x:479,y:549.3}};
  if(f.tipo&&types[f.tipo])marks.push(types[f.tipo]);
 }
 add("Especificar otra",f.cuenta==="si"&&f.tipo==="Otra"?f.otra:"",291,560,295);
 // The original has no saldo/date row. Use its existing comments box, never redraw it.
 const balance=[f.saldo?.trim()?"Saldo SSV (MXN): "+f.saldo.trim():"",f.fechaSaldo?.trim()?"Consulta: "+date(f.fechaSaldo):""].filter(Boolean).join(" · ");
 add("Comentarios",[value(f.comentarios),balance].filter(Boolean).join("\n"),45,620,522,28);
 return {boxes,marks};
}
function wrap(text:string,font:PDFFont,size:number,width:number){
 const lines:string[]=[];
 for(const para of text.split(/\r?\n/)){
  let line="";
  for(const word of para.split(/\s+/)){
   if(!word)continue;
   const candidate=line?line+" "+word:word;
   if(font.widthOfTextAtSize(candidate,size)<=width){line=candidate;continue;}
   if(line){lines.push(line);line="";}
   for(const ch of word){if(line&&font.widthOfTextAtSize(line+ch,size)>width){lines.push(line);line="";}line+=ch;}
  }
  lines.push(line);
 }
 return lines;
}
export async function generateCompletedChecklistPdf(form:Partial<SsvForm>):Promise<Uint8Array>{
 const {PDFDocument,StandardFonts,rgb}=await import("pdf-lib");
 const pdf=await PDFDocument.load(ORIGINAL_CHECKLIST_PDF_BASE64);
 const page=pdf.getPage(0);
 const {width,height}=page.getSize();
 if(pdf.getPageCount()!==1||width!==612||height!==792)throw Error("La plantilla original no coincide con el formato esperado.");
 const font=await pdf.embedFont(StandardFonts.Helvetica);
 const ink=rgb(.09,.20,.34);
 const {boxes,marks}=checklistPlacement(form);
 for(const box of boxes){
  if(!box.value)continue;
  let fitted=false;
  for(let size=10;size>=6;size-=.5){
   let lines:string[];
   try{lines=wrap(box.value,font,size,box.w);}catch{throw Error("Revisa los caracteres del campo "+box.label+".");}
   const leading=size*1.15;
   const total=lines.length*leading;
   if(total>box.h-1)continue;
   const top=box.y+(box.h-total)/2;
   lines.forEach((line,i)=>{if(line)page.drawText(line,{x:box.x,y:height-top-size-i*leading,size,font,color:ink});});
   fitted=true;break;
  }
  if(!fitted)throw Error("El campo "+box.label+" no cabe en el formato original. Acorta el texto para evitar que se corte.");
 }
 for(const mark of marks){
  const y=height-mark.y;
  page.drawLine({start:{x:mark.x-2.2,y:y-.1},end:{x:mark.x-.6,y:y-1.9},thickness:1,color:ink});
  page.drawLine({start:{x:mark.x-.6,y:y-1.9},end:{x:mark.x+2.6,y:y+2.1},thickness:1,color:ink});
 }
 pdf.setTitle("ConCasa - Checklist de trámite - Recuperación SSV");
 return pdf.save();
}
