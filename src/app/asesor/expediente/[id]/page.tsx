"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from "react";
import { useSessionRepo } from "@/domain/session";
import { AgendaBiometricosCard } from "@/components/asesor/AgendaBiometricosCard";
import { AsesorAgendaBiometricosSupabaseGate } from "@/components/asesor/AsesorAgendaBiometricosSupabaseGate";
import { AsesorAgendaInscripcionSupabaseGate } from "@/components/asesor/AgendaInscripcionSupabaseCard";
import { AgendaExtraordinaryRebookCard } from "@/components/asesor/AgendaExtraordinaryRebookCard";
import {
  listContingenciaExpedienteAsesor,
  type AsesorContingenciaExpedienteItem,
} from "@/domain/agenda-contingencia";
import { isSupabaseConfigured } from "@/lib/supabaseBrowser";
import { AsesorAgendaFirmasSupabaseGate } from "@/components/asesor/AsesorAgendaFirmasSupabaseGate";
import { AsesorRetencionAcuseSupabaseGate } from "@/components/asesor/AsesorRetencionAcuseSupabaseGate";
import { AsesorIntegracionDocsUpload } from "@/components/asesor/AsesorIntegracionDocsUpload";
import { AsesorEvidenciaSection } from "@/components/asesor/AsesorEvidenciaSection";
import { AsesorVigenciaDerechosSection } from "@/components/asesor/AsesorVigenciaDerechosSection";
import { AsesorConstanciaSituacionFiscalSection } from "@/components/asesor/AsesorConstanciaSituacionFiscalSection";
import { AsesorScopedEquipoDocumentoSection } from "@/components/asesor/AsesorScopedEquipoDocumentoSection";
import { AsesorSeguimientoOperativo } from "@/components/asesor/AsesorSeguimientoOperativo";
import { canMountAgendaBiometricosUI } from "@/lib/agendaFirmasBookingsGuard";
import { AgendaFirmasAsesorCard } from "@/components/asesor/AgendaFirmasAsesorCard";
import { ExpedienteClienteDatosFormSection } from "@/components/asesor/ExpedienteClienteDatosFormSection";
import { AsesorMontoMejoravitActualizadoSection } from "@/components/asesor/AsesorMontoMejoravitActualizadoSection";
import { AsesorPagareSection } from "@/components/asesor/AsesorPagareSection";
import { AsesorMesaDocumentosSection } from "@/components/asesor/AsesorMesaDocumentosSection";
import { AsesorNotificacionDocumentoSection } from "@/components/asesor/AsesorNotificacionDocumentoSection";
import { AsesorSolicitudDocumentoSection } from "@/components/asesor/AsesorSolicitudDocumentoSection";
import { AsesorReprecalificacionActions } from "@/components/asesor/AsesorReprecalificacionActions";
import { AsesorReingresoPostBiometricosCard } from "@/components/asesor/AsesorReingresoPostBiometricosCard";
import { AsesorExpedienteCanceladoBanner } from "@/components/asesor/AsesorExpedienteCanceladoBanner";
import { AsesorCancelarExpedienteCard } from "@/components/asesor/AsesorCancelarExpedienteCard";
import { AsesorExpedienteRechazadoBanner } from "@/components/asesor/AsesorExpedienteRechazadoBanner";
import { AsesorExpedienteEstadoActualBanner } from "@/components/asesor/AsesorExpedienteEstadoActualBanner";
import {
  AsesorCorreccionAccionablePanel,
  AsesorCorreccionSeccionDgBanner,
} from "@/components/asesor/AsesorCorreccionAccionablePanel";
import { AsesorVigenciaDocumentalPanel } from "@/components/asesor/AsesorVigenciaDocumentalPanel";
import { ReingresoBadge } from "@/components/asesor/ReingresoBadge";
import { ReingresoManualConfirmDialog } from "@/components/asesor/ReingresoManualConfirmDialog";
import { Button } from "@/components/ui/Button";
import { SeguimientoOperativoMock } from "@/components/seguimiento/SeguimientoOperativoMock";
import {
  ExpedientesSupabaseError,
  useExpedientesRepo,
  isProgramaMejoravit,
  mapProgramaUiToDb,
  type ExpedienteCancelacionRow,
  type ExpedienteMock,
} from "@/domain/expedientes";
import {
  formatVigenciaDocumentalHeader,
  type ExpedienteVigenciaDocumentalEstado,
} from "@/domain/expedientes/vigencia-documental";
import {
  hasReingresoVisible,
  puedeMostrarReingresoManualCard,
  buildReingresoManualEnvioPendientes,
  formatReingresoEnvioPendientesMessage,
} from "@/domain/expedientes/reingreso-manual";
import {
  MockExpedientesRepo,
} from "@/domain/expedientes/mock.repo";
import { isDataModeSupabase } from "@/lib/dataMode";
import { parseMontoAprobado } from "@/lib/monto";
import { hasAcusePrincipalValido } from "@/lib/asesorTareasPendientes";
import {
  DOCUMENTO_CATALOGO_MAP,
  ExpedienteArchivosSupabaseError,
  countIntegrationDocsPresentes,
  deriveIntegrationDocsChecklist,
  deriveIntegrationDocsChecklistOpcionales,
  filterChecklistDocumentoItemsPorOwnerRole,
  filterChecklistOpcionalesNotificacionApodaca,
  getChecklistDocumentos,
  INTEGRATION_DOC_TIPOS_ASESOR_ENVIO,
  integrationDocsCompletos,
  integrationDocsResumenFromArchivoResumen,
  asesorPuedeEditarEvidencia,
  asesorPuedeEditarVigenciaDerechos,
  asesorPuedeEditarConstanciaSituacionFiscal,
  asesorPuedeEditarScopedEquipoDocumento,
  fetchAsesorTiposDocumentoVisibles,
  fetchAsesorDocumentosObligatoriosEnvio,
  shouldMountAsesorScopedEquipoDocumentoSection,
  resolveScopedEquipoUploadHint,
  SCOPED_EQUIPO_DOCUMENTO_UI,
  esReingresoDocumentosEditables,
  useExpedienteArchivosRepo,
  type ExpedienteArchivoResumen,
  type IntegrationDocAsesorScopedPorEquipoTipo,
  type IntegrationDocAsesorEnvioObligatorioTipo,
  type IntegrationDocChecklistItem,
} from "@/domain/expediente-archivos";
import {
  ClienteDatosSupabaseError,
  clearTelefonoCasaDraft,
  clienteDatosSavedPreservesCapture,
  setTelefonoCasaDraft,
  useExpedienteClienteDatosRepo,
  type ExpedienteClienteDatos,
} from "@/domain/expediente-cliente-datos";
import {
  getClienteDatosCamposFaltantes,
  getNotaMesaLongitudError,
} from "@/lib/clienteDatosFormCompleteness";
import {
  formatClienteDatosValidationSummary,
  normalizeClienteDatosForSave,
  prepareClienteDatosForPerfilCapturaSave,
  resolveDireccionOpcionalForSave,
  validateClienteDatos,
  type ClienteDatosFieldErrors,
} from "@/lib/clienteDatosValidation";
import {
  clienteDatosRequiereContactoMesa,
  clienteDatosRequiereTelefonoCasa,
  EQUIPO_LIDER_EMAIL_SILVIA_REYES,
  fetchAsesorEnEquipoPorLiderEmail,
  isClienteDatosPerfilPendiente,
  resolveClienteDatosCapturaVariant,
  resolveClienteDatosPerfilCaptura,
  type PaqueteDocumentalClasificacion,
} from "@/domain/asesor-equipo/asesor-en-equipo-por-lider-email";
import { fetchAsesorEsPaqueteDocumentalExternosClasificacion } from "@/domain/asesor-equipo/asesor-es-paquete-documental-externos";
import {
  fetchAsesorEquipoSilviaPaqueteNuevoHabilitado,
  isSilviaPaqueteNuevoGate,
} from "@/domain/asesor-equipo/asesor-equipo-silvia-paquete-nuevo";
import {
  filterIntegracionChecklistOpcionalesParaActor,
  shouldMountAsesorConstanciaSituacionFiscalForActor,
  shouldMountAsesorIntegracionOpcionalDedicado,
  shouldMountAsesorVigenciaDerechosForActor,
} from "@/domain/asesor-equipo/asesor-integracion-opcionales-visibility";
import {
  applyClienteDatosCobroRecalc,
  applyMontoCalculadoSugeridoSiNoBloqueado,
  applyMontoCalculadoSugeridoSiNoEditado,
  applyMontoMejoravitSugeridoSiVacio,
  calcMontoCalculadoCobro,
  cobroInputsAfectanMontoCalculado,
  isMontoCalculadoManualRespectoAuto,
  isMontoMejoravitGuardado,
  isProgramaMejoravitDb,
  montoCalculadoFieldCambio,
  parsePorcentajeCobroInput,
  resolveCargoFijoCobroPorAsesorEmail,
} from "@/lib/clienteDatosCobro";
import {
  CLIENTE_DATOS_DRAFT_DEBOUNCE_MS,
  flushClienteDatosDraftSnapshot,
  readClienteDatosDraft,
  removeClienteDatosDraft,
  shouldAutoRestoreClienteDatosDraft,
  shouldSkipClienteDatosOfficialRehydrate,
  type ClienteDatosDraft,
  type ClienteDatosDraftFlushSnapshot,
} from "@/lib/clienteDatosDraftLocalStorage";
import {
  readClienteDatosDraftServer,
  removeClienteDatosDraftServer,
  saveClienteDatosDraftServer,
} from "@/lib/clienteDatosDraftRecovery";
import { asesorDebeUsarCorreccionClienteDatos } from "@/domain/expediente-archivos/asesor-correccion-post-mesa";
import {
  ASESOR_CORRECCION_FOCUS_PARAM,
  ASESOR_CORRECCION_FOCUS_VALUE,
  ASESOR_CORRECCION_PANEL_ID,
  ASESOR_SECCION_DG_ID,
  ASESOR_SECCION_DOCS_ID,
  ASESOR_SECCION_OPERATIVO_ID,
  ASESOR_SECCION_RETENCION_ID,
  buildAsesorExpedienteCorreccionView,
} from "@/domain/expedientes/asesor-expediente-correccion-ui";
import { getAsesorInboxEstadoEfectivoPresentation } from "@/domain/expedientes/asesor-inbox-estado-efectivo";
import type { AsesorCorreccionDetalle } from "@/domain/expedientes/asesor-correccion-detalle";
import { hasActivityAfterRechazo } from "@/domain/expedientes/rechazo-operativo-abierto";
import { emptyInfonavitClienteDatosV1 } from "@/domain/expediente-cliente-datos/infonavit-datos";
import {
  applyClienteDatosInfonavitAutofill,
  formatAdvertenciaInscripcionInfonavit,
} from "@/lib/clienteDatosInfonavitAutofill";

type ClienteDatosFormState = ExpedienteClienteDatos["datos"];

const EMPTY_CLIENTE_DATOS: ClienteDatosFormState = {
  nombreCliente: "",
  nss: "",
  curp: "",
  rfc: "",
  celular: "",
  correo: "",
  empresa: "",
  registroPatronal: "",
  telefonoEmpresa: "",
  clabe: "",
  referencias: [
    { nombre: "", nombres: "", apellidoPaterno: "", apellidoMaterno: "", celular: "" },
    { nombre: "", nombres: "", apellidoPaterno: "", apellidoMaterno: "", celular: "" },
  ],
  beneficiario: { nombre: "", parentesco: "" },
  direccionEmpresa: { calle: "", colonia: "", municipio: "", cp: "" },
  montoMejoravit: "",
  plazo: "",
  porcentajeCobro: "",
  montoCalculado: "",
  metodoPago: "",
  notaMesa: "",
  infonavit: emptyInfonavitClienteDatosV1(),
};

interface PrecalificacionMock {
  id: string;
  programa: string;
  nss: string;
  cliente_nombre: string;
  telefono_cliente: string;
  direccion_opcional: string;
  asesorId: string;
  asesorProfileId?: string | null;
  createdAt: string;
}

interface OperativoStatus {
  etapaActual: number | null;
  subestado?: string | null;
  fechaCita?: string | null;
  updatedAt?: string | null;
  motivoRechazo?: string | null;
  comentarioRechazo?: string | null;
  submittedToMesa: boolean;
  fechaEnvioMesa?: string | null;
  cicloEstado?: string | null;
  origenMesa?: string | null;
  firmaAgendableDesde?: string | null;
  pagoConcasaResultado?: "pagado" | "no_pagado" | null;
  pagoConcasaAt?: string | null;
}

type EstadoEtapa =
  | "pendiente"
  | "en_validacion_mesa"
  | "en_proceso"
  | "aprobado"
  | "rechazado";

const MSJ_ESPERA_MONTO_REVISOR =
  "Registra un monto aprobado mayor a cero para capturar datos, subir documentos o enviar a Mesa.";

const MSJ_UPLOAD_FORMATO =
  "INE y Carta de la empresa: PDF o imagen. Notificación: PDF, JPG, JPEG o PNG. Resto: PDF. Máximo 15 MB.";

const MSJ_ENVIO_MESA_REQUISITOS =
  "El envío a Mesa se habilitará cuando editor, datos generales y los 4 documentos del asesor estén completos. Acta y constancia SAT las sube Mesa después.";

function editorDecisionLabel(decision?: string | null): string {
  if (decision === "aprobado") return "Aprobado";
  if (decision === "no_cumple") return "No cumple";
  return "Pendiente";
}

function checklistLabel(ok: boolean): string {
  return ok ? "OK" : "Falta";
}

function checklistClass(ok: boolean): string {
  return ok
    ? "text-green-800 bg-green-50 border-green-200"
    : "text-amber-950 bg-amber-50 border-amber-200";
}

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
  } catch {
    return "—";
  }
}

export default function AsesorExpedientePage() {
  const { id } = useParams<{ id: string }>();
  const { currentUser } = useSessionRepo();
  const repo = useExpedientesRepo();
  const mockRepo = useMemo(() => new MockExpedientesRepo(), []);
  const dataSupabase = isDataModeSupabase();
  const clienteDatosRepo = useExpedienteClienteDatosRepo();
  const archivosRepo = useExpedienteArchivosRepo();
  const [contingenciaItems, setContingenciaItems] = useState<AsesorContingenciaExpedienteItem[]>([]);

  const [precal, setPrecal] = useState<PrecalificacionMock | null | undefined>(
    undefined
  );

  useEffect(() => {
    const expId = precal?.id ? String(precal.id) : "";
    if (!expId || !isSupabaseConfigured()) {
      setContingenciaItems([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const items = await listContingenciaExpedienteAsesor(expId);
        if (!cancelled) setContingenciaItems(items);
      } catch {
        if (!cancelled) setContingenciaItems([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [precal?.id]);

  const [operativo, setOperativo] = useState<OperativoStatus | null>(null);
  const [estadoEfectivo, setEstadoEfectivo] = useState<string | null>(null);
  const [correccionDetalle, setCorreccionDetalle] =
    useState<AsesorCorreccionDetalle | null>(null);
  const [vigenciaDocumental, setVigenciaDocumental] =
    useState<ExpedienteVigenciaDocumentalEstado | null>(null);
  const [correccionResubmitting, setCorreccionResubmitting] = useState(false);
  const [correccionEnviadaOk, setCorreccionEnviadaOk] = useState(false);
  const [checklist, setChecklist] = useState<
    Awaited<ReturnType<typeof getChecklistDocumentos>> | null
  >(null);
  const [clienteDatos, setClienteDatos] = useState<ClienteDatosFormState>(
    EMPTY_CLIENTE_DATOS,
  );
  const [clienteDatosMeta, setClienteDatosMeta] = useState<{
    estado: ExpedienteClienteDatos["estado"];
    comentarioRechazo?: string;
    validatedAt?: string;
    validatedBy?: string;
    rejectedAt?: string;
    rejectedBy?: string;
    updatedAt: string;
    updatedBy: string;
  } | null>(null);
  const [clienteDatosSaving, setClienteDatosSaving] = useState(false);
  const [clienteDatosLoading, setClienteDatosLoading] = useState(false);
  const [clienteDatosSaved, setClienteDatosSaved] = useState(false);
  const [actorPaqueteExternos, setActorPaqueteExternos] = useState(false);
  /** false hasta clasificación actor resuelta (evita flash opcionales / B1 UI). */
  const [actorPaqueteExternosResolved, setActorPaqueteExternosResolved] = useState(false);
  const [actorPaqueteClasificacion, setActorPaqueteClasificacion] =
    useState<PaqueteDocumentalClasificacion>("unknown");
  const [duenoPaqueteExternos, setDuenoPaqueteExternos] = useState(false);
  /** Tri-state dueño: UNKNOWN ≠ INTERNO. */
  const [duenoPaqueteClasificacion, setDuenoPaqueteClasificacion] =
    useState<PaqueteDocumentalClasificacion>("unknown");
  /** Membresía Equipo Silvia del dueño (fail-closed). */
  const [duenoEnEquipoSilvia, setDuenoEnEquipoSilvia] = useState(false);
  /** Switch Cloud `asesor_equipo_silvia_paquete_nuevo_habilitado` (fail-closed). */
  const [paqueteNuevoHabilitado, setPaqueteNuevoHabilitado] = useState(false);
  /** false hasta resolver docs/clasificación del dueño (evita enviar con fail-closed 4). */
  const [tiposEnvioResolved, setTiposEnvioResolved] = useState(false);
  /** React state de teléfono de casa (internos); draft Map sigue alimentando RPC. */
  const [telefonoCasaValue, setTelefonoCasaValue] = useState("");
  const [tiposEnvioObligatorios, setTiposEnvioObligatorios] = useState<
    readonly IntegrationDocAsesorEnvioObligatorioTipo[]
  >([...INTEGRATION_DOC_TIPOS_ASESOR_ENVIO]);
  const [clienteDatosError, setClienteDatosError] = useState<string | null>(null);
  const [clienteDatosFieldErrors, setClienteDatosFieldErrors] =
    useState<ClienteDatosFieldErrors>({});
  const [clienteDatosShowValidation, setClienteDatosShowValidation] = useState(false);
  const montoMejoravitLockedRef = useRef(false);
  const montoCalculadoLockedRef = useRef(false);
  const [direccionOpcional, setDireccionOpcional] = useState("");
  const [clienteDatosLocalDraftSaved, setClienteDatosLocalDraftSaved] =
    useState(false);
  const [clienteDatosLocalDraftRestored, setClienteDatosLocalDraftRestored] =
    useState(false);
  const [clienteDatosHasUnsavedChanges, setClienteDatosHasUnsavedChanges] =
    useState(false);
  const hasUserEditedClienteDatos = useRef(false);
  const suppressDraftAutosave = useRef(false);
  const hasHydratedClienteDatosRef = useRef(false);
  const clienteDatosDraftFlushRef = useRef<ClienteDatosDraftFlushSnapshot>({
    clienteDatos: EMPTY_CLIENTE_DATOS,
    direccionOpcional: "",
    telefonoCasa: "",
  });
  /** Expediente cuya DG ya hidratamos; evita re-aplicar DB sobre dirty. */
  const clienteDatosHydratedForIdRef = useRef<string | null>(null);
  const forceClienteDatosOfficialReloadRef = useRef(false);
  /** Evita que el emit del propio save pise el formulario durante el await. */
  const suppressClienteDatosRemoteHydrationRef = useRef(false);
  /** Snapshot oficial post-hidratación (antes de draft). Campos ocultos simplificado. */
  const clienteDatosOfficialRef = useRef<ClienteDatosFormState | null>(null);
  const montoAprobadoEditorRef = useRef<number | null>(null);
  const programaDbRef = useRef<string | null>(null);
  const [editorDecision, setEditorDecision] = useState<
    ExpedienteMock["editorDecision"] | null
  >(null);
  const editorDecisionRef = useRef(editorDecision);
  editorDecisionRef.current = editorDecision;
  const [reingreso, setReingreso] =
    useState<ExpedienteMock["reingreso"]>(undefined);
  const [reingresoManual, setReingresoManual] =
    useState<ExpedienteMock["reingresoManual"]>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [enviandoMesa, setEnviandoMesa] = useState(false);
  const [enviarMesaError, setEnviarMesaError] = useState<string | null>(null);
  const [enviarMesaCta, setEnviarMesaCta] = useState<"reintentar_validacion" | null>(
    null,
  );
  const [enviarMesaExito, setEnviarMesaExito] = useState<string | null>(null);
  const [reingresoDialogOpen, setReingresoDialogOpen] = useState(false);
  const [reingresoSaving, setReingresoSaving] = useState(false);
  const [reingresoError, setReingresoError] = useState<string | null>(null);
  const [montoAprobadoInput, setMontoAprobadoInput] = useState("");
  const [montoSaving, setMontoSaving] = useState(false);
  const [montoError, setMontoError] = useState<string | null>(null);
  const [montoExito, setMontoExito] = useState<string | null>(null);
  const [archivosResumen, setArchivosResumen] = useState<
    ExpedienteArchivoResumen[] | null
  >(null);
  const [rechazoAbiertoMeta, setRechazoAbiertoMeta] = useState<{
    abierto: boolean;
    rechazoId: string | null;
    rechazoAt: string | null;
  } | null>(null);
  const [archivosLoading, setArchivosLoading] = useState(false);
  const [archivosError, setArchivosError] = useState<string | null>(null);
  /** Tipos scoped visibles vía RPC; fail-closed → []. */
  const [tiposDocumentoVisibles, setTiposDocumentoVisibles] = useState<
    readonly IntegrationDocAsesorScopedPorEquipoTipo[]
  >([]);
  const [cancelacionOperativa, setCancelacionOperativa] =
    useState<ExpedienteCancelacionRow | null>(null);
  const [reprecalificacionPendienteId, setReprecalificacionPendienteId] =
    useState<string | null>(null);
  const [programaSolicitadoPendiente, setProgramaSolicitadoPendiente] =
    useState<string | null>(null);

  const integrationDocsInput = useMemo(
    () =>
      archivosResumen
        ? integrationDocsResumenFromArchivoResumen(archivosResumen)
        : null,
    [archivosResumen],
  );

  const integrationChecklistObligatorios = useMemo((): IntegrationDocChecklistItem[] | null => {
    if (!integrationDocsInput) return null;
    return deriveIntegrationDocsChecklist(
      integrationDocsInput,
      tiposEnvioObligatorios,
    );
  }, [integrationDocsInput, tiposEnvioObligatorios]);

  const esPaqueteNuevoSilvia = useMemo(
    () =>
      isSilviaPaqueteNuevoGate({
        duenoEnEquipoSilvia,
        paqueteNuevoHabilitado,
      }),
    [duenoEnEquipoSilvia, paqueteNuevoHabilitado],
  );
  const mostrarClabePaqueteNuevo = esPaqueteNuevoSilvia;

  const integrationChecklistOpcionales = useMemo((): IntegrationDocChecklistItem[] | null => {
    if (!integrationDocsInput) return null;
    // Actor externos: solo Acta digital (upload_para). Unresolved: [] (evita flash).
    const base = deriveIntegrationDocsChecklistOpcionales(integrationDocsInput);
    const sinApodaca = filterChecklistOpcionalesNotificacionApodaca(base);
    const filtered = filterIntegracionChecklistOpcionalesParaActor(sinApodaca, {
      actorPaqueteExternos,
      actorPaqueteResolved: actorPaqueteExternosResolved,
    });
    // Paquete nuevo Silvia: un solo slot Semanas|Vigencia → no duplicar en opcionales.
    if (esPaqueteNuevoSilvia) {
      return filtered.filter(
        (i) =>
          i.tipo_documento !== "cliente_semanas_cotizadas" &&
          i.tipo_documento !== "cliente_vigencia_derechos",
      );
    }
    return filtered;
  }, [
    integrationDocsInput,
    actorPaqueteExternos,
    actorPaqueteExternosResolved,
    esPaqueteNuevoSilvia,
  ]);

  const integrationDocsPresentes = useMemo(() => {
    if (!integrationDocsInput) return 0;
    return countIntegrationDocsPresentes(
      integrationDocsInput,
      tiposEnvioObligatorios,
    );
  }, [integrationDocsInput, tiposEnvioObligatorios]);

  const documentosCompletos = useMemo(() => {
    if (!integrationDocsInput) return false;
    return integrationDocsCompletos(integrationDocsInput, tiposEnvioObligatorios);
  }, [integrationDocsInput, tiposEnvioObligatorios]);

  const hasMontoAprobado = useMemo(
    () => Number(editorDecision?.monto_aprobado ?? 0) > 0,
    [editorDecision],
  );

  const montoAprobadoEditor = useMemo(() => {
    const m = editorDecision?.monto_aprobado;
    return typeof m === "number" && Number.isFinite(m) && m > 0 ? m : null;
  }, [editorDecision]);

  const programaDb = useMemo(
    () => (precal?.programa ? mapProgramaUiToDb(precal.programa) : null),
    [precal?.programa],
  );

  montoAprobadoEditorRef.current = montoAprobadoEditor;
  programaDbRef.current = programaDb;

  const esMejoravit = useMemo(
    () => (precal?.programa ? isProgramaMejoravit(precal.programa) : false),
    [precal?.programa],
  );

  const advertenciaInscripcionInfonavit = useMemo(
    () =>
      formatAdvertenciaInscripcionInfonavit(
        editorDecision?.advertencia_inscripcion,
      ),
    [editorDecision?.advertencia_inscripcion],
  );

  const perfilCapturaClienteDatos = useMemo(
    () =>
      resolveClienteDatosPerfilCaptura({
        duenoClasificacion: tiposEnvioResolved
          ? duenoPaqueteClasificacion
          : "unknown",
        duenoEnPaqueteExternosConfirmado: duenoPaqueteExternos,
      }),
    [duenoPaqueteClasificacion, duenoPaqueteExternos, tiposEnvioResolved],
  );
  const capturaVariantClienteDatos = useMemo(
    () =>
      resolveClienteDatosCapturaVariant({
        actorClasificacion: actorPaqueteClasificacion,
        actorClasificacionResuelta: actorPaqueteExternosResolved,
        actorEnPaqueteExternosConfirmado: actorPaqueteExternos,
      }),
    [
      actorPaqueteClasificacion,
      actorPaqueteExternos,
      actorPaqueteExternosResolved,
    ],
  );

  const syncClienteDatosDraftFlush = useCallback(
    (patch: Partial<ClienteDatosDraftFlushSnapshot>) => {
      clienteDatosDraftFlushRef.current = {
        ...clienteDatosDraftFlushRef.current,
        ...patch,
      };
    },
    [],
  );

  const clienteDatosDraftUserKey = currentUser?.email?.trim().toLowerCase() ?? "";
  const esCuentaAnette =
    clienteDatosDraftUserKey === "anette.perez@concasa.mx";
  const cargoFijoCobro = resolveCargoFijoCobroPorAsesorEmail(currentUser?.email);

  const persistClienteDatosDraftNow = useCallback((): ClienteDatosDraft | null => {
    if (!hasHydratedClienteDatosRef.current) return null;
    if (!hasUserEditedClienteDatos.current) return null;
    if (suppressDraftAutosave.current) return null;
    if (!precal?.id || !clienteDatosDraftUserKey) return null;
    const persistCasa = clienteDatosRequiereContactoMesa(
      perfilCapturaClienteDatos,
    );
    const draft = flushClienteDatosDraftSnapshot(
      clienteDatosDraftUserKey,
      String(precal.id),
      clienteDatosDraftFlushRef.current,
      { persistTelefonoCasa: persistCasa },
    );
    setClienteDatosLocalDraftSaved(true);
    return draft;
  }, [
    clienteDatosDraftUserKey,
    precal?.id,
    perfilCapturaClienteDatos,
    operativo?.origenMesa,
  ]);

  const persistClienteDatosDraftServerNow = useCallback(async () => {
    const draft = persistClienteDatosDraftNow();
    if (!draft) return false;
    return saveClienteDatosDraftServer(draft);
  }, [persistClienteDatosDraftNow]);

  /**
   * Escritura inmediata a localStorage (síncrona).
   * Se llama DESPUÉS de actualizar el flush ref, fuera del updater de React.
   */
  const writeClienteDatosDraftImmediate = useCallback(() => {
    persistClienteDatosDraftNow();
  }, [persistClienteDatosDraftNow]);

  const handleClienteDatosChange = useCallback(
    (value: SetStateAction<ClienteDatosFormState>) => {
      hasUserEditedClienteDatos.current = true;
      setClienteDatosHasUnsavedChanges(true);

      // Calcular contra el snapshot síncrono y actualizarlo ANTES de escribir
      // localStorage. Un updater de React puede ejecutarse después del handler;
      // si el usuario navega/cierra en ese intervalo, la última edición se perdía.
      const prev = clienteDatosDraftFlushRef.current.clienteDatos;
      const next = typeof value === "function" ? value(prev) : value;
      let datos = next;
      if (
        cobroInputsAfectanMontoCalculado(prev, next) ||
        montoCalculadoFieldCambio(prev, next)
      ) {
        const recalc = applyClienteDatosCobroRecalc({
          prev,
          next,
          montoEditor: montoAprobadoEditorRef.current,
          programaDb: programaDbRef.current,
          bloqueadoManual: montoCalculadoLockedRef.current,
          cargoFijo: cargoFijoCobro,
        });
        montoCalculadoLockedRef.current = recalc.bloqueadoManual;
        datos = recalc.datos;
      }

      syncClienteDatosDraftFlush({ clienteDatos: datos });
      setClienteDatos(datos);
      // localStorage inmediato: la última tecla ya está en el ref al ejecutar.
      writeClienteDatosDraftImmediate();
    },
    [cargoFijoCobro, syncClienteDatosDraftFlush, writeClienteDatosDraftImmediate],
  );

  const handleDireccionOpcionalChange = useCallback(
    (value: SetStateAction<string>) => {
      hasUserEditedClienteDatos.current = true;
      setClienteDatosHasUnsavedChanges(true);

      const prev = clienteDatosDraftFlushRef.current.direccionOpcional;
      const next = typeof value === "function" ? value(prev) : value;
      syncClienteDatosDraftFlush({ direccionOpcional: next });
      setDireccionOpcional(next);
      writeClienteDatosDraftImmediate();
    },
    [syncClienteDatosDraftFlush, writeClienteDatosDraftImmediate],
  );

  const clearClienteDatosLocalDraft = useCallback(
    (expedienteId: string) => {
      if (clienteDatosDraftUserKey) {
        removeClienteDatosDraft(clienteDatosDraftUserKey, expedienteId);
      }
      clearTelefonoCasaDraft(expedienteId);
      setClienteDatosLocalDraftSaved(false);
      setClienteDatosLocalDraftRestored(false);
      setClienteDatosHasUnsavedChanges(false);
      hasUserEditedClienteDatos.current = false;
    },
    [clienteDatosDraftUserKey],
  );

  const finishClienteDatosHydration = useCallback((expedienteId: string) => {
    clienteDatosHydratedForIdRef.current = expedienteId;
    queueMicrotask(() => {
      hasHydratedClienteDatosRef.current = true;
      suppressDraftAutosave.current = false;
    });
  }, []);

  const applyClienteDatosDraftToForm = useCallback(
    (draft: ClienteDatosDraft, options?: { persistCasa?: boolean }) => {
      suppressDraftAutosave.current = true;
      const monto = montoAprobadoEditorRef.current;
      const programa = programaDbRef.current;
      const autoDraft = calcMontoCalculadoCobro(
        monto,
        parsePorcentajeCobroInput(draft.clienteDatos.porcentajeCobro),
        {
          programaDb: programa,
          montoMejoravitForm: draft.clienteDatos.montoMejoravit,
          cargoFijo: cargoFijoCobro,
        },
      );
      montoCalculadoLockedRef.current =
        autoDraft != null &&
        isMontoCalculadoManualRespectoAuto(draft.clienteDatos.montoCalculado, autoDraft);
      const draftConAuto = applyMontoCalculadoSugeridoSiNoBloqueado(
        draft.clienteDatos,
        monto,
        programa,
        montoCalculadoLockedRef.current,
        cargoFijoCobro,
      );
      const domicilio = draft.direccionOpcional ?? "";
      setClienteDatos(draftConAuto);
      if (draft.direccionOpcional !== undefined) {
        setDireccionOpcional(draft.direccionOpcional);
      }
      if (options?.persistCasa !== false && typeof draft.telefonoCasa === "string") {
        setTelefonoCasaValue(draft.telefonoCasa);
        if (draft.expedienteId) {
          setTelefonoCasaDraft(draft.expedienteId, draft.telefonoCasa);
        }
      }
      syncClienteDatosDraftFlush({
        clienteDatos: draftConAuto,
        direccionOpcional:
          draft.direccionOpcional !== undefined
            ? domicilio
            : clienteDatosDraftFlushRef.current.direccionOpcional,
        telefonoCasa:
          options?.persistCasa !== false && typeof draft.telefonoCasa === "string"
            ? draft.telefonoCasa
            : clienteDatosDraftFlushRef.current.telefonoCasa,
      });
      setClienteDatosLocalDraftRestored(true);
      setClienteDatosLocalDraftSaved(true);
      setClienteDatosHasUnsavedChanges(true);
      hasUserEditedClienteDatos.current = true;
      queueMicrotask(() => {
        suppressDraftAutosave.current = false;
      });
    },
    [cargoFijoCobro, syncClienteDatosDraftFlush],
  );

  const autoRestoreClienteDatosDraftIfPending = useCallback(
    (
      expedienteId: string,
      hydratedDatos: ClienteDatosFormState,
      hydratedDireccion: string,
      hydratedTelefonoCasa: string,
      officialUpdatedAt?: string | null,
    ) => {
      if (!clienteDatosDraftUserKey) {
          return;
      }

      const draft = readClienteDatosDraft(clienteDatosDraftUserKey, expedienteId);
      if (!draft) {
          return;
      }

      if (
        !shouldAutoRestoreClienteDatosDraft(
          draft,
          hydratedDatos,
          hydratedDireccion,
          hydratedTelefonoCasa,
          officialUpdatedAt,
        )
      ) {
        // No borrar por heurística/timestamp. El borrador solo se elimina
        // tras guardado oficial confirmado o descarte explícito.
        return;
      }

      // Restore automático: sin click "Restaurar".
      // telefonoCasa del draft se aplica al state; externos no lo montan ni validan.
      // Simplificado: scrub campos ocultos inválidos vs oficial (RFC, etc.).
      const draftScrubbed: ClienteDatosDraft = {
        ...draft,
        clienteDatos: prepareClienteDatosForPerfilCapturaSave(draft.clienteDatos, {
          perfilCaptura: perfilCapturaClienteDatos,
          official: hydratedDatos,
        }),
      };
      applyClienteDatosDraftToForm(draftScrubbed, { persistCasa: true });
    },
    [
      applyClienteDatosDraftToForm,
      clienteDatosDraftUserKey,
      perfilCapturaClienteDatos,
    ],
  );

  const autoRestoreClienteDatosServerDraftIfPending = useCallback(
    async (
      expedienteId: string,
      hydratedDatos: ClienteDatosFormState,
      hydratedDireccion: string,
      hydratedTelefonoCasa: string,
      officialUpdatedAt?: string | null,
    ) => {
      const draft = await readClienteDatosDraftServer(expedienteId);
      if (!draft) return;
      // Si el usuario ya empezó a capturar o un borrador local ya se restauró,
      // nunca pisar el estado vivo con una respuesta de red tardía.
      if (hasUserEditedClienteDatos.current) return;
      if (
        !shouldAutoRestoreClienteDatosDraft(
          draft,
          hydratedDatos,
          hydratedDireccion,
          hydratedTelefonoCasa,
          officialUpdatedAt,
        )
      ) {
        return;
      }
      applyClienteDatosDraftToForm(draft, { persistCasa: true });
      // Rehidrata también el respaldo local para salidas/recargas inmediatas.
      if (clienteDatosDraftUserKey) {
        flushClienteDatosDraftSnapshot(
          clienteDatosDraftUserKey,
          expedienteId,
          {
            clienteDatos: draft.clienteDatos,
            direccionOpcional: draft.direccionOpcional ?? "",
            telefonoCasa: draft.telefonoCasa ?? "",
          },
          { persistTelefonoCasa: true },
        );
      }
    },
    [
      applyClienteDatosDraftToForm,
      clienteDatosDraftUserKey,
    ],
  );

  const handleDiscardClienteDatosDraft = useCallback(() => {
    if (!precal?.id) return;
    const expedienteId = String(precal.id);
    clearClienteDatosLocalDraft(expedienteId);
    void removeClienteDatosDraftServer(expedienteId);
    forceClienteDatosOfficialReloadRef.current = true;
    // Dispara rehidratación oficial vía efecto (mismo evento que save).
    window.dispatchEvent(
      new CustomEvent("expediente_cliente_datos_updated", {
        detail: { expedienteId },
      }),
    );
  }, [clearClienteDatosLocalDraft, precal?.id]);

  useEffect(() => {
    clienteDatosDraftFlushRef.current = {
      clienteDatos,
      direccionOpcional,
      telefonoCasa: telefonoCasaValue,
    };
  }, [clienteDatos, direccionOpcional, telefonoCasaValue]);

  useEffect(() => {
    if (!hasHydratedClienteDatosRef.current) return;
    if (!hasUserEditedClienteDatos.current) return;
    if (!precal?.id || !clienteDatosDraftUserKey) return;

    const timer = window.setTimeout(() => {
      persistClienteDatosDraftNow();
    }, CLIENTE_DATOS_DRAFT_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [
    clienteDatos,
    direccionOpcional,
    telefonoCasaValue,
    clienteDatosDraftUserKey,
    persistClienteDatosDraftNow,
    precal?.id,
  ]);

  useEffect(() => {
    if (!hasHydratedClienteDatosRef.current) return;
    if (!hasUserEditedClienteDatos.current) return;
    if (!precal?.id || !clienteDatosDraftUserKey) return;

    // Respaldo remoto desacoplado del autosave local inmediato.
    const timer = window.setTimeout(() => {
      void persistClienteDatosDraftServerNow();
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    clienteDatos,
    direccionOpcional,
    telefonoCasaValue,
    clienteDatosDraftUserKey,
    persistClienteDatosDraftServerNow,
    precal?.id,
  ]);

  useEffect(() => {
    if (!clienteDatosHasUnsavedChanges && !clienteDatosLocalDraftSaved) return;
    const onPageHide = () => {
      persistClienteDatosDraftNow();
      void persistClienteDatosDraftServerNow();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      persistClienteDatosDraftNow();
      void persistClienteDatosDraftServerNow();
      event.preventDefault();
      event.returnValue = "";
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        persistClienteDatosDraftNow();
        void persistClienteDatosDraftServerNow();
      }
    };
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [
    clienteDatosHasUnsavedChanges,
    clienteDatosLocalDraftSaved,
    persistClienteDatosDraftNow,
    persistClienteDatosDraftServerNow,
  ]);

  const handleTelefonoCasaChange = useCallback(
    (value: string) => {
      hasUserEditedClienteDatos.current = true;
      setClienteDatosHasUnsavedChanges(true);
      setTelefonoCasaValue(value);
      syncClienteDatosDraftFlush({ telefonoCasa: value });
      if (precal?.id) setTelefonoCasaDraft(String(precal.id), value);
      writeClienteDatosDraftImmediate();
    },
    [precal?.id, syncClienteDatosDraftFlush, writeClienteDatosDraftImmediate],
  );

  useEffect(() => {
    let cancelled = false;
    setActorPaqueteExternosResolved(false);
    setActorPaqueteClasificacion("unknown");
    void (async () => {
      const actor = await fetchAsesorEsPaqueteDocumentalExternosClasificacion();
      if (!cancelled) {
        setActorPaqueteClasificacion(actor);
        setActorPaqueteExternos(actor === "externo");
        // Solo "resuelto" si la RPC contestó externo|interno (no unknown).
        setActorPaqueteExternosResolved(actor !== "unknown");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const ownerId = precal?.asesorProfileId?.trim() || "";
    setTiposEnvioResolved(false);
    setDuenoPaqueteClasificacion("unknown");
    setDuenoEnEquipoSilvia(false);
    if (!precal) {
      return;
    }
    if (!ownerId) {
      // Sin dueño resoluble → UNKNOWN (no asumir interno).
      setDuenoPaqueteExternos(false);
      setDuenoPaqueteClasificacion("unknown");
      setDuenoEnEquipoSilvia(false);
      setTiposEnvioObligatorios([...INTEGRATION_DOC_TIPOS_ASESOR_ENVIO]);
      setTiposEnvioResolved(false);
      return;
    }
    void (async () => {
      const [clasif, tipos, enEquipoSilvia, rolloutOn] = await Promise.all([
        fetchAsesorEsPaqueteDocumentalExternosClasificacion(ownerId),
        fetchAsesorDocumentosObligatoriosEnvio(ownerId),
        fetchAsesorEnEquipoPorLiderEmail({
          leaderEmail: EQUIPO_LIDER_EMAIL_SILVIA_REYES,
          asesorId: ownerId,
        }),
        fetchAsesorEquipoSilviaPaqueteNuevoHabilitado(),
      ]);
      if (cancelled) return;
      setDuenoEnEquipoSilvia(enEquipoSilvia);
      setPaqueteNuevoHabilitado(rolloutOn);
      setDuenoPaqueteClasificacion(clasif);
      if (clasif === "unknown") {
        // UNKNOWN ≠ INTERNO: no habilitar envío ni B1–B5.
        setDuenoPaqueteExternos(false);
        setTiposEnvioObligatorios([...INTEGRATION_DOC_TIPOS_ASESOR_ENVIO]);
        setTiposEnvioResolved(false);
        return;
      }
      setDuenoPaqueteExternos(clasif === "externo");
      setTiposEnvioObligatorios(tipos);
      setTiposEnvioResolved(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [precal, precal?.asesorProfileId]);

  const requiereTelefonoCasa = useMemo(
    () =>
      clienteDatosRequiereTelefonoCasa(
        perfilCapturaClienteDatos,
        operativo?.origenMesa,
      ),
    [perfilCapturaClienteDatos, operativo?.origenMesa],
  );

  const requiereContactoMesa = useMemo(
    () => clienteDatosRequiereContactoMesa(perfilCapturaClienteDatos),
    [perfilCapturaClienteDatos],
  );

  const camposFaltantesClienteDatos = useMemo(
    () =>
      getClienteDatosCamposFaltantes(clienteDatos, {
        montoAprobado: montoAprobadoEditor,
        direccionOpcional,
        programaDb,
        requireInfonavit: false,
        perfilCaptura: perfilCapturaClienteDatos,
        telefonoCasa: requiereContactoMesa ? telefonoCasaValue : undefined,
      }),
    [
      clienteDatos,
      direccionOpcional,
      montoAprobadoEditor,
      programaDb,
      perfilCapturaClienteDatos,
      requiereContactoMesa,
      telefonoCasaValue,
    ],
  );

  const telefonoCasaFieldError = useMemo(() => {
    if (!requiereContactoMesa) return undefined;
    const v = validateClienteDatos(clienteDatos, {
      montoAprobado: montoAprobadoEditor,
      direccionOpcional,
      programaDb,
      requireInfonavit: false,
      perfilCaptura: perfilCapturaClienteDatos,
      telefonoCasa: telefonoCasaValue,
    });
    return v.errors.telefonoCasa;
  }, [
    clienteDatos,
    direccionOpcional,
    montoAprobadoEditor,
    programaDb,
    perfilCapturaClienteDatos,
    requiereContactoMesa,
    telefonoCasaValue,
  ]);

  const clasificacionPerfilMensaje = useMemo(() => {
    if (isClienteDatosPerfilPendiente(perfilCapturaClienteDatos)) {
      return "Validando el perfil del expediente… Las acciones de completar/enviar permanecen bloqueadas hasta confirmar si es interno o externo.";
    }
    return null;
  }, [perfilCapturaClienteDatos]);

  const datosGeneralesCompletos = useMemo(() => {
    if (camposFaltantesClienteDatos.length > 0) return false;
    if (!clienteDatosMeta) return false;
    return (
      clienteDatosMeta.estado === "completo" ||
      clienteDatosMeta.estado === "validado"
    );
  }, [camposFaltantesClienteDatos, clienteDatosMeta]);

  const expedienteCancelado = operativo?.cicloEstado === "cancelado";

  const documentosRechazadosParaCorreccion = useMemo(() => {
    if (!archivosResumen) return [];
    return archivosResumen
      .filter((r) => r.estatus_revision === "rechazado")
      .map((r) => ({
        tipo: String(r.tipo_documento),
        label:
          DOCUMENTO_CATALOGO_MAP[r.tipo_documento as keyof typeof DOCUMENTO_CATALOGO_MAP]
            ?.label ?? String(r.tipo_documento),
        comentario: r.comentario_mesa,
      }));
  }, [archivosResumen]);

  const proxyRechazoAbierto = Boolean(
    !expedienteCancelado &&
      operativo?.submittedToMesa &&
      operativo?.subestado === "rechazado" &&
      (operativo?.cicloEstado == null || operativo?.cicloEstado === "activo"),
  );
  const rechazoOperativoAbierto =
    rechazoAbiertoMeta?.abierto ?? proxyRechazoAbierto;

  const correccionView = useMemo(
    () =>
      buildAsesorExpedienteCorreccionView({
        estadoEfectivo,
        clienteDatosEstado: clienteDatosMeta?.estado,
        clienteDatosComentario: clienteDatosMeta?.comentarioRechazo,
        documentosRechazados: documentosRechazadosParaCorreccion,
        retencionCorreccionRequerida: documentosRechazadosParaCorreccion.some((d) =>
          d.tipo.startsWith("retencion_"),
        ),
        rechazoOperativoMotivo: operativo?.motivoRechazo,
        rechazoOperativoComentario: operativo?.comentarioRechazo,
        rechazoOperativoAbierto,
      }),
    [
      estadoEfectivo,
      clienteDatosMeta?.estado,
      clienteDatosMeta?.comentarioRechazo,
      documentosRechazadosParaCorreccion,
      operativo?.motivoRechazo,
      operativo?.comentarioRechazo,
      rechazoOperativoAbierto,
    ],
  );

  const estadoActualPres = getAsesorInboxEstadoEfectivoPresentation(
    correccionView.estadoEfectivo || estadoEfectivo,
  );

  const mostrarRechazoOperativoBanner =
    !expedienteCancelado &&
    (correccionView.showRechazoOperativoBanner || proxyRechazoAbierto);

  const hasActivityAfterRechazoBanner = useMemo(
    () =>
      hasActivityAfterRechazo({
        rechazoAt: rechazoAbiertoMeta?.rechazoAt,
        activityAts: [
          ...(archivosResumen?.map((r) => r.created_at) ?? []),
          clienteDatosMeta?.updatedAt,
          clienteDatosMeta?.validatedAt,
        ],
      }),
    [
      rechazoAbiertoMeta?.rechazoAt,
      archivosResumen,
      clienteDatosMeta?.updatedAt,
      clienteDatosMeta?.validatedAt,
    ],
  );

  const bloquearAgendaPorRechazoVigente =
    expedienteCancelado ||
    correccionView.showRechazoOperativoBanner ||
    proxyRechazoAbierto;
  /**
   * Si el dueño es externo pero el RPC de tipos falló a 4 clásicos, no habilitar envío:
   * el backend (envio_para/requeridos) sigue siendo autoridad y rechazaría; evitamos UX engañosa.
   * UNKNOWN / no resuelto → no coherente (bloqueo seguro).
   */
  const tiposEnvioCoherentesConDueno = useMemo(() => {
    if (!tiposEnvioResolved) return false;
    if (duenoPaqueteClasificacion === "unknown") return false;
    if (duenoPaqueteClasificacion === "interno") return true;
    return tiposEnvioObligatorios.includes(
      "cliente_constancia_curp" as IntegrationDocAsesorEnvioObligatorioTipo,
    );
  }, [
    duenoPaqueteClasificacion,
    tiposEnvioObligatorios,
    tiposEnvioResolved,
  ]);

  const puedeEnviarAMesaSupabase = useMemo(
    () =>
      tiposEnvioResolved &&
      duenoPaqueteClasificacion !== "unknown" &&
      !isClienteDatosPerfilPendiente(perfilCapturaClienteDatos) &&
      tiposEnvioCoherentesConDueno &&
      hasMontoAprobado &&
      datosGeneralesCompletos &&
      documentosCompletos &&
      !operativo?.submittedToMesa &&
      !expedienteCancelado,
    [
      tiposEnvioResolved,
      duenoPaqueteClasificacion,
      perfilCapturaClienteDatos,
      tiposEnvioCoherentesConDueno,
      datosGeneralesCompletos,
      documentosCompletos,
      hasMontoAprobado,
      operativo?.submittedToMesa,
      expedienteCancelado,
    ],
  );

  const puedeMostrarReingresoCard = useMemo(
    () =>
      puedeMostrarReingresoManualCard({
        expedienteCancelado,
        role: currentUser?.role ?? "asesor",
      }),
    [currentUser?.role, expedienteCancelado],
  );

  const esReingresoActivo = useMemo(
    () =>
      esReingresoDocumentosEditables({
        tieneReingresoPostBiometricos: Boolean(
          reingreso?.expedienteAnteriorId && reingreso?.rechazoId,
        ),
        etapaActual: operativo?.etapaActual,
        reingresoManualCount: reingresoManual?.count,
      }),
    [
      operativo?.etapaActual,
      reingreso?.expedienteAnteriorId,
      reingreso?.rechazoId,
      reingresoManual?.count,
    ],
  );

  const muestraReingresoBadge = hasReingresoVisible({
    reingreso,
    reingresoManual,
  });

  const reingresoEnvioPendientes = useMemo(
    () =>
      buildReingresoManualEnvioPendientes({
        hasMontoAprobado,
        datosGeneralesCompletos,
        camposFaltantesDatos: camposFaltantesClienteDatos,
        archivosResumen,
        tiposEnvio: tiposEnvioObligatorios,
      }),
    [
      archivosResumen,
      camposFaltantesClienteDatos,
      datosGeneralesCompletos,
      hasMontoAprobado,
      tiposEnvioObligatorios,
    ],
  );

  const puedeIntegrarAsesor =
    hasMontoAprobado && !expedienteCancelado;

  /** Evidencia: independiente de monto/Pagaré; solo ciclo activo (RPC). */
  const puedeEditarEvidencia = asesorPuedeEditarEvidencia(
    operativo?.cicloEstado,
  );

  /** Vigencia de derechos: mismo ciclo activo que Evidencia. */
  const puedeEditarVigenciaDerechos = asesorPuedeEditarVigenciaDerechos(
    operativo?.cicloEstado,
  );

  /** Constancia SAT asesor: mismo ciclo activo que Vigencia. */
  const puedeEditarConstanciaSituacionFiscal = asesorPuedeEditarConstanciaSituacionFiscal(
    operativo?.cicloEstado,
  );

  /** Docs scoped Equipo Silvia: mismo ciclo activo; montaje gated por RPC. */
  const puedeEditarScopedEquipoDocumento = asesorPuedeEditarScopedEquipoDocumento(
    operativo?.cicloEstado,
  );

  const initialSubestado: EstadoEtapa | undefined =
    operativo?.subestado ? (operativo.subestado as EstadoEtapa) : undefined;

  const loadExpediente = useCallback(async () => {
    try {
      const [exp, estadoInbox, detalleCorreccion, vigencia] = await Promise.all([
        repo.getById(id),
        repo.getAsesorInboxEstadoEfectivo(id).catch(() => null),
        dataSupabase
          ? repo.getAsesorCorreccionDetalle(id).catch(() => null)
          : Promise.resolve(null),
        dataSupabase
          ? repo.getVigenciaDocumentalEstado(id).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (!exp) {
        setPrecal(null);
        setOperativo(null);
        setEstadoEfectivo(null);
        setCorreccionDetalle(null);
        setVigenciaDocumental(null);
        setEditorDecision(null);
        setReingreso(undefined);
        setReingresoManual(undefined);
        setCancelacionOperativa(null);
        setReprecalificacionPendienteId(null);
        setProgramaSolicitadoPendiente(null);
        setLoadError(null);
        return;
      }
      setEstadoEfectivo(estadoInbox);
      setCorreccionDetalle(detalleCorreccion);
      setVigenciaDocumental(vigencia);
      setLoadError(null);
      setEditorDecision(exp.editorDecision);
      setReingreso(exp.reingreso);
      setReingresoManual(exp.reingresoManual);
      setPrecal({
        id: exp.id,
        programa: exp.base.programa,
        nss: exp.base.nss,
        cliente_nombre: exp.base.cliente_nombre,
        telefono_cliente: exp.base.telefono_cliente,
        direccion_opcional: exp.base.direccion_opcional,
        asesorId: exp.base.asesorId,
        asesorProfileId: exp.base.asesorProfileId ?? null,
        createdAt: exp.base.createdAt,
      });
      setDireccionOpcional(exp.base.direccion_opcional ?? "");
      setOperativo({
        etapaActual: exp.operativo.etapaActual,
        subestado: exp.operativo.subestado,
        fechaCita: exp.operativo.fechaCita,
        updatedAt: exp.operativo.updatedAt,
        motivoRechazo: exp.operativo.motivoRechazo,
        comentarioRechazo: exp.operativo.comentarioRechazo,
        submittedToMesa: exp.operativo.submittedToMesa,
        fechaEnvioMesa: exp.operativo.fechaEnvioMesa,
        cicloEstado: exp.operativo.cicloEstado,
        origenMesa: exp.base.origenMesa,
        firmaAgendableDesde: exp.operativo.firmaAgendableDesde ?? null,
        pagoConcasaResultado: exp.operativo.pagoConcasaResultado ?? null,
        pagoConcasaAt: exp.operativo.pagoConcasaAt ?? null,
      });
      setReprecalificacionPendienteId(
        exp.reprecalificacionPendienteId ?? null,
      );
      setProgramaSolicitadoPendiente(
        exp.reprecalificacionPendiente?.programaSolicitado?.trim() || null,
      );
      if (exp.operativo.cicloEstado === "cancelado") {
        const cancelacion = await repo
          .getUltimaCancelacionOperativa(exp.id)
          .catch(() => null);
        setCancelacionOperativa(cancelacion);
      } else {
        setCancelacionOperativa(null);
      }
    } catch (err) {
      setPrecal(null);
      setOperativo(null);
      setEstadoEfectivo(null);
      setEditorDecision(null);
      setReingreso(undefined);
      setReingresoManual(undefined);
      setCancelacionOperativa(null);
      setReprecalificacionPendienteId(null);
      setProgramaSolicitadoPendiente(null);
      if (err instanceof ExpedientesSupabaseError) {
        setLoadError(err.message);
      } else {
        setLoadError("No se pudo cargar el expediente.");
      }
    }
  }, [id, repo, dataSupabase]);

  const handleReenviarCorreccionAMesa = useCallback(async () => {
    if (!precal?.id || !dataSupabase) return;
    setCorreccionResubmitting(true);
    setCorreccionEnviadaOk(false);
    try {
      await repo.reenviarCorreccionAMesa(String(precal.id));
      await loadExpediente();
      setCorreccionEnviadaOk(true);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "No se pudo reenviar la corrección a Mesa.",
      );
    } finally {
      setCorreccionResubmitting(false);
    }
  }, [dataSupabase, loadExpediente, precal?.id, repo]);

  const dgCorreccionItem = useMemo(
    () => correccionDetalle?.items.find((i) => i.type === "datos_generales") ?? null,
    [correccionDetalle],
  );

  useEffect(() => {
    void loadExpediente();
  }, [loadExpediente]);

  useEffect(() => {
    if (!precal?.id || !correccionView.showNecesitaPanel) return;
    if (typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search);
    if (q.get(ASESOR_CORRECCION_FOCUS_PARAM) !== ASESOR_CORRECCION_FOCUS_VALUE) {
      return;
    }
    const target = correccionView.actions[0]?.focusId ?? ASESOR_CORRECCION_PANEL_ID;
    const timer = window.setTimeout(() => {
      document.getElementById(target)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [precal?.id, correccionView.showNecesitaPanel, correccionView.actions]);

  useEffect(() => {
    const m = editorDecision?.monto_aprobado;
    if (typeof m === "number" && Number.isFinite(m) && m > 0) {
      setMontoAprobadoInput(String(m));
    } else {
      setMontoAprobadoInput("");
    }
  }, [editorDecision?.monto_aprobado]);

  useEffect(() => {
    if (!isProgramaMejoravitDb(programaDb)) {
      montoMejoravitLockedRef.current = false;
      setClienteDatos((prev) =>
        prev.montoMejoravit === "" && prev.plazo === ""
          ? prev
          : { ...prev, montoMejoravit: "", plazo: "" },
      );
      return;
    }
    if (montoMejoravitLockedRef.current) return;
    setClienteDatos((prev) => {
      const withMejoravit = applyMontoMejoravitSugeridoSiVacio(
        prev,
        programaDb,
        montoAprobadoEditor,
      );
      if (montoCalculadoLockedRef.current) return withMejoravit;
      return applyMontoCalculadoSugeridoSiNoEditado(
        withMejoravit,
        montoAprobadoEditor,
        programaDb,
      );
    });
  }, [programaDb, montoAprobadoEditor]);

  const handleMontoMejoravitEdited = useCallback(() => {
    montoMejoravitLockedRef.current = true;
  }, []);

  useEffect(() => {
    if (montoCalculadoLockedRef.current) return;
    setClienteDatos((prev) =>
      applyMontoCalculadoSugeridoSiNoEditado(prev, montoAprobadoEditor, programaDb),
    );
  }, [programaDb, montoAprobadoEditor]);

  const handleMontoCalculadoEdited = useCallback(() => {
    montoCalculadoLockedRef.current = true;
  }, []);

  const handleGuardarMontoAprobado = useCallback(async () => {
    if (!precal?.id || montoSaving || operativo?.submittedToMesa) return;

    const parsed = parseMontoAprobado(String(montoAprobadoInput).trim());
    if (parsed === null || parsed <= 0) {
      setMontoError("El monto aprobado debe ser mayor a cero.");
      setMontoExito(null);
      return;
    }

    setMontoSaving(true);
    setMontoError(null);
    setMontoExito(null);

    try {
      await repo.asesorUpdateMontoAprobado(String(precal.id), parsed);
      await loadExpediente();
      setMontoExito("Monto aprobado guardado correctamente.");
    } catch (err) {
      if (err instanceof ExpedientesSupabaseError) {
        setMontoError(err.message);
      } else {
        setMontoError("No se pudo guardar el monto aprobado.");
      }
    } finally {
      setMontoSaving(false);
    }
  }, [
    loadExpediente,
    montoAprobadoInput,
    montoSaving,
    operativo?.submittedToMesa,
    precal?.id,
    repo,
  ]);

  const handleEnviarAMesaSupabase = useCallback(async () => {
    if (
      !precal?.id ||
      enviandoMesa ||
      operativo?.submittedToMesa ||
      !puedeEnviarAMesaSupabase
    ) {
      return;
    }

    const confirmar = window.confirm(
      "¿Confirmas enviar este expediente a Mesa de control? La validación la realiza Supabase.",
    );
    if (!confirmar) return;

    setEnviandoMesa(true);
    setEnviarMesaError(null);
    setEnviarMesaCta(null);
    setEnviarMesaExito(null);

    try {
      await repo.enviarAMesa(String(precal.id));
      await loadExpediente();
      setEnviarMesaExito("Expediente enviado a Mesa de control correctamente.");
    } catch (err) {
      if (err instanceof ExpedientesSupabaseError) {
        setEnviarMesaError(err.message);
        setEnviarMesaCta(err.cta === "reintentar_validacion" ? "reintentar_validacion" : null);
      } else {
        setEnviarMesaError("No se pudo enviar a Mesa. Intenta de nuevo más tarde.");
        setEnviarMesaCta(null);
      }
    } finally {
      setEnviandoMesa(false);
    }
  }, [
    enviandoMesa,
    loadExpediente,
    operativo?.submittedToMesa,
    puedeEnviarAMesaSupabase,
    precal?.id,
    repo,
  ]);

  const handleConfirmarReingresoManual = useCallback(async () => {
    if (!precal?.id || reingresoSaving || !puedeMostrarReingresoCard) return;
    const pendientes = buildReingresoManualEnvioPendientes({
      hasMontoAprobado,
      datosGeneralesCompletos,
      camposFaltantesDatos: camposFaltantesClienteDatos,
      archivosResumen,
      tiposEnvio: tiposEnvioObligatorios,
    });
    if (pendientes.length > 0) {
      const message = formatReingresoEnvioPendientesMessage(pendientes);
      setReingresoError(message);
      setReingresoDialogOpen(false);
      setClienteDatosShowValidation(true);
      return;
    }
    setReingresoSaving(true);
    setReingresoError(null);
    setEnviarMesaExito(null);
    try {
      await repo.enviarReingresoAMesa(String(precal.id));
      setReingresoDialogOpen(false);
      setEnviarMesaExito(
        "El expediente fue enviado a Mesa como reingreso.",
      );
      await loadExpediente();
    } catch (err) {
      const msg =
        err instanceof ExpedientesSupabaseError
          ? err.message
          : err instanceof Error
            ? err.message
            : "No se pudo reingresar a Mesa.";
      setReingresoError(msg);
    } finally {
      setReingresoSaving(false);
    }
  }, [
    archivosResumen,
    camposFaltantesClienteDatos,
    datosGeneralesCompletos,
    hasMontoAprobado,
    loadExpediente,
    puedeMostrarReingresoCard,
    precal?.id,
    reingresoSaving,
    repo,
    tiposEnvioObligatorios,
  ]);

  const refreshArchivos = useCallback(async () => {
    if (!dataSupabase || !precal?.id) return;
    setArchivosLoading(true);
    setArchivosError(null);
    try {
      const resumen = await archivosRepo.listResumenByExpediente(String(precal.id));
      setArchivosResumen(resumen);
    } catch (err) {
      setArchivosResumen(null);
      if (err instanceof ExpedienteArchivosSupabaseError) {
        setArchivosError(err.message);
      } else {
        setArchivosError("No se pudieron cargar los documentos.");
      }
      throw err;
    } finally {
      setArchivosLoading(false);
    }
  }, [archivosRepo, dataSupabase, precal?.id]);

  /**
   * Mantiene sincronizados documentos + estado causal de corrección.
   * Una corrección post-Mesa puede cambiar el estado efectivo en la misma TX
   * del upload; refrescar solo archivos deja el CTA con información vieja.
   */
  const refreshArchivosYCorreccion = useCallback(async () => {
    try {
      await refreshArchivos();
    } catch {
      // El upload ya quedó persistido; el propio panel de documentos muestra
      // el error de recarga sin convertirlo en un falso "falló la subida".
      return;
    }

    if (!dataSupabase || !precal?.id) return;
    const expedienteId = String(precal.id);

    try {
      const [estadoInbox, detalleCorreccion] = await Promise.all([
        repo.getAsesorInboxEstadoEfectivo(expedienteId),
        repo.getAsesorCorreccionDetalle(expedienteId),
      ]);
      setEstadoEfectivo(estadoInbox);
      setCorreccionDetalle(detalleCorreccion);
    } catch {
      // Fail-open de UI: conserva el último read-model; documentos ya refrescaron.
    }
  }, [dataSupabase, precal?.id, refreshArchivos, repo]);

  useEffect(() => {
    if (!dataSupabase || !precal?.id) return;
    let cancelled = false;

    const loadArchivos = () => {
      setArchivosLoading(true);
      setArchivosError(null);
      void archivosRepo
        .listResumenByExpediente(String(precal.id))
        .then((resumen) => {
          if (cancelled) return;
          setArchivosResumen(resumen);
        })
        .catch((err) => {
          if (cancelled) return;
          setArchivosResumen(null);
          if (err instanceof ExpedienteArchivosSupabaseError) {
            setArchivosError(err.message);
          } else {
            setArchivosError("No se pudieron cargar los documentos.");
          }
        })
        .finally(() => {
          if (!cancelled) setArchivosLoading(false);
        });
    };

    loadArchivos();

    return () => {
      cancelled = true;
    };
  }, [archivosRepo, dataSupabase, precal?.id]);

  useEffect(() => {
    if (!dataSupabase || !precal?.id) {
      setRechazoAbiertoMeta(null);
      return;
    }
    if (!proxyRechazoAbierto && estadoEfectivo !== "rechazado_mesa") {
      setRechazoAbiertoMeta(null);
      return;
    }
    let cancelled = false;
    void repo
      .getRechazoOperativoAbierto(String(precal.id))
      .then((meta) => {
        if (!cancelled) setRechazoAbiertoMeta(meta);
      })
      .catch(() => {
        if (!cancelled) {
          setRechazoAbiertoMeta({
            abierto: proxyRechazoAbierto,
            rechazoId: null,
            rechazoAt: null,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    dataSupabase,
    precal?.id,
    proxyRechazoAbierto,
    estadoEfectivo,
    repo,
    operativo?.updatedAt,
  ]);

  useEffect(() => {
    if (dataSupabase || !precal?.id) return;
    let cancelled = false;
    const refresh = () => {
      void getChecklistDocumentos(String(precal.id), 1, {
        pendienteRevisionCuentaComoCompleto: true,
      })
        .then((next) => {
          if (cancelled) return;
          setChecklist(next);
        })
        .catch(() => {
          if (cancelled) return;
          setChecklist(null);
        });
    };

    refresh();

    const handler = (e: Event) => {
      const ce = e as CustomEvent<{ expedienteId?: string | null }>;
      const changedId = ce.detail?.expedienteId;
      if (
        changedId != null &&
        changedId !== "" &&
        String(changedId) !== String(precal.id)
      ) {
        return;
      }
      refresh();
    };

    window.addEventListener("expediente_archivos_updated", handler as EventListener);
    return () => {
      cancelled = true;
      window.removeEventListener(
        "expediente_archivos_updated",
        handler as EventListener,
      );
    };
  }, [dataSupabase, precal?.id]);

  useEffect(() => {
    if (!dataSupabase) {
      setTiposDocumentoVisibles([]);
      return;
    }
    let cancelled = false;
    void fetchAsesorTiposDocumentoVisibles().then((tipos) => {
      if (!cancelled) setTiposDocumentoVisibles(tipos);
    });
    return () => {
      cancelled = true;
    };
  }, [dataSupabase]);

  useEffect(() => {
    if (!precal?.id) return;
    const expedienteId = String(precal.id);
    let cancelled = false;

    // Cambio real de expediente → permitir hidratación limpia.
    if (clienteDatosHydratedForIdRef.current !== expedienteId) {
      clienteDatosHydratedForIdRef.current = null;
      hasHydratedClienteDatosRef.current = false;
      hasUserEditedClienteDatos.current = false;
    }

    const applyFound = (
      found: ExpedienteClienteDatos | null,
      options?: { force?: boolean },
    ) => {
      if (cancelled) return;
      const force =
        Boolean(options?.force) || forceClienteDatosOfficialReloadRef.current;
      if (force) {
        forceClienteDatosOfficialReloadRef.current = false;
      }
      if (
        shouldSkipClienteDatosOfficialRehydrate({
          hydratedForExpedienteId: clienteDatosHydratedForIdRef.current,
          expedienteId,
          hasUserEdited: hasUserEditedClienteDatos.current,
          force,
        })
      ) {
        return;
      }

      hasUserEditedClienteDatos.current = false;
      hasHydratedClienteDatosRef.current = false;
      suppressDraftAutosave.current = true;
      setClienteDatosLocalDraftSaved(false);
      setClienteDatosLocalDraftRestored(false);
      setClienteDatosHasUnsavedChanges(false);

      const domicilioOficial = precal.direccion_opcional ?? "";
      const monto = montoAprobadoEditorRef.current;
      const programa = programaDbRef.current;

      if (!found) {
        montoMejoravitLockedRef.current = false;
        montoCalculadoLockedRef.current = false;
        const datosSinOficial = applyClienteDatosInfonavitAutofill(
          {
            ...EMPTY_CLIENTE_DATOS,
            nombreCliente: precal.cliente_nombre || "",
            nss: precal.nss || "",
            celular: precal.telefono_cliente || "",
          },
          editorDecisionRef.current,
          { preferIncoming: esCuentaAnette },
        );
        setClienteDatos(datosSinOficial);
        setClienteDatosMeta(null);
        setTelefonoCasaValue("");
        clearTelefonoCasaDraft(expedienteId);
        clienteDatosOfficialRef.current = null;
        syncClienteDatosDraftFlush({
          clienteDatos: datosSinOficial,
          direccionOpcional: domicilioOficial,
          telefonoCasa: "",
        });
        autoRestoreClienteDatosDraftIfPending(
          expedienteId,
          datosSinOficial,
          domicilioOficial,
          "",
        );
        void autoRestoreClienteDatosServerDraftIfPending(
          expedienteId,
          datosSinOficial,
          domicilioOficial,
          "",
        );
        finishClienteDatosHydration(expedienteId);
        return;
      }

      montoMejoravitLockedRef.current = isMontoMejoravitGuardado(
        found.datos.montoMejoravit ?? "",
      );
      const pctCargado = parsePorcentajeCobroInput(
        found.datos.porcentajeCobro ||
          (found.porcentajeCobro != null ? String(found.porcentajeCobro) : ""),
      );
      const montoAutoCargado = calcMontoCalculadoCobro(monto, pctCargado, {
        programaDb: programa,
        montoMejoravitForm: found.datos.montoMejoravit ?? "",
        cargoFijo: cargoFijoCobro,
      });
      const montoCalculadoCargado =
        found.datos.montoCalculado ||
        (found.montoCalculado != null ? String(found.montoCalculado) : "");
      montoCalculadoLockedRef.current =
        montoAutoCargado != null &&
        isMontoCalculadoManualRespectoAuto(montoCalculadoCargado, montoAutoCargado);
      const datosCargados = {
        ...found.datos,
        rfc: found.datos.rfc ?? "",
        montoMejoravit: found.datos.montoMejoravit ?? "",
        plazo: found.datos.plazo ?? "",
        porcentajeCobro:
          found.datos.porcentajeCobro ||
          (found.porcentajeCobro != null ? String(found.porcentajeCobro) : ""),
        montoCalculado: montoCalculadoCargado,
        metodoPago: found.datos.metodoPago || found.metodoPago || "",
        notaMesa: found.datos.notaMesa ?? "",
      };
      const datosHidratados = applyClienteDatosInfonavitAutofill(
        applyMontoCalculadoSugeridoSiNoBloqueado(
          datosCargados,
          monto,
          programa,
          montoCalculadoLockedRef.current,
          cargoFijoCobro,
        ),
        editorDecisionRef.current,
        { preferIncoming: esCuentaAnette },
      );
      const casaOficial = String(found.telefonoCasa ?? "")
        .replace(/\D/g, "")
        .slice(0, 10);
      clienteDatosOfficialRef.current = datosHidratados;
      setClienteDatos(datosHidratados);
      setTelefonoCasaValue(casaOficial);
      setTelefonoCasaDraft(expedienteId, casaOficial);
      syncClienteDatosDraftFlush({
        clienteDatos: datosHidratados,
        direccionOpcional: domicilioOficial,
        telefonoCasa: casaOficial,
      });
      setClienteDatosMeta({
        estado: found.estado,
        comentarioRechazo: found.comentarioRechazo,
        validatedAt: found.validatedAt,
        validatedBy: found.validatedBy,
        rejectedAt: found.rejectedAt,
        rejectedBy: found.rejectedBy,
        updatedAt: found.updatedAt,
        updatedBy: found.updatedBy,
      });
      autoRestoreClienteDatosDraftIfPending(
        expedienteId,
        datosHidratados,
        domicilioOficial,
        casaOficial,
        found.updatedAt,
      );
      void autoRestoreClienteDatosServerDraftIfPending(
        expedienteId,
        datosHidratados,
        domicilioOficial,
        casaOficial,
        found.updatedAt,
      );
      finishClienteDatosHydration(expedienteId);
    };

    const load = (options?: { force?: boolean }) => {
      if (dataSupabase) setClienteDatosLoading(true);
      void clienteDatosRepo
        .getByExpedienteId(expedienteId)
        .then((found) => {
          applyFound(found, options);
        })
        .catch((err) => {
          if (cancelled) return;
          setClienteDatosMeta(null);
          if (err instanceof ClienteDatosSupabaseError) {
            setClienteDatosError(err.message);
          }
        })
        .finally(() => {
          if (!cancelled && dataSupabase) setClienteDatosLoading(false);
        });
    };

    load();

    const handler = (e: Event) => {
      const ce = e as CustomEvent<{ expedienteId?: string | null }>;
      const changedId = ce.detail?.expedienteId;
      if (
        changedId != null &&
        changedId !== "" &&
        String(changedId) !== expedienteId
      ) {
        return;
      }
      // Emit del propio save en curso: no pisar.
      if (suppressClienteDatosRemoteHydrationRef.current) return;
      // Descartar / rehidratación deliberada.
      if (forceClienteDatosOfficialReloadRef.current) {
        forceClienteDatosOfficialReloadRef.current = false;
        load({ force: true });
        return;
      }
      // Evento genérico mientras hay captura dirty: preservar estado vivo.
      if (hasUserEditedClienteDatos.current) return;
      load({ force: false });
    };

    window.addEventListener(
      "expediente_cliente_datos_updated",
      handler as EventListener,
    );
    return () => {
      cancelled = true;
      window.removeEventListener(
        "expediente_cliente_datos_updated",
        handler as EventListener,
      );
    };
  }, [
    autoRestoreClienteDatosDraftIfPending,
    autoRestoreClienteDatosServerDraftIfPending,
    cargoFijoCobro,
    clienteDatosRepo,
    currentUser?.email,
    dataSupabase,
    esCuentaAnette,
    finishClienteDatosHydration,
    precal?.direccion_opcional,
    precal?.cliente_nombre,
    precal?.nss,
    precal?.telefono_cliente,
    precal?.id,
    syncClienteDatosDraftFlush,
  ]);

  useEffect(() => {
    if (!esCuentaAnette || !precal?.id) return;
    if (!hasHydratedClienteDatosRef.current) return;
    if (hasUserEditedClienteDatos.current) return;

    forceClienteDatosOfficialReloadRef.current = true;
    window.dispatchEvent(
      new CustomEvent("expediente_cliente_datos_updated", {
        detail: { expedienteId: String(precal.id) },
      }),
    );
  }, [
    esCuentaAnette,
    precal?.id,
    editorDecision?.rfc_infonavit,
    editorDecision?.registro_patronal_infonavit,
    editorDecision?.empresa_infonavit,
  ]);

  useEffect(() => {
    const handler = (e: StorageEvent) => {
      if (e.key === "mesa_control_inbox") {
        void loadExpediente();
      }
    };
    window.addEventListener("storage", handler);
    const customHandler = () => {
      void loadExpediente();
    };
    window.addEventListener("mesa_control_inbox_updated", customHandler);
    return () => {
      window.removeEventListener("storage", handler);
      window.removeEventListener("mesa_control_inbox_updated", customHandler);
    };
  }, [loadExpediente]);

  useEffect(() => {
    const onDecisionsUpdated = () => {
      void loadExpediente();
    };
    window.addEventListener("decisions_mock_updated", onDecisionsUpdated);
    return () =>
      window.removeEventListener("decisions_mock_updated", onDecisionsUpdated);
  }, [loadExpediente]);

  const handleSaveClienteDatos = useCallback(async (): Promise<
    { ok: true } | { ok: false; message: string }
  > => {
    if (!precal?.id) {
      return { ok: false, message: "No hay expediente para guardar." };
    }
    if (!currentUser?.email) {
      return { ok: false, message: "Sesión inválida." };
    }
    const draftGuardadoAntesDeValidar = persistClienteDatosDraftNow();
    if (draftGuardadoAntesDeValidar) {
      void saveClienteDatosDraftServer(draftGuardadoAntesDeValidar);
    }
    if (isClienteDatosPerfilPendiente(perfilCapturaClienteDatos)) {
      const message =
        "Aún se está validando el perfil del expediente. Intenta de nuevo en un momento.";
      setClienteDatosError(message);
      return { ok: false, message };
    }
    if (!hasMontoAprobado && !esReingresoActivo) {
      window.alert(MSJ_ESPERA_MONTO_REVISOR);
      return { ok: false, message: MSJ_ESPERA_MONTO_REVISOR };
    }
    if (!hasMontoAprobado && esReingresoActivo) {
      const message =
        "Falta el monto aprobado del editor. No se pueden guardar Datos Generales sin monto.";
      setClienteDatosError(message);
      return { ok: false, message };
    }
    const notaError = getNotaMesaLongitudError(clienteDatos.notaMesa);
    if (notaError) {
      setClienteDatosError(notaError);
      return { ok: false, message: notaError };
    }
    const datosPreparados = prepareClienteDatosForPerfilCapturaSave(clienteDatos, {
      perfilCaptura: perfilCapturaClienteDatos,
      official: clienteDatosOfficialRef.current,
    });
    const validation = validateClienteDatos(datosPreparados, {
      montoAprobado: montoAprobadoEditor,
      direccionOpcional,
      programaDb,
      requireInfonavit: false,
      perfilCaptura: perfilCapturaClienteDatos,
      telefonoCasa: requiereContactoMesa ? telefonoCasaValue : undefined,
    });
    if (!validation.isValid) {
      setClienteDatosShowValidation(true);
      setClienteDatosFieldErrors(validation.errors);
      if (camposFaltantesClienteDatos.length > 0) {
        setClienteDatosError(null);
        setClienteDatosLocalDraftSaved(true);
        setClienteDatosHasUnsavedChanges(true);
        return { ok: true };
      }
      const message = formatClienteDatosValidationSummary(validation);
      setClienteDatosError(message);
      return { ok: false, message };
    }
    setClienteDatosSaving(true);
    setClienteDatosError(null);
    setClienteDatosFieldErrors({});
    setClienteDatosShowValidation(false);
    setClienteDatosSaved(false);
    const datosAGuardar = normalizeClienteDatosForSave(datosPreparados);
    const domicilioAGuardar = resolveDireccionOpcionalForSave({
      programaDb,
      direccionOpcional,
      datos: datosAGuardar,
    });
    try {
      const usarCorreccion = asesorDebeUsarCorreccionClienteDatos(
        Boolean(operativo?.submittedToMesa),
        clienteDatosMeta !== null,
      );
      const saveInput = {
        expedienteId: String(precal.id),
        datos: datosAGuardar,
        direccionOpcional: domicilioAGuardar,
        updatedBy: currentUser.email,
        programaDb,
        montoCalculadoEsManual: montoCalculadoLockedRef.current,
        perfilCaptura: perfilCapturaClienteDatos,
        origenMesa: operativo?.origenMesa,
      };
      suppressClienteDatosRemoteHydrationRef.current = true;
      const saved = usarCorreccion
        ? await clienteDatosRepo.saveCorreccion(saveInput)
        : await clienteDatosRepo.save(saveInput);

      const silvia =
        perfilCapturaClienteDatos === "asesor_equipo_silvia_simplificado";
      const preserves = clienteDatosSavedPreservesCapture({
        sent: datosAGuardar,
        saved: saved.datos,
        sentDireccionOpcional: domicilioAGuardar,
        savedDireccionOpcional: domicilioAGuardar,
        sentTelefonoCasa: requiereContactoMesa ? telefonoCasaValue : undefined,
        savedTelefonoCasa: requiereContactoMesa
          ? saved.telefonoCasa ?? ""
          : undefined,
        requireReferenciasEstructuradas: !silvia,
        requireTelefonoCasa: requiereContactoMesa,
      });
      if (!preserves) {
        const message =
          "Los datos se guardaron pero la respuesta del servidor perdió campos capturados. Se conserva el borrador local; no cierres esta pantalla y reintenta.";
        setClienteDatosError(message);
        return { ok: false, message };
      }

      setClienteDatos(datosAGuardar);
      clienteDatosOfficialRef.current = datosAGuardar;
      if (isMontoMejoravitGuardado(datosAGuardar.montoMejoravit)) {
        montoMejoravitLockedRef.current = true;
      }
      setDireccionOpcional(domicilioAGuardar);
      const nombreGuardado = datosAGuardar.nombreCliente.trim();
      setPrecal((prev) =>
        prev
          ? {
              ...prev,
              direccion_opcional: domicilioAGuardar,
              cliente_nombre: nombreGuardado || prev.cliente_nombre,
            }
          : prev,
      );
      await loadExpediente();
      setClienteDatosMeta({
        estado: saved.estado,
        comentarioRechazo: saved.comentarioRechazo,
        validatedAt: saved.validatedAt,
        validatedBy: saved.validatedBy,
        rejectedAt: saved.rejectedAt,
        rejectedBy: saved.rejectedBy,
        updatedAt: saved.updatedAt,
        updatedBy: saved.updatedBy,
      });
      setClienteDatosSaved(true);
      clearClienteDatosLocalDraft(String(precal.id));
      void removeClienteDatosDraftServer(String(precal.id));
      // Guardar ≠ enviar: tras corrección, enfocar panel/CTA de reenvío (sin auto-enviar).
      if (usarCorreccion && typeof window !== "undefined") {
        window.setTimeout(() => {
          const panel = document.getElementById(ASESOR_CORRECCION_PANEL_ID);
          panel?.scrollIntoView({ behavior: "smooth", block: "start" });
          const cta = document.querySelector(
            '[data-testid="asesor-correccion-reenviar-cta"]',
          );
          if (cta instanceof HTMLElement) cta.focus();
        }, 120);
      }
      return { ok: true };
    } catch (err) {
      const message =
        err instanceof ClienteDatosSupabaseError
          ? err.message
          : err instanceof Error
            ? err.message
            : "No se pudo guardar los datos del cliente.";
      setClienteDatosError(message);
      return { ok: false, message };
    } finally {
      suppressClienteDatosRemoteHydrationRef.current = false;
      setClienteDatosSaving(false);
    }
  }, [
    clearClienteDatosLocalDraft,
    clienteDatos,
    clienteDatosMeta?.estado,
    clienteDatosRepo,
    currentUser?.email,
    direccionOpcional,
    operativo?.submittedToMesa,
    precal?.id,
    hasMontoAprobado,
    esReingresoActivo,
    montoAprobadoEditor,
    programaDb,
    perfilCapturaClienteDatos,
    requiereContactoMesa,
    telefonoCasaValue,
    loadExpediente,
    persistClienteDatosDraftNow,
    camposFaltantesClienteDatos,
  ]);

  if (currentUser === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100">
        <p className="text-gray-500">Cargando...</p>
      </div>
    );
  }
  if (!currentUser || currentUser.role !== "asesor") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100">
        <p className="text-gray-600">
          No has iniciado sesión como asesor.{" "}
          <Link href="/login" className="text-blue-600 underline">
            Ir a login
          </Link>
        </p>
      </div>
    );
  }

  if (precal === null) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="border-b border-gray-200 bg-white px-4 py-3">
          <div className="mx-auto flex max-w-6xl items-center justify-between">
            <Link
              href="/asesor"
              className="text-sm text-gray-500 hover:text-gray-700"
            >
              ← Volver al dashboard
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
          <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            {loadError ??
              (dataSupabase
                ? "Expediente no encontrado o no tienes permiso para verlo."
                : "Expediente no encontrado.")}
          </p>
          <Link href="/asesor" className="mt-4 inline-block">
            <Button variant="secondary">Volver al dashboard</Button>
          </Link>
        </main>
      </div>
    );
  }

  if (!precal) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100">
        <p className="text-gray-500">Cargando expediente...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link
            href="/asesor"
            className="text-sm text-gray-500 hover:text-gray-700"
          >
            ← Volver al dashboard
          </Link>
          <h1 className="text-lg font-semibold text-gray-900">
            ConCasa CRM · Expediente asesor
          </h1>
          {vigenciaDocumental &&
          typeof operativo?.etapaActual === "number" ? (
            (() => {
              const label = formatVigenciaDocumentalHeader(
                vigenciaDocumental,
                operativo.etapaActual,
              );
              return label ? (
                <span
                  data-testid="asesor-vigencia-documental-header"
                  className={`text-xs ${
                    vigenciaDocumental.vencido
                      ? "font-medium text-amber-800"
                      : "text-gray-500"
                  }`}
                >
                  {label}
                </span>
              ) : (
                <span />
              );
            })()
          ) : (
            <span />
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-600">
          <div className="flex flex-wrap items-start justify-between gap-2">
          <p>
            <span className="font-medium text-gray-900">Programa:</span>{" "}
            {precal.programa}
          </p>
          {process.env.NEXT_PUBLIC_SSV_PREVIEW_ENABLED==="true"&&dataSupabase&&precal.programa.trim().toLowerCase()==="subcuenta"&&!expedienteCancelado&&<Link href={"/asesor/ssv?origen="+encodeURIComponent(precal.id)} className="rounded-md bg-teal-800 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-900">Integrar recuperación SSV</Link>}
          {estadoEfectivo ? (
            <p className="w-full">
              <span className="font-medium text-gray-900">Estado actual:</span>{" "}
              <span
                data-testid="asesor-expediente-estado-principal"
                className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${estadoActualPres.className}`}
              >
                {estadoActualPres.label}
              </span>
            </p>
          ) : null}
            {muestraReingresoBadge ? (
              <ReingresoBadge
                count={reingresoManual?.count ?? 0}
                at={reingresoManual?.at ?? null}
                formatDateTime={formatDateTime}
              />
            ) : null}
          </div>
          <p>
            <span className="font-medium text-gray-900">NSS:</span> {precal.nss}
          </p>
          <p>
            <span className="font-medium text-gray-900">Cliente:</span>{" "}
            {precal.cliente_nombre || "—"}
          </p>
          <p>
            <span className="font-medium text-gray-900">Teléfono:</span>{" "}
            {precal.telefono_cliente || "—"}
          </p>
          <p>
            <span className="font-medium text-gray-900">Dirección:</span>{" "}
            {precal.direccion_opcional || "—"}
          </p>
          <p>
            <span className="font-medium text-gray-900">Asesor:</span>{" "}
            {precal.asesorId}
          </p>
          <p>
            <span className="font-medium text-gray-900">Creada:</span>{" "}
            {formatDateTime(precal.createdAt)}
          </p>
        </div>

        {loadError ? (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {loadError}
          </p>
        ) : null}

        {expedienteCancelado ? (
          <AsesorExpedienteCanceladoBanner
            cancelacion={cancelacionOperativa}
            formatDateTime={(iso) => (iso ? formatDateTime(iso) : "—")}
          />
        ) : null}

        {!expedienteCancelado ? (
          <AsesorCancelarExpedienteCard
            expedienteId={String(precal.id)}
            cicloEstado={operativo?.cicloEstado}
            dataModeSupabase={dataSupabase}
            onUpdated={() => void loadExpediente()}
          />
        ) : null}

        {!expedienteCancelado && dataSupabase && vigenciaDocumental ? (
          <AsesorVigenciaDocumentalPanel
            estado={vigenciaDocumental}
            onFocusDocs={() => {
              document
                .getElementById(ASESOR_SECCION_DOCS_ID)
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        ) : null}

        {!expedienteCancelado && dataSupabase && correccionDetalle ? (
          <AsesorCorreccionAccionablePanel
            detalle={correccionDetalle}
            estadoEfectivo={estadoEfectivo}
            resubmitting={correccionResubmitting}
            formatDateTime={formatDateTime}
            onFocusSection={(focusId) => {
              document.getElementById(focusId)?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }}
            onResubmit={handleReenviarCorreccionAMesa}
          />
        ) : !expedienteCancelado ? (
          <AsesorExpedienteEstadoActualBanner
            view={correccionView}
            onFocusSection={(focusId) => {
              document.getElementById(focusId)?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }}
          />
        ) : null}

        {correccionEnviadaOk ? (
          <p
            role="status"
            data-testid="asesor-correccion-enviada-ok"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          >
            Corrección enviada a Mesa
          </p>
        ) : null}

        {mostrarRechazoOperativoBanner ? (
          <div id={ASESOR_SECCION_OPERATIVO_ID}>
            <AsesorExpedienteRechazadoBanner
              motivo={operativo?.motivoRechazo}
              comentario={operativo?.comentarioRechazo}
              etapaActual={operativo?.etapaActual}
              dataModeSupabase={dataSupabase}
              expedienteId={String(precal.id)}
              hasActivityAfterRechazo={hasActivityAfterRechazoBanner}
              onReenviado={() => void loadExpediente()}
            />
          </div>
        ) : null}

        <AsesorReingresoPostBiometricosCard
          expedienteId={String(precal.id)}
          dataModeSupabase={dataSupabase}
          etapaActual={operativo?.etapaActual}
          subestado={operativo?.subestado}
          cicloEstado={operativo?.cicloEstado}
          reingreso={reingreso}
        />

        {dataSupabase ? (
          <>
            <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-600">
              <p className="text-sm font-semibold text-gray-900">
                Decisión del editor
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <p>
                  <span className="font-medium text-gray-900">Decisión:</span>{" "}
                  {editorDecisionLabel(editorDecision?.decision)}
                </p>
                <p>
                  <span className="font-medium text-gray-900">
                    {esMejoravit ? "Subcuenta de vivienda:" : "Monto aprobado:"}
                  </span>{" "}
                  {hasMontoAprobado && typeof editorDecision?.monto_aprobado === "number"
                    ? `$${editorDecision.monto_aprobado.toLocaleString("es-MX")}`
                    : "—"}
                </p>
                <p className="sm:col-span-2">
                  <span className="font-medium text-gray-900">Notas revisión:</span>{" "}
                  {editorDecision?.notas_revision?.trim() || "—"}
                </p>
              </div>
              {!operativo?.submittedToMesa && !expedienteCancelado ? (
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
                  <label className="flex-1 text-xs text-gray-600">
                    <span className="mb-1 block font-medium text-gray-900">
                      {esMejoravit ? "Subcuenta de vivienda (MXN)" : "Monto aprobado (MXN)"}
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={montoAprobadoInput}
                      onChange={(e) => {
                        setMontoAprobadoInput(e.target.value);
                        setMontoError(null);
                        setMontoExito(null);
                      }}
                      className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900"
                      placeholder="Ej. 250000"
                    />
                  </label>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={montoSaving}
                    onClick={() => void handleGuardarMontoAprobado()}
                  >
                    {montoSaving ? "Guardando…" : "Guardar monto"}
                  </Button>
                </div>
              ) : null}
              {montoExito ? (
                <p
                  role="status"
                  className="mt-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900"
                >
                  {montoExito}
                </p>
              ) : null}
              {montoError ? (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                >
                  {montoError}
                </p>
              ) : null}
              {!expedienteCancelado ? (
                <AsesorReprecalificacionActions
                  embedded
                  expedienteId={String(precal.id)}
                  nss={precal.nss}
                  clienteNombre={precal.cliente_nombre}
                  telefonoCliente={precal.telefono_cliente}
                  direccionOpcional={precal.direccion_opcional}
                  programaVigenteUi={precal.programa}
                  submittedToMesa={operativo?.submittedToMesa ?? false}
                  cicloEstado={operativo?.cicloEstado}
                  dataSupabase={dataSupabase}
                  reprecalificacionPendienteId={reprecalificacionPendienteId}
                  programaSolicitadoUi={programaSolicitadoPendiente}
                  montoAprobadoVigente={
                    typeof editorDecision?.monto_aprobado === "number"
                      ? editorDecision.monto_aprobado
                      : null
                  }
                  onCompleted={async () => {
                    await loadExpediente();
                    if (esCuentaAnette) {
                      window.setTimeout(() => {
                        forceClienteDatosOfficialReloadRef.current = true;
                        window.dispatchEvent(
                          new CustomEvent("expediente_cliente_datos_updated", {
                            detail: { expedienteId: String(precal.id) },
                          }),
                        );
                      }, 0);
                    }
                  }}
                />
              ) : null}
            </div>
            {!hasMontoAprobado ? (
              <div
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
              >
                {MSJ_ESPERA_MONTO_REVISOR}
              </div>
            ) : null}
            {esReingresoActivo ? (
              <div
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
              >
                <p className="font-semibold">Reingreso activo</p>
                <p className="mt-1 text-sm text-amber-950/90">
                  Puedes corregir nuevamente los Datos Generales y reemplazar los
                  documentos del expediente. Cuando termines, envíalo nuevamente a
                  Mesa.
                </p>
              </div>
            ) : null}
            {puedeMostrarReingresoCard ? (
              <div className="rounded-lg border border-violet-200 bg-violet-50/60 p-4 text-sm text-gray-700">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-violet-950">
                    Reingreso a Mesa
                  </p>
                  {muestraReingresoBadge ? (
                    <ReingresoBadge
                      count={reingresoManual?.count ?? 0}
                      at={reingresoManual?.at ?? null}
                      formatDateTime={formatDateTime}
                    />
                  ) : null}
                </div>
                <p className="mt-2 text-sm text-violet-950/90">
                  Envía este mismo expediente nuevamente a Mesa Control y márcalo
                  como REINGRESO.
                </p>
                {reingresoEnvioPendientes.length > 0 ? (
                  <div
                    role="status"
                    className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 whitespace-pre-line"
                  >
                    {formatReingresoEnvioPendientesMessage(reingresoEnvioPendientes)}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-emerald-800">
                    Requisitos listos para enviar como reingreso.
                  </p>
                )}
                {enviarMesaExito ? (
                  <p
                    role="status"
                    className="mt-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900"
                  >
                    {enviarMesaExito}
                  </p>
                ) : null}
                {reingresoError && !reingresoDialogOpen ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                  >
                    {reingresoError}
                  </p>
                ) : null}
                <div className="mt-3">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={reingresoSaving}
                    onClick={() => {
                      setReingresoError(null);
                      setReingresoDialogOpen(true);
                    }}
                  >
                    {reingresoSaving
                      ? "Enviando…"
                      : "Enviar como reingreso"}
                  </Button>
                </div>
              </div>
            ) : null}
            <div id={ASESOR_SECCION_DG_ID}>
            {dgCorreccionItem ? (
              <AsesorCorreccionSeccionDgBanner
                motivo={dgCorreccionItem.motivo}
                localStatus={dgCorreccionItem.local_status}
              />
            ) : null}
            <ExpedienteClienteDatosFormSection
              expedienteId={String(precal.id)}
              clienteDatos={clienteDatos}
              setClienteDatos={handleClienteDatosChange}
              direccionOpcional={direccionOpcional}
              setDireccionOpcional={handleDireccionOpcionalChange}
              clienteDatosMeta={clienteDatosMeta}
              clienteDatosSaving={clienteDatosSaving}
              clienteDatosLoading={clienteDatosLoading}
              clienteDatosSaved={clienteDatosSaved}
              clienteDatosError={clienteDatosError}
              localDraftSaved={clienteDatosLocalDraftSaved}
              localDraftRestored={clienteDatosLocalDraftRestored}
              hasUnsavedLocalChanges={clienteDatosHasUnsavedChanges}
              camposFaltantes={camposFaltantesClienteDatos}
              fieldErrors={clienteDatosFieldErrors}
              showFieldErrors={clienteDatosShowValidation}
              puedeIntegrar={puedeIntegrarAsesor}
              submittedToMesa={operativo?.submittedToMesa ?? false}
              esReingresoActivo={esReingresoActivo}
              dataSupabase
              alertaAccionDgActiva={
                dgCorreccionItem != null ||
                estadoEfectivo == null ||
                correccionView.showNecesitaPanel
              }
              correccionDgActiva={dgCorreccionItem != null}
              correccionDgUxState={correccionDetalle?.ux_state ?? null}
              formatDateTime={formatDateTime}
              onSave={handleSaveClienteDatos}
              esperaMontoMessage={MSJ_ESPERA_MONTO_REVISOR}
              montoAprobado={montoAprobadoEditor}
              programaDb={programaDb}
              cargoFijoCobro={cargoFijoCobro}
              onMontoMejoravitEdited={handleMontoMejoravitEdited}
              onMontoCalculadoEdited={handleMontoCalculadoEdited}
              advertenciaInscripcionInfonavit={advertenciaInscripcionInfonavit}
              capturaVariant={capturaVariantClienteDatos}
              showTelefonoCasa={requiereTelefonoCasa}
              requireTelefonoCasaContacto={requiereContactoMesa}
              telefonoCasaValue={telefonoCasaValue}
              telefonoCasaFieldError={telefonoCasaFieldError}
              onTelefonoCasaChange={handleTelefonoCasaChange}
              onDiscardLocalDraft={handleDiscardClienteDatosDraft}
              clasificacionPerfilMensaje={clasificacionPerfilMensaje}
              mostrarClabe={mostrarClabePaqueteNuevo}
              allowPrecalInfonavitEdit={esCuentaAnette}
            />
            </div>
            {esMejoravit && dataSupabase && precal?.id ? (
              <AsesorMontoMejoravitActualizadoSection
                expedienteId={String(precal.id)}
              />
            ) : null}
            {dataSupabase && precal?.id ? (
              <AsesorPagareSection
                expedienteId={String(precal.id)}
                etapaActual={operativo?.etapaActual ?? null}
              />
            ) : null}
            {dataSupabase && precal?.id ? (
              <AsesorMesaDocumentosSection expedienteId={String(precal.id)} />
            ) : null}
            {dataSupabase &&
            precal?.id &&
            shouldMountAsesorIntegracionOpcionalDedicado({
              actorPaqueteExternos,
              actorPaqueteResolved: actorPaqueteExternosResolved,
            }) ? (
              <AsesorEvidenciaSection
                expedienteId={String(precal.id)}
                canUpload={puedeEditarEvidencia}
                onUploaded={refreshArchivos}
              />
            ) : null}
            {dataSupabase &&
            precal?.id &&
            !esPaqueteNuevoSilvia &&
            shouldMountAsesorVigenciaDerechosForActor({
              actorPaqueteExternos,
              actorPaqueteResolved: actorPaqueteExternosResolved,
            }) ? (
              <AsesorVigenciaDerechosSection
                expedienteId={String(precal.id)}
                canUpload={puedeEditarVigenciaDerechos}
                onUploaded={refreshArchivos}
              />
            ) : null}
            {dataSupabase &&
            precal?.id &&
            shouldMountAsesorConstanciaSituacionFiscalForActor({
              actorPaqueteExternos,
              actorPaqueteResolved: actorPaqueteExternosResolved,
            }) ? (
              <AsesorConstanciaSituacionFiscalSection
                expedienteId={String(precal.id)}
                canUpload={puedeEditarConstanciaSituacionFiscal}
                onUploaded={refreshArchivos}
              />
            ) : null}
            {dataSupabase &&
            precal?.id &&
            SCOPED_EQUIPO_DOCUMENTO_UI.map((doc) => {
              const esObligatorio = tiposEnvioObligatorios.includes(doc.tipo);
              return shouldMountAsesorScopedEquipoDocumentoSection({
                expedienteId: String(precal.id),
                tipo: doc.tipo,
                tiposVisibles: tiposDocumentoVisibles,
                tiposYaEnChecklistObligatorios: tiposEnvioObligatorios,
              }) ? (
                <AsesorScopedEquipoDocumentoSection
                  key={doc.tipo}
                  expedienteId={String(precal.id)}
                  tipo={doc.tipo}
                  label={doc.label}
                  uploadHint={resolveScopedEquipoUploadHint({
                    label: doc.label,
                    esObligatorio,
                    maxBytes: doc.maxBytes,
                  })}
                  maxBytes={doc.maxBytes}
                  canUpload={puedeEditarScopedEquipoDocumento}
                  esObligatorio={esObligatorio}
                  onUploaded={refreshArchivos}
                />
              ) : null;
            })}
            {dataSupabase && precal?.id ? (
              <AsesorNotificacionDocumentoSection
                expedienteId={String(precal.id)}
                etapaActual={operativo?.etapaActual ?? null}
                onExpedienteUpdated={async () => {
                  await refreshArchivos();
                  await loadExpediente();
                }}
              />
            ) : null}
            {dataSupabase && precal?.id ? (
              <AsesorSolicitudDocumentoSection
                expedienteId={String(precal.id)}
                etapaActual={operativo?.etapaActual ?? null}
              />
            ) : null}
            <div
              id={ASESOR_SECCION_DOCS_ID}
              className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-600"
            >
              <p className="mt-1 text-xs text-gray-500">{MSJ_UPLOAD_FORMATO}</p>
              {archivosLoading ? (
                <p className="mt-2 text-xs text-gray-500">Cargando documentos…</p>
              ) : null}
              {archivosError ? (
                <p
                  role="alert"
                  className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                >
                  {archivosError}
                </p>
              ) : null}
              {!archivosLoading &&
              !archivosError &&
              integrationChecklistObligatorios &&
              integrationChecklistOpcionales ? (
                <>
                  <p className="mt-2 text-xs text-gray-600">
                    Progreso obligatorio: {integrationDocsPresentes} /{" "}
                    {tiposEnvioObligatorios.length} documentos (
                    {Math.round(
                      (integrationDocsPresentes /
                        Math.max(tiposEnvioObligatorios.length, 1)) *
                        100,
                    )}
                    %)
                  </p>
                  <AsesorIntegracionDocsUpload
                    expedienteId={String(precal?.id ?? "")}
                    checklistObligatorios={integrationChecklistObligatorios}
                    checklistOpcionales={integrationChecklistOpcionales}
                    archivosResumen={archivosResumen}
                    puedeIntegrar={puedeIntegrarAsesor}
                    submittedToMesa={operativo?.submittedToMesa ?? false}
                    esReingresoActivo={esReingresoActivo}
                    readOnlyOpcionalTipos={[]}
                    esperaRevisionMesa={correccionView.showEnviadaPanel}
                    onUploaded={refreshArchivosYCorreccion}
                  />
                </>
              ) : null}
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-600">
              <p className="text-sm font-semibold text-gray-900">Enviar a Mesa</p>
              <p className="mt-2 text-xs text-gray-500">{MSJ_ENVIO_MESA_REQUISITOS}</p>
              <ul className="mt-3 space-y-2 text-xs">
                <li
                  className={`inline-flex rounded-full border px-2.5 py-1 font-medium ${checklistClass(
                    hasMontoAprobado,
                  )}`}
                >
                  Monto aprobado: {checklistLabel(hasMontoAprobado)}
                </li>
                <li
                  className={`inline-flex rounded-full border px-2.5 py-1 font-medium ${checklistClass(
                    datosGeneralesCompletos,
                  )}`}
                >
                  Datos generales: {checklistLabel(datosGeneralesCompletos)}
                </li>
                <li
                  className={`inline-flex rounded-full border px-2.5 py-1 font-medium ${checklistClass(
                    documentosCompletos,
                  )}`}
                >
                  Documentos: {checklistLabel(documentosCompletos)}
                </li>
              </ul>
              {enviarMesaExito ? (
                <p
                  role="status"
                  className="mt-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900"
                >
                  {enviarMesaExito}
                </p>
              ) : null}
              {enviarMesaError ? (
                <div
                  role="alert"
                  className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  <p>{enviarMesaError}</p>
                  {enviarMesaCta === "reintentar_validacion" && !operativo?.submittedToMesa ? (
                    <Button
                      type="button"
                      variant="secondary"
                      className="mt-3"
                      disabled={!puedeEnviarAMesaSupabase || enviandoMesa}
                      onClick={() => void handleEnviarAMesaSupabase()}
                    >
                      {enviandoMesa ? "Reintentando…" : "Reintentar validación"}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              {operativo?.submittedToMesa ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <p
                    role="status"
                    className="inline-flex rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-medium text-green-900"
                  >
                    Enviado a Mesa
                  </p>
                </div>
              ) : (
                <div className="mt-3">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!puedeEnviarAMesaSupabase || enviandoMesa}
                    onClick={() => void handleEnviarAMesaSupabase()}
                  >
                    {enviandoMesa ? "Enviando a Mesa…" : "Enviar a Mesa"}
                  </Button>
                </div>
              )}
            </div>
            <AsesorSeguimientoOperativo
              etapaActual={operativo?.etapaActual ?? null}
              subestado={operativo?.subestado}
              submittedToMesa={operativo?.submittedToMesa ?? false}
              fechaEnvioMesa={operativo?.fechaEnvioMesa}
              updatedAt={operativo?.updatedAt}
              cicloEstado={operativo?.cicloEstado}
              origenMesa={operativo?.origenMesa}
              hasAcuseDoc={hasAcusePrincipalValido(archivosResumen)}
              hasNotificacionDoc={Boolean(
                archivosResumen?.some(
                  (r) =>
                    r.tipo_documento === "cliente_notificacion" &&
                    Boolean(r.id) &&
                    r.estatus_revision !== "faltante" &&
                    r.estatus_revision !== "rechazado",
                ),
              )}
              pagoConcasaResultado={operativo?.pagoConcasaResultado ?? null}
              pagoConcasaAt={operativo?.pagoConcasaAt ?? null}
              formatDateTime={formatDateTime}
            />
            {contingenciaItems.length > 0 ? (
              <div className="space-y-3" data-testid="asesor-contingencia-cards">
                {contingenciaItems.map((item) => (
                  <AgendaExtraordinaryRebookCard
                    key={item.contingency_item_id}
                    item={item}
                    onRebooked={() => {
                      void listContingenciaExpedienteAsesor(String(precal?.id)).then(setContingenciaItems).catch(() => undefined);
                      void loadExpediente();
                    }}
                  />
                ))}
              </div>
            ) : null}
            {canMountAgendaBiometricosUI() &&
            precal?.id &&
            !bloquearAgendaPorRechazoVigente ? (
              <AsesorAgendaBiometricosSupabaseGate
                expedienteId={String(precal.id)}
                submittedToMesa={operativo?.submittedToMesa ?? false}
                etapaActual={operativo?.etapaActual}
                fechaCita={operativo?.fechaCita}
                onUpdated={() => void loadExpediente()}
              />
            ) : null}
            {canMountAgendaBiometricosUI() &&
            precal?.id &&
            !bloquearAgendaPorRechazoVigente &&
            typeof operativo?.etapaActual === "number" &&
            operativo.etapaActual >= 6 &&
            operativo.etapaActual <= 7 ? (
              <AsesorAgendaInscripcionSupabaseGate
                expedienteId={String(precal.id)}
                embedded
                onUpdated={() => void loadExpediente()}
              />
            ) : null}
            {canMountAgendaBiometricosUI() &&
            precal?.id &&
            !bloquearAgendaPorRechazoVigente ? (
              <AsesorAgendaFirmasSupabaseGate
                expedienteId={String(precal.id)}
                submittedToMesa={operativo?.submittedToMesa ?? false}
                etapaActual={operativo?.etapaActual}
                fechaCita={operativo?.fechaCita}
                firmaAgendableDesde={operativo?.firmaAgendableDesde ?? null}
                acusePendienteSubir={
                  typeof operativo?.etapaActual === "number" &&
                  operativo.etapaActual >= 9 &&
                  !hasAcusePrincipalValido(archivosResumen)
                }
                onUpdated={() => void loadExpediente()}
              />
            ) : null}
            {isDataModeSupabase() &&
            precal?.id &&
            !expedienteCancelado &&
            !bloquearAgendaPorRechazoVigente ? (
              <div id={ASESOR_SECCION_RETENCION_ID}>
                <AsesorRetencionAcuseSupabaseGate
                  expedienteId={String(precal.id)}
                  submittedToMesa={operativo?.submittedToMesa ?? false}
                  etapaActual={operativo?.etapaActual}
                  fechaCita={operativo?.fechaCita}
                  archivosResumen={archivosResumen}
                  firmaAgendableDesde={operativo?.firmaAgendableDesde ?? null}
                  onUpdated={async () => {
                    await refreshArchivos();
                    await loadExpediente();
                  }}
                />
              </div>
            ) : null}
          </>
        ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(260px,300px)] lg:items-start">
          <div className="space-y-6">
            {!hasMontoAprobado ? (
              <div
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
              >
                {MSJ_ESPERA_MONTO_REVISOR}
              </div>
            ) : null}


            {esReingresoActivo ? (
              <div
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
              >
                <p className="font-semibold">Reingreso activo</p>
                <p className="mt-1 text-sm text-amber-950/90">
                  Puedes corregir nuevamente los Datos Generales y reemplazar los
                  documentos del expediente. Cuando termines, envíalo nuevamente a
                  Mesa.
                </p>
              </div>
            ) : null}
            {puedeMostrarReingresoCard ? (
              <div className="rounded-lg border border-violet-200 bg-violet-50/60 p-4 text-sm text-gray-700">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-violet-950">
                    Reingreso a Mesa
                  </p>
                  {muestraReingresoBadge ? (
                    <ReingresoBadge
                      count={reingresoManual?.count ?? 0}
                      at={reingresoManual?.at ?? null}
                      formatDateTime={formatDateTime}
                    />
                  ) : null}
                </div>
                <p className="mt-2 text-sm text-violet-950/90">
                  Envía este mismo expediente nuevamente a Mesa Control y márcalo
                  como REINGRESO.
                </p>
                {reingresoEnvioPendientes.length > 0 ? (
                  <div
                    role="status"
                    className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 whitespace-pre-line"
                  >
                    {formatReingresoEnvioPendientesMessage(reingresoEnvioPendientes)}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-emerald-800">
                    Requisitos listos para enviar como reingreso.
                  </p>
                )}
                {enviarMesaExito ? (
                  <p
                    role="status"
                    className="mt-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900"
                  >
                    {enviarMesaExito}
                  </p>
                ) : null}
                {reingresoError && !reingresoDialogOpen ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                  >
                    {reingresoError}
                  </p>
                ) : null}
                <div className="mt-3">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={reingresoSaving}
                    onClick={() => {
                      setReingresoError(null);
                      setReingresoDialogOpen(true);
                    }}
                  >
                    {reingresoSaving
                      ? "Enviando…"
                      : "Enviar como reingreso"}
                  </Button>
                </div>
              </div>
            ) : null}

            <div id={ASESOR_SECCION_DG_ID}>
            <ExpedienteClienteDatosFormSection
              expedienteId={String(precal.id)}
              clienteDatos={clienteDatos}
              setClienteDatos={handleClienteDatosChange}
              direccionOpcional={direccionOpcional}
              setDireccionOpcional={handleDireccionOpcionalChange}
              clienteDatosMeta={clienteDatosMeta}
              clienteDatosSaving={clienteDatosSaving}
              clienteDatosError={clienteDatosError}
              localDraftSaved={clienteDatosLocalDraftSaved}
              localDraftRestored={clienteDatosLocalDraftRestored}
              hasUnsavedLocalChanges={clienteDatosHasUnsavedChanges}
              camposFaltantes={camposFaltantesClienteDatos}
              fieldErrors={clienteDatosFieldErrors}
              showFieldErrors={clienteDatosShowValidation}
              puedeIntegrar={puedeIntegrarAsesor}
              submittedToMesa={operativo?.submittedToMesa ?? false}
              esReingresoActivo={esReingresoActivo}
              dataSupabase={false}
              alertaAccionDgActiva={
                estadoEfectivo == null || correccionView.showNecesitaPanel
              }
              formatDateTime={formatDateTime}
              onSave={handleSaveClienteDatos}
              esperaMontoMessage={MSJ_ESPERA_MONTO_REVISOR}
              montoAprobado={montoAprobadoEditor}
              programaDb={programaDb}
              cargoFijoCobro={cargoFijoCobro}
              onMontoMejoravitEdited={handleMontoMejoravitEdited}
              onMontoCalculadoEdited={handleMontoCalculadoEdited}
              advertenciaInscripcionInfonavit={advertenciaInscripcionInfonavit}
              capturaVariant={capturaVariantClienteDatos}
              showTelefonoCasa={requiereTelefonoCasa}
              requireTelefonoCasaContacto={requiereContactoMesa}
              telefonoCasaValue={telefonoCasaValue}
              telefonoCasaFieldError={telefonoCasaFieldError}
              onTelefonoCasaChange={handleTelefonoCasaChange}
              onDiscardLocalDraft={handleDiscardClienteDatosDraft}
              clasificacionPerfilMensaje={clasificacionPerfilMensaje}
              mostrarClabe={mostrarClabePaqueteNuevo}
            />
            </div>

            <SeguimientoOperativoMock
              asesorIntegracionHabilitada={hasMontoAprobado}
              contextPrecalId={String(precal.id)}
              contextClienteNombre={precal.cliente_nombre}
              contextTelefono={precal.telefono_cliente}
              contextPrograma={precal.programa}
              contextAsesorId={precal.asesorId}
              onEnviarAMesa={async (payload) => {
              if (!hasMontoAprobado) {
                window.alert(MSJ_ESPERA_MONTO_REVISOR);
                return false;
              }
              const camposFaltantes = getClienteDatosCamposFaltantes(clienteDatos, {
                montoAprobado: montoAprobadoEditor,
                direccionOpcional,
                programaDb,
                requireInfonavit: false,
                perfilCaptura: perfilCapturaClienteDatos,
                telefonoCasa: requiereContactoMesa ? telefonoCasaValue : undefined,
              });
              if (camposFaltantes.length > 0) {
                window.alert(
                  `Completa los datos del cliente antes de enviar a mesa:\n\n- ${camposFaltantes.join(
                    "\n- ",
                  )}`,
                );
                return false;
              }
              const datosPreparados = prepareClienteDatosForPerfilCapturaSave(
                clienteDatos,
                {
                  perfilCaptura: perfilCapturaClienteDatos,
                  official: clienteDatosOfficialRef.current,
                },
              );
              const validation = validateClienteDatos(datosPreparados, {
                montoAprobado: montoAprobadoEditor,
                direccionOpcional,
                programaDb,
                requireInfonavit: false,
                perfilCaptura: perfilCapturaClienteDatos,
                telefonoCasa: requiereContactoMesa ? telefonoCasaValue : undefined,
              });
              if (!validation.isValid) {
                setClienteDatosShowValidation(true);
                setClienteDatosFieldErrors(validation.errors);
                window.alert(formatClienteDatosValidationSummary(validation));
                return false;
              }
              if (!currentUser?.email) {
                window.alert("Sesión inválida.");
                return false;
              }
              const datosFormularioActuales =
                normalizeClienteDatosForSave(datosPreparados);
              const domicilioEnvio = resolveDireccionOpcionalForSave({
                programaDb,
                direccionOpcional,
                datos: datosFormularioActuales,
              });
              try {
                const saved = await clienteDatosRepo.save({
                  expedienteId: String(precal.id),
                  datos: datosFormularioActuales,
                  direccionOpcional: domicilioEnvio,
                  updatedBy: currentUser.email,
                  programaDb,
                  perfilCaptura: perfilCapturaClienteDatos,
                  origenMesa: operativo?.origenMesa,
                });
                setClienteDatosMeta({
                  estado: saved.estado,
                  comentarioRechazo: saved.comentarioRechazo,
                  validatedAt: saved.validatedAt,
                  validatedBy: saved.validatedBy,
                  rejectedAt: saved.rejectedAt,
                  rejectedBy: saved.rejectedBy,
                  updatedAt: saved.updatedAt,
                  updatedBy: saved.updatedBy,
                });
                const nombreGuardado = datosFormularioActuales.nombreCliente.trim();
                setPrecal((prev) =>
                  prev
                    ? {
                        ...prev,
                        cliente_nombre: nombreGuardado || prev.cliente_nombre,
                      }
                    : prev,
                );
                await loadExpediente();
                clearClienteDatosLocalDraft(String(precal.id));
              } catch (err) {
                const message =
                  err instanceof Error
                    ? err.message
                    : "No se pudo guardar los datos del cliente.";
                setClienteDatosError(message);
                window.alert(message);
                return false;
              }
              const checklist = await getChecklistDocumentos(String(payload.id), 1, {
                pendienteRevisionCuentaComoCompleto: true,
              });
              const faltantesCliente = filterChecklistDocumentoItemsPorOwnerRole(
                checklist.faltantes,
                "cliente",
              );
              if (faltantesCliente.length > 0) {
                alert(
                  `No puedes enviar a mesa: faltan documentos del cliente.\n\n- ${faltantesCliente
                    .map((x) => x.label)
                    .join("\n- ")}`,
                );
                return false;
              }
              await mockRepo.enviarAMesaWithPayload(String(payload.id), {
                cliente_nombre: payload.cliente_nombre,
                telefono_cliente: payload.telefono_cliente,
                programa: payload.programa,
                asesorNombre: payload.asesorNombre,
                fechaCita: payload.fechaCita ?? null,
                etapaActual: payload.etapaActual,
                subestado: payload.subestado,
                docs: payload.docs,
              });
              if (typeof window !== "undefined") {
                window.dispatchEvent(
                  new CustomEvent("expediente_enviado_a_mesa", {
                    detail: { expedienteId: String(payload.id) },
                  }),
                );
              }
              const enviado = await repo.getById(String(payload.id));
              if (!enviado?.operativo.submittedToMesa) {
                window.alert("No se pudo confirmar el envío a mesa de control.");
                return false;
              }
              setOperativo({
                etapaActual: enviado.operativo.etapaActual,
                subestado: enviado.operativo.subestado,
                fechaCita: enviado.operativo.fechaCita,
                updatedAt: enviado.operativo.updatedAt,
                motivoRechazo: enviado.operativo.motivoRechazo,
                comentarioRechazo: enviado.operativo.comentarioRechazo,
                submittedToMesa: enviado.operativo.submittedToMesa,
                firmaAgendableDesde: enviado.operativo.firmaAgendableDesde ?? null,
                pagoConcasaResultado: enviado.operativo.pagoConcasaResultado ?? null,
                pagoConcasaAt: enviado.operativo.pagoConcasaAt ?? null,
              });
              return true;
              }}
              initialSubmittedToMesa={operativo?.submittedToMesa ?? false}
              initialEtapaActualId={operativo?.etapaActual ?? undefined}
              initialSubestado={initialSubestado}
              initialMotivo={operativo?.motivoRechazo ?? undefined}
              initialComentarioRechazo={operativo?.comentarioRechazo ?? undefined}
              initialFechaCita={operativo?.fechaCita ?? undefined}
              initialUpdatedAt={operativo?.updatedAt ?? undefined}
            />
          </div>
          <aside className="lg:sticky lg:top-4 lg:self-start">
            <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
              <p className="text-sm font-semibold text-gray-900">
                Documentos requeridos
              </p>
              {!checklist ? (
                <p className="mt-2 text-xs text-gray-500">Cargando…</p>
              ) : (
                <>
                  {(() => {
                    const faltantesCliente = filterChecklistDocumentoItemsPorOwnerRole(
                      checklist.faltantes,
                      "cliente",
                    );
                    const completosCliente = filterChecklistDocumentoItemsPorOwnerRole(
                      checklist.completosLista,
                      "cliente",
                    );
                    const total = faltantesCliente.length + completosCliente.length;
                    const completos = completosCliente.length;
                    return (
                      <>
                        <p className="mt-2 text-xs text-gray-600">
                          Progreso: {completos} / {total} documentos completos (
                          {Math.round((completos / Math.max(1, total)) * 100)}%)
                        </p>
                        <ul className="mt-2 space-y-1 text-xs text-gray-800">
                          {completosCliente.map((it) => (
                            <li key={`ok-${it.tipo_documento}`} className="flex gap-2">
                              <span aria-hidden>🟢</span>
                              <span>{it.label}</span>
                            </li>
                          ))}
                          {faltantesCliente.map((it) => {
                            const obligatorio =
                              DOCUMENTO_CATALOGO_MAP[it.tipo_documento].obligatorio ??
                              "obligatorio";
                            return (
                              <li key={`miss-${it.tipo_documento}`} className="flex gap-2">
                                <span aria-hidden>
                                  {obligatorio === "opcional" ? "🟡" : "🔴"}
                                </span>
                                <span>{it.label}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </>
                    );
                  })()}
                </>
              )}
            </div>
            {canMountAgendaBiometricosUI() ? (
              <AgendaBiometricosCard
                expedienteId={String(precal.id)}
                submittedToMesa={operativo?.submittedToMesa ?? false}
                etapaActual={operativo?.etapaActual ?? null}
                subestado={operativo?.subestado}
                fechaCita={operativo?.fechaCita}
                repo={mockRepo}
                onUpdated={() => void loadExpediente()}
              />
            ) : null}
            <AgendaFirmasAsesorCard
              expedienteId={String(precal.id)}
              submittedToMesa={operativo?.submittedToMesa ?? false}
              etapaActual={operativo?.etapaActual ?? null}
              fechaCita={operativo?.fechaCita}
              repo={mockRepo}
              onUpdated={() => void loadExpediente()}
            />
          </aside>
        </div>
        )}
      </main>
      {enviandoMesa ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/40 px-4 backdrop-blur-[1px]"
          role="status"
          aria-live="assertive"
          aria-busy="true"
          data-testid="asesor-enviar-mesa-validando-rfc"
        >
          <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-2xl">
            <div
              className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-gray-200 border-t-blue-600"
              aria-hidden="true"
            />
            <p className="mt-5 text-lg font-semibold text-gray-900">
              Validando RFC
            </p>
            <p className="mt-2 text-sm leading-6 text-gray-600">
              Estamos validando el RFC antes de enviar el expediente a Mesa.
              Este proceso puede tardar unos segundos.
            </p>
            <p className="mt-3 text-xs font-medium text-gray-500">
              No cierres ni recargues esta pantalla.
            </p>
          </div>
        </div>
      ) : null}
      {reingresoDialogOpen ? (
        <ReingresoManualConfirmDialog
          saving={reingresoSaving}
          error={reingresoError}
          onCancel={() => {
            if (reingresoSaving) return;
            setReingresoDialogOpen(false);
            setReingresoError(null);
          }}
          onConfirm={handleConfirmarReingresoManual}
        />
      ) : null}
    </div>
  );
}

