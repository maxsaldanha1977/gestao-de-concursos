import { Prisma } from "@prisma/client";
export function recordRequest(
  db: Prisma.TransactionClient,
  data: Prisma.AuditLogUncheckedCreateInput,
) {
  return db.auditLog.create({ data });
}
