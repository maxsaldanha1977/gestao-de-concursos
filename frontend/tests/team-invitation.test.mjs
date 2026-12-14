import { test } from "node:test";
import assert from "node:assert/strict";
import { invitationPreview } from "../src/app/features/operations/models/team-invitation.ts";

test("prévia individual usa a mesma oferta e o nome de cada pessoa", () => {
  const data = { template: "Olá, {{nome}}! Cargo: {{funcao}}", arrival: "06:30" };
  const job = { name: "Fiscal", payAmount: "150" };
  for (const name of ["Ana", "João"]) {
    const text = invitationPreview(data, job, name).replaceAll("\u00a0", " ");
    assert.equal(text, `Olá, ${name}! Cargo: Fiscal\n\nValor: R$ 150,00\nChegada da equipe: 06:30\n\n[link individual do convite]`);
  }
});
