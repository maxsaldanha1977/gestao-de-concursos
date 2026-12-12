// Catálogo inicial. Os nomes informados nos eventos são privados do coordenador.
const organizers = [
  "Access", "ADM&TEC", "AMEOSC", "AMUNESC", "Avança SP", "Avalia",
  "Cebraspe (Cespe/UnB)", "CEPERJ", "CEV/UECE", "CETAP", "CETREDE",
  "COMPERVE/UFRN", "Comperve/UERN", "Consulplan", "COPS/UEL", "COPESE/UFJF",
  "COPESE/UFPI", "CPCON/UEPB", "Crescer Consultorias", "CRS/PMMG",
  "Dédalus Concursos", "EDUCA", "ESAF", "Exatus", "FAFIPA", "FAUEL",
  "FCC - Fundação Carlos Chagas", "FCM", "FEPESE", "FGV - Fundação Getulio Vargas",
  "FUMARC", "FUNDATEC", "FUNDEP", "FUNDETEC", "FUNRIO", "FUNVAPI",
  "Fundação Cesgranrio", "Fundação La Salle", "FUVEST", "GUALIMP",
  "IBADE", "IBAM", "IBFC", "IBGP", "IBRAE", "IDECAN", "IDIB", "IADES",
  "IGEDUC", "IMAM", "INAZ do Pará", "INEP", "Instituto AOCP", "Instituto Consulpam",
  "Instituto Darwin", "Instituto Excelência", "Instituto Mais", "Instituto Quadrix",
  "Instituto Selecon", "Instituto Unifil", "Instituto Verbena/UFG",
  "IPPEC", "ITAME", "Legalle Concursos", "MS Concursos", "NC/UFPR", "NCE/UFRJ",
  "Nosso Rumo", "NUCEPE/UESPI", "Objetiva Concursos", "OMNI", "Planejar",
  "Reis & Reis", "SEPROD", "SHDias", "SUSTENTE", "UEG",
  "UNEB", "Unioeste", "UNIVALI", "VUNESP", "WE DO Concursos",
];

export function organizerCatalog(events: { organizer: string | null }[]) {
  const names = new Map<string, string>();
  for (const value of [...organizers, ...events.map(event => event.organizer)]) {
    const name = value?.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (!names.has(key)) names.set(key, name);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
