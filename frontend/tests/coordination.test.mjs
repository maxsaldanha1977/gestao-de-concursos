import { test } from "node:test";
import assert from "node:assert/strict";
import { coordinationPlan, executionPlan, stepSettings } from "../src/app/features/operations/models/coordination.ts";

const steps = plan => plan.flatMap(group => group.phases.flatMap(phase => phase.steps));

test("o modelo preserva a sequência do manual e separa as conferências dos dois turnos", () => {
  const plan = coordinationPlan({ date: "2026-11-29" }, 0);
  assert.deepEqual(plan.map(group => group.name), ["Preparação", "Manhã", "Tarde", "Devolução"]);
  for (const [index, hours] of [[1, "07:35"], [2, "14:05"]]) {
    const prefix = index === 1 ? "d2026-11-29-am-" : "d2026-11-29-pm-";
    const phases = plan.slice(1, 3).flatMap(group => group.phases).filter(p => p.prefix.startsWith(prefix));
    assert.deepEqual(phases.map(phase => phase.key), [
      "ready", "entry", "gates", "open", "start", "monitor", "leave", "booklet", "end", "extra", "review", "pack",
    ]);
    assert.equal(phases[3].time, hours + " · manual");
    assert.equal(phases[3].steps[0].key.endsWith("-open-0"), true);
  }
  const items = steps(plan);
  assert.equal(new Set(items.map(item => item.key)).size, items.length);
  assert.ok(items.length <= 200);
  for (const item of items) {
    assert.match(item.key, /^[a-z0-9-]{1,80}$/);
    assert.ok(item.description.length <= 500);
  }
});

test("um único turno usa o horário cadastrado e mantém a identidade das etapas ao alterar o horário", () => {
  const day = { date: "2026-11-29", afternoon: { gatesOpen: "12:55", examStart: "14:20" } };
  const plan = coordinationPlan(day, 0);
  assert.deepEqual(plan.map(group => group.name), ["Preparação", "Tarde", "Devolução"]);
  assert.equal(plan[1].phases[1].time, "12:55");
  const keys = steps(plan).map(step => step.key);
  day.afternoon.examStart = "14:35";
  assert.deepEqual(steps(coordinationPlan(day, 0)).map(step => step.key), keys);
  day.date = "2026-11-30";
  assert.ok(steps(coordinationPlan(day, 1)).every(step => !keys.includes(step.key)));
});

test("roteiro mostra apenas os passos salvos e preserva inserções, edições e conclusões por turno", () => {
  const plan = coordinationPlan({ date: "2026-11-29" }, 0);
  const phase = plan[1].phases.find(p => p.key === "start");
  const custom = { id: "1", key: phase.prefix + "custom-123", description: "Avisar a equipe", checked: false };
  const edited = { id: "2", key: phase.steps[1].key, description: "Conferir os totais", checked: true };
  assert.deepEqual(executionPlan(plan, []), []);
  const saved = executionPlan(plan, [custom, edited]);
  assert.deepEqual(saved.map(g => g.name), ["Manhã"]);
  assert.deepEqual(saved[0].phases[0].steps, [edited, custom]);
  assert.deepEqual(steps(executionPlan(plan, [custom])), [custom]);
  assert.deepEqual(executionPlan(coordinationPlan({ date: "2026-11-30" }, 1), [custom]), []);
});

test("etapa personalizada permanece vazia e a edição de uma etapa do manual preserva os passos", () => {
  const day = { date: "2026-11-29" };
  const phase = coordinationPlan(day, 0)[1].phases.find(p => p.key === "start");
  const saved = { prefix: phase.prefix, group: "Manhã", title: "Início", time: "08:30", position: 2 };
  const custom = { ...saved, prefix: "d2026-11-29-am-xabcdef-", title: "Reunir fiscais", position: 1 };
  const step = { id: "step", key: phase.prefix + "1", description: "Totalizar", checked: true };
  const result = executionPlan(coordinationPlan(day, 0, [saved, custom]), [step]);
  assert.deepEqual(result[0].phases.map(p => p.title), ["Reunir fiscais", "Início"]);
  assert.deepEqual(result[0].phases[0].steps, []);
  assert.deepEqual(result[0].phases[1].steps, [step]);
  assert.equal(result[0].phases[1].key, "start");
  assert.deepEqual(executionPlan(coordinationPlan({ date: "2026-11-30" }, 1, [saved, custom]), [step]), []);
});

test("remover a ação restaura a conferência manual e oculta o resultado", () => {
  const values = { description: "Conferir", action: "counts", showResult: "yes", completion: "automatic" };
  assert.deepEqual(stepSettings(values), { description: "Conferir", action: "counts", showResult: true, automatic: true });
  assert.deepEqual(stepSettings({ ...values, action: "none" }),
    { description: "Conferir", action: "none", showResult: false, automatic: false });
});

test("o modelo separa horários à meia-noite e ao meio-dia sem alterar a chave da prova", () => {
  const morning = { venueCheck: "00:00", exitWithQuestionBooklet: "11:59",
    examEndWithoutExtraTime: "12:00", examEndWithExtraTime: "23:59" };
  const plan = coordinationPlan({ morning }, 0);
  assert.deepEqual(plan[1].phases.map(p => p.time).filter(t => !t.includes("manual")), ["00:00", "11:59"]);
  assert.equal(plan[2].name, "Tarde");
  assert.deepEqual(plan[2].phases.slice(0, 2).map(p => p.time), ["12:00", "23:59"]);
  const end = plan[2].phases[0];
  assert.equal(end.prefix, "d0-am-end-");
  morning.examEndWithoutExtraTime = "11:59";
  assert.ok(coordinationPlan({ morning }, 0)[1].phases.some(p => p.prefix === end.prefix));
});

test("desativar malotes mantém a distribuição de provas e o checklist da devolução", () => {
  const plan = coordinationPlan({}, 0, [], false);
  assert.doesNotMatch(JSON.stringify(plan), /malote/i);
  const keys = steps(plan).map(step => step.key);
  assert.ok(keys.includes("d0-am-open-0"));
  assert.ok(keys.includes("d0-am-return-0"));
  assert.match(JSON.stringify(coordinationPlan({}, 0)), /malote/i);
});
