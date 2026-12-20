// Orientações para o Coordenador Local, SEPLAG/RJ, 29/11/2026, pp. 1–8.
// As chaves persistidas não dependem do título nem dos horários editáveis do evento.
export const stepActions = {
  none: { label: "Nenhuma", rule: "" },
  participants: { label: "Equipe", rule: "Todas as vagas previstas em cada ambiente estão preenchidas." },
  structure: { label: "Mapa do local", rule: "O evento tem pelo menos uma sala de aplicação." },
  counts: { label: "Registrar Quantitativo", rule: "Todas as salas têm quantitativos registrados. Após o registro de todas as salas de todos os andares, a banca recebe os totais pelo WhatsApp. Correções só geram novo envio se alterarem os totais." },
  mailbags: { label: "Malotes", rule: "A operação foi encerrada, inclusive quando não houve malotes." },
  receipt: { label: "Malotes · Registrar recebimento", rule: "Todas as sacolas previstas no recebimento foram conferidas." },
  dispatch: { label: "Malotes · Registrar envio", rule: "Todas as sacolas previstas para devolução foram conferidas." },
  checklist: { label: "Checklist de materiais", rule: "Há materiais cadastrados e todos foram conferidos." },
  notices: { label: "Avisos", rule: "O último envio manual de treinamento ou confirmação de presença foi confirmado para todos os destinatários selecionados. Convites são acompanhados separadamente em Avisos." },
} as const;

export type StepAction = keyof typeof stepActions;

export interface StepSettings {
  description: string;
  action: StepAction;
  showResult: boolean;
  automatic: boolean;
}

export function stepSettings(values: Record<string, string>): StepSettings {
  const action = values.action as StepAction;
  return {
    description: values.description,
    action,
    showResult: action !== "none" && values.showResult === "yes",
    automatic: action !== "none" && values.completion === "automatic",
  };
}

export interface CoordinationItem extends StepSettings {
  id: string;
  result: string | null;
  key: string;
  checked: boolean;
}

type Shift = Record<string, string>;
export interface CoordinationDay {
  date?: string;
  morning?: Shift;
  afternoon?: Shift;
}

export interface CoordinationPhase {
  prefix: string;
  title: string;
  time: string;
  group: string;
  position: number;
}

export const phaseGroups = ["Preparação", "Manhã", "Tarde", "Devolução"];

interface Phase {
  key: string;
  title: string;
  time: string;
  tasks: string[];
}

function time(shift: Shift, field: string, reference: string) {
  return shift[field]?.slice(0, 5) || reference + " · manual";
}

function preparation(shift: Shift): Phase[] {
  return [
    {
      key: "planning", title: "Preparar a coordenação", time: "Antes da aplicação",
      tasks: [
        "Confirmar a escala, as reservas e os intervalos de lanche e almoço. Sincronizar os relógios pelo horário de Brasília.",
        "Separar blusa preta e calça jeans ou preta. Programar lembretes para 15 minutos antes de cada marco.",
      ],
    },
    {
      key: "venue", title: "Abrir o local", time: time(shift, "coordinatorArrival", "04:15"),
      tasks: [
        "Conferir energia, água e condições de uso dos espaços. Iniciar a sinalização.",
        "Preparar a sala de coordenação e os materiais administrativos. Conferir os itens avulsos do checklist.",
      ],
    },
    {
      key: "staff", title: "Receber a equipe", time: time(shift, "teamArrival", "04:30"),
      tasks: [
        "Posicionar o porteiro para receber somente a equipe autorizada. Fazer a chamada e colher assinaturas na frequência e no termo de sigilo, se houver.",
        "Após 15 minutos de tolerância, substituir faltosos. Se faltarem fiscais, convocar reservas imediatamente.",
      ],
    },
    {
      key: "training", title: "Capacitar fiscais e volantes", time: "05:00 · manual",
      tasks: [
        "Distribuir manuais e crachás. Repassar sigilo, pontualidade, postura e comunicação de ocorrências. Guardar os celulares da equipe em envelopes na coordenação.",
        "Entregar os kits de sala com listas, atas, formulários, etiquetas, canetas, cartazes e envelopes. Conferir os equipamentos com os responsáveis.",
        "Orientar fiscais sobre identificação, guarda dos pertences pelo candidato, assinaturas, controle do tempo e acompanhamento das saídas individuais.",
        "Reforçar que a sala só abre os envelopes após identificar os candidatos. Conferir cargo e especialidade na capa e na etiqueta da carteira antes da entrega.",
        "Revisar com os volantes a sinalização, as filas, o acompanhamento nos deslocamentos e a vistoria dos sanitários antes e durante a prova.",
        "Ensaiar o recolhimento, a contagem e a separação dos instrumentos. Orientar a equipe sobre os atendimentos especiais e o registro em ata.",
      ],
    },
    {
      key: "receipt", title: "Registrar o recebimento dos malotes", time: "Na entrega",
      tasks: [
        "Iniciar o evento no cabeçalho. Em Malotes, informar o total recebido e fotografar separadamente a etiqueta e o lacre de cada sacola. Conservar os volumes fechados até a abertura oficial.",
      ],
    },
  ];
}

function application(shift: Shift, afternoon: boolean): Phase[] {
  const clock = (field: string, am: string, pm: string) => time(shift, field, afternoon ? pm : am);
  const start = clock("examStart", "08:00", "14:30");
  return [
    {
      key: "ready", title: "Conferir o local e as salas", time: clock("venueCheck", "06:00", "12:30"),
      tasks: [
        "Conferir mural externo, salas, sanitários, acessos e áreas interditadas. Posicionar os volantes e confirmar a organização das carteiras.",
        "Confirmar o material e os atendimentos de cada sala. No modelo SEPLAG/RJ, a discursiva ocorre apenas à tarde.",
      ],
    },
    {
      key: "entry", title: "Abrir os portões e identificar candidatos", time: clock("gatesOpen", "06:30", "13:00"),
      tasks: [
        "Orientar a consulta ao mural e a apresentação de documento físico. Deixar um assistente ou volante no portão até o fechamento.",
        "Conferir a identificação nas salas, a assinatura da lista e a entrega de envelopes porta-objetos. No manual, documentos digitais não são aceitos.",
        "Para BO de até 30 dias, documento vencido ou dúvida de identificação, registrar motivo, dados e três assinaturas na ata de sala. Anexar cópias dos comprovantes aplicáveis.",
        "Validar inclusões judiciais com a FGV e reservar prova tipo 1 do cargo correto. Encaminhar situações excepcionais à coordenação e registrar em ata.",
        "Para lactantes, conferir documento da criança, acompanhante adulto e sala reservada. Registrar os períodos em formulário e ata. Com solicitação prévia e bebê de até seis meses, compensar até 60 minutos. Sem solicitação, consultar a FGV sobre a compensação.",
      ],
    },
    {
      key: "gates", title: "Fechar os portões", time: clock("gatesClose", "07:30", "14:00"),
      tasks: [
        "Fechar na presença de dois candidatos já identificados. Convidar o representante do cliente, se houver. Destacar volantes para as filas remanescentes.",
      ],
    },
    {
      key: "open", title: "Abrir os malotes e distribuir as provas", time: afternoon ? "14:05 · manual" : "07:35 · manual",
      tasks: [
        "Abrir com os mesmos dois candidatos e dois representantes credenciados da comissão ou da equipe. Colher as assinaturas de abertura e de fechamento dos portões na ata de coordenação, inclusive a do porteiro no campo correspondente.",
        "Reconduzir as testemunhas às salas. Conferir os envelopes com discrição e comunicar avarias imediatamente à FGV.",
        "Colher a assinatura legível dos volantes no formulário de condições dos envelopes. Separar a reserva para inclusões e distribuir o material por sala.",
        "Conferir cadernos, cartões-resposta e textos definitivos, quando aplicáveis. Aguardar autorização para início.",
      ],
    },
    {
      key: "start", title: "Autorizar o início da prova", time: start,
      tasks: [
        "Dar o sinal sonoro ou verbal, confirmar a distribuição correta e registrar o início nos cartazes. Comunicar trocas de material à FGV.",
        "Consolidar presentes, ausentes e incluídos por sala e informar os totais à FGV.",
      ],
    },
    {
      key: "monitor", title: "Acompanhar a aplicação", time: "Após " + start,
      tasks: [
        "Conferir os cartazes de tempo em todas as salas ao menos uma vez por hora. Acompanhar atendimentos especiais e ocorrências.",
        "Organizar RPAs, recibos e notas de lanche, limpeza e aluguel.",
        "Se houver saída antecipada, colher assinatura do candidato e registrar nas atas da sala e da coordenação.",
      ],
    },
    {
      key: "leave", title: "Liberar saídas sem caderno", time: clock("exitWithoutQuestionBooklet", "10:00", "16:30"),
      tasks: [
        "Recolher os instrumentos e registrar horário e rubrica no formulário. Orientar a saída da unidade. Uso de sanitário separado somente se autorizado pela coordenação.",
      ],
    },
    {
      key: "booklet", title: "Liberar saídas com caderno", time: clock("exitWithQuestionBooklet", "11:30", "18:30"),
      tasks: [
        "Conferir o material entregue, horário e rubrica. Orientar saída direta da unidade. Nas salas regulares, liberar os três últimos juntos após assinarem a ata.",
      ],
    },
    {
      key: "end", title: "Encerrar as salas regulares", time: clock("examEndWithoutExtraTime", "12:00", "19:00"),
      tasks: [
        "Verificar o término sala a sala. Conferir o material com os fiscais na própria sala e iniciar o recebimento na coordenação.",
      ],
    },
    {
      key: "extra", title: "Concluir os atendimentos especiais", time: clock("examEndWithExtraTime", "13:00", "20:00"),
      tasks: [
        "Confirmar o término de cada sala com tempo adicional ou compensação. No manual, salas com tempo adicional deferido dispensam a permanência dos três últimos.",
      ],
    },
    {
      key: "review", title: "Conferir os envelopes de retorno", time: "A cada sala encerrada",
      tasks: [
        "Higienizar as mãos. Com os fiscais da sala, conferir lista, ata, assinaturas e formulário de recolhimento. Transcrever ocorrências relevantes para a ata de coordenação.",
        "Contar individualmente cartões-resposta e textos definitivos, confrontando com a lista. Procurar material faltante e acionar a FGV imediatamente se não for localizado.",
        "Separar incluídos, presentes e ausentes em ordem alfabética. Anexar comprovantes à ata e incluir registros e equipamento de gravação quando aplicável.",
        "Preencher e assinar a etiqueta com os totais. Lacrar o envelope, higienizar as mãos, liberar a dupla e chamar a próxima. Confirmar todas as salas do turno.",
      ],
    },
    {
      key: "pack", title: "Montar e lacrar os malotes de retorno", time: "Após conferir todas as salas",
      tasks: [
        "Guardar a reserva técnica e os cadernos não levados nos envelopes de origem, dentro do saco preto. Fechar com fita e colocar no fundo do malote.",
        "Conferir todos os envelopes lacrados em ordem decrescente de sala. Colocá-los sobre o saco preto e incluir o envelope pardo de material reserva.",
        "Registrar horário e números dos lacres na ata. Juntar a ata assinada, os lacres não usados e o lacre rompido no envelope da coordenação, por cima dos demais.",
        "Virar o rótulo para Volta, lacrar e embalar conforme o kit de retorno, mantendo a identificação externa.",
      ],
    },
  ];
}

export function dayPrefix(day: CoordinationDay, index: number) {
  return "d" + (day.date?.slice(0, 10) || String(index)) + "-";
}

export function coordinationPlan(day: CoordinationDay, dayIndex: number, saved: CoordinationPhase[] = [], mailbagsEnabled = true) {
  const morning = day.morning ?? {};
  const afternoon = day.afternoon ?? {};
  const hasShift = (shift: Shift) => Object.values(shift).some(Boolean);
  const bothEmpty = !hasShift(morning) && !hasShift(afternoon);
  const groups: { name: string; phases: Phase[] }[] = [
    { name: "Preparação", phases: preparation(hasShift(morning) ? morning : afternoon) },
  ];
  if (bothEmpty || hasShift(morning)) groups.push({ name: "Manhã", phases: application(morning, false) });
  if (bothEmpty || hasShift(afternoon)) groups.push({ name: "Tarde", phases: application(afternoon, true) });
  groups.push({ name: "Devolução", phases: [{
    key: "return", title: "Entregar os volumes e finalizar a operação", time: "Ao final do dia",
    tasks: [
      "Conferir o checklist da caixa administrativa, recolher os materiais e equipamentos, separar as baterias conforme o manual e lacrar a caixa.",
      "Entregar malotes e caixa à logística da FGV. Informar o total de volumes externos em Malotes e fotografar a etiqueta e o lacre de cada envio. Encerrar o evento no cabeçalho após todos os envios.",
    ],
  }] });
  if (!mailbagsEnabled) {
    for (const group of groups) {
      group.phases = group.phases.filter(phase => phase.key !== "receipt" && phase.key !== "pack");
      for (const phase of group.phases) {
        if (phase.key === "open") phase.title = "Distribuir as provas";
        if (phase.key === "return") phase.tasks.pop();
      }
    }
  }
  const dayId = dayPrefix(day, dayIndex);
  const phases = groups.flatMap(group => group.phases.map((phase, index) => {
    const prefix = `${dayId}${group.name === "Tarde" ? "pm" : "am"}-${phase.key}-`;
    return {
      ...phase, prefix, group: group.name, position: index + 1, persisted: false,
      steps: phase.tasks.map((description, index) => ({ key: prefix + index, description })),
    };
  }));
  // O prefixo identifica a prova original, mesmo quando a etapa passa para outro período.
  const scheduled = phases.filter(phase => phase.group === "Manhã" || phase.group === "Tarde");
  let lastTime = "";
  const timeline = scheduled.map(phase => {
    // A conferência e o lacre acompanham o último encerramento do turno.
    lastTime = phase.time.match(/\d{2}:\d{2}/)?.[0] ?? lastTime;
    return { phase, time: lastTime };
  });
  const positions = { Manhã: 0, Tarde: 0 };
  timeline.sort((a, b) => a.time.localeCompare(b.time));
  for (const { phase, time } of timeline) {
    const period = time < "12:00" ? "Manhã" : "Tarde";
    phase.group = period;
    phase.position = ++positions[period];
  }

  for (const entry of saved) {
    if (!entry.prefix.startsWith(dayId)) continue;
    const phase = phases.find(candidate => candidate.prefix === entry.prefix);
    if (phase) Object.assign(phase, entry, { persisted: true });
    else phases.push({ ...entry, key: entry.prefix, persisted: true, tasks: [], steps: [] });
  }
  return phaseGroups.map(name => ({
    name,
    phases: phases.filter(phase => phase.group === name)
      .sort((a, b) => a.position - b.position || Number(b.persisted) - Number(a.persisted)),
  })).filter(group => group.phases.length);
}

// Apenas passos cadastrados entram na execução, inclusive depois de excluir um passo do modelo.
export function executionPlan(plan: ReturnType<typeof coordinationPlan>, items: CoordinationItem[]) {
  return plan.map(group => ({
    name: group.name,
    phases: group.phases.map(phase => {
      const order = new Map(phase.steps.map((step, index) => [step.key, index]));
      const steps = items.filter(item => item.key.startsWith(phase.prefix))
        .sort((a, b) => (order.get(a.key) ?? order.size) - (order.get(b.key) ?? order.size));
      return { ...phase, steps };
    }).filter(phase => phase.persisted || phase.steps.length),
  })).filter(group => group.phases.length);
}
