import { test } from "node:test";
import assert from "node:assert/strict";
import { invitationPreview, publicFormUrl } from "../src/app/features/operations/models/team-invitation.ts";

test("prévia individual usa a mesma oferta e o nome de cada pessoa", () => {
  const data = { template: "Olá, {{nome}}! Cargo: {{funcao}}", arrival: "06:30", formUrl: "https://forms.gle/abc" };
  const job = { name: "Fiscal", payAmount: "150" };
  for (const name of ["Ana", "João"]) {
    const text = invitationPreview(data, job, name).replaceAll("\u00a0", " ");
    assert.equal(text, `Olá, ${name}! Cargo: Fiscal\n\nValor: R$ 150,00\nChegada da equipe: 06:30`);
  }
});

test("o hiperlink abre somente formulários públicos e mantém parâmetros", () => {
  for (const url of ["https://forms.gle/abc", "https://docs.google.com/forms/d/e/abc/viewform?usp=sharing"]) {
    assert.equal(publicFormUrl(url), url);
  }
  for (const url of [undefined, "", "https://docs.google.com/forms/d/abc/edit", "https://example.org/abc", "javascript:void(0)"]) {
    assert.equal(publicFormUrl(url), null);
  }
});
