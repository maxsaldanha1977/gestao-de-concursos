import { formatValue } from "./input-mask";
import { brazil, phoneValue, splitPhone, type PhoneCountry } from "./phone-country";
import type { DialCodeComponent } from "./components/dial-code.component";

export class PhoneEditor {
  private explicit = false;
  private pix = false;
  private detectCountry = false;
  value = "";

  constructor(private field: HTMLInputElement, private picker: DialCodeComponent, notify: (value: string) => void) {
    picker.input = field;
    picker.select = country => {
      if (field.disabled || field.readOnly) return;
      this.explicit = true;
      this.detectCountry = false;
      picker.country.set(country);
      notify(this.edit());
    };
  }

  write(value: string, mask: string) {
    this.picker.active.set(mask === "PHONE" || mask === "TELEFONE");
    this.pix = mask === "TELEFONE";
    if (!this.picker.active()) return;
    this.value = value;
    const { national, country, international } = splitPhone(value);
    this.picker.country.set(country);
    this.explicit = international;
    this.detectCountry = international;
    this.field.value = country ? this.display(country, national) : value;
  }

  private display(country: PhoneCountry, national: string) {
    return country === brazil && national.length <= 11 ? formatValue(national, "PHONE") : national;
  }

  edit() {
    const text = this.field.value;
    const cursor = this.field.selectionStart ?? text.length;
    let digits = text.replace(/\D/g, "");
    let country = this.picker.country() ?? brazil;
    let removed = 0;
    if (country === brazil && !text.trimStart().startsWith("+") && /^0[1-9]/.test(digits)) {
      digits = digits.slice(1);
      removed = 1;
    } else if (text.trimStart().startsWith("+") || (country === brazil && digits.length > 11 && !text.startsWith("("))) {
      const parts = splitPhone(text);
      if (!parts.country) {
        this.picker.country.set(undefined);
        this.field.value = "+" + digits.slice(0, 15);
        return this.value = this.pix ? digits : this.field.value;
      }
      this.detectCountry = true;
      country = parts.country;
      this.picker.country.set(country);
      this.explicit = true;
      digits = parts.national;
      removed = country.code.length;
    }
    const limit = country === brazil ? 11 : 15 - country.code.length;
    const national = digits.slice(0, limit);
    if (this.detectCountry && country !== brazil && national.length >= 6) {
      country = splitPhone("+" + country.code + national).country ?? country;
      this.picker.country.set(country);
    }
    const next = this.display(country, national);
    if (next !== text) {
      this.field.value = next;
      let count = text.slice(0, cursor).replace(/\D/g, "").length - removed;
      let pos = 0;
      while (pos < next.length && count > 0) if (/\d/.test(next[pos++])) count--;
      if (cursor === text.length) pos = next.length;
      this.field.setSelectionRange(pos, pos);
    }
    return this.value = phoneValue(country, national, this.pix, this.explicit);
  }

  get active() { return this.picker.active(); }
}
