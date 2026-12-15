import { SSV_FORMATS, type SsvFormatId } from "./ssv-formats";

export async function generateSsvDraftPdf(id:SsvFormatId):Promise<Uint8Array>{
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
    const words=text.split(/\s+/);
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
   for(const [heading,body] of form.sections){
    line(heading,true);y-=2;
    for(const paragraph of body.split("\n"))line(paragraph);
    y-=12;
   }
   return await pdf.save();
}
