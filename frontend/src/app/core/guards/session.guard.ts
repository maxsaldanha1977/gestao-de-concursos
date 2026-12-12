import { inject } from "@angular/core";
import { CanMatchFn } from "@angular/router";
import { SessionService } from "../services/session.service";

export const sessionGuard: CanMatchFn = () => !!inject(SessionService).token;
