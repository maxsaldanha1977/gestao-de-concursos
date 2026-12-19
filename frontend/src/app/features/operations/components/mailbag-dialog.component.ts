import { Component, inject, signal, viewChild } from "@angular/core";
import { FormControl, ReactiveFormsModule, Validators } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatCheckboxModule } from "@angular/material/checkbox";
import { ErrorStateMatcher } from "@angular/material/core";
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSelect, MatSelectModule } from "@angular/material/select";
import { firstValueFrom } from "rxjs";
import { OperationsService } from "../services/operations.service";

interface MailbagDialogData {
  eventId: string;
  bagId?: string;
  receivedCode?: string;
  openingStatus?: string;
  total: number;
  max: number;
  used: string[];
}

@Component({
  selector: "app-mailbag-dialog",
  imports: [ReactiveFormsModule, MatButtonModule, MatCheckboxModule, MatDialogModule,
    MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: "./mailbag-dialog.component.html",
  styleUrl: "./mailbag-dialog.component.scss",
})
export class MailbagDialogComponent {
  readonly data = inject<MailbagDialogData>(MAT_DIALOG_DATA);
  readonly dialog = inject(MatDialogRef<MailbagDialogComponent, string>);
  private readonly api = inject(OperationsService);
  readonly immediate: ErrorStateMatcher = { isErrorState: control => !!control?.invalid };
  readonly count = new FormControl<number | null>(this.data.total || null, [
    Validators.required, Validators.min(1), Validators.max(this.data.max),
    control => Number.isInteger(control.value) ? null : { integer: true },
  ]);
  readonly code = new FormControl("", { nonNullable: true, validators: Validators.required });
  readonly status = new FormControl("", { nonNullable: true, validators: Validators.required });
  readonly observation = new FormControl("", { nonNullable: true });
  readonly occurrence = new FormControl("", { nonNullable: true });
  readonly confirmed = new FormControl(false, { nonNullable: true, validators: Validators.requiredTrue });
  readonly photos = ["Foto da etiqueta", "Foto do lacre"].map(label => ({
    label, file: new FormControl<File | null>(null, Validators.required), error: "",
  }));
  readonly saving = signal(false);
  readonly error = signal("");
  codes: string[] = [];

  private readonly sealState = viewChild<MatSelect>("sealState");

  constructor() {
    this.status.valueChanges.subscribe(() => this.updateObservation());
    if (this.data.total) this.continue();
  }

  continue() {
    if (this.count.invalid) return;
    const total = this.count.value!;
    const pad = (n: number) => String(n).padStart(3, "0");
    const used = new Set(this.data.used);
    this.codes = Array.from({ length: total }, (_, i) => `${pad(i + 1)}/${pad(total)}`)
      .filter(code => !used.has(code));
    this.code.setValue(this.codes[0]);
    if (!this.data.total) requestAnimationFrame(() => this.sealState()?.focus());
  }

  get mismatch() {
    return !!this.data.openingStatus && !!this.status.value && this.status.value !== this.data.openingStatus;
  }

  private updateObservation() {
    this.observation.setValidators(this.mismatch ? [Validators.required, Validators.pattern(/\S/)] : []);
    this.observation.updateValueAndValidity();
  }

  selectPhoto(index: number, input: HTMLInputElement) {
    const photo = this.photos[index];
    const file = input.files?.[0];
    photo.error = file && !file.type.startsWith("image/") ? "Selecione uma imagem."
      : file && file.size > 7 * 1024 * 1024 ? "A foto deve ter até 7 MB." : "";
    if (photo.error) input.value = "";
    photo.file.setValue(photo.error ? null : file ?? null);
    this.error.set("");
  }

  private read(file: File) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Não foi possível ler a foto."));
      reader.readAsDataURL(file);
    });
  }

  get invalid() {
    return this.code.invalid || this.status.invalid || this.observation.invalid ||
      this.confirmed.invalid || this.photos.some(photo => photo.file.invalid);
  }

  async save() {
    if (this.invalid || this.saving()) return;
    this.saving.set(true);
    this.dialog.disableClose = true;
    this.error.set("");
    try {
      const [photoData, sealPhotoData] = await Promise.all(this.photos.map(p => this.read(p.file.value!)));
      const draft = { labelId: this.code.value, sealStatus: this.status.value,
        observation: this.observation.value.trim(), occurrence: this.occurrence.value.trim(),
        photoData, sealPhotoData, visualConfirmed: this.confirmed.value };
      const { eventId, bagId } = this.data;
      await firstValueFrom(bagId ? this.api.saveClosingCheck(eventId, bagId, draft)
        : this.api.registerOpeningBag(eventId, draft));
      this.dialog.close(draft.labelId);
    } catch (error: any) {
      this.error.set(error.error?.message || "Não foi possível salvar. Confira as fotos e tente novamente.");
      this.dialog.disableClose = false;
      this.saving.set(false);
    }
  }
}
