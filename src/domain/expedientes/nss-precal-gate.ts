import { z } from "zod";
import type { ExpedienteProgramaUi } from "./create-expediente.input";

/**
 * Status del gate RO `asesor_lookup_nss_precal_gate` (P155/P168/P169/P179).
 * P179: `blocked_other_asesor` solo si el expediente bloqueante tiene
 * `submitted_to_mesa=true`. Colaboración pre-Mesa ajena → `open_existing_pre_mesa`
 * para usar el mismo expediente sin crear un duplicado.
 * `reprecal_own_mesa` / `reprecal_change_programa` = expediente propio **activo**
 * (pre o post Mesa); se conservan por compat de `/asesor/nueva` y detalle.
 */
export const nssPrecalGateStatusSchema = z.enum([
  "ok_create",
  "open_existing_pre_mesa",
  "reprecal_own_mesa",
  "reprecal_change_programa",
  "blocked_other_asesor",
  "blocked_ssv_documented",
  "blocked_ambiguous",
  /** Legacy P155; el gate P168/P169 ya no lo emite para dueño elegible. */
  "blocked_programa_mismatch",
]);

export type NssPrecalGateStatus = z.infer<typeof nssPrecalGateStatusSchema>;

export const nssPrecalGateResultSchema = z.object({
  status: nssPrecalGateStatusSchema,
  message: z.string(),
  nss: z.string().optional(),
  programa: z.string().optional(),
  programa_actual: z.string().optional(),
  programa_solicitado: z.string().optional(),
  cambio_programa: z.boolean().optional(),
  expediente_id: z.string().uuid().optional().nullable(),
  asesor_nombre: z.string().optional().nullable(),
  reprecalificacion_pendiente_id: z.string().uuid().optional().nullable(),
});

export type NssPrecalGateResult = z.infer<typeof nssPrecalGateResultSchema>;

export const iniciarReprecalificacionResultSchema = z.object({
  ok: z.boolean(),
  idempotent: z.boolean().optional(),
  expediente_id: z.string().uuid(),
  intento_id: z.string().uuid(),
  status: z.string(),
  message: z.string(),
  programa: z.string().optional(),
  programa_solicitado: z.string().optional(),
  cambio_programa: z.boolean().optional(),
  cliente_nombre: z.string().optional(),
});

export type IniciarReprecalificacionResult = z.infer<
  typeof iniciarReprecalificacionResultSchema
>;

export type IniciarReprecalificacionInput = {
  programa: ExpedienteProgramaUi;
  nss: string;
  cliente_nombre: string;
  telefono_cliente: string;
  direccion_opcional: string;
  idempotency_key: string;
};

export const MSG_NSS_OWN_MESA_REPRECAL =
  "Este NSS ya tiene un expediente activo asignado a ti. Puedes volver a precalificarlo; el resultado se actualizará en el mismo expediente.";

export const MSG_NSS_CHANGE_PROGRAMA =
  "Puedes solicitar cambio de programa sobre el mismo expediente. El programa y monto vigentes no cambian hasta que el Editor apruebe.";

export const MSG_NSS_SSV_DOCUMENTED =
  "Este NSS ya tiene documentación cargada en Subcuenta de vivienda. Continúa con el expediente existente; no se puede crear otra precalificación de Subcuenta.";

export const MSG_NSS_OTHER_ASESOR =
  "Este NSS ya tiene un expediente activo asignado a otro asesor.";

export const MSG_NSS_AMBIGUOUS =
  "Este NSS requiere revisión administrativa porque tiene más de un expediente vigente.";

export const MSG_NSS_PROGRAMA_MISMATCH =
  "Este NSS ya tiene un expediente activo con otro programa. Usa el flujo de «Cambiar programa»; no se creará otro expediente.";

export const MSG_REPRECAL_CONFIRM =
  "Se guardará una nueva precalificación en el expediente existente. No se creará otro expediente.";

/** Mensaje UI canónico por status (no filtrar NSS completo en logs). */
export function messageForNssPrecalGateStatus(
  status: NssPrecalGateStatus,
  fallback?: string,
): string {
  switch (status) {
    case "reprecal_own_mesa":
      return MSG_NSS_OWN_MESA_REPRECAL;
    case "reprecal_change_programa":
      return MSG_NSS_CHANGE_PROGRAMA;
    case "blocked_ssv_documented":
      return MSG_NSS_SSV_DOCUMENTED;
    case "blocked_other_asesor":
      return MSG_NSS_OTHER_ASESOR;
    case "blocked_ambiguous":
      return MSG_NSS_AMBIGUOUS;
    case "blocked_programa_mismatch":
      return MSG_NSS_PROGRAMA_MISMATCH;
    case "open_existing_pre_mesa":
      return fallback?.trim() || "Este expediente todavía no se ha enviado a Mesa. Puedes abrirlo y trabajar con el asesor titular.";
    case "ok_create":
      return fallback?.trim() || "Puedes crear una nueva precalificación.";
    default:
      return fallback?.trim() || "No se pudo validar el NSS.";
  }
}

export function isNssPrecalGateBlocked(
  status: NssPrecalGateStatus,
): boolean {
  return (
    status === "blocked_ssv_documented" ||
    status === "blocked_other_asesor" ||
    status === "blocked_ambiguous" ||
    status === "blocked_programa_mismatch"
  );
}

/** Gate permite iniciar re-precal (mismo programa o cambio diferido). */
export function isNssPrecalGateReprecalAllowed(
  status: NssPrecalGateStatus,
): boolean {
  return (
    status === "reprecal_own_mesa" || status === "reprecal_change_programa"
  );
}

