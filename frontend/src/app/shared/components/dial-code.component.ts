import { Component, computed, signal } from "@angular/core";
import { brazil, findCountries, type PhoneCountry } from "../phone-country";

@Component({
  selector: "app-dial-code",
  templateUrl: "./dial-code.component.html",
  styleUrl: "./dial-code.component.scss",
  host: { "[hidden]": "!active()" },
})
export class DialCodeComponent {
  readonly active = signal(false);
  readonly country = signal<PhoneCountry | undefined>(brazil);
  readonly query = signal("");
  readonly options = computed(() => findCountries(this.query()));
  readonly label = computed(() => {
    const c = this.country();
    return c ? c.name + " (+" + c.code + ")" : "Código internacional";
  });
  input?: HTMLInputElement;
  select?: (country: PhoneCountry) => void;

  open(dialog: HTMLDialogElement, search: HTMLInputElement) {
    if (!this.input || this.input.disabled || this.input.readOnly) return;
    this.query.set("");
    search.value = "";
    dialog.showModal();
    search.focus();
    dialog.querySelector(".choices")?.scrollTo(0, 0);
  }

  choose(dialog: HTMLDialogElement, country: PhoneCountry) {
    dialog.close();
    this.select?.(country);
    this.input?.focus();
  }
}
