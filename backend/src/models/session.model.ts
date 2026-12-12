import type { AccessRole } from "@prisma/client";

export interface SessionUser {
  sub: string;
  role: AccessRole;
  mustChangePassword: boolean;
  passwordSessionVersion?: string | null;
}

export interface AuthenticatedRequest {
  user: SessionUser;
}
