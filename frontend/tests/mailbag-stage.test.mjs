import { test } from "node:test";
import assert from "node:assert/strict";
import { mailbagActionLabel, mailbagStage } from "../src/app/features/operations/models/mailbag-stage.ts";

const bag = (labelId, sent) => ({
  id: labelId, labelId, checks: [
    ...(sent ? [{ stage: "FECHAMENTO", volumeCode: sent }] : []),
    { stage: "ABERTURA", volumeCode: labelId },
  ],
});

test("cinco recebimentos e quatro envios geram listas independentes por código", () => {
  const bags = [bag("005/005", "001/004"), bag("002/005"), bag("001/005", "004/004"),
    bag("003/005", "002/004"), bag("004/005", "003/004")];
  const receipt = mailbagStage(bags, "ABERTURA");
  const dispatch = mailbagStage(bags, "FECHAMENTO");
  assert.equal(receipt.entries.length, 5);
  assert.equal(receipt.complete, true);
  assert.deepEqual(dispatch.entries.map(e => e.code), ["001/004", "002/004", "003/004", "004/004"]);
  assert.equal(dispatch.entries[0].bag.labelId, "005/005");
  assert.equal(dispatch.complete, true);
  assert.deepEqual(dispatch.available, []);
});

test("envio em andamento oferece apenas sacolas disponíveis e separa as correções", () => {
  const bags = [bag("001/002", "001/002"), bag("002/002")];
  bags[0].checks.push({ stage: "FECHAMENTO", id: "anterior" });
  const dispatch = mailbagStage(bags, "FECHAMENTO");
  assert.deepEqual(dispatch.available, [bags[1]]);
  assert.equal(dispatch.entries.length, 1);
  assert.equal(dispatch.entries[0].previous[0].id, "anterior");
  assert.deepEqual(mailbagStage(bags, "ABERTURA").entries[0].previous, []);
  assert.equal(mailbagStage([bags[1]], "FECHAMENTO").entries.length, 0);
});

test("inicia o envio após o último recebimento e termina com menos sacolas externas", () => {
  const bags = [];
  const action = () => mailbagActionLabel(mailbagStage(bags, "ABERTURA"), mailbagStage(bags, "FECHAMENTO"));
  assert.equal(action(), "Iniciar recebimento");
  bags.push(bag("001/003"), bag("002/003"));
  assert.equal(action(), "Registrar recebimento");
  bags.push(bag("003/003"));
  assert.equal(action(), "Iniciar envio");
  bags[2] = bag("003/003", "001/002");
  assert.equal(action(), "Registrar envio");
  bags[0] = bag("001/003", "002/002");
  assert.equal(action(), null);
});
