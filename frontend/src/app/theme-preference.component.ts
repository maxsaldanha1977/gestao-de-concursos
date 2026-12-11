import { A11yModule } from "@angular/cdk/a11y";
import { ConnectedPosition, OverlayModule } from "@angular/cdk/overlay";
import { DOCUMENT } from "@angular/common";
import { Component, inject } from "@angular/core";

@Component({
  selector: "app-theme-preference",
  standalone: true,
  imports: [A11yModule, OverlayModule],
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
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          fill="#f9dfb7"
          fill-rule="evenodd"
          stroke="#64483a"
          stroke-width="1.2"
          d="M12.6 2.4c5.1 0 9 3.5 9 7.7 0 2.5-1.7 4.2-4.2 4.2h-1.1c-.9 0-1.4.6-1 1.4.4.7.6 1.4.6 2.1 0 2.3-2 3.8-4.7 3.8a9.4 9.4 0 0 1-9.1-9.5c0-5.3 4.7-9.7 10.5-9.7ZM9.2 15.5a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8Z"
        />
        <circle cx="6.4" cy="11.8" r="1.7" fill="#da4c63" />
        <circle cx="9.1" cy="7.1" r="1.7" fill="#d48c13" />
        <circle cx="14.5" cy="6.6" r="1.7" fill="#188985" />
        <circle cx="18.1" cy="10.4" r="1.7" fill="#7650ad" />
      </svg>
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
                (click)="selectPreference(option.value)"
                (change)="selectPreference(option.value)"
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
