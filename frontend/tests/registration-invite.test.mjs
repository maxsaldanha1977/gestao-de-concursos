import { test } from "node:test";
import assert from "node:assert/strict";
import { registrationInvite } from "../src/app/shared/registration-invite.ts";

test("o convite de pré-cadastro usa o nome e o formulário do coordenador", () => {
  assert.equal(registrationInvite("{{coordenador}} convida\n{{formulario}}", "Ana", "https://example.org"),
    "Ana convida\nhttps://example.org");
});

test("o link continua disponível quando o marcador é removido", () => {
  assert.equal(registrationInvite("Inscreva-se", "Ana", "https://example.org"), "Inscreva-se\n\nhttps://example.org");
});
