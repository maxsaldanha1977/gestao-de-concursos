import { PhoneNumberComponent } from "../../../shared/components/phone-number.component";
import { MatIconModule } from "@angular/material/icon";
import { Component, inject, output, signal } from "@angular/core";
import { DatePipe } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { firstValueFrom } from "rxjs";
import Swal from "sweetalert2";
import { AdministrationService } from "../services/administration.service";
import type { CoordinatorRegistration } from "../models/coordinator-registration";

@Component({
  selector: "app-coordinator-approvals",
  imports: [PhoneNumberComponent, MatIconModule, FormsModule, DatePipe],
  templateUrl: "./coordinator-approvals.component.html",
  styleUrl: "./coordinator-approvals.component.scss",
})
export class CoordinatorApprovalsComponent {
  private readonly api = inject(AdministrationService);
  readonly approved = output<void>();
  readonly requests = signal<CoordinatorRegistration[]>([]);
  readonly busy = signal(false);
  readonly error = signal("");
  readonly feedback = signal("");
  readonly fees: Record<string, number | null> = {};

  ngOnInit() {
    void this.refresh();
  }

  async refresh() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set("");
    this.feedback.set("");
    try {
      this.requests.set(await firstValueFrom(this.api.pendingCoordinators()));
    } catch {
      this.error.set("Não foi possível carregar os cadastros pendentes.");
    } finally {
      this.busy.set(false);
    }
  }

  async decide(request: CoordinatorRegistration, approve: boolean) {
    if (this.busy()) return;
    const fee = this.fees[request.id];
    if (approve && (fee == null || !Number.isFinite(fee) || fee < 0 || fee > 99999999.99 ||
        Math.abs(fee * 100 - Math.round(fee * 100)) > 1e-6)) {
      this.error.set("Informe a mensalidade com até duas casas decimais ou 0 para VIP.");
      return;
    }
    this.error.set("");
    this.feedback.set("");
    this.busy.set(true);
    try {
      const plan = fee === 0 ? "Plano VIP gratuito" :
        "Mensalidade de " + fee?.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      const decision = await Swal.fire({
        title: approve ? "Aprovar cadastro?" : "Recusar cadastro?",
        text: request.name + " (" + request.email + "). " +
          (approve ? plan + "." : "A solicitação será removida. A pessoa poderá se cadastrar novamente."),
        icon: approve ? "question" : "warning",
        showCancelButton: true, cancelButtonText: "Cancelar", confirmButtonText: approve ? "Aprovar" : "Recusar",
      });
      if (!decision.isConfirmed) return;
      if (approve) {
        await firstValueFrom(this.api.approveCoordinator(request.id, fee!));
        this.approved.emit();
      } else {
        await firstValueFrom(this.api.rejectCoordinator(request.id));
      }
      this.requests.update(rows => rows.filter(item => item.id !== request.id));
      delete this.fees[request.id];
      this.feedback.set(approve ? "Cadastro aprovado. O coordenador já pode entrar com a senha escolhida." : "Cadastro recusado.");
    } catch (err: any) {
      this.error.set(typeof err.error?.message === "string" ? err.error.message : "Não foi possível processar o cadastro.");
    } finally {
      this.busy.set(false);
    }
  }
}
