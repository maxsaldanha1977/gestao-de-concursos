import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("../src/assets/termo-lgpd.js", import.meta.url), "utf8");
function render(data) {
  const contexto = {};
  const contato = { replaceChildren(name, link) { this.name = name; this.link = link; } };
  class BroadcastChannel {
    constructor(key) { assert.equal(key, "lgpd-1-2-3-4"); }
    postMessage(request) {
      assert.equal(request, "contact");
      this.onmessage({ data });
    }
    close() {}
  }
  runInNewContext(script, {
    location: { hash: "#1-2-3-4" }, window: { BroadcastChannel }, BroadcastChannel,
    setTimeout, clearTimeout, document: {
      getElementById: id => ({ contexto, contato })[id], createElement: () => ({}),
    },
  });
  return { contexto, contato };
}

test("cada equipe exibe o próprio nome e e-mail no termo", () => {
  for (const name of ["Ana", "Bia"]) {
    const email = name.toLowerCase() + "@example.org";
    const { contato } = render({ role: "participant", contact: { name, email } });
    assert.equal(contato.name, name + " · ");
    assert.equal(contato.link.textContent, email);
    assert.equal(contato.link.href, "mailto:" + email);
  }
});

test("o termo orienta o coordenador e não inventa contato em cadastro incompleto ou indisponível", () => {
  const draft = render({ role: "coordinator", contact: { name: "Ana", email: "" } });
  assert.match(draft.contexto.textContent, /aprovado/);
  assert.match(draft.contato.textContent, /Preencha/);
  assert.match(render({ role: "participant" }).contato.textContent, /Informe/);
  assert.match(render({ unavailable: true }).contato.textContent, /Não foi possível/);
});
