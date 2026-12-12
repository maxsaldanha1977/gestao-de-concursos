import { HttpContext, HttpContextToken, HttpInterceptorFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { SessionService } from "../services/session.service";

const requiresSession = new HttpContextToken(() => false);

export function authenticated() {
  return { context: new HttpContext().set(requiresSession, true) };
}

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.context.get(requiresSession)) return next(request);
  const token = inject(SessionService).token;
  return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};
