import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { DashboardService } from "../../dashboard/services/dashboard.service";
import { PhoneNumberComponent } from "../../../shared/components/phone-number.component";
import Swal from "sweetalert2";
import { DEFAULT_RPA_TEMPLATE } from "../models/payments.model";
import { OperationsService } from "../../operations/services/operations.service";
import { PaymentsService } from "../services/payments.service";
import { Component, inject } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatExpansionModule } from "@angular/material/expansion";

@Component({
  selector: "app-payments",
  standalone: true,
  imports: [PhoneNumberComponent,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatExpansionModule,
  ],
  styleUrl: "./payments.component.scss",
  templateUrl: "./payments.component.html",
})
export class PaymentsComponent {
  readonly app = inject(WorkspaceViewModel);
  private readonly paymentsApi = inject(PaymentsService);
  private readonly operationsApi = inject(OperationsService);

  constructor() {
    const dashboard = inject(DashboardService);
    if (this.app.user?.role !== "COORDENADOR") return;
    dashboard.liveAttendance("COORDENADOR").pipe(takeUntilDestroyed()).subscribe(rows => {
      const absent = new Set(rows.map((row: { participationId: string }) => row.participationId));
      for (const event of this.app.paymentEvents) {
        for (const member of event.participations) {
          if (member.id) member.attendance = absent.has(member.id) ? "FALTOU" : "PRESENTE";
        }
      }
    });
  }

  paymentBlocked(participant: any): boolean {
    return participant.attendance === "FALTOU" && !participant.paymentDone;
  }

  saveRpaTemplate() {
    this.app.rpaTemplateSaving = true;
    this.paymentsApi.saveRpaTemplate(this.app.rpaTemplate)
      .subscribe({
        next: (response) => {
          this.app.rpaTemplate = this.app.normalizeRpaTemplate(response.rpaTemplate);
          this.app.rpaTemplateSaving = false;
          this.app.successAlert(
            "Modelo salvo",
            "O modelo do RPA será usado nas próximas impressões.",
          );
        },
        error: (e) => {
          this.app.rpaTemplateSaving = false;
          this.app.showError(e, "Não foi possível salvar o modelo do RPA.");
        },
      });
  }

  restoreDefaultRpaTemplate() {
    this.app.rpaTemplate = { ...DEFAULT_RPA_TEMPLATE };
    this.saveRpaTemplate();
  }

  private participantPaymentFunction(event: any, participant: any) {
    if (participant.paymentDone) return participant.paymentSnapshot ?? null;
    const assistant = event?.assistants?.find((entry: any) => entry.userId === participant.userId);
    if (assistant) return assistant.function ?? null;
    return participant.assignments?.[0]?.function ?? participant.invitedFunction ?? null;
  }

  participantPaymentFunctionName(event: any, participant: any): string {
    return (
      this.participantPaymentFunction(event, participant)?.name ||
      "Função não definida"
    );
  }

  participantPaymentAmount(event: any, participant: any): number | null {
    if (participant.paymentDone) {
      const total = participant.paymentSnapshot?.total;
      return total == null ? null : Number(total);
    }
    const paymentFunction = this.participantPaymentFunction(event, participant);
    const rawAmount = paymentFunction?.payAmount;
    if (rawAmount === null || rawAmount === undefined || rawAmount === "")
      return null;
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount < 0) return null;
    return amount + this.participantAdditionalPayAmount(participant);
  }

  participantAdditionalPayAmount(participant: any): number {
    if (participant.paymentDone) return Number(participant.paymentSnapshot?.additionalPayAmount ?? 0);
    const assignment = participant?.assignments?.[0];
    if (!assignment?.additionalTime) return 0;
    const rawAdditional = assignment?.additionalPayAmount;
    if (
      rawAdditional === null ||
      rawAdditional === undefined ||
      rawAdditional === ""
    )
      return 0;
    const amount = Number(rawAdditional);
    return Number.isFinite(amount) && amount >= 0 ? amount : 0;
  }

  paymentSummary(event: any) {
    const participants = event?.participations || [];
    let due = 0;
    let paid = 0;
    let paidCount = 0;
    let pendingCount = 0;
    let unknownCount = 0;
    for (const participant of participants) {
      if (this.paymentBlocked(participant)) continue;
      const amount = this.participantPaymentAmount(event, participant);
      if (amount === null) unknownCount++;
      else {
        due += amount;
        if (participant.paymentDone) paid += amount;
      }
      if (participant.paymentDone) paidCount++;
      else pendingCount++;
    }
    for (const row of event.paymentHistory || []) {
      if (!["DESLIGAMENTO", "RECUSA"].includes(row.action) || !row.snapshot) continue;
      paidCount++;
      if (row.snapshot.total == null) unknownCount++;
      else {
        due += Number(row.snapshot.total);
        paid += Number(row.snapshot.total);
      }
    }
    return { due, paid, open: Math.max(due - paid, 0), paidCount, pendingCount, unknownCount };
  }

  private renderRpaTemplateText(
    text: string,
    values: Record<string, string>,
    singleLine = false,
  ): string {
    let rendered = this.app.escapePopupHtml(text);
    for (const [key, value] of Object.entries(values))
      rendered = rendered.replaceAll(
        `{{${key}}}`,
        this.app.escapePopupHtml(value),
      );
    return singleLine ? rendered.replace(/\r?\n/g, " ") : rendered.replace(/\r?\n/g, "<br>");
  }

  private participantRpaMarkup(event: any, participant: any): string | null {
    if (this.paymentBlocked(participant)) return null;
    const total = this.participantPaymentAmount(event, participant);
    if (total === null) return null;
    const assignment = participant.assignments?.[0];
    const paymentFunction = this.participantPaymentFunction(event, participant);
    const assistant = (event.assistants || []).find(
      (entry: any) => entry.userId === participant?.userId,
    );
    const space = assignment?.space;
    const baseAmount = Number(paymentFunction?.payAmount);
    const additionalAmount = this.participantAdditionalPayAmount(participant);
    const currency = (amount: number) =>
      new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(amount);
    const eventDate = event.date
      ? new Date(event.date).toLocaleDateString("pt-BR", { timeZone: "UTC" })
      : "Não informada";
    const location = space
      ? [
          space.floor?.venue?.name,
          space.floor?.building?.name,
          space.floor?.name,
          space.name,
        ]
          .filter(Boolean)
          .join(" · ")
      : assistant
        ? this.app.assistantFloorLabel(assistant)
        : "";
    const participantName =
      participant.user?.name || "Participante sem nome";
    const functionName =
      paymentFunction?.name || "Função não definida";
    const coordinatorName =
      event.coordinator?.name || this.app.user?.name || "Não informado";
    const paymentStatus = participant.paymentDone
      ? "PAGAMENTO CONFIRMADO"
      : "PAGAMENTO PENDENTE";
    const templateValues = {
      nome: participantName,
      cpf: this.app.formatBrazilianCpf(participant.user?.cpf) || "Não informado",
      evento: event.name || "Evento",
      data_evento: eventDate,
      funcao: functionName,
      ambiente: location || "Não informado",
      valor_base: currency(baseAmount),
      adicional: currency(additionalAmount),
      valor_total: currency(total),
      status: paymentStatus,
    };
    const template = this.app.normalizeRpaTemplate(this.app.rpaTemplate);
    return `<article class="rpa-document">
          <h1>${this.renderRpaTemplateText(template.title, templateValues, true)}</h1>
          <p class="subtitle">RPA · ${this.app.escapePopupHtml(event.name || "Evento")}</p>
          <p class="status">${paymentStatus}</p>
          <section class="section">
            <h2>Prestador(a) do serviço</h2>
            <div class="details">
              <p><strong>Nome:</strong> ${this.app.escapePopupHtml(participantName)}</p>
              <p><strong>CPF:</strong> ${this.app.escapePopupHtml(this.app.formatBrazilianCpf(participant.user?.cpf) || "Não informado")}</p>
              <p><strong>E-mail:</strong> ${this.app.escapePopupHtml(participant.user?.email || "Não informado")}</p>
              <p><strong>Contratante:</strong> ${this.app.escapePopupHtml(coordinatorName)}</p>
            </div>
          </section>
          <section class="section">
            <h2>Identificação do serviço</h2>
            <div class="details">
              <p><strong>Evento:</strong> ${this.app.escapePopupHtml(event.name || "Não informado")}</p>
              <p><strong>Data do evento:</strong> ${this.app.escapePopupHtml(eventDate)}</p>
              <p><strong>Função:</strong> ${this.app.escapePopupHtml(functionName)}</p>
              <p><strong>Ambiente:</strong> ${this.app.escapePopupHtml(location || "Não informado")}</p>
            </div>
          </section>
          <table>
            <thead><tr><th>Discriminação do pagamento</th><th class="amount">Valor</th></tr></thead>
            <tbody>
              <tr><td>Serviço de ${this.app.escapePopupHtml(functionName)}</td><td class="amount">${currency(baseAmount)}</td></tr>
              ${additionalAmount > 0 ? `<tr><td>Adicional por tempo adicional</td><td class="amount">${currency(additionalAmount)}</td></tr>` : ""}
            </tbody>
            <tfoot><tr><th>Total bruto</th><td class="amount">${currency(total)}</td></tr></tfoot>
          </table>
          <p class="statement">${this.renderRpaTemplateText(template.firstStatement, templateValues)}</p>
          <div class="signature">${this.renderRpaTemplateText(template.firstSignature, templateValues)}</div>
          <p class="statement">${this.renderRpaTemplateText(template.secondStatement, templateValues)}</p>
          <div class="signature">${this.renderRpaTemplateText(template.secondSignature, templateValues)}</div>
          <p class="note">Emitido em ${this.app.escapePopupHtml(new Date().toLocaleDateString("pt-BR"))}.</p>
        </article>`;
  }

  private printRpaDocuments(title: string, documents: string[]) {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      this.app.showError(
        null,
        "Não foi possível abrir os RPAs. Permita pop-ups para este site e tente novamente.",
      );
      return;
    }
    const html = `<!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>${this.app.escapePopupHtml(title)}</title>
          <style>
            @page { size: A4 portrait; margin: 18mm; }
            * { box-sizing: border-box; }
            body { color: #172b4d; font: 13px Arial, sans-serif; margin: 0; }
            h1 { font-size: 21px; margin: 0 0 6px; text-align: center; }
            .subtitle { color: #526179; margin: 0 0 22px; text-align: center; }
            .status { border: 1px solid #94a3b8; font-size: 11px; font-weight: 700; margin: 0 auto 20px; padding: 8px; text-align: center; width: max-content; }
            .section { border: 1px solid #cbd5e1; margin: 0 0 14px; padding: 12px; }
            .section h2 { font-size: 12px; margin: 0 0 10px; text-transform: uppercase; }
            .details { display: grid; gap: 8px 18px; grid-template-columns: 1fr 1fr; }
            .details p { margin: 0; overflow-wrap: anywhere; }
            table { border-collapse: collapse; width: 100%; }
            th, td { border: 1px solid #94a3b8; padding: 10px; text-align: left; }
            th { background: #eef2f7; }
            td.amount, tfoot td { text-align: right; white-space: nowrap; }
            tfoot th, tfoot td { background: #eef2f7; font-weight: 700; }
            .statement { line-height: 1.6; margin: 22px 0 30px; }
            .signature { border-top: 1px solid #475569; margin: 42px auto 28px; max-width: 80%; padding-top: 8px; text-align: center; }
            .note { color: #526179; font-size: 10px; line-height: 1.5; margin-top: 24px; }
            .rpa-document { break-after: page; page-break-after: always; }
            .rpa-document:last-child { break-after: auto; page-break-after: auto; }
            .section, table, .signature { break-inside: avoid; page-break-inside: avoid; }
            @media screen {
              body { margin: 20px auto; max-width: 180mm; }
              .rpa-document + .rpa-document { margin-top: 36px; }
            }
          </style>
        </head>
        <body>${documents.join("")}</body>
      </html>`;
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => {
      if (!printWindow.closed) printWindow.print();
    }, 250);
  }

  participantsWithRpaAmount(event: any): any[] {
    return (event?.participations || []).filter(
      (participant: any) =>
        !this.paymentBlocked(participant) && this.participantPaymentAmount(event, participant) !== null,
    );
  }

  private paymentEventFromButton(clickEvent: MouseEvent): any | null {
    const button = clickEvent.currentTarget;
    if (!(button instanceof HTMLButtonElement)) return null;
    return (
      this.app.paymentEvents.find((event) => event.id === button.dataset.eventId) ||
      null
    );
  }

  printEventRpasFromButton(clickEvent: MouseEvent) {
    const event = this.paymentEventFromButton(clickEvent);
    if (!event) {
      this.app.showError(null, "Não foi possível identificar o evento para impressão.");
      return;
    }
    this.printEventRpas(event);
  }

  printParticipantRpaFromButton(clickEvent: MouseEvent) {
    const button = clickEvent.currentTarget;
    const event = this.paymentEventFromButton(clickEvent);
    const participantIndex =
      button instanceof HTMLButtonElement
        ? Number(button.dataset.participantIndex)
        : Number.NaN;
    const participant = Number.isInteger(participantIndex)
      ? event?.participations?.[participantIndex]
      : null;
    if (!event || !participant) {
      this.app.showError(
        null,
        "Não foi possível identificar o participante para gerar o RPA.",
      );
      return;
    }
    this.printParticipantRpa(event, participant);
  }

  printParticipantRpa(event: any, participant: any) {
    const document = this.participantRpaMarkup(event, participant);
    if (!document) {
      this.app.showError(
        null,
        "Defina o valor base da função antes de gerar o RPA.",
      );
      return;
    }
    this.printRpaDocuments(
      `RPA - ${participant.user?.name || "Participante"}`,
      [document],
    );
  }

  printEventRpas(event: any) {
    const participants = this.participantsWithRpaAmount(event);
    if (!participants.length) {
      this.app.showError(
        null,
        "Nenhum participante tem valor definido para gerar o RPA.",
      );
      return;
    }
    this.printRpaDocuments(
      `RPAs - ${event.name || "Evento"}`,
      participants
        .map((participant) => this.participantRpaMarkup(event, participant))
        .filter((document): document is string => document !== null),
    );
  }

  get paymentTotals() {
    const totals = this.app.paymentEvents.reduce(
      (total, event) => {
        const summary = this.paymentSummary(event);
        total.due += summary.due;
        total.paid += summary.paid;
        total.paidCount += summary.paidCount;
        total.pendingCount += summary.pendingCount;
        total.unknownCount += summary.unknownCount;
        return total;
      },
      { due: 0, paid: 0, open: 0, paidCount: 0, pendingCount: 0, unknownCount: 0 },
    );
    totals.open = Math.max(totals.due - totals.paid, 0);
    return totals;
  }

  async copyPixKey(participant: any) {
    if (this.paymentBlocked(participant)) return;
    const pixKey = String(participant.user?.pixKey || "").trim();
    if (!pixKey) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(pixKey);
      } else {
        const input = document.createElement("textarea");
        input.value = pixKey;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        const copied = document.execCommand("copy");
        input.remove();
        if (!copied) throw new Error("Clipboard indisponível");
      }
      void Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: "Chave Pix copiada",
        showConfirmButton: false,
        timer: 1800,
        timerProgressBar: true,
      });
    } catch {
      this.app.showError(null, "Não foi possível copiar a chave Pix.");
    }
  }

  retryPaymentNotification(event: any, p: any) {
    if (!p?.paymentDone) {
      this.app.showError(
        null,
        "Só é possível reenviar o aviso após confirmar o pagamento.",
      );
      return;
    }
    this.operationsApi.retryPaymentNotification(event.id, p.userId, {})
      .subscribe({
        next: (r) => {
          if (r.sent) {
            p.paymentNotificationFailed = false;
            this.app.successAlert(
              "Aviso enviado pelo WhatsApp",
              "A confirmação de pagamento foi reenviada.",
            );
          } else
            this.app.showError(
              null,
              r.message || "Não foi possível enviar o aviso pelo WhatsApp.",
            );
        },
        error: (e) => this.app.showError(e, "Não foi possível reenviar o aviso pelo WhatsApp."),
      });
  }

  async setPaymentFromReport(event: any, participant: any, paymentDone: boolean) {
    if (paymentDone && this.paymentBlocked(participant)) return;
    if (!paymentDone) {
      const decision = await Swal.fire({
        title: "Estornar registro de pagamento?",
        text: "O lançamento e o comprovante ficarão no histórico.",
        showCancelButton: true, confirmButtonText: "Registrar estorno", cancelButtonText: "Cancelar",
      });
      if (decision.isConfirmed) this.savePaymentStatus(event.id, participant, false);
      return;
    }
    const amount = this.participantPaymentAmount(event, participant);
    const amountText = amount == null
      ? "Atenção! O pagamento ficará sem valor histórico e sem RPA. Defina a remuneração em Equipe antes de confirmar se quiser registrar o valor."
      : "Valor a registrar: " + amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const result = await Swal.fire<any>({
      title: "Confirmar pagamento",
      html: `<div class="payment-receipt-popup">
        <p>Confirme o pagamento de <strong>${this.app.escapePopupHtml(participant.user?.name || "membro da equipe")}</strong>. O comprovante é opcional.</p>
        <p>${amountText}</p>
        <label for="payment-receipt-file">Comprovante (PDF ou imagem)<input id="payment-receipt-file" type="file" accept="application/pdf,image/*"></label>
        <small id="payment-receipt-hint">${participant.paymentReceipt ? `Comprovante atual: ${this.app.escapePopupHtml(participant.paymentReceipt.fileName)}. Se não escolher outro, ele será mantido.` : "Comprovante não anexado. Você pode confirmar sem arquivo."}</small>
      </div>`,
      customClass: { popup: "swal-form-popup" },
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: "Confirmar pagamento",
      cancelButtonText: "Cancelar",
      didOpen: () => {
        const input = document.getElementById("payment-receipt-file") as HTMLInputElement | null;
        input?.addEventListener("change", () => {
          const file = input.files?.[0];
          const hint = document.getElementById("payment-receipt-hint");
          if (hint && file) hint.textContent = `Arquivo selecionado: ${file.name}`;
        });
      },
      preConfirm: async () => {
        const input = document.getElementById("payment-receipt-file") as HTMLInputElement | null;
        const file = input?.files?.[0];
        if (!file) return {};
        if (file.size > 6 * 1024 * 1024) {
          Swal.showValidationMessage("O comprovante deve ter no máximo 6 MB.");
          return false;
        }
        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        const imageExtension = /\.(png|jpe?g|gif|webp|bmp|heic|heif)$/i.test(file.name);
        const isImage = file.type.startsWith("image/") || imageExtension;
        if (!isPdf && !isImage) {
          Swal.showValidationMessage("Selecione um arquivo PDF ou uma imagem.");
          return false;
        }
        const mimeType = isPdf
          ? "application/pdf"
          : file.type.startsWith("image/")
            ? file.type
            : "image/jpeg";
        try {
          const rawData = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("Falha ao ler arquivo"));
            reader.readAsDataURL(file);
          });
          const encodedContent = rawData.slice(rawData.indexOf(",") + 1);
          const data = `data:${mimeType};base64,${encodedContent}`;
          return { data, fileName: file.name, mimeType };
        } catch {
          Swal.showValidationMessage("Não foi possível ler o comprovante selecionado.");
          return false;
        }
      },
    });
    if (!result.isConfirmed) return;
    this.savePaymentStatus(event.id, participant, true, result.value || {});
  }

  private savePaymentStatus(
    eventId: string,
    participant: any,
    paymentDone: boolean,
    receipt: { data?: string; fileName?: string; mimeType?: string } = {},
  ) {
    if (paymentDone && this.paymentBlocked(participant)) {
      this.app.showError(null, "Pagamento bloqueado. O participante está ausente neste evento.");
      return;
    }
    const saveKey = `${eventId}:${participant.userId}`;
    this.app.paymentSaving[saveKey] = true;
    const body: any = { paymentDone };
    if (receipt.data) {
      body.paymentReceiptData = receipt.data;
      body.paymentReceiptName = receipt.fileName;
      body.paymentReceiptType = receipt.mimeType;
    }
    this.operationsApi.savePaymentStatus(eventId, participant.userId, body)
      .subscribe({
        next: (r) => {
          const notificationFailed = r.paymentDone && !r.notificationSent;
          const updateParticipants = (participants: any[]) =>
            (participants || []).map((current) =>
              current.userId === participant.userId
                ? {
                    ...current,
                    attendance: r.attendance ?? current.attendance,
                    paymentDone: r.paymentDone,
                    paymentSnapshot: r.paymentSnapshot,
                    paymentNotificationFailed: notificationFailed,
                    paymentReceipt: r.paymentReceiptAttached
                      ? r.paymentReceipt || current.paymentReceipt
                      : null,
                  }
                : current,
            );
          const eventRow = this.app.events.find((current) => current.id === eventId);
          if (eventRow && r.history) eventRow.paymentHistory = [r.history, ...(eventRow.paymentHistory || [])];
          if (eventRow)
            eventRow.participations = updateParticipants(eventRow.participations);
          if (this.app.selected?.id === eventId && this.app.selected !== eventRow)
            this.app.selected.participations = updateParticipants(
              this.app.selected.participations,
            );
          this.app.paymentSaving[saveKey] = false;
          if (notificationFailed)
            void Swal.fire({
              icon: "warning",
              title: "Pagamento salvo; aviso pendente",
              text: `O status foi salvo. ${r.paymentReceiptAttached ? "Comprovante anexado." : "Comprovante não anexado."} Não foi possível confirmar o envio do aviso pelo WhatsApp. Você pode tentar novamente em Pagamentos.`,
              confirmButtonText: "OK",
            });
          else
            this.app.successAlert(
              "Pagamento atualizado",
              `${paymentDone ? "Pagamento marcado como realizado." : "Estorno registrado."} ${r.paymentReceiptAttached ? "Comprovante anexado." : "Comprovante não anexado."}`,
            );
        },
        error: (e) => {
          this.app.paymentSaving[saveKey] = false;
          if (e.error?.code === "PARTICIPANT_ABSENT") participant.attendance = "FALTOU";
          this.app.showError(e, "Não foi possível atualizar o pagamento.");
        },
      });
  }
}
