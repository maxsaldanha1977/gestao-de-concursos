export function registrationInvite(template: string, coordinator: string, formUrl: string) {
  const message = template.replace(/{{(coordenador|formulario)}}/g,
    (_, key) => key === "coordenador" ? coordinator : formUrl);
  return template.includes("{{formulario}}") ? message : `${message}\n\n${formUrl}`;
}
