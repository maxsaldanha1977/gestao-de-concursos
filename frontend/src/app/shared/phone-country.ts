import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";

const names = new Intl.DisplayNames(["pt-BR"], { type: "region" });
export const countries = getCountries().map(iso => ({
  iso, code: getCountryCallingCode(iso), name: names.of(iso) || iso,
  flag: iso === "AC" || iso === "TA" ? null : "assets/flags/" + iso.toLowerCase() + ".svg",
  emoji: String.fromCodePoint(...Array.from(iso, c => c.charCodeAt(0) + 127397)),
}));
export type PhoneCountry = typeof countries[number];
const byIso = new Map(countries.map(country => [country.iso, country]));
export const brazil = byIso.get("BR")!;
const byCode = new Map(countries.map(country => [country.code as string, country]));
for (const iso of ["US", "GB", "RU", "FR", "FI", "IT", "AU", "NO", "NZ", "SH", "GP", "CW", "RE", "MA"] as CountryCode[]) {
  const country = byIso.get(iso)!;
  byCode.set(country.code, country);
}
countries.sort((a, b) => Number(b === brazil) - Number(a === brazil) || a.name.localeCompare(b.name, "pt-BR"));

export function findCountries(query: string) {
  const clean = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const term = clean(query.trim()).replace(/^\+/, "");
  return countries.filter(c => c.code.startsWith(term) || clean(c.name).includes(term) || clean(c.iso) === term);
}

// O contrato atual trata números sem + de 10 ou 11 dígitos como locais.
export function splitPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  const hasPrefix = value.trimStart().startsWith("+");
  // Cadastros antigos podem conter o zero de ligação nacional antes do DDD.
  if (!hasPrefix && /^0[1-9]\d{9,10}$/.test(digits)) {
    return { country: brazil, national: digits.slice(1), international: false };
  }
  const international = hasPrefix || digits.length > 11;
  if (!international) return { country: brazil, national: digits, international: false };
  const parsed = parsePhoneNumberFromString("+" + digits);
  const country = (parsed?.country && byIso.get(parsed.country)) ||
    byCode.get(digits.slice(0, 3)) || byCode.get(digits.slice(0, 2)) || byCode.get(digits[0]);
  return { country, national: country ? digits.slice(country.code.length) : digits, international: true };
}

export function phoneValue(country: PhoneCountry, national: string, pix: boolean, explicit: boolean) {
  if (!national) return "";
  if (country.iso === "BR" && (!explicit || national.length < 10)) return national;
  return (pix || country.iso === "BR" ? "" : "+") + country.code + national;
}

export function whatsappDigits(value: string | null | undefined) {
  const { country, national } = splitPhone(value || "");
  if (!country || !national || (country === brazil && national.length < 10)) return "";
  const digits = country.code + national;
  return /^\d{10,15}$/.test(digits) ? digits : "";
}
