import { ApplicationConfig, DEFAULT_CURRENCY_CODE, LOCALE_ID, provideZoneChangeDetection } from "@angular/core";
import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { provideAnimationsAsync } from "@angular/platform-browser/animations/async";
import { provideRouter, withDisabledInitialNavigation } from "@angular/router";
import { DateAdapter, MAT_DATE_LOCALE, MAT_NATIVE_DATE_FORMATS, provideNativeDateAdapter } from "@angular/material/core";
import { BrazilianDateAdapter } from "./core/services/brazilian-date-adapter";
import { authInterceptor } from "./core/interceptors/auth.interceptor";
import { routes } from "./app.routes";

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection(),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideAnimationsAsync(),
    // A navegação interna preserva os links públicos #convite e #presenca.
    provideRouter(routes, withDisabledInitialNavigation()),
    { provide: LOCALE_ID, useValue: "pt-BR" },
    { provide: DEFAULT_CURRENCY_CODE, useValue: "BRL" },
    provideNativeDateAdapter({
      ...MAT_NATIVE_DATE_FORMATS,
      display: {
        ...MAT_NATIVE_DATE_FORMATS.display,
        dateInput: { day: "2-digit", month: "2-digit", year: "numeric" },
      },
    }),
    { provide: MAT_DATE_LOCALE, useValue: "pt-BR" },
    { provide: DateAdapter, useClass: BrazilianDateAdapter },
  ],
};
