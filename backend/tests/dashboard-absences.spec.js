const { DashboardService } = require("../dist/services/dashboard.service");

test.each([
  ["CORREDOR", "Corredor"],
  ["SALA", "Sala"],
  ["BANHEIRO", "Banheiro"],
  ["SALA_COORDENACAO", "Sala de coordenação"],
])("falta exibe tipo %s e nome do ambiente sem o setor", async (type, label) => {
  const floor = { name: "2º andar", venue: { name: "Unissuam" }, building: { name: "Bloco A" } };
  const findMany = jest.fn().mockResolvedValue([{
    event: { name: "SEPLAG" }, user: { name: "Exemplo" },
    assignments: [{ function: { name: "Fiscal Volante" }, space: {
      type, name: "todos", floor, sector: { name: "Área geral" },
    } }],
  }]);
  const [absence] = await new DashboardService({ participation: { findMany } })
    .absences({ role: "COORDENADOR", sub: "coord" });
  expect(absence.assignments[0].space).toBe(`Unissuam · Bloco A · 2º andar · ${label} - todos`);
});
