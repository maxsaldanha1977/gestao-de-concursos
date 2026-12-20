import test from "node:test";
import assert from "node:assert/strict";
import { attendanceGroups } from "../src/app/features/operations/models/attendance-groups.ts";

test("todos começam presentes, exceto faltas confirmadas", () => {
  const members = [
    { attendance: "NAO_REGISTRADO", rsvpConfirmedFor: "2026-12-20" },
    { attendance: "PRESENTE" }, { attendance: "FALTOU" }, {},
  ];
  const groupIds = () => Object.values(attendanceGroups(members)).map(group => group.map(m => members.indexOf(m)));
  assert.deepEqual(groupIds(), [[0, 1, 3], [2]]);
  members[0].attendance = "PRESENTE";
  members[1].attendance = "FALTOU";
  members[2].attendance = "NAO_REGISTRADO";
  assert.deepEqual(groupIds(), [[0, 2, 3], [1]]);
  assert.deepEqual(attendanceGroups([]), { present: [], absent: [] });
});
