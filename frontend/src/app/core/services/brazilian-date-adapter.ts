import { Injectable } from "@angular/core";
import { NativeDateAdapter } from "@angular/material/core";

@Injectable()
export class BrazilianDateAdapter extends NativeDateAdapter {
  override parse(value: unknown): Date | null {
    if (typeof value !== "string" || !value.trim()) return null;

    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
    if (!match) return this.invalid();

    const [, day, month, year] = match.map(Number);
    if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) {
      return this.invalid();
    }
    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date.getMonth() === month - 1 ? date : this.invalid();
  }

  static fromApi(value: string | null | undefined): Date | null {
    if (!value) return null;

    const [year, month, day] = new Date(value).toISOString().slice(0, 10).split("-").map(Number);
    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date;
  }

  static toApi(value: Date | null): string | undefined {
    if (!value) return undefined;

    const year = String(value.getFullYear()).padStart(4, "0");
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
}
