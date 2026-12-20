import test from "node:test";
import assert from "node:assert/strict";
import { attendanceGroups, isAttendanceDay } from "../src/app/features/operations/models/attendance-groups.ts";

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

test("ausência apenas na data da prova ou em dia adicional pelo horário de Brasília", () => {
  const event = { date: "2026-12-20T00:00:00Z", scheduleDetails: { additionalDays: [{ date: "2026-12-22" }] } };
  assert.equal(isAttendanceDay(event, new Date("2026-12-20T02:59:59Z")), false);
  assert.equal(isAttendanceDay(event, new Date("2026-12-20T03:00:00Z")), true);
  assert.equal(isAttendanceDay(event, new Date("2026-12-21T03:00:00Z")), false);
  assert.equal(isAttendanceDay(event, new Date("2026-12-22T18:00:00Z")), true);
  assert.equal(isAttendanceDay({}), false);
});
