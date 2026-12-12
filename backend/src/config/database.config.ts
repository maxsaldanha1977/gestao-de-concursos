import { PrismaClient } from "@prisma/client";

// O datasource PostgreSQL usa DATABASE_URL conforme prisma/schema.prisma.
export class DatabaseConnection extends PrismaClient {
  async connect() {
    await this.$connect();
  }
}
