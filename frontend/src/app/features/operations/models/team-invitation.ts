import type { DirectoryParticipant } from "../../participants/models/participants.model";

export interface InvitationJob {
  id: string;
  name: string;
  payAmount: number | string | null;
}

export interface InvitationData {
  eventId: string;
  eventName: string;
  coordinator: string;
  arrival: string;
  template: string;
  jobs: InvitationJob[];
  people: DirectoryParticipant[];
}

export function offerValue(job: InvitationJob) {
  return job.payAmount == null ? "A definir" :
    Number(job.payAmount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function invitationPreview(data: InvitationData, job: InvitationJob, name: string) {
  const values = {
    nome: name, evento: data.eventName, coordenador: data.coordinator,
    funcao: job.name, valorFuncao: offerValue(job), chegadaEquipe: data.arrival,
  };
  const body = data.template.replace(/{{(nome|evento|coordenador|funcao|valorFuncao|chegadaEquipe)}}/g,
    (_, key: keyof typeof values) => values[key]);
  const extra = [
    !data.template.includes("{{funcao}}") && `Função: ${job.name}`,
    !data.template.includes("{{valorFuncao}}") && `Valor: ${values.valorFuncao}`,
    !data.template.includes("{{chegadaEquipe}}") && `Chegada da equipe: ${data.arrival}`,
  ].filter(Boolean).join("\n");
  return [body, extra, "[link individual do convite]"].filter(Boolean).join("\n\n");
}
