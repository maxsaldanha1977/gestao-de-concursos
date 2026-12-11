import { HttpClient, HttpHeaders } from "@angular/common/http";
import { Component, DestroyRef, inject, input, OnInit, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from "@angular/forms";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { firstValueFrom, interval } from "rxjs";
import Swal from "sweetalert2";

interface WhatsAppSettings {
  personalPhone: string | null;
  senderPhone: string | null;
  connection: "connected" | "disconnected" | "pairing" | "mismatch";
  publicUrlReady: boolean;
  publicUrl?: string;
}

@Component({
  selector: "app-whatsapp-settings",
  standalone: true,
  imports: [ReactiveFormsModule, MatProgressSpinnerModule],
  template: `
    <section class="whatsapp-settings">
      @if (loading()) {
        <p class="loading-status" role="status">
          <mat-spinner diameter="20" aria-hidden="true" /> Consultando WhatsApp…
        </p>
      }
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      @if (settings(); as config) {
        <p role="status"><strong>{{ statuses[config.connection] }}</strong></p>
        @if (!master()) {
          <p>WhatsApp pessoal: {{ config.personalPhone || "Não informado" }}</p>
        }
        @if (master()) {
          <p>Este número envia senhas provisórias a coordenadores e responsáveis da banca.</p>
        } @else {
          <p>Use um número exclusivo para enviar convites. Seu WhatsApp pessoal permanece como contato da conta.</p>
        }
        <form [formGroup]="phoneForm" (ngSubmit)="phoneForm.valid && pair()">
          <label>
            Número de envio
            <input name="senderPhone" type="tel" autocomplete="tel" maxlength="30"
              placeholder="+55 21 99999-9999" formControlName="senderPhone" required />
          </label>
          <div class="whatsapp-settings-actions">
            @if (config.connection !== "connected" && config.connection !== "mismatch") {
              <button class="primary" type="submit" [disabled]="loading() || phoneForm.invalid">
                {{ qrCode() ? "Atualizar QR Code" : "Conectar WhatsApp" }}
              </button>
            }
            @if (config.connection !== "disconnected" || pairing()) {
              <button class="secondary-action" type="button" [disabled]="loading()" (click)="disconnect()">Desconectar</button>
            }
            <button class="secondary-action" type="button" [disabled]="loading()" (click)="refresh()">Atualizar status</button>
          </div>
        </form>
        @if (qrCode(); as image) {
          <div class="whatsapp-pairing">
            <img [src]="image" alt="QR Code para vincular o número de envio ao WhatsApp" width="220" height="220" />
            <p>No celular do número de envio, abra <strong>Aparelhos conectados → Conectar um aparelho</strong> e escaneie o QR Code.</p>
          </div>
        } @else if (pairing() && config.connection !== "connected") {
          <p class="muted" role="status">Aguardando QR Code. O sistema tentará atualizar automaticamente.</p>
        }
        @if (config.connection === "mismatch") {
          <p class="error" role="alert">O número conectado não corresponde ao número de envio. Desconecte e pareie o aparelho correto.</p>
        }
        @if (master()) {
          <form [formGroup]="urlForm" (ngSubmit)="urlForm.valid && savePublicUrl()">
            <label>
              Endereço HTTPS dos convites
              <input type="url" name="invitationUrl" formControlName="publicUrl" placeholder="https://concursos.exemplo.com.br" />
            </label>
            <div class="whatsapp-settings-actions">
              <button class="secondary-action" type="submit" [disabled]="loading()">Salvar endereço</button>
            </div>
            <p class="muted">O endereço deve abrir a aplicação no celular do participante.</p>
          </form>
        } @else if (!config.publicUrlReady) {
          <p class="muted">O administrador precisa configurar o endereço público antes do envio de convites.</p>
        }
      } @else if (!loading()) {
        <button class="secondary-action" type="button" (click)="refresh()">Tentar novamente</button>
      }
    </section>
  `,
  styles: [`
    .whatsapp-settings { display: grid; gap: 12px; max-width: 640px; }
    .whatsapp-settings p { margin: 0; }
    .whatsapp-settings form { display: grid; gap: 10px; }
    .whatsapp-settings label { margin: 0; }
    .whatsapp-settings-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
    .whatsapp-pairing { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; }
    .whatsapp-pairing img { max-width: 100%; height: auto; border-radius: 8px; background: white; }
    .whatsapp-pairing p { flex: 1 1 190px; }
  `],
})
export class WhatsAppSettingsComponent implements OnInit {
  readonly api = input.required<string>();
  readonly token = input.required<string>();
  readonly master = input(false);

  private readonly http = inject(HttpClient);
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

  ngOnInit(): void {
    void this.refresh();
    interval(4000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.pairing() && !this.loading()) void this.refreshPairing();
    });
  }

  private headers() {
    return new HttpHeaders({ Authorization: `Bearer ${this.token()}` });
  }

  private endpoint(path = "") {
    return `${this.api()}/whatsapp/settings${path}`;
  }

  private async status() {
    return firstValueFrom(this.http.get<WhatsAppSettings>(this.endpoint(), { headers: this.headers() }));
  }

  async refresh(): Promise<void> {
    await this.request(async () => {
      const config = await this.status();
      if (!this.settings()) {
        this.phoneForm.controls.senderPhone.setValue(config.senderPhone ?? "");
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
      await firstValueFrom(this.http.delete(this.endpoint("/connection"), { headers: this.headers() }));
      this.pairing.set(false);
      this.qrCode.set(null);
      this.applyStatus(await this.status());
    });
  }

  async savePublicUrl(): Promise<void> {
    await this.request(async () => {
      const result = await firstValueFrom(this.http.put<{ publicUrl: string }>(
        this.endpoint("/invitation-url"), { url: this.urlForm.controls.publicUrl.value.trim() }, { headers: this.headers() },
      ));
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
    const result = await firstValueFrom(this.http.post<{ qrCode: string | null }>(
      this.endpoint("/pair"), { phone: this.pairingPhone }, { headers: this.headers() },
    ));
    this.qrCode.set(result.qrCode);
    this.nextQrAt = Date.now() + (result.qrCode ? 25_000 : 4000);
  }

  private async refreshPairing(): Promise<void> {
    await this.request(async () => {
      this.applyStatus(await this.status());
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
      this.error.set(typeof detail === "string" ? detail : "Não foi possível acessar a configuração do WhatsApp.");
      if (background) {
        this.pairing.set(false);
        this.qrCode.set(null);
      }
    } finally {
      this.loading.set(false);
    }
  }
}
