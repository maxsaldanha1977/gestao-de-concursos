import { test } from "node:test";
import assert from "node:assert/strict";
import { countReportAlert, roomCountError, roomOccupancy, roomReport } from "../src/app/features/operations/models/room-counts.ts";

test("consolida as salas do mapa uma vez, inclusive salas em setores, e desconta as transferências", () => {
  const a = { type: "SALA", id: "a", name: "Sala 10", studentsPresent: 23, studentsAbsent: 2 };
  const b = { type: "SALA", id: "b", name: "Sala 2", studentsPresent: 10, studentsIncluded: 3, studentsTransferred: 1 };
  const staff = { type: "SALA_COORDENACAO", id: "c", studentsPresent: 30 };
  const floor = { name: "Térreo", spaces: [a, staff], sectors: [{ spaces: [a] }] };
  const venues = [{ name: "Escola", floors: [floor], buildings: [{ name: "A", floors: [
    floor, { name: "Térreo", sectors: [{ spaces: [b] }] },
  ] }] }];
  const report = roomReport(venues);
  assert.deepEqual(report.rows.map(r => r.id), ["b", "a"]);
  assert.deepEqual(report.totals, { present: 33, absent: 2, included: 3, transferred: 1, total: 37 });
  a.studentsPresent = 25;
  assert.equal(roomReport(venues).totals.total, 39);
});

test("não confunde a ausência de salas com uma sala zerada", () => {
  assert.equal(roomReport([]).rows.length, 0);
  const report = roomReport([{ name: "Local", floors: [{ name: "A", spaces: [{ type: "SALA", id: "a", name: "1" }] }] }]);
  assert.equal(report.rows.length, 1);
  assert.equal(report.totals.total, 0);
});

test("só confirma o relatório quando o WhatsApp confirma todos os envios", () => {
  assert.equal(countReportAlert({ status: "sent", sent: 1, total: 1 }).icon, "success");
  assert.equal(countReportAlert({ status: "unchanged" }).icon, "info");
  assert.equal(countReportAlert({ status: "pending", registered: 1, rooms: 2 }).icon, "info");
  assert.equal(countReportAlert({ status: "noRecipient" }).icon, "warning");
  assert.equal(countReportAlert({ status: "failed" }).icon, "warning");
  assert.match(countReportAlert({ status: "failed", sent: 1, total: 2 }).text, /1 de 2/);
});

test("inclusões e transferências não compensam divergências da lista inicial", () => {
  const counts = { studentsPresent: 26, studentsAbsent: 4, studentsIncluded: 3, studentsTransferred: 1 };
  assert.equal(roomCountError(30, counts), null);
  assert.equal(roomOccupancy(counts), 32);
  assert.match(roomCountError(29, counts), /somam 30/);
  assert.match(roomCountError(31, counts), /somam 30/);
  assert.match(roomCountError(30, { ...counts, studentsTransferred: 34 }), /transferências/);
  assert.equal(roomCountError(0, { studentsIncluded: 1 }), null);
});
