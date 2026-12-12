import { environment } from "../config/environment";
import * as bcrypt from "bcrypt";
import { Injectable, OnModuleInit } from "@nestjs/common";
import { DatabaseConnection } from "../config/database.config";

@Injectable()
export class Db extends DatabaseConnection implements OnModuleInit {
  async onModuleInit() {
    await this.connect();
    const email = environment.MASTER_EMAIL?.trim().toLowerCase();
    const password = environment.MASTER_PASSWORD;
    if (
      !email ||
      !password ||
      (await this.user.findFirst({
        where: { role: "MASTER" },
        select: { id: true },
      }))
    )
      return;
    const name = environment.MASTER_NAME?.trim() || "Administrador Master";
    const existing = await this.user.findUnique({ where: { email } });
    if (existing)
      throw new Error(
        "MASTER_EMAIL já está cadastrado em outra conta. Configure um e-mail exclusivo para o perfil master.",
      );
    await this.user.create({
      data: {
        email,
        name,
        passwordHash: await bcrypt.hash(password, 12),
        role: "MASTER",
        mustChangePassword: true,
      },
    });
  }
}
