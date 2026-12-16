import type {SsvForm} from "./ssv-ui";
import type {PDFFont,PDFPage} from "pdf-lib";

type Cell={label:string;value:string};
type Section={title:string;rows:Cell[][]};
const cell=(label:string,value?:string):Cell=>({label,value:value?.trim()??""});
const choice=(actual:string|undefined,options:readonly [string,string][])=>options.map(([v,label])=>(actual===v?"[X] ":"[  ] ")+label).join("     ");
const yn=(v?:string)=>choice(v,[["no","No"],["si","Sí"]]);
const date=(v?:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v??"")?v!.split("-").reverse().join("/"):v??"";

// Layout and labels follow the supplied Checklist_Recupera_SSV Word form.
// Never include a credential field. All optional values remain optional.
export function completedChecklistSections(f:Partial<SsvForm>):Section[]{
 return [
 {title:"",rows:[
  [cell("Fecha de entrega",date(f.fecha))],
  [cell("Gerencia / Broker",f.broker)],
  [cell("Asesor",f.asesor)],
  [cell("Comisión a cobrar (%)",f.comision)]
 ]},
 {title:"DATOS GENERALES DEL DERECHOHABIENTE",rows:[
  [cell("Nombre completo",f.nombre)],
  [cell("Número de Seguridad Social",f.nss)],
  [cell("Número celular",f.celular),cell("Teléfono fijo",f.fijo)],
  [cell("Dirección",f.direccion)],
  [cell("Ocupación",f.ocupacion)],
  [cell("Situación laboral",choice(f.laboral,[["activo","Activo"],["inactivo","Inactivo"]]))]
 ]},
 {title:"REFERENCIAS PERSONALES",rows:[
  [cell("1. Nombre",f.referencia1),cell("Tel.",f.tel1)],
  [cell("2. Nombre",f.referencia2),cell("Tel.",f.tel2)]
 ]},
 {title:"INFORMACIÓN DE CUENTA HSBC",rows:[
  [cell("¿Tuvo o tiene cuenta en HSBC?",yn(f.cuenta))],
  [cell("¿Tuvo o tiene adeudo en HSBC?",yn(f.adeudo))],
  [cell("¿Cuenta con tarjeta física?",yn(f.tarjeta))],
  [cell("Tipo de cuenta",choice(f.cuenta==="si"?f.tipo:undefined,[["Nómina","Nómina"],["One","One"],["Flexible","Flexible"],["Premier","Premier"],["Otra","Otra"],["Digital","Digital"]]))],
  [cell("Especificar otra",f.cuenta==="si"&&f.tipo==="Otra"?f.otra:"")]
 ]},
 ...(f.saldo?.trim()||f.fechaSaldo?.trim()?[{title:"SALDO INFORMADO (OPCIONAL)",rows:[[cell("Saldo SSV (MXN)",f.saldo),cell("Fecha de consulta",date(f.fechaSaldo))]]}]:[]),
 {title:"COMENTARIOS",rows:[[cell("",f.comentarios)]]}
 ];
}

function wrap(text:string,font:PDFFont,size:number,width:number):string[]{
 const safe=Array.from(text).map(ch=>{if(ch==="\n")return ch;try{font.encodeText(ch);return ch;}catch{return "?";}}).join("");
 const lines:string[]=[];
 for(const para of safe.split("\n")){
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
 return lines.length?lines:[""];
}

export async function generateCompletedChecklistPdf(form:Partial<SsvForm>):Promise<Uint8Array>{
 const {PDFDocument,StandardFonts,rgb}=await import("pdf-lib");
 const pdf=await PDFDocument.create();
 pdf.setTitle("ConCasa - Checklist de trámite - Recuperación SSV");
 pdf.setAuthor("ConCasa");
 const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const navy=rgb(.09,.20,.34),teal=rgb(.055,.44,.42),blue=rgb(.89,.93,.97),mint=rgb(.89,.95,.94),white=rgb(1,1,1);
 const margin=34,W=544,bottom=45;
 let page:PDFPage,y=0;
 function rect(x:number,top:number,w:number,h:number,color:ReturnType<typeof rgb>){page.drawRectangle({x,y:top-h,width:w,height:h,color,borderColor:white,borderWidth:.5});}
 function newPage(){
  page=pdf.addPage([612,792]);y=758;
  rect(margin,y,W*.5,34,navy);rect(margin+W*.5,y,W*.5,34,teal);
  page.drawText("CHECKLIST DE TRÁMITE",{x:margin+10,y:y-22,size:14,font:bold,color:white});
  const title="RECUPERACIÓN SSV";page.drawText(title,{x:margin+W-10-bold.widthOfTextAtSize(title,11),y:y-21,size:11,font:bold,color:white});
  page.drawText("ConCasa · Checklist digital · Página "+pdf.getPageCount(),{x:margin,y:25,size:8,font:regular,color:navy});
  y-=47;
 }
 function heading(title:string){if(!title)return;if(y-46<bottom)newPage();rect(margin,y,W,23,teal);page.drawText(title,{x:margin+(W-bold.widthOfTextAtSize(title,10))/2,y:y-15,size:10,font:bold,color:white});y-=23;}
 newPage();
 for(const section of completedChecklistSections(form)){
  heading(section.title);
  for(let index=0;index<section.rows.length;index++){
   const row=section.rows[index];
   const widths=row.length===2?[W*.64,W*.36]:[W];
   const items=row.map((c,i)=>{
    const width=widths[i],labelWidth=c.label?(row.length===2?(i===0?126:66):184):0;
    return {width,labelWidth,label:wrap(c.label,bold,9,labelWidth?labelWidth-12:width-12),value:wrap(c.value,regular,10,width-labelWidth-12)};
   });
   const maxLines=Math.max(...items.map(i=>Math.max(i.label.length,i.value.length)));
   let offset=0;
   while(offset<maxLines){
    if(y-24<bottom)newPage();
    const chunk=Math.min(maxLines-offset,Math.max(1,Math.floor((y-bottom-10)/13)));
    const height=Math.max(23,chunk*13+10);
    let x=margin;
    for(const item of items){
     if(item.labelWidth)rect(x,y,item.labelWidth,height,navy);
     rect(x+item.labelWidth,y,item.width-item.labelWidth,height,index%2?mint:blue);
     item.label.slice(offset,offset+chunk).forEach((line,k)=>{if(line&&item.labelWidth)page.drawText(line,{x:x+6,y:y-15-k*13,size:9,font:bold,color:white});});
     item.value.slice(offset,offset+chunk).forEach((line,k)=>{if(line)page.drawText(line,{x:x+item.labelWidth+6,y:y-15-k*13,size:10,font:regular,color:navy});});
     x+=item.width;
    }
    y-=height;offset+=chunk;
   }
  }
  y-=12;
 }
 return pdf.save();
}
