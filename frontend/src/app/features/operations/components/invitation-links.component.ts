import { Component, computed, input } from "@angular/core";
import { publicFormUrl } from "../models/team-invitation";

@Component({
  selector: "app-invitation-links",
  standalone: true,
  template: `
    @if (url(); as form) {
      <a [href]="form" target="_blank" rel="noopener noreferrer">Pré-cadastro no Google Forms</a>
    } @else {
      <span>Configure o link público do Google Forms em Meu perfil para incluí-lo no convite.</span>
    }
    <span>Aceitar convite: link exclusivo gerado no envio.</span>
  `,
  styles: `
    :host { display: grid; justify-items: start; gap: 10px; margin-top: 10px; }
    a { color: var(--color-action); text-decoration: underline; font-weight: 600; }
  `,
})
export class InvitationLinksComponent {
  readonly formUrl = input<string>();
  readonly url = computed(() => publicFormUrl(this.formUrl()));
}
