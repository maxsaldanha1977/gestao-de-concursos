import { A11yModule } from "@angular/cdk/a11y";
import { ConnectedPosition, OverlayModule } from "@angular/cdk/overlay";
import { DOCUMENT } from "@angular/common";
import { Component, inject } from "@angular/core";
import { MatIconModule } from "@angular/material/icon";

@Component({
  selector: "app-theme-preference",
  standalone: true,
  imports: [A11yModule, OverlayModule, MatIconModule],
  template: `
    <button
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      class="quiet theme-toggle"
      type="button"
      aria-label="Tema"
      aria-haspopup="dialog"
      [attr.aria-expanded]="open"
      [attr.aria-controls]="open ? 'interface-theme-options' : null"
      (click)="open = !open"
    >
      <mat-icon aria-hidden="true">palette</mat-icon>
    </button>
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="open"
      [cdkConnectedOverlayPositions]="positions"
      [cdkConnectedOverlayHasBackdrop]="true"
      cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
      (backdropClick)="open = false"
      (detach)="open = false"
    >
      <div
        id="interface-theme-options"
        role="dialog"
        aria-modal="true"
        aria-label="Opções de tema"
        cdkTrapFocus
        [cdkTrapFocusAutoCapture]="true"
      >
        <fieldset class="theme-preference" aria-label="Tema">
          @for (option of options; track option.value) {
            <label>
              <input
                type="radio"
                name="interface-theme"
                [value]="option.value"
                [checked]="preference === option.value"
                [attr.cdkFocusInitial]="preference === option.value ? '' : null"
                (change)="setPreference(option.value)"
              />
              {{ option.label }}
            </label>
          }
        </fieldset>
      </div>
    </ng-template>
  `,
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

  setPreference(preference: string): void {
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
