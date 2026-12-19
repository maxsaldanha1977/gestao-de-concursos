import { Directive, ElementRef, forwardRef, inject, Input } from "@angular/core";
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from "@angular/forms";
import { formatValue, maskInput, setDocumentLimit } from "./input-mask";

@Directive({
  selector: "input[appMask]",
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => InputMaskDirective),
    multi: true,
  }],
  host: {
    "(input)": "edit()",
    "(focus)": "focus()",
    "(blur)": "blur()",
  },
})
export class InputMaskDirective implements ControlValueAccessor {
  private input = inject(ElementRef<HTMLInputElement>).nativeElement;
  private mask = "";
  private value = "";
  private change = (_: string | number | null) => {};
  private touched = () => {};

  @Input() set appMask(type: string | null | undefined) {
    this.mask = type || "";
    setDocumentLimit(this.input, this.mask);
    this.input.inputMode = this.mask === "MONEY" ? "decimal"
      : ["CPF", "CNPJ"].includes(this.mask) ? "numeric"
      : ["PHONE", "TELEFONE"].includes(this.mask) ? "tel"
      : this.mask === "EMAIL" ? "email" : "text";
    this.writeValue(this.value);
  }

  writeValue(value: string | number | null) {
    this.value = String(value ?? "");
    this.input.value = formatValue(this.value, this.mask);
  }

  registerOnChange(fn: typeof this.change) { this.change = fn; }
  registerOnTouched(fn: () => void) { this.touched = fn; }
  setDisabledState(disabled: boolean) { this.input.disabled = disabled; }

  edit() {
    this.value = maskInput(this.input, this.mask);
    this.change(this.mask === "MONEY" ? (this.value ? Number(this.value) : null) : this.value);
  }

  focus() {
    if (this.mask === "MONEY") this.input.value = this.value.replace(".", ",");
  }

  blur() {
    this.writeValue(this.value);
    this.touched();
  }
}

// O MatDatepicker mantém seu próprio ControlValueAccessor e recebe a data já formatada.
@Directive({ selector: "input[appDateMask]", host: { inputmode: "numeric" } })
export class DateMaskDirective {
  private input = inject(ElementRef<HTMLInputElement>).nativeElement;
  private format = () => maskInput(this.input, "DATE");

  constructor() { this.input.addEventListener("input", this.format, true); }
  ngOnDestroy() { this.input.removeEventListener("input", this.format, true); }
}
