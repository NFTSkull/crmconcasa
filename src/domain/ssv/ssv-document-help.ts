import type {DocId} from "./ssv-ui";
import type {SsvFormatId} from "./ssv-formats";
export type DocumentHelp={instruction:string;links?:readonly {label:string;url:string}[];format?:SsvFormatId};
export const SSV_DOCUMENT_HELP:Record<DocId,DocumentHelp>={
 checklist:{instruction:"Aprovecha los datos del formulario. Revisa que coincidan con los documentos originales; no vuelvas a capturar todo.",format:"checklist"},
 ine:{instruction:"Solicita al titular su INE vigente. Escanea frente y reverso a color en un solo PDF, sin recortes ni reflejos."},
 afore:{instruction:"El titular puede solicitar el estado de cuenta a su Afore, en su aplicación, sucursal o AforeWeb. Adjunta el más reciente; si no cumple la antigüedad del checklist, solicita uno actualizado.",links:[{label:"Abrir AforeWeb",url:"https://www.aforeweb.com.mx/"},{label:"Guía oficial CONSAR",url:"https://www.consar.gob.mx/gobmx/aplicativo/catsar/Principal/TramiteExt.aspx?PA=&idTramite=5"}]},
 domicilio:{instruction:"Pide al cliente un recibo reciente de luz, agua, gas, teléfono o internet, con domicilio visible y antigüedad máxima de tres meses. Confirma que sea aceptado para el trámite."},
 validacion_ine:{instruction:"Con autorización del titular, selecciona el modelo de credencial en el portal oficial y sigue sus indicaciones. Guarda o imprime el resultado de vigencia en PDF. No es una certificación de identidad.",links:[{label:"Consultar vigencia en INE",url:"https://listanominal.ine.mx/scpln/"}]},
 privacidad:{instruction:"Descarga e imprime el aviso vigente aprobado por ConCasa, obtén la firma presencial del cliente antes de tratar datos y adjunta el PDF completo escaneado. El formato de referencia no está aprobado para firmas.",format:"privacidad"},
 carta:{instruction:"Consulta el formato interno. Utiliza solo la versión aprobada por jurídico y verifica que las firmas y la comisión sean las pactadas. Adjunta el documento firmado.",format:"carta"},
 infonavit:{instruction:"El titular debe iniciar sesión personalmente en Mi Cuenta Infonavit, sección Mi Ahorro. Consulta Cuánto ahorro tengo o descarga el Resumen de Movimientos. No compartas accesos ni códigos.",links:[{label:"Mi Cuenta Infonavit",url:"https://micuenta.infonavit.org.mx/"}]},
 evidencia:{instruction:"Si el titular autoriza esta evidencia, verifica que el rostro, INE y carta aprobada y firmada sean legibles. Respeta la finalidad del expediente; no la compartas fuera del CRM."}
};
