import * as auditRepository from "../repositories/audit.repository";
import { Db } from "../repositories/database.repository";
import { Injectable } from "@nestjs/common";
import { tap } from "rxjs/operators";

@Injectable()
export class AuditInterceptor {
  constructor(private db: Db) {}
  intercept(context: any, next: any) {
    const req = context.switchToHttp().getRequest();
    return next.handle().pipe(
      tap({
        next: () => {
          if (!String(req.originalUrl || "").includes("/auth/"))
            void auditRepository
              .recordRequest(this.db, {
                actorId: req.user?.sub || null,
                action: `${req.method} ${String(req.baseUrl || "")}${String(req.route?.path || "/unmatched")}`,
                targetType: "HTTP_REQUEST",
                details: { status: req.res?.statusCode || 200 },
              })
              .catch(() => undefined);
        },
      }),
    );
  }
}
