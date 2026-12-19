import { Component, DestroyRef, inject, input, output, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";

@Component({
  selector: "app-mailbag-photo",
  imports: [MatButtonModule, MatIconModule],
  templateUrl: "./mailbag-photo.component.html",
  styleUrl: "./mailbag-photo.component.scss",
})
export class MailbagPhotoComponent {
  readonly label = input.required<string>();
  readonly required = input(false);
  readonly value = input<string>();
  readonly valueChange = output<string>();
  readonly reading = signal(false);
  readonly error = signal("");
  private readonly reader = new FileReader();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.reader.abort());
    this.reader.onload = () => this.valueChange.emit(String(this.reader.result));
    this.reader.onerror = () => this.error.set("Não foi possível ler a foto.");
    this.reader.onloadend = () => this.reading.set(false);
  }

  select(source: HTMLInputElement) {
    const file = source.files?.[0];
    if (!file || this.reading()) return;
    source.value = "";
    if (!file.type.startsWith("image/") || !file.size || file.size > 7 * 1024 * 1024) {
      this.error.set("Selecione uma imagem válida de até 7 MB.");
      return;
    }
    this.error.set("");
    this.reading.set(true);
    this.reader.readAsDataURL(file);
  }
}
