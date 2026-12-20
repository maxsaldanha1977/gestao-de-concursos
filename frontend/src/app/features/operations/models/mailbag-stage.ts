export type MailbagStage = "ABERTURA" | "FECHAMENTO";

interface MailbagCheck {
  id: string;
  stage: MailbagStage;
  volumeCode?: string | null;
  sealStatus: string;
  createdAt: string;
  updatedAt?: string | null;
  observation?: string | null;
  occurrence?: string | null;
  photoData?: string | null;
  sealPhotoData?: string | null;
}

interface Mailbag {
  id: string;
  labelId: string;
  checks: MailbagCheck[];
}

export function mailbagStage(bags: Mailbag[], stage: MailbagStage) {
  // A API entrega as versões mais recentes primeiro.
  const entries = bags.flatMap(bag => {
    const [check, ...previous] = bag.checks.filter(item => item.stage === stage);
    return check ? [{ bag, check, previous, code: check.volumeCode || bag.labelId }] : [];
  }).sort((a, b) => a.code.localeCompare(b.code));
  const code = entries.find(entry => entry.check.volumeCode)?.check.volumeCode;
  const total = code ? Number(code.split("/")[1]) : entries.length ? bags.length : 0;
  const complete = total > 0 && entries.length === total;
  const available = stage === "FECHAMENTO" && !complete
    ? bags.filter(bag => !bag.checks.some(check => check.stage === stage))
      .sort((a, b) => a.labelId.localeCompare(b.labelId))
    : [];
  return { stage, entries, total, complete, available };
}

type StageProgress = ReturnType<typeof mailbagStage>;

export function mailbagActionLabel(receipt: StageProgress, dispatch: StageProgress) {
  if (!receipt.complete) return receipt.total ? "Registrar recebimento" : "Iniciar recebimento";
  if (dispatch.complete || !dispatch.available.length) return null;
  return dispatch.total ? "Registrar envio" : "Iniciar envio";
}
