import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  MSG_NSS_AMBIGUOUS,
  MSG_NSS_CHANGE_PROGRAMA,
  MSG_NSS_OTHER_ASESOR,
  MSG_NSS_SSV_DOCUMENTED,
  MSG_NSS_OWN_MESA_REPRECAL,
  MSG_NSS_PROGRAMA_MISMATCH,
  iniciarReprecalificacionResultSchema,
  isNssPrecalGateBlocked,
  isNssPrecalGateReprecalAllowed,
  messageForNssPrecalGateStatus,
  nssPrecalGateResultSchema,
} from "./nss-precal-gate";

describe("nss-precal-gate P155/P164", () => {
  it("parsea gate reprecal_own_mesa (misma reprecal)", () => {
    const parsed = nssPrecalGateResultSchema.parse({
      status: "reprecal_own_mesa",
      message: MSG_NSS_OWN_MESA_REPRECAL,
      expediente_id: "8305e3e3-3e66-4d0a-96e6-baf161a3b55a",
      nss: "69149612827",
      programa: "mejoravit",
      programa_actual: "mejoravit",
      programa_solicitado: "mejoravit",
      cambio_programa: false,
      reprecalificacion_pendiente_id: null,
    });
    assert.equal(parsed.status, "reprecal_own_mesa");
    assert.equal(parsed.programa_solicitado, "mejoravit");
    assert.equal(parsed.cambio_programa, false);
    assert.equal(isNssPrecalGateReprecalAllowed(parsed.status), true);
  });

  it("parsea gate reprecal_change_programa", () => {
    const parsed = nssPrecalGateResultSchema.parse({
      status: "reprecal_change_programa",
      message: MSG_NSS_CHANGE_PROGRAMA,
      expediente_id: "8305e3e3-3e66-4d0a-96e6-baf161a3b55a",
      nss: "69149612827",
      programa: "mejoravit",
      programa_actual: "mejoravit",
      programa_solicitado: "compro_tu_casa",
      cambio_programa: true,
      reprecalificacion_pendiente_id: null,
    });
    assert.equal(parsed.status, "reprecal_change_programa");
    assert.equal(parsed.programa_actual, "mejoravit");
    assert.equal(parsed.programa_solicitado, "compro_tu_casa");
    assert.equal(parsed.cambio_programa, true);
    assert.equal(isNssPrecalGateBlocked(parsed.status), false);
    assert.equal(isNssPrecalGateReprecalAllowed(parsed.status), true);
  });

  it("mensajes canónicos por status", () => {
    assert.equal(
      messageForNssPrecalGateStatus("blocked_other_asesor"),
      MSG_NSS_OTHER_ASESOR,
    );
    assert.equal(
      messageForNssPrecalGateStatus("blocked_ambiguous"),
      MSG_NSS_AMBIGUOUS,
    );
    assert.equal(
      messageForNssPrecalGateStatus("blocked_programa_mismatch"),
      MSG_NSS_PROGRAMA_MISMATCH,
    );
    assert.equal(
      messageForNssPrecalGateStatus("reprecal_own_mesa"),
      MSG_NSS_OWN_MESA_REPRECAL,
    );
    assert.equal(
      messageForNssPrecalGateStatus("reprecal_change_programa"),
      MSG_NSS_CHANGE_PROGRAMA,
    );
  });

  it("Subcuenta documentada: mensaje específico y no permite reprecalificar", () => {
    const result = nssPrecalGateResultSchema.parse({ status: "blocked_ssv_documented", message: MSG_NSS_SSV_DOCUMENTED });
    assert.equal(isNssPrecalGateBlocked(result.status), true);
    assert.equal(isNssPrecalGateReprecalAllowed(result.status), false);
    assert.equal(messageForNssPrecalGateStatus(result.status), MSG_NSS_SSV_DOCUMENTED);
  });

  it("isNssPrecalGateBlocked", () => {
    assert.equal(isNssPrecalGateBlocked("ok_create"), false);
    assert.equal(isNssPrecalGateBlocked("reprecal_own_mesa"), false);
    assert.equal(isNssPrecalGateBlocked("reprecal_change_programa"), false);
    assert.equal(isNssPrecalGateBlocked("blocked_other_asesor"), true);
    assert.equal(isNssPrecalGateBlocked("blocked_ambiguous"), true);
    assert.equal(isNssPrecalGateBlocked("blocked_programa_mismatch"), true);
  });

  it("P179: ok_create no es blocked UI (otro asesor pre-Mesa)", () => {
    assert.equal(isNssPrecalGateBlocked("ok_create"), false);
    assert.equal(
      messageForNssPrecalGateStatus("ok_create"),
      "Puedes crear una nueva precalificación.",
    );
    assert.equal(isNssPrecalGateReprecalAllowed("ok_create"), false);
  });

  it("pre-Mesa compartido parsea dueño y expediente sin habilitar re-precal", () => {
    const result = nssPrecalGateResultSchema.parse({
      status: "open_existing_pre_mesa",
      expediente_id: "48814376-7d80-4c95-b4f7-2c0c620084c0",
      asesor_nombre: "ERIKA ALCOCER",
      message: "Puedes trabajar el mismo expediente.",
    });
    assert.equal(result.asesor_nombre, "ERIKA ALCOCER");
    assert.equal(isNssPrecalGateBlocked(result.status), false);
    assert.equal(isNssPrecalGateReprecalAllowed(result.status), false);
  });

  it("P179: post-Mesa other sigue blocked UI", () => {
    assert.equal(isNssPrecalGateBlocked("blocked_other_asesor"), true);
    assert.equal(
      messageForNssPrecalGateStatus("blocked_other_asesor"),
      MSG_NSS_OTHER_ASESOR,
    );
  });

  it("P179: own reprecal UI intacta", () => {
    assert.equal(isNssPrecalGateReprecalAllowed("reprecal_own_mesa"), true);
    assert.equal(
      isNssPrecalGateReprecalAllowed("reprecal_change_programa"),
      true,
    );
    assert.equal(isNssPrecalGateBlocked("reprecal_own_mesa"), false);
  });

  it("P179 mig 176: bloqueo solo submitted_to_mesa=true", () => {
    const mig = readFileSync(
      join(
        process.cwd(),
        "supabase/migrations/176_nss_block_only_after_mesa.sql",
      ),
      "utf8",
    );
    assert.match(mig, /submitted_to_mesa = true/);
    assert.match(mig, /P179/);
    assert.match(mig, /blocked_other_asesor/);
    assert.match(mig, /ok_create/);
    assert.doesNotMatch(mig, /ALTER TABLE/);
  });

  it("parsea resultado iniciar reprecal con cambio_programa", () => {
    const same = iniciarReprecalificacionResultSchema.parse({
      ok: true,
      idempotent: false,
      expediente_id: "8305e3e3-3e66-4d0a-96e6-baf161a3b55a",
      intento_id: "11111111-1111-4111-8111-111111111111",
      status: "reprecal_pending",
      message: "Se guardó una nueva precalificación en el expediente existente.",
      programa: "mejoravit",
      programa_solicitado: "mejoravit",
      cambio_programa: false,
    });
    assert.equal(same.cambio_programa, false);
    assert.equal(same.programa_solicitado, "mejoravit");

    const change = iniciarReprecalificacionResultSchema.parse({
      ok: true,
      idempotent: false,
      expediente_id: "8305e3e3-3e66-4d0a-96e6-baf161a3b55a",
      intento_id: "22222222-2222-4222-8222-222222222222",
      status: "reprecal_pending",
      message: "Se solicitó cambio de programa en el expediente existente.",
      programa: "mejoravit",
      programa_solicitado: "compro_tu_casa",
      cambio_programa: true,
    });
    assert.equal(change.cambio_programa, true);
    assert.equal(change.programa, "mejoravit");
    assert.equal(change.programa_solicitado, "compro_tu_casa");
  });
});

