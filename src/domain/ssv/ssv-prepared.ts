import type {DocId} from "./ssv-ui";
export type EditableFormat="privacidad"|"carta";
export type PreparedDocId="privacidad_borrador"|"carta_borrador";
export type StoredDocId=DocId|PreparedDocId;
export const PREPARED_DOCS=[{id:"privacidad_borrador",title:"Aviso de privacidad preparado"},{id:"carta_borrador",title:"Carta compromiso preparada"}] as const;
export const preparedType=(type:EditableFormat):PreparedDocId=>type==="privacidad"?"privacidad_borrador":"carta_borrador";
export function validFormatDate(date:string){return /^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date+"T12:00:00Z"))&&new Date(date+"T12:00:00Z").toISOString().slice(0,10)===date}
export function preparedFilename(type:EditableFormat,date:string){if(!validFormatDate(date))throw Error("Fecha no válida");return "ConCasa_"+type+"_"+date+"_BORRADOR.pdf"}
export function preparedDate(name?:string){const m=name?.match(/_(\d{4}-\d{2}-\d{2})_BORRADOR\.pdf$/);return m&&validFormatDate(m[1])?m[1]:""}

export type FormatDraft={date:string;consultantName?:string};
export function partialPreparedFilename(type:EditableFormat,date:string){return validFormatDate(date)?preparedFilename(type,date):"ConCasa_"+type+"_SIN_FECHA_BORRADOR.pdf";}
export function recoverPreparedDate(name:string|undefined,fallback:string){return name?.endsWith("_SIN_FECHA_BORRADOR.pdf")?"":preparedDate(name)||fallback;}
