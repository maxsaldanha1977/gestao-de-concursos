import test from "node:test";
import assert from "node:assert/strict";
import { attendanceGroups } from "../src/app/features/operations/models/attendance-groups.ts";

test("listagem separa presença e falta sem contar confirmações de convite como presença", () => {
  const members = [
    { attendance: "NAO_REGISTRADO", rsvpConfirmedFor: "2026-12-20" },
    { attendance: "PRESENTE" }, { attendance: "FALTOU" }, {},
  ];
  const groupIds = () => Object.values(attendanceGroups(members)).map(group => group.map(m => members.indexOf(m)));
  assert.deepEqual(groupIds(), [[1], [2], [0, 3]]);
  members[0].attendance = "PRESENTE";
  members[1].attendance = "FALTOU";
  members[2].attendance = "NAO_REGISTRADO";
  assert.deepEqual(groupIds(), [[0], [1], [2, 3]]);
  assert.deepEqual(attendanceGroups([]), { present: [], absent: [], pending: [] });
});
