import { Prisma } from "@prisma/client";

export function findFirstUserForSubmit(
  db: Prisma.TransactionClient,
  formCoordinatorId: string | undefined,
  coordinatorEmail: string,
) {
  return db.user.findFirst({
    where: {
      ...(formCoordinatorId ? { id: formCoordinatorId } : {}),
      email: coordinatorEmail,
      role: "COORDENADOR",
      active: true,
    },
    select: { id: true },
  });
}
