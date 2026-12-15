import SsvWorkspace from "@/components/ssv/SsvWorkspace";
const uuid=(value:string|string[]|undefined)=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)?value:undefined;
export default async function SsvPage({searchParams}:{searchParams:Promise<{expediente?:string|string[];origen?:string|string[]}>}){
 const params=await searchParams;
 const initialCaseId=uuid(params.expediente),sourceId=uuid(params.origen);
 if((params.expediente&&!initialCaseId)||(params.origen&&!sourceId))return <main className="p-6"><a href="/asesor">← Mis expedientes</a><p>Enlace de expediente no válido.</p></main>;
 return <SsvWorkspace key={initialCaseId||sourceId||"nuevo"} initialMode="asesor" directEntry initialCaseId={initialCaseId} sourceId={sourceId}/>;
}
