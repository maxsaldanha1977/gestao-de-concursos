import { Component, computed, input } from "@angular/core";
import { formatValue } from "../input-mask";
import { splitPhone } from "../phone-country";

@Component({
  selector: "app-phone-number",
  template: `
    @if (number(); as phone) {
      @if (phone.country; as country) {
        <span class="flag" [title]="country.name + ' (+' + country.code + ')'" role="img"
          [attr.aria-label]="country.name + ', código +' + country.code">
          @if (country.flag) { <img [src]="country.flag" alt="" width="20" height="15" /> }
          @else { {{ country.emoji }} }
        </span>
      }
      {{ phone.display }}
    } @else { Não informado }
  `,
  styles: [`
    :host { overflow-wrap: anywhere; color: inherit; font: inherit; }
    .flag { display: inline-flex; vertical-align: middle; margin-right: 4px; }
    img { border-radius: 2px; box-shadow: 0 0 0 1px var(--color-divider); }
  `],
})
export class PhoneNumberComponent {
  readonly value = input<string | null | undefined>();
  readonly number = computed(() => {
    const value = this.value()?.trim();
    if (!value) return null;
    const { country, national } = splitPhone(value);
    const display = country?.iso === "BR" ? formatValue(national, "PHONE") : country ? national : value;
    return { country, display };
  });
}
