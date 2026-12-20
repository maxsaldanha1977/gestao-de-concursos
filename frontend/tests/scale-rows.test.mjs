import { test } from "node:test";
import assert from "node:assert/strict";
import { scaleRows } from "../src/app/features/operations/models/scale-rows.ts";

const complete = { name: "Sala 1", participants: ["Ana", "Bia"] };
const partial = { name: "Sala 2", participants: ["Caio"] };
const empty = { name: "Corredor", participants: [] };

test("imprime apenas ambientes com equipe e recalcula o agrupamento por andar", () => {
  const rows = scaleRows([
    { name: "Térreo", spaces: [empty, complete, empty, partial] },
    { name: "1º andar", spaces: [empty] },
    { name: "2º andar", spaces: [partial] },
  ]);
  assert.deepEqual(rows, [
    { floor: "Térreo", floorSpan: 2, space: complete },
    { floor: "Térreo", floorSpan: 0, space: partial },
    { floor: "2º andar", floorSpan: 1, space: partial },
  ]);
});

test("não reserva linhas para prédios ou andares sem alocação", () => {
  assert.deepEqual(scaleRows([{ name: "Térreo", spaces: [] }, { name: "1º andar", spaces: [empty] }]), []);
  assert.deepEqual(scaleRows([]), []);
});
