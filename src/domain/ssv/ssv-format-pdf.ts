import { SSV_FORMATS, type SsvFormatId } from "./ssv-formats";
import type {SsvForm} from "./ssv-ui";

export type SsvPrefill={form:Partial<SsvForm>;privacyDate?:string;letterDate?:string};
const value=(v?:string)=>v?.trim().replace(/\s+/g," ").slice(0,1000)||"____________________";
const yesNo=(v?:string)=>v==="si"?"Sí":v==="no"?"No":value(v);
export function ssvFormatSections(id:SsvFormatId,prefill?:SsvPrefill):readonly (readonly [string,string])[]{
 const template=SSV_FORMATS.find(x=>x.id===id);
 if(!template)throw Error("Formato no encontrado");
 if(!prefill)return template.sections;
 const f=prefill.form;
 if(id==="privacidad")return template.sections.map(([heading,body])=>[heading,heading==="Consentimiento del Titular"?body.replace(/Nombre completo del cliente: _+/,()=> "Nombre completo del cliente: "+value(f.nombre)).replace(/Fecha: _+/,()=> "Fecha: "+value(prefill.privacyDate)):body] as const);
 if(id==="carta"){
  const date=prefill.letterDate?.trim()??"";
  const dateParts=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const months=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  const formatted=dateParts&&months[Number(dateParts[2])-1]?Number(dateParts[3])+" de "+months[Number(dateParts[2])-1]+" de "+dateParts[1]:"____ de __________________ de 202___";
  const commission=f.comision?.trim();
  const commissionValue=commission&&Number.isFinite(Number(commission))&&Number(commission)>=0&&Number(commission)<=100?commission:"_____";
  return template.sections.map(([heading,body])=>{
   if(heading.startsWith("Carta compromiso de gestión"))return [heading,body.replace("____ de __________________ de 202___",()=>formatted)] as const;
   if(heading==="Términos y condiciones")return [heading,body.replace("_____%",()=>commissionValue+"%")] as const;
   if(heading==="Firmas")return [heading,body.replace("NOMBRE Y FIRMA DEL DERECHOHABIENTE","NOMBRE Y FIRMA DEL DERECHOHABIENTE\nNombre: "+value(f.nombre)).replace("NOMBRE Y FIRMA DEL CONSULTOR COMERCIAL","NOMBRE Y FIRMA DEL CONSULTOR COMERCIAL\nNombre: "+value(f.asesor))] as const;
   return [heading,body] as const;
  });
 }
 if(id==="checklist")return [
 ["Control del trámite",["Fecha de entrega: "+value(f.fecha),"Gerencia o responsable comercial: "+value(f.broker),"Asesor: "+value(f.asesor),"Comisión pactada (%): "+value(f.comision)].join("\n")],
 ["Datos generales del derechohabiente",["Nombre completo: "+value(f.nombre),"NSS: "+value(f.nss),"Celular: "+value(f.celular),"Teléfono fijo: "+value(f.fijo),"Dirección: "+value(f.direccion),"Ocupación: "+value(f.ocupacion),"Situación laboral: "+value(f.laboral),"Saldo informado de SSV (MXN): "+value(f.saldo),"Fecha de consulta: "+value(f.fechaSaldo),"Información de Mi Cuenta Infonavit: opcional; sin credenciales."].join("\n")],
 ["Referencias personales",["Referencia 1: "+value(f.referencia1),"Teléfono: "+value(f.tel1),"Referencia 2: "+value(f.referencia2),"Teléfono: "+value(f.tel2)].join("\n")],
 ["Información de cuenta HSBC",["¿Tuvo o tiene cuenta? "+yesNo(f.cuenta),"¿Tuvo o tiene adeudo? "+yesNo(f.adeudo),"¿Cuenta con tarjeta física? "+yesNo(f.tarjeta),"Tipo de cuenta: "+value(f.tipo),"Otra cuenta: "+value(f.otra)].join("\n")],
 ["Documentos (verificar manualmente)",template.sections.find(([heading])=>heading==="Documentos")?.[1]??""],
 ["Comentarios",value(f.comentarios)]
 ];
 return template.sections;
}


export async function generateSsvDraftPdf(id:SsvFormatId,prefill?:SsvPrefill):Promise<Uint8Array>{
 const form=SSV_FORMATS.find(f=>f.id===id);
 if(!form)throw new Error("Formato no encontrado");
   const {PDFDocument,StandardFonts,rgb}=await import("pdf-lib");
   const pdf=await PDFDocument.create();
   pdf.setTitle(form.title+" - borrador de revisión interna");
   pdf.setAuthor("ConCasa");
   const regular=await pdf.embedFont(StandardFonts.Helvetica);
   const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
   const ink=rgb(.08,.15,.23),teal=rgb(.04,.38,.37),muted=rgb(.33,.39,.45);
   let page=pdf.addPage([612,792]),y=0;
   function header(){
    page.drawRectangle({x:0,y:724,width:612,height:68,color:ink});
    page.drawText("CONCASA  /  RECUPERACIÓN SSV",{x:44,y:758,size:10,font:bold,color:rgb(.8,.94,.91)});
    page.drawText(form!.title,{x:44,y:737,size:17,font:bold,color:rgb(1,1,1)});
    page.drawRectangle({x:44,y:686,width:524,height:27,color:rgb(.99,.95,.87)});
    page.drawText("BORRADOR INTERNO - NO USAR PARA FIRMAS NI TRÁMITES",{x:54,y:696,size:10,font:bold,color:rgb(.43,.24,.06)});
    page.drawText("Formato pendiente de revisión jurídica y de privacidad.",{x:44,y:671,size:9,font:regular,color:muted});
    page.drawText("ConCasa  •  SSV  /  Revisión interna",{x:44,y:26,size:9,font:regular,color:muted});
    page.drawText(String(pdf.getPageCount()),{x:550,y:26,size:9,font:regular,color:muted});
    y=646;
   }
   header();
   function line(text:string,heading:boolean=false){
    const font=heading?bold:regular,size=heading?11:10.5;
    const maxWidth=524;
    // Standard PDF font only supports WinAnsi. Preserve common Spanish accents and replace unsupported glyphs.
    const safe=Array.from(text).map(ch=>{try{font.encodeText(ch);return ch;}catch{return "?";}}).join("");
    const words=safe.split(/\s+/);
    let current="";
    const lines:string[]=[];
    for(const w of words){
      const candidate=current?current+" "+w:w;
      if(current&&font.widthOfTextAtSize(candidate,size)>maxWidth){lines.push(current);current=w;}
      else current=candidate;
    }
    lines.push(current);
    if(heading&&y<100){page=pdf.addPage([612,792]);header();}
    for(const l of lines){
      if(y<58){page=pdf.addPage([612,792]);header();}
      if(l)page.drawText(l,{x:44,y,size,font,color:heading?teal:ink});
      y-=heading?17:15;
    }
   }
   for(const [heading,body] of ssvFormatSections(id,prefill)){
    line(heading,true);y-=2;
    for(const paragraph of body.split("\n"))line(paragraph);
    y-=12;
   }
   return await pdf.save();
}
