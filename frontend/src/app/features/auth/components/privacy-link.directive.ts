import { Directive, inject, input, OnDestroy } from "@angular/core";
import { firstValueFrom, timeout } from "rxjs";
import { AuthService } from "../services/auth.service";

type Contact = { name: string; email: string };

@Directive({
  selector: "a[appPrivacyLink]",
  host: { "[attr.href]": "href" },
})
export class PrivacyLinkDirective implements OnDestroy {
  private readonly api = inject(AuthService);
  readonly coordinator = input<Contact | null>(null);
  readonly reference = input("");
  private readonly key = Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
  private readonly channel = typeof BroadcastChannel === "undefined"
    ? null : new BroadcastChannel("lgpd-" + this.key);
  readonly href = "assets/termo-lgpd.html" + (this.channel ? "#" + this.key : "");

  constructor() {
    // A aba recebe somente o contato público, sem dados pessoais na URL.
    if (this.channel) this.channel.onmessage = async ({ data }) => {
      if (data !== "contact") return;
      const draft = this.coordinator();
      const reference = this.reference().trim();
      const role = draft ? "coordinator" : "participant";
      try {
        const contact = draft || (reference
          ? await firstValueFrom(this.api.coordinatorContact(reference).pipe(timeout(8000)))
          : null);
        this.channel?.postMessage({ role, contact });
      } catch {
        this.channel?.postMessage({ role, unavailable: true });
      }
    };
  }

  ngOnDestroy() {
    this.channel?.close();
  }
}
