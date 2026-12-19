import { BadRequestException, ConflictException } from "@nestjs/common";

type Bag = { checks: { stage: string; volumeCode?: string | null }[] };

export function progress(bags: Bag[], stage: string) {
  const checks = bags.flatMap(bag => bag.checks.find(c => c.stage === stage) ?? []);
  const code = checks.find(c => c.volumeCode)?.volumeCode;
  const total = code ? Number(code.split("/")[1]) : bags.length;
  return { checks, total, complete: total > 0 && checks.length === total };
}

export function validateVolume(bags: Bag[], stage: "ABERTURA" | "FECHAMENTO", code: unknown) {
  if (typeof code !== "string" || !/^\d{3}\/\d{3}$/.test(code))
    throw new BadRequestException("Informe o código da sacola no formato 001/005.");
  const [number, total] = code.split("/").map(Number);
  if (!number || number > total)
    throw new BadRequestException("Número de sacola fora do total informado.");
  const current = progress(bags, stage);
  if (stage === "FECHAMENTO" && (!progress(bags, "ABERTURA").complete || total > bags.length))
    throw new BadRequestException("Conclua o recebimento e confira a quantidade a devolver.");
  if (current.checks.length && total !== current.total)
    throw new ConflictException("A quantidade desta etapa já foi definida.");
  if (current.complete || current.checks.some(c => c.volumeCode === code))
    throw new ConflictException("Sacola já registrada nesta etapa.");
}

export function validateEvidence(photo: unknown, seal: unknown, confirmed: unknown) {
  const valid = (data: unknown) => typeof data === "string" &&
    /^data:image\/[\w.+-]+;base64,[A-Za-z0-9+/]+={0,2}$/.test(data);
  if (!valid(photo) || !valid(seal) || photo === seal || confirmed !== true)
    throw new BadRequestException("Anexe fotos distintas da etiqueta e do lacre e confirme a conferência visual.");
}
