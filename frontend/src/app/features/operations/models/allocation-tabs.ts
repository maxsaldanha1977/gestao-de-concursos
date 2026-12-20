const categories = [
  { status: "COMPLETE", label: "Alocação completa", short: "Completa", empty: "Nenhum ambiente com alocação completa." },
  { status: "PARTIAL", label: "Alocação parcial", short: "Parcial", empty: "Nenhum ambiente com alocação parcial." },
  { status: "EMPTY", label: "Sem alocação", short: "Sem alocação", empty: "Todos os ambientes têm alocação." },
] as const;

interface AllocationSpace {
  id: string;
  name: string;
  building: string;
  floor: string;
  type: string;
  assigned: number;
  needed: number;
  status: typeof categories[number]["status"];
}

export function allocationTabs(spaces: readonly AllocationSpace[]) {
  return categories.map(category => ({
    ...category,
    spaces: spaces.filter(space => space.status === category.status),
  }));
}
