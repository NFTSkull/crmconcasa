import type {SsvForm} from "./ssv-ui";
import {PRIVACY_PDF,LETTER_PDF} from "./ssv-signature-templates";
export type SignatureKind="privacidad"|"carta";
const months=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
// Coordinates measured on the original two-page Word exports. No text is recreated.
export function signatureFields(kind:SignatureKind,form:Partial<SsvForm>,consultant?:string){
 const date=form.fecha?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
 const [year,month,day]=date?date.slice(1):["","",""];
 const valid=Boolean(date&&Number(month)>=1&&Number(month)<=12&&Number(day)>=1&&Number(day)<=31);
 if(kind==="privacidad")return [
 {page:1,x:72,y:160,w:245,text:form.nombre??""},
 {page:1,x:382,y:160,w:130,text:valid?day+"/"+month+"/"+year:""}
 ];
 return [
 {page:0,x:374.2,y:121,w:19.6,text:valid?day:""},
 {page:0,x:409,y:121,w:89,text:valid?months[Number(month)-1]:""},
 {page:0,x:528.6,y:122.65,w:5.5,text:valid&&year.startsWith("202")?year.slice(3):""},
 {page:0,x:253.5,y:317,w:25.8,text:form.comision??""},
 {page:1,x:87,y:135,w:207,text:form.nombre??""},
 {page:1,x:317,y:135,w:207,text:consultant??form.asesor??""}
 ];
}
export async function generateOriginalSignaturePdf(kind:SignatureKind,form:Partial<SsvForm>,consultant?:string){
 const {PDFDocument,StandardFonts,rgb}=await import("pdf-lib");
 const pdf=await PDFDocument.load(kind==="privacidad"?PRIVACY_PDF:LETTER_PDF);
 if(pdf.getPageCount()!==2||pdf.getPages().some(p=>p.getWidth()!==612||p.getHeight()!==792))throw Error("Formato original no válido.");
 if(kind==="carta"&&form.fecha&&!/^202\d-/.test(form.fecha))throw Error("La fecha no corresponde al año impreso en la carta original.");
 const font=await pdf.embedFont(StandardFonts.Helvetica);
 for(const f of signatureFields(kind,form,consultant)){
  const value=f.text.trim();if(!value)continue;
  let size=10;
  while(size>6&&font.widthOfTextAtSize(value,size)>f.w)size-=.5;
  if(font.widthOfTextAtSize(value,size)>f.w)throw Error("Un dato no cabe en el formato original. Revisa el nombre o la comisión.");
  pdf.getPage(f.page).drawText(value,{x:f.x+(f.w-font.widthOfTextAtSize(value,size))/2,y:792-f.y,size,font,color:rgb(.06,.12,.2)});
 }
 return pdf.save();
}
