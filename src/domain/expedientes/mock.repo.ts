"use client";

import {
  mergeMesaControlInboxByLatestUpdated,
  readMesaControlInboxSafe,
} from "@/lib/mesaControlInboxMock";
import { origenMesaDesdeEmailAsesor } from "@/lib/asesorTipoMesaMock";
import { hasActiveFirmasBookingForCita } from "@/lib/agendaFirmasBookingsGuard";
import { getEffectiveMockRole } from "@/lib/mockUser";
import type { ExpedientesRepo } from "./repo";
import type { CreateExpedienteInput } from "./create-expediente.input";
import type { UpsertEditorDecisionInput } from "./upsert-editor-decision.input";
import type {
  RechazoOperativoInput,
  ReingresoElegibilidad,
} from "./reingreso-post-biometricos";
import type {
  CancelacionOperativaInput,
  ExpedienteCancelacionRow,
} from "./mesa-cancelacion-operativa";
import { deriveAsesorInboxEstadoEfectivoMock } from "./asesor-inbox-estado-efectivo";
import type { AsesorReenviarCorreccionResult } from "./asesor-correccion-detalle";
import {
  paginateSortedExpedientes,
  sortExpedientesByCreatedAtDesc,
  type ListForAsesorPaginatedOptions,
  type PaginatedExpedientesResult,
} from "./list-for-asesor-paginated";
import {
  normalizeMesaBandejaPageLimit,
  paginateMesaBandejaKeyset,
  type ListForMesaControlPaginatedQuery,
  type MesaBandejaPageItem,
  type PaginatedMesaBandejaResult,
} from "./list-for-mesa-control-paginated";
import {
  matchesEditorListSearch,
  normalizeEditorListPage,
  sortEditorListItems,
  type EditorListPage,
  type EditorListQuery,
} from "./editor-list-query";
import type { EditorReprecalMeta } from "./editor-reprecal-read-model";
import type {
  MesaMovimientoHistorialRow,
  MesaMovimientoInput,
  MesaMovimientoResultado,
} from "./mesa-movimiento-etapa";
import type {
  AsesorInboxSummaryResult,
  AsesorListExpedientesPageInput,
  AsesorListExpedientesPageResult,
} from "./asesor-inbox-rpc";
import {
  mockGetAsesorInboxSummary,
  mockListAsesorInboxPage,
} from "./asesor-inbox-mock";
import { hasPendingAsesorChanges } from "@/domain/expediente-archivos/derive-resumen-expediente-correccion";
import { matchesMesaCambiosSubfiltro } from "@/lib/mesaCambiosRevisionOrigenUi";
import { esDisponibleParaMesa } from "@/lib/mesaOpsUi";

function readMockSessionAsesorEmail(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("concasa_session");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { email?: string; role?: string };
    if (
      typeof parsed?.email === "string" &&
      parsed.email.trim() &&
      (parsed.role === "asesor" || !parsed.role)
    ) {
      return parsed.email.trim();
    }
    if (typeof parsed?.email === "string" && parsed.email.trim()) {
      return parsed.email.trim();
    }
  } catch {
    // ignore
  }
  return null;
}

export type EditorDecision = "pendiente" | "aprobado" | "no_cumple";
export type OperativoSubestado =
  | "pendiente"
  | "en_validacion_mesa"
  | "en_proceso"
  | "aprobado"
  | "rechazado";

export type ResultadoRealExpediente =
  | "pendiente_editor"
  | "no_cumple_editor"
  | "aprobado_editor"
  | "en_tramite"
  | "rechazado_mesa"
  /** P094: ciclo terminal; prioridad sobre rechazo recuperable. */
  | "cancelado";

/** Origen del expediente para reglas de Mesa (interno / externo). */
export type OrigenMesa = "interno" | "externo";

export function normalizeOrigenMesa(value: unknown): OrigenMesa | null {
  if (value === "interno" || value === "externo") return value;
  return null;
}

export interface ExpedienteMock {
  id: string;
  base: {
    programa: string;
    nss: string;
    cliente_nombre: string;
    telefono_cliente: string;
    direccion_opcional: string;
    asesorId: string;
    /** UUID `expedientes.asesor_id` (dueño); no el email de display. */
    asesorProfileId?: string | null;
    /** Nombre del perfil asesor (si disponible). */
    asesorNombre?: string | null;
    /** Email del perfil asesor (si disponible). */
    asesorEmail?: string | null;
    createdAt: string;
    /** Definido al enviar a mesa (inbox); `null` si aún no existe en datos persistidos. */
    origenMesa: OrigenMesa | null;
  };
  editorDecision: {
    decision: EditorDecision;
    monto_aprobado: number | null;
    notas_revision: string;
    /** P081: primera transición a aprobado (mock/supabase). */
    aprobadoAt?: string | null;
    /** P081: monto en la primera aprobación (inmutable). */
    montoAprobadoAlAprobar?: number | null;
    /** P083: primera transición a no_cumple (inmutable). */
    noCumpleAt?: string | null;
    /** P215: datos capturados por scraper Infonavit (auto-precalificar). */
    rfc_infonavit?: string | null;
    registro_patronal_infonavit?: string | null;
    empresa_infonavit?: string | null;
    advertencia_inscripcion?: string | null;
  };
  operativo: {
    etapaActual: number | null;
    subestado: OperativoSubestado | null;
    motivoRechazo: string | null;
    /** Comentario libre del rechazo operativo (separado del motivo categórico). */
    comentarioRechazo: string | null;
    fechaCita: string | null;
    updatedAt: string | null;
    submittedToMesa: boolean;
    fechaEnvioMesa: string | null;
    cicloEstado: string | null;
    /** P132: fecha local YYYY-MM-DD mínima para agendar firma; null = histórico sin gate. */
    firmaAgendableDesde?: string | null;
    /** P166: resultado operativo final Pago ConCasa (`pagado` | `no_pagado`). */
    pagoConcasaResultado?: "pagado" | "no_pagado" | null;
    pagoConcasaAt?: string | null;
    pagoConcasaBy?: string | null;
  };
  reingreso?: {
    expedienteAnteriorId: string | null;
    rechazoId: string | null;
    rechazoEtapa: number | null;
    rechazoMotivo: string | null;
    rechazoComentario: string | null;
    biometricosCondicion: string | null;
    biometricosRazon: string | null;
  };
  /** Reingreso manual del mismo expediente a Mesa (mig. 142). Independiente de P072. */
  reingresoManual?: {
    count: number;
    at: string | null;
    by: string | null;
  };
  /** P155: intento de re-precalificación pendiente de decisión editorial. */
  reprecalificacionPendienteId?: string | null;
  /** P164: snapshot del intento pendiente (programa vigente al iniciar vs solicitado). */
  reprecalificacionPendiente?: {
    programa: string;
    programaSolicitado: string;
  } | null;
  /** Hotfix 192: lote P130 mock. Sin gate de etapa. */
  asesorCambioLote?: {
    status: "borrador" | "pendiente_revision" | "revisado";
    submittedAt?: string | null;
  } | null;
}

/**
 * Deriva el "resultado real" del expediente, separando:
 * - decisión del editor: `editorDecision.decision`
 * - resultado operativo real: ciclo + `submittedToMesa` + `subestado`
 *
 * Regla mínima (prioridad):
 * 1. Si `ciclo_estado = cancelado` => cancelado (terminal; P094)
 * 2. Si enviado a mesa ∧ subestado rechazado ∧ ciclo activo => rechazado_mesa
 * 3. Si enviado a mesa y no rechazado recuperable => en_tramite
 * 4. Si no enviado a mesa => depende solo del editor
 */
export function deriveResultadoRealExpediente(exp: ExpedienteMock): ResultadoRealExpediente {
  if (exp.operativo.cicloEstado === "cancelado") {
    return "cancelado";
  }

  if (
    exp.operativo.submittedToMesa &&
    exp.operativo.subestado === "rechazado" &&
    (exp.operativo.cicloEstado == null || exp.operativo.cicloEstado === "activo")
  ) {
    return "rechazado_mesa";
  }

  if (exp.operativo.submittedToMesa) {
    return "en_tramite";
  }

  switch (exp.editorDecision.decision) {
    case "no_cumple":
      return "no_cumple_editor";
    case "pendiente":
      return "pendiente_editor";
    case "aprobado":
      return "aprobado_editor";
    default:
      return "pendiente_editor";
  }
}

/** Vista de negocio derivada solo de `editorDecision` (sin `monto_aprobado`). */
export type EstatusPrecalificacionVista = "pendiente" | "aprobado" | "rechazado";

export function estatusPrecalificacionDesdeEditor(
  ed: ExpedienteMock["editorDecision"],
): EstatusPrecalificacionVista {
  if (ed.decision === "no_cumple") return "rechazado";
  if (ed.decision === "pendiente") return "pendiente";
  return "aprobado";
}

/** El asesor solo puede integrar (datos, documentos, envío a mesa) con monto numérico > 0. */
export function asesorPuedeIntegrarTrasMontoRevisor(
  ed: ExpedienteMock["editorDecision"],
): boolean {
  return (
    typeof ed.monto_aprobado === "number" &&
    !Number.isNaN(ed.monto_aprobado) &&
    ed.monto_aprobado > 0
  );
}

type RawPrecalificacion = {
  id: string;
  programa?: string;
  nss?: string;
  cliente_nombre?: string;
  telefono_cliente?: string;
  direccion_opcional?: string;
  asesorId?: string;
  createdAt?: string;
};

type RawDecision = {
  idPrecal?: string;
  id?: string;
  decision?: EditorDecision | string;
  monto_aprobado?: number | null;
  notas_revision?: string;
};

type RawOperativoInbox = {
  id?: string;
  idPrecal?: string;
  etapaActual?: number | null;
  subestado?: OperativoSubestado | string | null;
  motivoRechazo?: string | null;
  comentarioRechazo?: string | null;
  fechaCita?: string | null;
  /** ISO del primer envío a mesa (`enviarAMesa`); se conserva en `updateOperativo`. */
  fechaEnvioMesa?: string | null;
  updatedAt?: string | null;
  submittedToMesa?: boolean;
  origenMesa?: OrigenMesa | string | null;
  [key: string]: unknown;
};

type UpdateDecisionPatch = Partial<{
  decision: EditorDecision;
  monto_aprobado: number | null;
  notas_revision: string;
}>;

type UpdateOperativoPatch = Partial<{
  etapaActual: number | null;
  subestado: OperativoSubestado | null;
  motivoRechazo: string | null;
  comentarioRechazo: string | null;
  fechaCita: string | null;
  updatedAt: string | null;
  submittedToMesa: boolean;
  pagoConcasaResultado: "pagado" | "no_pagado" | null;
  pagoConcasaAt: string | null;
  pagoConcasaBy: string | null;
}>;

type EnviarAMesaPayload = {
  cliente_nombre: string;
  telefono_cliente: string;
  programa: string;
  asesorNombre: string;
  /** Persistido en `mesa_control_inbox` al enviar; debe derivarse del asesor (p. ej. catálogo `tipoAsesor`). */
  origenMesa?: OrigenMesa | null;
  // Envío a mesa NO debe requerir cita. La cita se captura en mesa-control
  // en etapas específicas (3 y 9) y se persiste luego vía updateOperativo.
  fechaCita?: string | null;
  etapaActual?: number;
  subestado?: OperativoSubestado;
  docs?: unknown;
};

function safeParseArray(raw: string | null): unknown[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeDecision(value: unknown): EditorDecision {
  if (value === "aprobado" || value === "no_cumple" || value === "pendiente") {
    return value;
  }
  return "pendiente";
}

function normalizeSubestado(value: unknown): OperativoSubestado | null {
  if (value === undefined || value === null) return null;
  const raw = typeof value === "string" ? value.trim() : value;
  if (
    raw === "pendiente" ||
    raw === "en_validacion_mesa" ||
    raw === "en_proceso" ||
    raw === "aprobado" ||
    raw === "rechazado"
  ) {
    return raw;
  }
  return null;
}

/**
 * Etapa operativa efectiva al leer inbox / persistir `updateOperativo`.
 *
 * En `en_validacion_mesa` el envío a Mesa **no** avanza etapa: se conserva la persistida
 * (típicamente **1** Integración). Solo cuando Mesa aprueba y avanza (`en_proceso` / etapa 2+)
 * cambia el número guardado en inbox.
 */
export function etapaActualParaOperativo(
  etapaPersistida: number | null | undefined,
  subestadoNormalizado: OperativoSubestado | null,
): number | null {
  if (subestadoNormalizado === "en_validacion_mesa") {
    if (typeof etapaPersistida === "number" && etapaPersistida >= 2) {
      return etapaPersistida;
    }
    return 1;
  }
  return typeof etapaPersistida === "number" ? etapaPersistida : null;
}

/** Etapa a guardar al enviar a Mesa desde Integración (asesor): no saltar a Registro. */
export function etapaAlEnviarAMesaDesdeAsesor(
  etapaPrevia: number | null | undefined,
): number {
  if (typeof etapaPrevia === "number" && etapaPrevia >= 2) return etapaPrevia;
  return 1;
}

/** Clave estable para cruzar inbox ↔ precal (siempre string; no descarta number u otros tipos JSON). */
function getInboxKey(i: RawOperativoInbox): string | null {
  const tryKey = (v: unknown): string | null => {
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    return s === "" ? null : s;
  };
  return tryKey(i.idPrecal) ?? tryKey(i.id);
}

export class MockExpedientesRepo implements ExpedientesRepo {
  private readPrecalificaciones(): RawPrecalificacion[] {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage.getItem("precalificaciones_mock");
    const arr = safeParseArray(raw);
    const out: RawPrecalificacion[] = [];
    for (const item of arr) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const rid = obj.id;
      if (rid === undefined || rid === null) continue;
      if (typeof rid !== "string" && typeof rid !== "number") continue;
      out.push({
        id: String(rid),
        programa: typeof obj.programa === "string" ? obj.programa : "",
        nss: typeof obj.nss === "string" ? obj.nss : "",
        cliente_nombre: typeof obj.cliente_nombre === "string" ? obj.cliente_nombre : "",
        telefono_cliente: typeof obj.telefono_cliente === "string" ? obj.telefono_cliente : "",
        direccion_opcional:
          typeof obj.direccion_opcional === "string" ? obj.direccion_opcional : "",
        asesorId: typeof obj.asesorId === "string" ? obj.asesorId : "",
        createdAt:
          typeof obj.createdAt === "string" && obj.createdAt.trim() !== ""
            ? String(obj.createdAt)
            : new Date().toISOString(),
      });
    }
    return out;
  }

  private readDecisions(): RawDecision[] {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage.getItem("decisions_mock");
    const arr = safeParseArray(raw);
    return arr.filter(
      (d): d is RawDecision =>
        !!d &&
        typeof d === "object" &&
        (typeof (d as Record<string, unknown>).idPrecal === "string" ||
          typeof (d as Record<string, unknown>).id === "string")
    );
  }

  private buildDecisionMap(): Map<string, RawDecision> {
    const decisions = this.readDecisions();
    const map = new Map<string, RawDecision>();
    decisions.forEach((d) => {
      const key =
        typeof d.idPrecal === "string"
          ? d.idPrecal
          : typeof d.id === "string"
            ? d.id
            : null;
      if (!key) return;
      map.set(key, d);
    });
    return map;
  }

  private buildInboxMap(): Map<string, RawOperativoInbox> {
    const raw = readMesaControlInboxSafe() as RawOperativoInbox[];
    return mergeMesaControlInboxByLatestUpdated(raw) as Map<
      string,
      RawOperativoInbox
    >;
  }

  private toExpedienteMock(
    p: RawPrecalificacion,
    decMap: Map<string, RawDecision>,
    inboxMap: Map<string, RawOperativoInbox>,
  ): ExpedienteMock {
    const d = decMap.get(p.id);
    const op = inboxMap.get(p.id);
    const submittedToMesa =
      Boolean(op?.submittedToMesa) ||
      (typeof op?.fechaEnvioMesa === "string" && op.fechaEnvioMesa.trim() !== "");
    const origenMesaResolved =
      normalizeOrigenMesa(op?.origenMesa) ?? (submittedToMesa ? "interno" : null);
    return {
      id: p.id,
      base: {
        programa: p.programa ?? "",
        nss: p.nss ?? "",
        cliente_nombre: p.cliente_nombre ?? "",
        telefono_cliente: p.telefono_cliente ?? "",
        direccion_opcional: p.direccion_opcional ?? "",
        asesorId: p.asesorId ?? "",
        createdAt: p.createdAt ?? new Date().toISOString(),
        origenMesa: origenMesaResolved,
      },
      editorDecision: {
        decision: normalizeDecision(d?.decision),
        monto_aprobado:
          typeof d?.monto_aprobado === "number" ? d.monto_aprobado : null,
        notas_revision: typeof d?.notas_revision === "string" ? d?.notas_revision : "",
        aprobadoAt:
          typeof (d as { aprobado_at?: unknown } | undefined)?.aprobado_at === "string"
            ? String((d as { aprobado_at: string }).aprobado_at)
            : null,
        montoAprobadoAlAprobar:
          typeof (d as { monto_aprobado_al_aprobar?: unknown } | undefined)
            ?.monto_aprobado_al_aprobar === "number"
            ? Number((d as { monto_aprobado_al_aprobar: number }).monto_aprobado_al_aprobar)
            : null,
        noCumpleAt:
          typeof (d as { no_cumple_at?: unknown } | undefined)?.no_cumple_at === "string"
            ? String((d as { no_cumple_at: string }).no_cumple_at)
            : null,
      },
      operativo: {
        etapaActual: etapaActualParaOperativo(
          typeof op?.etapaActual === "number" ? op.etapaActual : null,
          normalizeSubestado(op?.subestado ?? "pendiente") ?? "pendiente",
        ),
        subestado:
          normalizeSubestado(op?.subestado ?? "pendiente") ?? "pendiente",
        motivoRechazo:
          typeof op?.motivoRechazo === "string" ? op.motivoRechazo : null,
        comentarioRechazo:
          typeof op?.comentarioRechazo === "string" ? op.comentarioRechazo : null,
        fechaCita: typeof op?.fechaCita === "string" ? op.fechaCita : null,
        updatedAt: typeof op?.updatedAt === "string" ? op.updatedAt : null,
        submittedToMesa,
        fechaEnvioMesa:
          typeof op?.fechaEnvioMesa === "string" ? op.fechaEnvioMesa : null,
        cicloEstado: null,
        pagoConcasaResultado:
          op?.pagoConcasaResultado === "pagado" || op?.pagoConcasaResultado === "no_pagado"
            ? op.pagoConcasaResultado
            : null,
        pagoConcasaAt:
          typeof op?.pagoConcasaAt === "string" ? op.pagoConcasaAt : null,
        pagoConcasaBy:
          typeof op?.pagoConcasaBy === "string" ? op.pagoConcasaBy : null,
      },
      reingresoManual: {
        count:
          typeof (p as unknown as { reingreso_manual_count?: unknown })
            .reingreso_manual_count === "number"
            ? Math.max(
                0,
                Math.floor(
                  Number(
                    (p as unknown as { reingreso_manual_count: number })
                      .reingreso_manual_count,
                  ),
                ),
              )
            : 0,
        at:
          typeof (p as unknown as { reingreso_manual_at?: unknown })
            .reingreso_manual_at === "string"
            ? String(
                (p as unknown as { reingreso_manual_at: string }).reingreso_manual_at,
              )
            : null,
        by:
          typeof (p as unknown as { reingreso_manual_by?: unknown })
            .reingreso_manual_by === "string"
            ? String(
                (p as unknown as { reingreso_manual_by: string }).reingreso_manual_by,
              )
            : null,
      },
    };
  }

  async listAll(): Promise<ExpedienteMock[]> {
    const pre = this.readPrecalificaciones();
    const decMap = this.buildDecisionMap();
    const inboxMap = this.buildInboxMap();
    return pre.map((p) => this.toExpedienteMock(p, decMap, inboxMap));
  }

  async listForAsesor(asesorId: string): Promise<ExpedienteMock[]> {
    const all = await this.listAll();
    return all.filter((e) => e.base.asesorId === asesorId);
  }

  async listForAsesorPaginated(
    asesorId: string,
    options: ListForAsesorPaginatedOptions,
  ): Promise<PaginatedExpedientesResult> {
    const mine = await this.listForAsesor(asesorId);
    const sorted = sortExpedientesByCreatedAtDesc(mine);
    return paginateSortedExpedientes(sorted, options);
  }

  /** B1 UI mock: filtra/pagina en memoria del asesor de sesión (sin listForAsesor en la UI). */
  async listAsesorInboxPage(
    input: AsesorListExpedientesPageInput,
  ): Promise<AsesorListExpedientesPageResult> {
    const email = readMockSessionAsesorEmail();
    if (!email) {
      throw new Error("asesor_list_expedientes_page: no autenticado");
    }
    const mine = await this.listForAsesor(email);
    return mockListAsesorInboxPage(mine, input);
  }

  async getAsesorInboxSummary(
    notifLimit?: number,
    _ownerAsesorId?: string | null,
    _precalificadorOrigenId?: string | null,
  ): Promise<AsesorInboxSummaryResult> {
    const email = readMockSessionAsesorEmail();
    if (!email) {
      throw new Error("asesor_inbox_summary: no autenticado");
    }
    const mine = await this.listForAsesor(email);
    return mockGetAsesorInboxSummary(mine, notifLimit);
  }

  async getAsesorInboxEstadoEfectivo(expedienteId: string): Promise<string | null> {
    const exp = await this.getById(expedienteId);
    if (!exp) return null;
    const resultado = deriveResultadoRealExpediente(exp);
    const categoria = exp.asesorCambioLote?.status === "pendiente_revision" &&
      exp.asesorCambioLote.submittedAt
      ? "correccion_enviada"
      : null;
    return deriveAsesorInboxEstadoEfectivoMock({
      resultadoReal: resultado,
      categoriaCorreccion: categoria,
    });
  }

  async getAsesorCorreccionDetalle(_expedienteId: string) {
    void _expedienteId;
    return null;
  }

  async getVigenciaDocumentalEstado(_expedienteId: string) {
    void _expedienteId;
    return null;
  }

  async reenviarCorreccionAMesa(_expedienteId: string): Promise<AsesorReenviarCorreccionResult> {
    void _expedienteId;
    throw new Error("reenviarCorreccionAMesa: solo disponible con Supabase");
  }

  async listForEditor(query: EditorListQuery): Promise<EditorListPage> {
    const { page, pageSize, from, to } = normalizeEditorListPage(
      query.page,
      query.pageSize,
    );
    const all = sortEditorListItems(await this.listAll());
    const filtered = all.filter((e) =>
      matchesEditorListSearch(e, query.search ?? ""),
    );
    return {
      items: filtered.slice(from, to + 1),
      total: filtered.length,
      page,
      pageSize,
      reprecalByExpedienteId: {},
    };
  }

  async listEditorReprecalMeta(
    _expedienteIds: readonly string[],
  ): Promise<{
    resolvedByExpedienteId: Readonly<Record<string, EditorReprecalMeta>>;
    pendingIntentoByExpedienteId: Readonly<
      Record<string, import("./editor-reprecal-read-model").EditorReprecalIntentoRow>
    >;
    intentos: readonly import("./editor-reprecal-read-model").EditorReprecalIntentoRow[];
  }> {
    void _expedienteIds;
    return {
      resolvedByExpedienteId: {},
      pendingIntentoByExpedienteId: {},
      intentos: [],
    };
  }

  async listForAdmin(): Promise<ExpedienteMock[]> {
    return this.listAll();
  }

  async createExpediente(input: CreateExpedienteInput): Promise<ExpedienteMock> {
    if (typeof window === "undefined") {
      throw new Error("createExpediente mock requiere entorno navegador.");
    }

    const id = String(
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `mock-${Date.now()}`,
    );
    const precal: RawPrecalificacion = {
      id,
      programa: input.programa,
      nss: input.nss.trim(),
      cliente_nombre: input.cliente_nombre.trim(),
      telefono_cliente: input.telefono_cliente.trim(),
      direccion_opcional: input.direccion_opcional.trim(),
      asesorId: input.asesorEmail.trim() || "mock",
      createdAt: new Date().toISOString(),
    };

    const raw = window.localStorage.getItem("precalificaciones_mock");
    const parsed = safeParseArray(raw);
    const without = parsed.filter((p) => {
      if (!p || typeof p !== "object") return true;
      const obj = p as Record<string, unknown>;
      return String(obj.id) !== id;
    });
    without.push(precal);
    window.localStorage.setItem("precalificaciones_mock", JSON.stringify(without));

    const created = await this.getById(id);
    if (!created) {
      throw new Error("No se pudo recuperar el expediente recién creado (mock).");
    }
    return created;
  }

  async lookupNssPrecalGate(
    nss: string,
    programa: CreateExpedienteInput["programa"],
  ): Promise<import("./nss-precal-gate").NssPrecalGateResult> {
    const all = await this.listAll();
    const nssNorm = nss.replace(/\D/g, "");
    const sessionEmail = readMockSessionAsesorEmail();
    const me = String(sessionEmail ?? "").trim().toLowerCase();
    const esSubcuenta = (value: string) => value.trim().toLowerCase() === "subcuenta";
    const isActivo = (e: (typeof all)[number]) =>
      esSubcuenta(String(e.base.programa ?? "")) === esSubcuenta(programa) &&
      e.base.nss.replace(/\D/g, "") === nssNorm &&
      e.operativo.cicloEstado !== "cancelado" &&
      (e.operativo.cicloEstado == null || e.operativo.cicloEstado === "activo");
    // P179: bloqueo solo post-Mesa (P049). Pre-Mesa ajeno → ok_create.
    const bloqueantes = all.filter(
      (e) => isActivo(e) && e.operativo.submittedToMesa === true,
    );
    if (bloqueantes.length > 1) {
      return {
        status: "blocked_ambiguous",
        message:
          "Este NSS requiere revisión administrativa porque tiene más de un expediente vigente.",
        nss: nssNorm,
        programa,
      };
    }
    if (bloqueantes.length === 1) {
      const exp = bloqueantes[0]!;
      const ownerEmail = String(exp.base.asesorId ?? "").trim().toLowerCase();
      if (me && ownerEmail && ownerEmail !== me) {
        return {
          status: "blocked_other_asesor",
          message:
            "Este NSS ya tiene un expediente activo asignado a otro asesor.",
          nss: nssNorm,
          programa,
        };
      }
      const vigente = String(exp.base.programa ?? "").trim();
      const solicitado = String(programa ?? "").trim();
      const same =
        vigente.toLowerCase() === solicitado.toLowerCase() ||
        vigente === solicitado;
      if (same) {
        return {
          status: "reprecal_own_mesa",
          message:
            "Este NSS ya tiene un expediente activo asignado a ti. Puedes volver a precalificarlo; el resultado se actualizará en el mismo expediente.",
          expediente_id: exp.id,
          nss: nssNorm,
          programa: vigente,
          programa_actual: vigente,
          programa_solicitado: solicitado,
          cambio_programa: false,
          reprecalificacion_pendiente_id:
            exp.reprecalificacionPendienteId ?? null,
        };
      }
      return {
        status: "reprecal_change_programa",
        message:
          "Puedes solicitar cambio de programa sobre el mismo expediente. El programa y monto vigentes no cambian hasta que el Editor apruebe.",
        expediente_id: exp.id,
        nss: nssNorm,
        programa: vigente,
        programa_actual: vigente,
        programa_solicitado: solicitado,
        cambio_programa: true,
        reprecalificacion_pendiente_id:
          exp.reprecalificacionPendienteId ?? null,
      };
    }
    // Sin post-Mesa: reutilizar propio pre-Mesa; ajeno pre-Mesa no bloquea.
    const propios = all
      .filter((e) => {
        if (!isActivo(e)) return false;
        const owner = String(e.base.asesorId ?? "").trim().toLowerCase();
        return Boolean(me && owner && owner === me);
      })
      .sort((a, b) => String(b.base.createdAt ?? "").localeCompare(String(a.base.createdAt ?? "")));
    const propioSame = propios.find((e) => {
      const vigente = String(e.base.programa ?? "").trim().toLowerCase();
      return vigente === String(programa ?? "").trim().toLowerCase();
    });
    if (propioSame) {
      const vigente = String(propioSame.base.programa ?? "").trim();
      return {
        status: "reprecal_own_mesa",
        message:
          "Este NSS ya tiene un expediente activo asignado a ti. Puedes volver a precalificarlo; el resultado se actualizará en el mismo expediente.",
        expediente_id: propioSame.id,
        nss: nssNorm,
        programa: vigente,
        programa_actual: vigente,
        programa_solicitado: String(programa ?? "").trim(),
        cambio_programa: false,
        reprecalificacion_pendiente_id:
          propioSame.reprecalificacionPendienteId ?? null,
      };
    }
    if (propios[0]) {
      const exp = propios[0];
      const vigente = String(exp.base.programa ?? "").trim();
      return {
        status: "reprecal_change_programa",
        message:
          "Puedes solicitar cambio de programa sobre el mismo expediente. El programa y monto vigentes no cambian hasta que el Editor apruebe.",
        expediente_id: exp.id,
        nss: nssNorm,
        programa: vigente,
        programa_actual: vigente,
        programa_solicitado: String(programa ?? "").trim(),
        cambio_programa: true,
        reprecalificacion_pendiente_id:
          exp.reprecalificacionPendienteId ?? null,
      };
    }
    return {
      status: "ok_create",
      message: "Puedes crear una nueva precalificación.",
      nss: nssNorm,
      programa,
      programa_solicitado: programa,
      cambio_programa: false,
    };
  }

  async iniciarReprecalificacion(
    input: import("./nss-precal-gate").IniciarReprecalificacionInput,
  ): Promise<import("./nss-precal-gate").IniciarReprecalificacionResult> {
    const gate = await this.lookupNssPrecalGate(input.nss, input.programa);
    if (
      (gate.status !== "reprecal_own_mesa" &&
        gate.status !== "reprecal_change_programa") ||
      !gate.expediente_id
    ) {
      throw new Error(gate.message);
    }
    const intentoId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `intento-${Date.now()}`;
    const cambio = Boolean(gate.cambio_programa);
    return {
      ok: true,
      idempotent: false,
      expediente_id: gate.expediente_id,
      intento_id: intentoId,
      status: "reprecal_pending",
      message: cambio
        ? "Se solicitó cambio de programa en el expediente existente. El programa y monto vigentes no cambian hasta que el Editor apruebe."
        : "Se guardó una nueva precalificación en el expediente existente. No se creó otro expediente.",
      programa: gate.programa_actual ?? gate.programa,
      programa_solicitado: gate.programa_solicitado ?? input.programa,
      cambio_programa: cambio,
      cliente_nombre: input.cliente_nombre.trim(),
    };
  }

  async listForMesa(): Promise<ExpedienteMock[]> {
    const all = await this.listAll();
    return all.filter((e) => e.operativo.submittedToMesa);
  }

  async listForMesaControl(): Promise<ExpedienteMock[]> {
    const mesa = await this.listForMesa();
    return mesa.filter((e) => {
      const ciclo = e.operativo.cicloEstado;
      return ciclo == null || ciclo === "activo" || ciclo === "cancelado";
    });
  }

  /**
   * P102 mock: filtra → ordena por fecha envío → keyset en memoria.
   * Sin categoría documental (correccion_*) salvo que el caller enriquezca fuera.
   */
  async listForMesaControlPaginated(
    query: ListForMesaControlPaginatedQuery,
  ): Promise<PaginatedMesaBandejaResult> {
    const all = await this.listForMesaControl();
    const q = (query.buscar ?? "").trim().toLowerCase();
    const qDigits = q.replace(/\D+/g, "");
    const origen = query.origen ?? "todos";

    const list = all.filter((e) => {
      const ciclo = e.operativo.cicloEstado ?? "activo";
      const etapa = e.operativo.etapaActual ?? 1;
      const sub = e.operativo.subestado ?? "pendiente";
      const origenMesa = e.base.origenMesa ?? "interno";

      if (origen === "interno" && origenMesa !== "interno") return false;
      if (origen === "externo" && origenMesa !== "externo") return false;

      if (q) {
        const nombre = e.base.cliente_nombre.toLowerCase();
        const tel = e.base.telefono_cliente.replace(/\D+/g, "");
        const nss = (e.base.nss ?? "").replace(/\D+/g, "");
        const hitNombre = nombre.includes(q);
        const hitTel = qDigits ? tel.includes(qDigits) : false;
        const hitNss =
          (qDigits && nss.includes(qDigits)) ||
          (e.base.nss ?? "").toLowerCase().includes(q);
        if (!hitNombre && !hitTel && !hitNss) return false;
      }

      if (typeof query.etapa === "number" && etapa !== query.etapa) return false;
      if (
        query.subestado &&
        query.subestado !== "todas" &&
        sub !== query.subestado
      ) {
        return false;
      }

      if (query.soloCitasHoy && query.todayYmd) {
        const fc = e.operativo.fechaCita ?? "";
        if (!fc.startsWith(query.todayYmd)) return false;
      }

      const quick = query.quickFilter;
      if (quick === "todos") {
        if (ciclo !== "activo") return false;
      } else if (quick === "nuevos") {
        if (ciclo !== "activo") return false;
        if (![1, 2].includes(etapa)) return false;
        if (!["pendiente", "en_validacion_mesa", "en_proceso"].includes(sub)) {
          return false;
        }
      } else if (quick === "en_proceso") {
        if (ciclo !== "activo" || sub !== "en_proceso") return false;
      } else if (quick === "correccion_enviada") {
        if (ciclo !== "activo") return false;
        if (
          !hasPendingAsesorChanges({
            loteStatus: e.asesorCambioLote?.status ?? null,
            submittedAt: e.asesorCambioLote?.submittedAt ?? null,
          })
        ) {
          return false;
        }
        if (
          !matchesMesaCambiosSubfiltro(
            "ADVISOR_UPDATE",
            query.cambiosSubfiltro ?? "todos",
          )
        ) {
          return false;
        }
      } else if (quick === "rechazos_cancelaciones") {
        const subf = query.rechazosSub ?? "rechazados";
        if (subf === "cancelados") {
          if (ciclo !== "cancelado") return false;
        } else if (!(sub === "rechazado" && ciclo === "activo")) {
          return false;
        }
      }

      // Ops sin mesa_ops en mock: solo todo_mesa / sin_asignar pasan; resto vacío.
      const ops = query.opsFilter;
      if (ops === "mi_bandeja" || ops === "en_trabajo" || ops === "en_espera_asesor") {
        return false;
      }
      if (ops === "sin_asignar") {
        const pending = hasPendingAsesorChanges({
          loteStatus: e.asesorCambioLote?.status ?? null,
          submittedAt: e.asesorCambioLote?.submittedAt ?? null,
        });
        const cambio = pending ? "ADVISOR_UPDATE_PENDING_REVIEW" : null;
        if (
          !esDisponibleParaMesa({
            id: e.id,
            cicloEstado: ciclo,
            subestado: sub,
            etapaActual: etapa,
            cambioRevisionEstado: cambio,
            resumenDocumental: pending ? "correccion_enviada" : null,
          })
        ) {
          return false;
        }
      }

      return true;
    });

    const withSort: MesaBandejaPageItem[] = list
      .map((e) => {
        const pendingAt =
          e.asesorCambioLote?.status === "pendiente_revision"
            ? e.asesorCambioLote.submittedAt?.trim() || ""
            : "";
        const sortTs =
          pendingAt ||
          e.operativo.fechaEnvioMesa?.trim() ||
          e.base.createdAt ||
          "1970-01-01T00:00:00.000Z";
        const pending = hasPendingAsesorChanges({
          loteStatus: e.asesorCambioLote?.status ?? null,
          submittedAt: e.asesorCambioLote?.submittedAt ?? null,
        });
        return {
          ...e,
          sortTs,
          categoriaResumen: pending
            ? ("correccion_enviada" as const)
            : null,
          opsHint: null,
          cambioRevisionOrigen: pending
            ? ("ADVISOR_UPDATE" as const)
            : null,
          cambioRequestType: null,
          cambioRequestAt: null,
          cambioRevisionEstado: pending
            ? ("ADVISOR_UPDATE_PENDING_REVIEW" as const)
            : null,
          cambioActionableAt: e.asesorCambioLote?.submittedAt ?? null,
          cambioBatchId: null,
        };
      })
      .sort((a, b) => {
        if (a.sortTs !== b.sortTs) return a.sortTs < b.sortTs ? -1 : 1;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });

    const page = paginateMesaBandejaKeyset(withSort, {
      limit: normalizeMesaBandejaPageLimit(query.limit),
      cursor: query.cursor,
    });

    const counts =
      query.includeCounts === false
        ? null
        : {
            correccionesEnviadas: all.filter((e) => {
              const ciclo = e.operativo.cicloEstado ?? "activo";
              return (
                ciclo === "activo" &&
                hasPendingAsesorChanges({
                  loteStatus: e.asesorCambioLote?.status ?? null,
                  submittedAt: e.asesorCambioLote?.submittedAt ?? null,
                })
              );
            }).length,
            correccionesSolicitadas: 0,
            otrasActualizaciones: all.filter((e) => {
              const ciclo = e.operativo.cicloEstado ?? "activo";
              return (
                ciclo === "activo" &&
                hasPendingAsesorChanges({
                  loteStatus: e.asesorCambioLote?.status ?? null,
                  submittedAt: e.asesorCambioLote?.submittedAt ?? null,
                })
              );
            }).length,
            nuevos: all.filter((e) => {
              const ciclo = e.operativo.cicloEstado ?? "activo";
              const etapa = e.operativo.etapaActual ?? 1;
              const sub = e.operativo.subestado ?? "pendiente";
              return (
                ciclo === "activo" &&
                [1, 2].includes(etapa) &&
                ["pendiente", "en_validacion_mesa", "en_proceso"].includes(sub)
              );
            }).length,
            enProceso: all.filter(
              (e) =>
                (e.operativo.cicloEstado ?? "activo") === "activo" &&
                e.operativo.subestado === "en_proceso",
            ).length,
            citasHoy: 0,
            rechazosCancelaciones: all.filter((e) => {
              const ciclo = e.operativo.cicloEstado ?? "activo";
              const sub = e.operativo.subestado ?? "pendiente";
              return (
                (sub === "rechazado" && ciclo === "activo") || ciclo === "cancelado"
              );
            }).length,
            rechazados: all.filter(
              (e) =>
                e.operativo.subestado === "rechazado" &&
                (e.operativo.cicloEstado ?? "activo") === "activo",
            ).length,
            cancelados: all.filter((e) => e.operativo.cicloEstado === "cancelado")
              .length,
            bloqueadosRechazados: all.filter(
              (e) =>
                e.operativo.subestado === "rechazado" &&
                (e.operativo.cicloEstado ?? "activo") === "activo",
            ).length,
            enValidacionMesa: all.filter(
              (e) =>
                (e.operativo.cicloEstado ?? "activo") === "activo" &&
                e.operativo.subestado === "en_validacion_mesa",
            ).length,
            enEsperaAsesor: 0,
            totalBandeja: all.filter(
              (e) => (e.operativo.cicloEstado ?? "activo") === "activo",
            ).length,
          };

    return {
      items: page.items,
      totalCount: withSort.length,
      hasMore: page.hasMore,
      nextCursor: page.nextCursor,
      counts,
    };
  }

  async getMesaBandejaCounts(input: {
    todayYmd: string | null;
    origen: string | null;
  }): Promise<import("./list-for-mesa-control-paginated").MesaBandejaServerCounts | null> {
    const page = await this.listForMesaControlPaginated({
      limit: 1,
      cursor: null,
      quickFilter: "todos",
      opsFilter: "todo_mesa",
      buscar: undefined,
      etapa: null,
      subestado: null,
      soloCitasHoy: false,
      todayYmd: input.todayYmd,
      origen: input.origen,
      includeCounts: true,
    });
    return page.counts;
  }

  async getById(id: string): Promise<ExpedienteMock | null> {
    const idNorm = String(id).trim();
    if (!idNorm) return null;
    const pre = this.readPrecalificaciones();
    const found = pre.find((p) => p.id === idNorm);
    if (!found) return null;
    const decMap = this.buildDecisionMap();
    const inboxMap = this.buildInboxMap();
    const expediente = this.toExpedienteMock(found, decMap, inboxMap);
    return expediente;
  }

  async updateDecision(id: string, patch: UpdateDecisionPatch): Promise<ExpedienteMock | null> {
    if (typeof window === "undefined") return null;

    const existing = this.readDecisions().find(
      (x) => (typeof x.idPrecal === "string" && x.idPrecal === id) || (typeof x.id === "string" && x.id === id),
    );

    const rawDec = window.localStorage.getItem("decisions_mock");
    const parsedDec = safeParseArray(rawDec);

    const without = parsedDec.filter((x) => {
      if (!x || typeof x !== "object") return false;
      const obj = x as Record<string, unknown>;
      const idPrecal = obj.idPrecal;
      const _id = obj.id;
      return !(idPrecal === id || _id === id);
    });

    const prevDecision = normalizeDecision(existing?.decision);
    const nextDecision = normalizeDecision(patch.decision ?? existing?.decision);
    const nextMonto =
      patch.monto_aprobado !== undefined
        ? patch.monto_aprobado
        : typeof existing?.monto_aprobado === "number"
          ? existing!.monto_aprobado
          : null;

    const prevAprobadoAt =
      typeof (existing as { aprobado_at?: unknown } | undefined)?.aprobado_at === "string"
        ? String((existing as { aprobado_at: string }).aprobado_at)
        : null;
    const prevMontoAlAprobar =
      typeof (existing as { monto_aprobado_al_aprobar?: unknown } | undefined)
        ?.monto_aprobado_al_aprobar === "number"
        ? Number((existing as { monto_aprobado_al_aprobar: number }).monto_aprobado_al_aprobar)
        : null;
    const prevNoCumpleAt =
      typeof (existing as { no_cumple_at?: unknown } | undefined)?.no_cumple_at === "string"
        ? String((existing as { no_cumple_at: string }).no_cumple_at)
        : null;

    const isFirstApproval =
      nextDecision === "aprobado" &&
      prevAprobadoAt == null &&
      prevDecision !== "aprobado";

    const isFirstNoCumple =
      nextDecision === "no_cumple" &&
      prevNoCumpleAt == null &&
      prevDecision !== "no_cumple";

    const entry = {
      idPrecal: id,
      decision: nextDecision,
      monto_aprobado: nextMonto,
      notas_revision:
        patch.notas_revision !== undefined
          ? patch.notas_revision
          : typeof existing?.notas_revision === "string"
            ? existing!.notas_revision
            : "",
      aprobado_at: isFirstApproval
        ? new Date().toISOString()
        : prevAprobadoAt,
      monto_aprobado_al_aprobar: isFirstApproval
        ? nextMonto
        : prevMontoAlAprobar,
      no_cumple_at: isFirstNoCumple
        ? new Date().toISOString()
        : prevNoCumpleAt,
    };

    without.unshift(entry);
    window.localStorage.setItem("decisions_mock", JSON.stringify(without));
    window.dispatchEvent(new Event("decisions_mock_updated"));

    return this.getById(id);
  }

  async upsertEditorDecision(
    expedienteId: string,
    input: UpsertEditorDecisionInput,
  ): Promise<ExpedienteMock> {
    const result = await this.updateDecision(expedienteId, {
      decision: input.decision,
      monto_aprobado: input.monto_aprobado,
      notas_revision: input.notas_revision ?? "",
    });

    if (!result) {
      throw new Error("Expediente no encontrado.");
    }

    return result;
  }

  async guardarBorradorReprecalificacion(
    expedienteId: string,
    input: { monto_aprobado: number | null; notas: string },
  ) {
    return {
      ok: true as const,
      expediente_id: expedienteId,
      intento_id: "00000000-0000-4000-8000-000000000099",
      decision: "pendiente" as const,
      monto_aprobado: input.monto_aprobado,
      notas_revision: input.notas ?? "",
    };
  }

  async asesorUpdateMontoAprobado(
    expedienteId: string,
    montoAprobado: number,
  ): Promise<ExpedienteMock> {
    const exp = await this.getById(expedienteId);
    if (!exp) {
      throw new Error("Expediente no encontrado.");
    }
    if (!Number.isFinite(montoAprobado) || montoAprobado <= 0) {
      throw new Error("El monto aprobado debe ser mayor a cero.");
    }

    const result = await this.updateDecision(expedienteId, {
      decision: exp.editorDecision.decision,
      monto_aprobado: montoAprobado,
      notas_revision: exp.editorDecision.notas_revision,
    });

    if (!result) {
      throw new Error("Expediente no encontrado.");
    }

    return result;
  }

  async updateOperativo(id: string, patch: UpdateOperativoPatch): Promise<ExpedienteMock | null> {
    if (typeof window === "undefined") return null;

    const idStr = String(id).trim();
    if (!idStr) return null;

    const inboxRaw = window.localStorage.getItem("mesa_control_inbox");
    const parsedInbox = safeParseArray(inboxRaw);

    const existing = (parsedInbox as RawOperativoInbox[]).find((x) => {
      if (!x) return false;
      const key = getInboxKey(x);
      return key === idStr;
    });

    const precal = this.readPrecalificaciones().find((p) => p.id === idStr);

    const nextEntry: RawOperativoInbox = existing
      ? { ...existing }
      : {
          id: idStr,
          idPrecal: idStr,
          cliente_nombre: precal?.cliente_nombre ?? "",
          telefono_cliente: precal?.telefono_cliente ?? "",
          programa: precal?.programa ?? "",
          asesorId: precal?.asesorId ?? "",
          asesorEmail: precal?.asesorId ?? "",
          asesorNombre: precal?.asesorId ?? "",
          origenMesa: origenMesaDesdeEmailAsesor(precal?.asesorId ?? null),
          tipoMesa: "interno",
          estadoEnvio: "pendiente",
          docs: undefined,
        };

    const nextUpdatedAt = patch.updatedAt ?? new Date().toISOString();

    const nextEtapaActual =
      patch.etapaActual !== undefined ? patch.etapaActual : nextEntry.etapaActual ?? null;

    const fechaCitaBase =
      patch.fechaCita !== undefined ? patch.fechaCita : nextEntry.fechaCita ?? null;

    // Regla: la cita solo es válida en las etapas donde se captura/usa.
    // - Biométricos: etapas 3 (captura) y 4 (agendada)
    // - Firma: etapas 9 (captura) y 10 (cita para firma)
    const shouldKeepFechaCita =
      nextEtapaActual != null && [3, 4, 9, 10].includes(nextEtapaActual);

    const merged: RawOperativoInbox = {
      ...nextEntry,
      id: idStr,
      idPrecal: idStr,
      etapaActual:
        nextEtapaActual,
      subestado:
        patch.subestado !== undefined ? patch.subestado : nextEntry.subestado ?? null,
      motivoRechazo:
        patch.motivoRechazo !== undefined ? patch.motivoRechazo : nextEntry.motivoRechazo ?? null,
      comentarioRechazo:
        patch.comentarioRechazo !== undefined
          ? patch.comentarioRechazo
          : nextEntry.comentarioRechazo ?? null,
      fechaCita:
        shouldKeepFechaCita ? fechaCitaBase : null,
      updatedAt: nextUpdatedAt,
      submittedToMesa:
        patch.submittedToMesa !== undefined
          ? patch.submittedToMesa
          : Boolean(nextEntry.submittedToMesa),
      pagoConcasaResultado:
        patch.pagoConcasaResultado !== undefined
          ? patch.pagoConcasaResultado
          : (nextEntry.pagoConcasaResultado as "pagado" | "no_pagado" | null | undefined) ??
            null,
      pagoConcasaAt:
        patch.pagoConcasaAt !== undefined
          ? patch.pagoConcasaAt
          : (nextEntry.pagoConcasaAt as string | null | undefined) ?? null,
      pagoConcasaBy:
        patch.pagoConcasaBy !== undefined
          ? patch.pagoConcasaBy
          : (nextEntry.pagoConcasaBy as string | null | undefined) ?? null,
      origenMesa:
        normalizeOrigenMesa(nextEntry.origenMesa) ?? "interno",
      tipoMesa:
        nextEntry.tipoMesa === "externo" ? "externo" : "interno",
      estadoEnvio:
        (patch.submittedToMesa !== undefined
          ? patch.submittedToMesa
          : Boolean(nextEntry.submittedToMesa))
          ? "enviado"
          : "pendiente",
    };

    const subFinal =
      normalizeSubestado(merged.subestado ?? "pendiente") ?? "pendiente";
    merged.subestado = subFinal;
    merged.etapaActual = etapaActualParaOperativo(
      merged.etapaActual,
      subFinal,
    );
    const keepCitaAfterEtapa =
      merged.etapaActual != null && [3, 4, 9, 10].includes(merged.etapaActual);
    merged.fechaCita = keepCitaAfterEtapa ? fechaCitaBase : null;

    /**
     * Firma (etapas 9–10): `fechaCita` solo si existe booking activo en `agenda_firmas_bookings_v1`
     * y el actor mock es `asesor` o `mesa_control_admin`. Evita bypass vía `updateOperativo` sin agenda de firmas.
     * Biométricos (3–4): sin esta restricción en este bloque.
     */
    const finalEtapa = merged.etapaActual;
    const finalCita = merged.fechaCita;
    if (
      finalEtapa != null &&
      [9, 10].includes(finalEtapa) &&
      typeof finalCita === "string" &&
      finalCita.trim() !== ""
    ) {
      const mockRole =
        typeof window !== "undefined" ? getEffectiveMockRole() : null;
      if (!(mockRole === "mesa_control_admin" || mockRole === "asesor")) {
        throw new Error(
          "Solo asesor o mesa_control_admin pueden asignar la cita de firma (etapas 9–10).",
        );
      }
      if (!hasActiveFirmasBookingForCita(idStr, finalCita)) {
        throw new Error(
          "La cita de firma requiere una reserva activa en agenda_firmas_bookings_v1 que coincida con la fecha y hora.",
        );
      }
    }

    const without = (parsedInbox as RawOperativoInbox[]).filter((x) => {
      if (!x) return false;
      const key = getInboxKey(x);
      return key !== idStr;
    });

    without.unshift(merged);
    window.localStorage.setItem("mesa_control_inbox", JSON.stringify(without));
    window.dispatchEvent(new Event("mesa_control_inbox_updated"));

    return this.getById(idStr);
  }

  /** Contrato P3E: delega al flujo mock con payload derivado del expediente. */
  async enviarAMesa(expedienteId: string): Promise<ExpedienteMock> {
    const exp = await this.getById(expedienteId);
    if (!exp) {
      throw new Error("Expediente no encontrado.");
    }

    const result = await this.enviarAMesaWithPayload(expedienteId, {
      cliente_nombre: exp.base.cliente_nombre,
      telefono_cliente: exp.base.telefono_cliente,
      programa: exp.base.programa,
      asesorNombre: exp.base.asesorId,
      etapaActual: exp.operativo.etapaActual ?? 1,
      subestado: "en_validacion_mesa",
    });

    if (!result) {
      throw new Error("No se pudo enviar a mesa de control.");
    }

    return result;
  }

  async enviarReingresoAMesa(expedienteId: string): Promise<ExpedienteMock> {
    if (typeof window === "undefined") {
      throw new Error("enviarReingresoAMesa mock requiere entorno navegador.");
    }
    const exp = await this.getById(expedienteId);
    if (!exp) {
      throw new Error("Expediente no encontrado.");
    }
    if (exp.operativo.cicloEstado === "cancelado") {
      throw new Error("El expediente está cancelado y no se puede reingresar.");
    }
    const idNorm = String(expedienteId).trim();
    const raw = window.localStorage.getItem("precalificaciones_mock");
    const parsed = safeParseArray(raw);
    const now = new Date().toISOString();
    let found = false;
    const next = parsed.map((p) => {
      if (!p || typeof p !== "object") return p;
      const obj = p as Record<string, unknown>;
      if (String(obj.id) !== idNorm) return p;
      found = true;
      const prev =
        typeof obj.reingreso_manual_count === "number"
          ? Math.max(0, Math.floor(obj.reingreso_manual_count))
          : 0;
      return {
        ...obj,
        reingreso_manual_count: prev + 1,
        reingreso_manual_at: now,
        reingreso_manual_by: exp.base.asesorId,
        submittedToMesa: true,
        fechaEnvioMesa: now,
        etapaActual: 1,
        subestado: "en_validacion_mesa",
      };
    });
    if (!found) {
      throw new Error("Expediente no encontrado.");
    }
    window.localStorage.setItem("precalificaciones_mock", JSON.stringify(next));

    const result = await this.enviarAMesaWithPayload(idNorm, {
      cliente_nombre: exp.base.cliente_nombre,
      telefono_cliente: exp.base.telefono_cliente,
      programa: exp.base.programa,
      asesorNombre: exp.base.asesorId,
      etapaActual: 1,
      subestado: "en_validacion_mesa",
    });
    if (!result) {
      throw new Error("No se pudo reingresar a mesa de control.");
    }
    return (await this.getById(idNorm)) ?? result;
  }

  async avanzarEtapaOperativa(
    expedienteId: string,
    _comentario?: string | null,
  ): Promise<ExpedienteMock> {
    void _comentario;
    const result = await this.updateOperativo(expedienteId, {
      etapaActual: 2,
      subestado: "en_proceso",
    });

    if (!result) {
      throw new Error("Expediente no encontrado.");
    }

    return result;
  }

  async decidirPagoConcasa(
    expedienteId: string,
    resultado: "pagado" | "no_pagado",
    _comentario?: string | null,
  ): Promise<ExpedienteMock> {
    void _comentario;
    if (resultado !== "pagado" && resultado !== "no_pagado") {
      throw new Error("Resultado de Pago ConCasa inválido.");
    }
    const current = await this.getById(expedienteId);
    if (!current) throw new Error("Expediente no encontrado.");
    if (current.operativo.etapaActual === 12) {
      if (current.operativo.pagoConcasaResultado === resultado) {
        return current;
      }
      throw new Error("El expediente ya tiene un resultado de Pago ConCasa distinto.");
    }
    if (current.operativo.etapaActual !== 11) {
      throw new Error("El expediente debe estar en Firmado (etapa 11).");
    }
    const result = await this.updateOperativo(expedienteId, {
      etapaActual: 12,
      subestado: "en_proceso",
      pagoConcasaResultado: resultado,
      pagoConcasaAt: new Date().toISOString(),
    });
    if (!result) throw new Error("Expediente no encontrado.");
    return result;
  }

  async mesaMoverEtapaOperativa(
    _expedienteId: string,
    _input: MesaMovimientoInput,
  ): Promise<MesaMovimientoResultado> {
    void _expedienteId;
    void _input;
    throw new Error(
      "El movimiento manual de Mesa solo está disponible en modo Supabase.",
    );
  }

  async listMesaMovimientos(
    _expedienteId: string,
  ): Promise<readonly MesaMovimientoHistorialRow[]> {
    void _expedienteId;
    return [];
  }

  async enviarAMesaWithPayload(
    id: string,
    payload: EnviarAMesaPayload,
  ): Promise<ExpedienteMock | null> {
    if (typeof window === "undefined") return null;

    const idStr = String(id).trim();
    if (!idStr) return null;

    const inboxRaw = window.localStorage.getItem("mesa_control_inbox");
    const parsedInbox = safeParseArray(inboxRaw);
    const existing = (parsedInbox as RawOperativoInbox[]).find((x) => {
      if (!x) return false;
      const key = getInboxKey(x);
      return key === idStr;
    });

    const precalRow = this.readPrecalificaciones().find((p) => p.id === idStr);
    const origenMesaResolved: OrigenMesa = "interno";

    const enviadoEn = new Date().toISOString();
    const nextEntry: RawOperativoInbox = {
      ...(existing ?? {}),
      id: idStr,
      idPrecal: idStr,
      cliente_nombre: payload.cliente_nombre,
      telefono_cliente: payload.telefono_cliente,
      programa: payload.programa,
      asesorId: precalRow?.asesorId ?? payload.asesorNombre ?? "",
      asesorEmail: precalRow?.asesorId ?? payload.asesorNombre ?? "",
      asesorNombre: payload.asesorNombre,
      etapaActual: payload.etapaActual ?? 1,
      subestado: "en_validacion_mesa",
      motivoRechazo: undefined,
      comentarioRechazo: null,
      // Al enviar, la cita no está capturada aún.
      fechaCita: payload.fechaCita ?? null,
      fechaEnvioMesa: enviadoEn,
      updatedAt: enviadoEn,
      submittedToMesa: true,
      estadoEnvio: "enviado",
      docs: payload.docs,
      origenMesa: origenMesaResolved,
      tipoMesa: "interno",
    };

    const without = (parsedInbox as RawOperativoInbox[]).filter((x) => {
      if (!x) return false;
      const key = getInboxKey(x);
      return key !== idStr;
    });

    without.unshift(nextEntry);
    window.localStorage.setItem("mesa_control_inbox", JSON.stringify(without));
    window.dispatchEvent(new Event("mesa_control_inbox_updated"));

    return this.getById(idStr);
  }

  async rechazarEtapaOperativa(
    _expedienteId: string,
    _input: RechazoOperativoInput,
  ): Promise<ExpedienteMock> {
    void _expedienteId;
    void _input;
    throw new Error(
      "El rechazo operativo con clasificación biométrica solo está disponible en modo Supabase.",
    );
  }

  async reactivarExpedienteRechazado(
    _expedienteId: string,
  ): Promise<ExpedienteMock> {
    void _expedienteId;
    throw new Error(
      "Corregir y reenviar a Mesa solo está disponible en modo Supabase.",
    );
  }

  async getRechazoOperativoAbierto(
    expedienteId: string,
  ): Promise<{
    abierto: boolean;
    rechazoId: string | null;
    rechazoAt: string | null;
  }> {
    const exp = await this.getById(String(expedienteId));
    if (!exp) {
      return { abierto: false, rechazoId: null, rechazoAt: null };
    }
    const abierto =
      exp.operativo.submittedToMesa === true &&
      exp.operativo.subestado === "rechazado" &&
      (exp.operativo.cicloEstado == null ||
        exp.operativo.cicloEstado === "activo");
    return {
      abierto,
      rechazoId: abierto ? `mock-rechazo-${exp.id}` : null,
      rechazoAt: abierto ? (exp.operativo.updatedAt ?? null) : null,
    };
  }

  async cancelarExpedienteOperativo(
    _expedienteId: string,
    _input: CancelacionOperativaInput,
  ): Promise<ExpedienteMock> {
    void _expedienteId;
    void _input;
    throw new Error(
      "La cancelación operativa solo está disponible en modo Supabase.",
    );
  }

  async cancelarExpedienteAsesor(
    _expedienteId: string,
    _input: CancelacionOperativaInput,
  ): Promise<ExpedienteMock> {
    void _expedienteId;
    void _input;
    throw new Error(
      "La cancelación del asesor solo está disponible en modo Supabase.",
    );
  }

  async getUltimaCancelacionOperativa(
    _expedienteId: string,
  ): Promise<ExpedienteCancelacionRow | null> {
    void _expedienteId;
    return null;
  }

  async getReingresoPostBiometricosElegibilidad(
    _expedienteId: string,
  ): Promise<ReingresoElegibilidad> {
    void _expedienteId;
    return {
      eligible: false,
      reason_code: "REENTRY_NO_CLASSIFIED_REJECTION",
      reason_message:
        "El reingreso post-biométricos solo está disponible en modo Supabase.",
      rechazo_id: null,
      biometricos_condicion: null,
      existing_child_id: null,
    };
  }

  async iniciarReingresoPostBiometricos(
    _expedienteAnteriorId: string,
    _nota?: string | null,
  ): Promise<ExpedienteMock> {
    void _expedienteAnteriorId;
    void _nota;
    throw new Error(
      "El reingreso post-biométricos solo está disponible en modo Supabase.",
    );
  }
}


