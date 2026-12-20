import { PhoneNumberComponent } from "../../../shared/components/phone-number.component";
import { DialCodeComponent } from "../../../shared/components/dial-code.component";
import { MatIconModule } from "@angular/material/icon";
import { rawValue } from "../../../shared/input-mask";
import { InputMaskDirective } from "../../../shared/input-mask.directive";
import { Component, DestroyRef, inject, input, OnInit, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from "@angular/forms";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { firstValueFrom, interval } from "rxjs";
import Swal from "sweetalert2";

import { DatePipe } from "@angular/common";
import { downloadPdf } from "../../../shared/download-pdf";
import type { WhatsAppBackup, WhatsAppSettings } from "../models/whatsapp.model";
import { WhatsappService } from "../services/whatsapp.service";

@Component({
  selector: "app-whatsapp-settings",
  standalone: true,
  imports: [PhoneNumberComponent, DialCodeComponent, MatIconModule, DatePipe, InputMaskDirective, ReactiveFormsModule, MatProgressSpinnerModule],
  templateUrl: "./whatsapp-settings.component.html",
  styleUrl: "./whatsapp-settings.component.scss",
})
export class WhatsAppSettingsComponent implements OnInit {
  readonly master = input(false);

  private readonly api = inject(WhatsappService);
  private readonly destroyRef = inject(DestroyRef);
  readonly settings = signal<WhatsAppSettings | null>(null);
  readonly loading = signal(false);
  readonly pairing = signal(false);
  readonly qrCode = signal<string | null>(null);
  readonly error = signal("");
  readonly statuses = {
    connected: "WhatsApp conectado",
    disconnected: "WhatsApp desconectado",
    pairing: "Aguardando pareamento",
    mismatch: "O número conectado é diferente do configurado",
  };
  readonly phoneForm = new FormGroup({
    senderPhone: new FormControl("", { nonNullable: true, validators: [Validators.required, Validators.maxLength(30)] }),
  });
  readonly urlForm = new FormGroup({
    publicUrl: new FormControl("", { nonNullable: true, validators: [Validators.maxLength(2048)] }),
  });
  private pairingPhone = "";
  private nextQrAt = 0;

  readonly receipts = signal<WhatsAppBackup[]>([]);
  readonly page = signal(0);
  readonly hasMore = signal(false);
  readonly historyBusy = signal(false);
  readonly historyError = signal("");

  async loadHistory(page = 0) {
    if (this.historyBusy()) return;
    this.historyBusy.set(true);
    this.historyError.set("");
    try {
      const result = await firstValueFrom(this.api.backups(page));
      this.receipts.set(result.items);
      this.page.set(page);
      this.hasMore.set(result.hasMore);
    } catch {
      this.historyError.set("Não foi possível carregar o histórico.");
    } finally {
      this.historyBusy.set(false);
    }
  }

  async download(id: string) {
    this.historyError.set("");
    try {
      downloadPdf(await firstValueFrom(this.api.download(id)), "whatsapp-" + id + ".pdf");
    } catch {
      this.historyError.set("Não foi possível baixar o PDF. Atualize o histórico e tente novamente.");
    }
  }

  ngOnInit(): void {
    void this.refresh();
    interval(4000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.pairing() && !this.loading()) void this.refreshPairing();
    });
  }

  private async status(background = false) {
    return firstValueFrom(this.api.status(background));
  }

  async refresh(): Promise<void> {
    await this.request(async () => {
      const config = await this.status();
      if (!this.settings()) {
        this.phoneForm.controls.senderPhone.setValue(rawValue(config.senderPhone ?? "", "PHONE"));
        this.urlForm.controls.publicUrl.setValue(config.publicUrl ?? "");
      }
      if (config.connection === "pairing" && config.senderPhone && !this.pairing()) {
        this.pairingPhone = config.senderPhone;
        this.pairing.set(true);
      }
      this.applyStatus(config);
    });
  }

  async pair(): Promise<void> {
    await this.request(async () => {
      this.pairingPhone = this.phoneForm.controls.senderPhone.value.trim();
      await this.loadQrCode();
      this.pairing.set(true);
      this.applyStatus(await this.status());
    });
  }

  async disconnect(): Promise<void> {
    const result = await Swal.fire({
      icon: "warning",
      title: "Desconectar o WhatsApp?",
      text: "Você precisará escanear outro QR Code para voltar a enviar mensagens.",
      showCancelButton: true,
      confirmButtonText: "Desconectar",
      cancelButtonText: "Cancelar",
    });
    if (!result.isConfirmed) return;
    await this.request(async () => {
      await firstValueFrom(this.api.disconnect());
      this.pairing.set(false);
      this.qrCode.set(null);
      this.applyStatus(await this.status());
    });
  }

  async savePublicUrl(): Promise<void> {
    await this.request(async () => {
      const result = await firstValueFrom(this.api.saveUrl(this.urlForm.controls.publicUrl.value.trim()));
      this.urlForm.controls.publicUrl.setValue(result.publicUrl);
      this.applyStatus(await this.status());
    });
  }

  private applyStatus(config: WhatsAppSettings): void {
    this.settings.set(config);
    if (config.connection === "connected" || config.connection === "mismatch") {
      this.pairing.set(false);
      this.qrCode.set(null);
      this.phoneForm.disable();
    } else {
      this.phoneForm.enable();
    }
  }

  private async loadQrCode(): Promise<void> {
    const result = await firstValueFrom(this.api.pair(this.pairingPhone));
    this.qrCode.set(result.qrCode);
    this.nextQrAt = Date.now() + (result.qrCode ? 25_000 : 4000);
  }

  private async refreshPairing(): Promise<void> {
    await this.request(async () => {
      this.applyStatus(await this.status(true));
      if (this.pairing() && Date.now() >= this.nextQrAt) await this.loadQrCode();
    }, true);
  }

  private async request(action: () => Promise<void>, background = false): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    if (!background) this.error.set("");
    try {
      await action();
      this.error.set("");
    } catch (error: unknown) {
      const detail = (error as { error?: { message?: unknown } })?.error?.message;
      const message = typeof detail === "string" ? detail : "Não foi possível acessar a configuração do WhatsApp.";
      if (this.settings()) this.error.set(message);
      else void Swal.fire({ icon: "error", title: "WhatsApp", text: message, confirmButtonText: "Entendi" });
      if (background) {
        this.pairing.set(false);
        this.qrCode.set(null);
      }
    } finally {
      this.loading.set(false);
    }
  }
}
