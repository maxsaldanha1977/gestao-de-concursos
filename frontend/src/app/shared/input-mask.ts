const patterns: Record<string, string> = {
  CPF: "###.###.###-##",
  CNPJ: "##.###.###/####-##",
  DATE: "##/##/####",
};

function applyPattern(digits: string, pattern: string): string {
  let result = "";
  let index = 0;
  for (const char of pattern) {
    if (index >= digits.length) break;
    result += char === "#" ? digits[index++] : char;
  }
  return result;
}

export function rawValue(value: string, mask: string): string {
  if (mask === "MONEY") {
    const clean = value.replace(/R\$|\s/g, "");
    return clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
  }
  if (mask === "DATE" && /^\d{4}-\d{2}-\d{2}$/.test(value))
    return value.split("-").reverse().join("");
  const digits = value.replace(/\D/g, "");
  if (mask === "PHONE" && value.trim().startsWith("+") && !/^55\d{10,11}$/.test(digits))
    return "+" + digits;
  return patterns[mask] || mask === "PHONE" || mask === "TELEFONE" ? digits : value;
}

const reais = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatValue(value: string, mask: string): string {
  if (!value) return "";
  if (mask === "MONEY") return reais.format(Number(value));
  const digits = value.replace(/\D/g, "");
  if (patterns[mask]) return applyPattern(digits, patterns[mask]);
  if (mask !== "PHONE" && mask !== "TELEFONE") return value;
  const country = /^55\d{10,11}$/.test(digits);
  if (!country && value.startsWith("+")) return "+" + digits;
  const local = country ? digits.slice(2) : digits;
  if (local.length > 11) return digits;
  return (country ? "+55 " : "") +
    applyPattern(local, local.length === 11 ? "(##) #####-####" : "(##) ####-####");
}

// O limite considera os dígitos, sem contar espaços, parênteses e hífens.
function limitPhone(value: string, mask: string): string {
  const digits = value.replace(/\D/g, "");
  const international = value.trimStart().startsWith("+");
  if (international && mask === "PHONE" && !digits.startsWith("55"))
    return "+" + digits.slice(0, 15);
  const withCountry = digits.startsWith("55") &&
    (international || mask === "TELEFONE" || !value.trimStart().startsWith("("));
  return (international && mask === "PHONE" ? "+" : "") + digits.slice(0, withCountry ? 13 : 11);
}

export function setDocumentLimit(input: HTMLInputElement, mask: string) {
  if (mask === "CPF" || mask === "CNPJ") input.maxLength = patterns[mask].length;
  else if (input.maxLength === patterns.CPF.length || input.maxLength === patterns.CNPJ.length)
    input.removeAttribute("maxlength");
}

export function maskInput(input: HTMLInputElement, mask: string): string {
  const before = input.value;
  const cursor = input.selectionStart ?? before.length;
  const raw = mask === "PHONE" || mask === "TELEFONE"
    ? limitPhone(before, mask) : rawValue(before, mask);
  let next = formatValue(raw, mask);
  if (mask === "MONEY") {
    const [whole, fraction] = raw.split(".");
    next = whole.replace(/\D/g, "");
    if (fraction !== undefined) next = (next || "0") + "," + fraction.replace(/\D/g, "").slice(0, 2);
    if (raw.includes("-")) next = "";
  }
  if (before !== next) {
    input.value = next;
    let remaining = before.slice(0, cursor).replace(/\D/g, "").length;
    let position = 0;
    while (position < next.length && remaining > 0) {
      if (/\d/.test(next[position])) remaining--;
      position++;
    }
    if (cursor === before.length) position = next.length;
    input.setSelectionRange(position, position);
  }
  return rawValue(next, mask);
}

export function bindPopupMask(input: HTMLInputElement, mask: () => string) {
  if (mask() === "MONEY") {
    input.type = "text";
    input.inputMode = "decimal";
    input.addEventListener("focus", () => {
      input.value = rawValue(input.value, "MONEY").replace(".", ",");
    });
    input.addEventListener("blur", () => {
      input.value = formatValue(rawValue(input.value, "MONEY"), "MONEY");
    });
  }
  setDocumentLimit(input, mask());
  input.value = formatValue(input.value, mask());
  input.addEventListener("input", () => maskInput(input, mask()));
}
