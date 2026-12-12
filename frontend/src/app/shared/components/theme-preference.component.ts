import { A11yModule } from "@angular/cdk/a11y";
import { ConnectedPosition, OverlayModule } from "@angular/cdk/overlay";
import { DOCUMENT } from "@angular/common";
import { Component, inject } from "@angular/core";

@Component({
  selector: "app-theme-preference",
  standalone: true,
  imports: [A11yModule, OverlayModule],
  templateUrl: "./theme-preference.component.html",
})
export class ThemePreferenceComponent {
  private readonly root = inject(DOCUMENT).documentElement;
  open = false;
  readonly positions: ConnectedPosition[] = [
    { originX: "end", originY: "bottom", overlayX: "end", overlayY: "top", offsetY: 6 },
    { originX: "end", originY: "top", overlayX: "end", overlayY: "bottom", offsetY: -6 },
  ];
  readonly options = [
    { value: "system", label: "Sistema" },
    { value: "light", label: "Claro" },
    { value: "dark", label: "Escuro" },
  ] as const;
  preference = this.root.dataset["theme"] ?? "system";

  selectPreference(preference: string): void {
    if (!this.open) return;

    this.open = false;
    this.preference = preference;
    if (preference === "system") {
      delete this.root.dataset["theme"];
    } else {
      this.root.dataset["theme"] = preference;
    }

    try {
      localStorage.setItem("gestao-concursos.theme", preference);
    } catch {
      // The current page still honors the choice when storage is unavailable.
    }
  }
}
