import { MatIconModule } from "@angular/material/icon";
import { MailbagPhotoComponent } from "./mailbag-photo.component";
import { Component, viewChildren, inject, signal, viewChild } from "@angular/core";
import { FormControl, ReactiveFormsModule, Validators } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatSlideToggleModule } from "@angular/material/slide-toggle";
import { ErrorStateMatcher } from "@angular/material/core";
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSelect, MatSelectModule } from "@angular/material/select";
import { firstValueFrom } from "rxjs";
import { OperationsService } from "../services/operations.service";

interface MailbagDialogData {
  eventId: string;
  bags?: { id: string; labelId: string; openingStatus?: string }[];
  total: number;
  max: number;
  used: string[];
}

@Component({
  selector: "app-mailbag-dialog",
  imports: [MatIconModule, MailbagPhotoComponent, ReactiveFormsModule, MatButtonModule, MatSlideToggleModule, MatDialogModule,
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
  readonly bagId = new FormControl(this.data.bags?.length === 1 ? this.data.bags[0].id : "", {
    nonNullable: true, validators: this.data.bags ? Validators.required : [],
  });
  readonly code = new FormControl("", { nonNullable: true, validators: Validators.required });
  readonly status = new FormControl("", { nonNullable: true, validators: Validators.required });
  readonly observation = new FormControl("", { nonNullable: true });
  readonly occurrence = new FormControl("", { nonNullable: true });
  readonly confirmed = new FormControl(false, { nonNullable: true, validators: Validators.requiredTrue });
  readonly photos = ["Foto da etiqueta", "Foto do lacre"].map(label => ({
    label, data: new FormControl("", { nonNullable: true, validators: Validators.required }),
  }));
  readonly saving = signal(false);
  readonly error = signal("");
  codes: string[] = [];

  private readonly receivedBag = viewChild<MatSelect>("receivedBag");
  private readonly sealState = viewChild<MatSelect>("sealState");

  constructor() {
    this.bagId.valueChanges.subscribe(() => this.updateObservation());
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
    if (!this.data.total) requestAnimationFrame(() => {
      if (this.bagId.invalid) this.receivedBag()?.focus();
      else this.sealState()?.focus();
    });
  }

  get mismatch() {
    const openingStatus = this.data.bags?.find(bag => bag.id === this.bagId.value)?.openingStatus;
    return !!openingStatus && !!this.status.value && this.status.value !== openingStatus;
  }

  private updateObservation() {
    this.observation.setValidators(this.mismatch ? [Validators.required, Validators.pattern(/\S/)] : []);
    this.observation.updateValueAndValidity();
  }

  private readonly photoInputs = viewChildren(MailbagPhotoComponent);

  get readingPhoto() {
    return this.photoInputs().some(photo => photo.reading());
  }

  get invalid() {
    return this.count.invalid || this.bagId.invalid || this.code.invalid || this.status.invalid || this.observation.invalid ||
      this.confirmed.invalid || this.readingPhoto || this.photos.some(photo => photo.data.invalid);
  }

  async save() {
    if (this.invalid || this.saving()) return;
    this.saving.set(true);
    this.dialog.disableClose = true;
    this.error.set("");
    try {
      const [photoData, sealPhotoData] = this.photos.map(photo => photo.data.value);
      const draft = { labelId: this.code.value, sealStatus: this.status.value,
        observation: this.observation.value.trim(), occurrence: this.occurrence.value.trim(),
        photoData, sealPhotoData, visualConfirmed: this.confirmed.value };
      const { eventId } = this.data;
      const bagId = this.bagId.value;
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
