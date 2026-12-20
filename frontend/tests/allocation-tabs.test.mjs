import test from "node:test";
import assert from "node:assert/strict";
import { allocationTabs } from "../src/app/features/operations/models/allocation-tabs.ts";

test("ambientes aparecem uma única vez, ordenados dentro da aba, e mudam de aba após realocação", () => {
  const spaces = ["PARTIAL", "EMPTY", "COMPLETE", "PARTIAL"].map((status, id) => ({ status, id }));
  const ids = () => allocationTabs(spaces).map(tab => tab.spaces.map(space => space.id));
  assert.deepEqual(ids(), [[2], [0, 3], [1]]);
  spaces[0].status = "COMPLETE";
  spaces[1].status = "PARTIAL";
  assert.deepEqual(ids(), [[0, 2], [1, 3], []]);
  assert.deepEqual(allocationTabs([]).map(tab => tab.spaces.length), [0, 0, 0]);
});
