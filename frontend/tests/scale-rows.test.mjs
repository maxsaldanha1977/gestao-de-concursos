import { test } from "node:test";
import assert from "node:assert/strict";
import { scaleRows } from "../src/app/features/operations/models/scale-rows.ts";

test("agrupa ambientes por andar e reinicia a contagem em cada prédio", () => {
  const sala = { name: "Sala 1", participants: ["Ana", "Bia"] };
  const corredor = { name: "Corredor", participants: [] };
  const a = scaleRows([
    { name: "Térreo", spaces: [sala, corredor] },
    { name: "1º andar", spaces: [corredor] },
  ]);
  const b = scaleRows([{ name: "Térreo", spaces: [sala] }]);
  assert.deepEqual(a.map(row => row.floorSpan), [2, 0, 1]);
  assert.deepEqual(b.map(row => row.floorSpan), [1]);
  assert.deepEqual(a[0].space.participants, ["Ana", "Bia"]);
  assert.deepEqual(a[1].space.participants, []);
});

test("reserva uma linha para andar vazio e identifica prédio sem andares", () => {
  assert.deepEqual(scaleRows([{ name: "Térreo", spaces: [] }]), [
    { floor: "Térreo", floorSpan: 1, space: null },
  ]);
  assert.deepEqual(scaleRows([]), []);
});
