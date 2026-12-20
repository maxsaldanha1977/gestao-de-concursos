import { ApplicationRef, createComponent } from "@angular/core";
import { DialCodeComponent } from "./components/dial-code.component";
import { PhoneEditor } from "./phone-editor";
import { formatValue, maskInput, setDocumentLimit } from "./input-mask";

export function attachPopupPhone(app: ApplicationRef, input: HTMLInputElement, mask: () => string) {
  const row = document.createElement("div");
  row.className = "dial-field";
  input.before(row);
  const ref = createComponent(DialCodeComponent, { environmentInjector: app.injector });
  row.append(ref.location.nativeElement, input);
  app.attachView(ref.hostView);
  const editor = new PhoneEditor(input, ref.instance, () => {});
  const refresh = () => {
    setDocumentLimit(input, mask());
    editor.write(input.value, mask());
    if (!editor.active) input.value = formatValue(input.value, mask());
    ref.changeDetectorRef.detectChanges();
  };
  refresh();
  input.addEventListener("input", () => {
    if (editor.active) editor.edit();
    else maskInput(input, mask());
  });
  return {
    value: () => editor.active ? editor.value : undefined,
    changeType: () => { input.value = ""; refresh(); },
    destroy: () => { app.detachView(ref.hostView); ref.destroy(); },
  };
}
