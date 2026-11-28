import {
  BadRequestException,
  Body,
  CanActivate,
  Controller,
  Delete,
  ExecutionContext,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  Param,
  Post,
  Put,
  Patch,
  UnauthorizedException,
  UseGuards,
  Req,
  OnModuleInit,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { tap } from "rxjs/operators";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";
import * as nodemailer from "nodemailer";
import { randomBytes } from "node:crypto";
import { Type } from "class-transformer";
import {
  IsEmail,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

const jwtSecret = process.env.JWT_SECRET;
if (
  !jwtSecret ||
  jwtSecret.length < 32 ||
  [
    "replace-with-a-long-random-secret",
    "troque-por-uma-chave-aleatoria-longa",
    "local-development-secret-change-me",
  ].includes(jwtSecret)
)
  throw new Error(
    "JWT_SECRET precisa ser uma chave aleatória exclusiva com pelo menos 32 caracteres.",
  );
async function sendEmail(to: string, subject: string, text: string) {
  const host = process.env.SMTP_HOST;
  if (!host) throw new Error("SMTP_HOST não configurado");
  const transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
  });
}

@Injectable()
class Db extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    await this.$connect();
    const email = process.env.MASTER_EMAIL?.trim().toLowerCase();
    const password = process.env.MASTER_PASSWORD;
    if (
      !email ||
      !password ||
      (await this.user.findFirst({
        where: { role: "MASTER" },
        select: { id: true },
      }))
    )
      return;
    const name = process.env.MASTER_NAME?.trim() || "Administrador Master";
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
class LoginDto {
  @IsEmail() email!: string;
  @MinLength(8) password!: string;
}
class ChangePasswordDto {
  @MinLength(8) password!: string;
}
class MasterSetupDto {
  @IsEmail() email!: string;
  @MinLength(12) password!: string;
}
class MasterCredentialUpdateDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsString() @MinLength(8) currentPassword!: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MinLength(12) password?: string;
}
class CreateCoordinatorDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(2) name!: string;
  @Type(() => Number) @IsNumber() @Min(0) monthlyFee!: number;
}
class EventParticipantDto {
  @IsEmail() email!: string;
  @IsString() name!: string;
  @IsString() spaceId!: string;
  @IsOptional() @IsString() functionId?: string;
  @IsOptional() @IsString() password?: string;
}
class UpdateEventParticipantDto {
  @IsEmail() email!: string;
  @IsString() name!: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
  @IsString() spaceId!: string;
  @IsString() functionId!: string;
  @IsOptional() @IsString() floorId?: string;
  @IsOptional() @IsString() arrivalTime?: string;
}
class ChecklistItemDto {
  @IsString() description!: string;
  @IsInt() @Min(1) quantity!: number;
}
class ExamShiftDto {
  @IsOptional() @IsString() examType?: string;
  @IsOptional() @IsString() coordinatorArrival?: string;
  @IsOptional() @IsString() teamArrival?: string;
  @IsOptional() @IsString() venueCheck?: string;
  @IsOptional() @IsString() gatesOpen?: string;
  @IsOptional() @IsString() gatesClose?: string;
  @IsOptional() @IsString() examStart?: string;
  @IsOptional() @IsString() exitWithoutQuestionBooklet?: string;
  @IsOptional() @IsString() exitWithQuestionBooklet?: string;
  @IsOptional() @IsString() examEndWithoutExtraTime?: string;
  @IsOptional() @IsString() examEndWithExtraTime?: string;
}
class EventScheduleDetailsDto {
  @IsOptional() @IsString() description?: string;
  @IsOptional() @ValidateNested() @Type(() => ExamShiftDto) morning?: ExamShiftDto;
  @IsOptional() @ValidateNested() @Type(() => ExamShiftDto) afternoon?: ExamShiftDto;
}
class EventDto {
  @IsString() name!: string;
  @IsOptional() @IsString() organizer?: string;
  @IsOptional() date?: string;
  @IsOptional() @IsString() entryTime?: string;
  @IsOptional() @IsString() exitNormal?: string;
  @IsOptional() @IsString() exitExtra?: string;
  @IsOptional() @IsString() teamArrival?: string;
  @IsOptional() @IsString() teamDeparture?: string;
  @IsOptional() @IsString() venueContact?: string;
  @IsOptional() @IsString() venueWhatsapp?: string;
  @IsOptional() @IsString() trainingLink?: string;
  @IsOptional() onlineTraining?: boolean;
  @IsOptional() paymentDate?: string;
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EventScheduleDetailsDto)
  scheduleDetails?: EventScheduleDetailsDto;
}
class ProfileDto {
  @IsString() name!: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() pixKey?: string;
  @IsOptional() @IsString() pixKeyType?: string;
}
@Injectable()
class AuthGuard implements CanActivate {
  constructor(
    private jwt: JwtService,
    private db: Db,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/, "");
    try {
      req.user = await this.jwt.verifyAsync(token);
      const account = await this.db.user.findUnique({
        where: { id: req.user.sub },
        select: {
          active: true,
          role: true,
          mustChangePassword: true,
          monthlyFee: true,
          subscriptionPaidUntil: true,
          vipAccess: true,
        },
      });
      if (!account?.active || account.role !== req.user.role)
        throw new UnauthorizedException("Conta inativa ou sessão inválida");
      req.user.mustChangePassword = account.mustChangePassword;
      const path = String(req.originalUrl || "");
      const changePath =
        account.role === "MASTER"
          ? path.endsWith("/auth/master-setup")
          : path.endsWith("/auth/change-password");
      if (account.mustChangePassword && !changePath)
        throw new ForbiddenException(
          "Defina o e-mail de acesso e uma nova senha antes de continuar",
        );
      const billingExempt = [
        "/privacy/subscription",
        "/users/me",
        "/auth/change-password",
      ].some((route) => path.includes(route));
      if (
        account.role === "COORDENADOR" &&
        !account.vipAccess &&
        (!account.monthlyFee ||
          Number(account.monthlyFee) <= 0 ||
          !account.subscriptionPaidUntil ||
          account.subscriptionPaidUntil.getTime() <= Date.now()) &&
        !billingExempt
      )
        throw new ForbiddenException(
          "Mensalidade pendente. Consulte o pagamento em Meu perfil.",
        );
      return true;
    } catch (e: any) {
      if (e instanceof ForbiddenException) throw e;
      throw new UnauthorizedException();
    }
  }
}
@Injectable()
class Api {
  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}
  async login(dto: LoginDto) {
    const user = await this.db.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (
      !user ||
      !user.active ||
      !(await bcrypt.compare(dto.password, user.passwordHash))
    )
      throw new UnauthorizedException("Credenciais inválidas");
    return {
      accessToken: await this.jwt.signAsync({
        sub: user.id,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      }),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
    };
  }
  async changePassword(userId: string, password: string) {
    const user = await this.db.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (await bcrypt.compare(password, user.passwordHash))
      throw new BadRequestException(
        "A nova senha deve ser diferente da senha temporária",
      );
    const updated = await this.db.user.update({
      where: { id: userId },
      data: {
        passwordHash: await bcrypt.hash(password, 12),
        mustChangePassword: false,
      },
    });
    return {
      accessToken: await this.jwt.signAsync({
        sub: updated.id,
        role: updated.role,
        mustChangePassword: false,
      }),
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        mustChangePassword: false,
      },
    };
  }
  async completeMasterSetup(userId: string, email: string, password: string) {
    const user = await this.db.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (user.role !== "MASTER" || !user.mustChangePassword)
      throw new ForbiddenException(
        "A configuração inicial master já foi concluída",
      );
    const normalized = email.trim().toLowerCase();
    if (normalized === user.email)
      throw new BadRequestException(
        "Escolha um e-mail de acesso diferente do e-mail inicial",
      );
    if (await bcrypt.compare(password, user.passwordHash))
      throw new BadRequestException(
        "A nova senha deve ser diferente da senha inicial",
      );
    if (await this.db.user.findUnique({ where: { email: normalized } }))
      throw new BadRequestException(
        "Este e-mail já está sendo usado por outra conta",
      );
    const updated = await this.db.user.update({
      where: { id: userId },
      data: {
        email: normalized,
        passwordHash: await bcrypt.hash(password, 12),
        mustChangePassword: false,
      },
    });
    await this.db.auditLog.create({
      data: {
        actorId: updated.id,
        action: "MASTER_INITIAL_CREDENTIALS_CHANGED",
        targetType: "USER",
        targetId: updated.id,
      },
    });
    return {
      accessToken: await this.jwt.signAsync({
        sub: updated.id,
        role: updated.role,
        mustChangePassword: false,
      }),
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        mustChangePassword: false,
      },
    };
  }
  async scoped(user: any, eventId: string) {
    if (user.role === "MASTER")
      throw new ForbiddenException(
        "O perfil master não tem acesso aos dados dos eventos",
      );
    const event = await this.db.event.findFirst({
      where: {
        id: eventId,
        OR: [
          { coordinatorId: user.sub },
          { assistants: { some: { userId: user.sub } } },
        ],
      },
    });
    if (!event) throw new ForbiddenException("Acesso negado ao evento");
    return event;
  }
}
@Controller("auth")
class AuthController {
  constructor(private api: Api) {}
  @Post("login") login(@Body() d: LoginDto) {
    return this.api.login(d);
  }
  @Post("change-password") @UseGuards(AuthGuard) changePassword(
    @Req() r: any,
    @Body() d: ChangePasswordDto,
  ) {
    if (r.user.role === "MASTER" || !r.user.mustChangePassword)
      throw new ForbiddenException(
        "Use a configuração inicial de credenciais master",
      );
    return this.api.changePassword(r.user.sub, d.password);
  }
  @Post("master-setup") @UseGuards(AuthGuard) masterSetup(
    @Req() r: any,
    @Body() d: MasterSetupDto,
  ) {
    if (r.user.role !== "MASTER" || !r.user.mustChangePassword)
      throw new ForbiddenException("Nenhuma configuração inicial pendente");
    return this.api.completeMasterSetup(r.user.sub, d.email, d.password);
  }
}
@Controller("events")
@UseGuards(AuthGuard)
class EventsController {
  constructor(
    private db: Db,
    private api: Api,
  ) {}
  @Get() async list(@Req() r: any) {
    if (r.user.role === "MASTER")
      throw new ForbiddenException(
        "O perfil master não tem acesso aos dados dos eventos",
      );
    const rows = await this.db.event.findMany({
      where: {
        OR: [
          { coordinatorId: r.user.sub },
          { assistants: { some: { userId: r.user.sub } } },
          { participations: { some: { userId: r.user.sub } } },
        ],
      },
      include: {
        coordinator: { select: { name: true } },
        assistants: {
          include: {
            user: { select: { id: true, name: true } },
            floor: { include: { venue: true, building: true } },
          },
        },
        venues: {
          include: {
            floors: {
              include: {
                spaces: true,
                sectors: {
                  include: { spaces: true },
                },
              },
            },
            buildings: {
              include: {
                floors: {
                  include: {
                    spaces: true,
                    sectors: {
                      include: { spaces: true },
                    },
                  },
                },
              },
            },
          },
        },
        participations: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                pixKey: true,
                pixKeyType: true,
                deletionRequestedAt: true,
              },
            },
            paymentReceipt: true,
            assignments: {
              include: {
                space: {
                  include: {
                    sector: true,
                    floor: { include: { venue: true, building: true } },
                  },
                },
                function: true,
              },
            },
          },
        },
        checklist: true,
        functions: true,
      },
      orderBy: { date: "desc" },
    });
    return rows.map((e) => {
      const isCoordinator = e.coordinatorId === r.user.sub;
      const isAssistant = e.assistants.some((a) => a.userId === r.user.sub);
      const mine = e.participations.filter((p) => p.userId === r.user.sub);
      if (!isCoordinator && !isAssistant)
        return {
          id: e.id,
          name: e.name,
          organizer: e.organizer,
          date: e.date,
          scheduleDetails: e.scheduleDetails,
          assistants: [],
          venues: [],
          functions: [],
          checklist: [],
          participations: mine.map((p) => ({
            id: p.id,
            eventId: p.eventId,
            userId: p.userId,
            attendance: p.attendance,
            user: { id: p.user.id, name: p.user.name },
            assignments: p.assignments.map((a) => ({
              id: a.id,
              function: { id: a.function.id, name: a.function.name },
              arrivalTime: a.arrivalTime,
              space: {
                id: a.space.id,
                name: a.space.name,
                type: a.space.type,
                sector: a.space.sector?.name || "Área geral",
                floor: a.space.floor.name,
                floorCode: a.space.floor.code,
                building: a.space.floor.building?.name || "Prédio A",
                venue: a.space.floor.venue.name,
              },
            })),
          })),
        };
      return {
        ...e,
        assistants: e.assistants.map((a) => ({
          userId: a.userId,
          floorId: a.floorId,
          user: a.user,
          floor: a.floor
            ? {
                id: a.floor.id,
                name: a.floor.name,
                venue: a.floor.venue.name,
                building: a.floor.building?.name || "Prédio A",
              }
            : null,
        })),
        participations: e.participations.map((p: any) => {
          const { paymentReceipt, ...participation } = p;
          return {
            ...participation,
            paymentReceipt: isCoordinator ? paymentReceipt : null,
            user: isCoordinator ? p.user : { id: p.user.id, name: p.user.name },
          };
        }),
      };
    });
  }
  @Post() async create(@Req() r: any, @Body() d: EventDto) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const { date, paymentDate, scheduleDetails, ...rest } = d;
    return this.db.event.create({
      data: {
        ...rest,
        scheduleDetails: scheduleDetails
          ? JSON.parse(JSON.stringify(scheduleDetails))
          : undefined,
        date: date ? new Date(date) : undefined,
        paymentDate: paymentDate ? new Date(paymentDate) : undefined,
        coordinatorId: r.user.sub,
        functions: {
          create: [
            "Fiscal de Sala",
            "Chefe de Sala",
            "Fiscal Volante",
            "Fiscal de Banheiro",
            "Fiscal Aplicador",
          ].map((name) => ({ name })),
        },
      },
    });
  }
  @Put(":id") async update(
    @Req() r: any,
    @Param("id") id: string,
    @Body() d: EventDto,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event) throw new ForbiddenException("Acesso negado ao evento");
    const { date, paymentDate, scheduleDetails, ...rest } = d;
    return this.db.event.update({
      where: { id },
      data: {
        ...rest,
        scheduleDetails: scheduleDetails
          ? JSON.parse(JSON.stringify(scheduleDetails))
          : undefined,
        date: date ? new Date(date) : null,
        paymentDate: paymentDate ? new Date(paymentDate) : null,
      },
    });
  }
  @Delete(":id") async remove(@Req() r: any, @Param("id") id: string) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event) throw new ForbiddenException("Acesso negado ao evento");
    if (
      event.operationStatus !== "NAO_INICIADO" ||
      (await this.db.mailbag.count({ where: { eventId: id } })) > 0
    )
      throw new BadRequestException(
        "Eventos iniciados ou com histórico de malotes não podem ser excluídos",
      );
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: {
          OR: [
            { participation: { eventId: id } },
            { space: { floor: { venue: { eventId: id } } } },
            { function: { eventId: id } },
          ],
        },
      });
      await tx.event.delete({ where: { id } });
    });
    return { id };
  }
  @Post(":id/venues") async addVenue(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    return this.db.venue.create({
      data: {
        eventId: id,
        name: String(b.name),
        address: b.address ? String(b.address) : undefined,
        notes: b.notes ? String(b.notes) : undefined,
      },
    });
  }
  @Put(":id/venues/:venueId") async updateVenue(
    @Req() r: any,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const venue = await this.db.venue.findFirst({
      where: { id: venueId, eventId: id },
    });
    if (!venue) throw new ForbiddenException("Local não pertence ao evento");
    if (!String(b.name || "").trim())
      throw new BadRequestException("Informe o nome do local");
    return this.db.venue.update({
      where: { id: venueId },
      data: {
        name: String(b.name).trim(),
        address: b.address ? String(b.address).trim() : null,
        notes: b.notes ? String(b.notes).trim() : null,
      },
    });
  }
  @Delete(":id/venues/:venueId") async deleteVenue(
    @Req() r: any,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
  ) {
    await this.api.scoped(r.user, id);
    const venue = await this.db.venue.findFirst({
      where: { id: venueId, eventId: id },
    });
    if (!venue) throw new ForbiddenException("Local não pertence ao evento");
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: { space: { floor: { venueId } } },
      });
      await tx.venue.delete({ where: { id: venueId } });
    });
    return { id: venueId };
  }
  @Post(":id/venues/:venueId/buildings") async addBuilding(
    @Req() r: any,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const unit = await this.db.venue.findFirst({
      where: { id: venueId, eventId: id },
    });
    if (!unit) throw new ForbiddenException("Unidade não pertence ao evento");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do prédio");
    return this.db.building.create({
      data: { venueId, name },
    });
  }
  @Put(":id/venues/:venueId/buildings/:buildingId") async updateBuilding(
    @Req() r: any,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Param("buildingId") buildingId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const building = await this.db.building.findFirst({
      where: { id: buildingId, venueId, venue: { eventId: id } },
    });
    if (!building)
      throw new ForbiddenException("Prédio não pertence à unidade");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do prédio");
    return this.db.building.update({
      where: { id: buildingId },
      data: { name },
    });
  }
  @Delete(":id/venues/:venueId/buildings/:buildingId") async deleteBuilding(
    @Req() r: any,
    @Param("id") id: string,
    @Param("venueId") venueId: string,
    @Param("buildingId") buildingId: string,
  ) {
    await this.api.scoped(r.user, id);
    const building = await this.db.building.findFirst({
      where: { id: buildingId, venueId, venue: { eventId: id } },
    });
    if (!building)
      throw new ForbiddenException("Prédio não pertence à unidade");
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: { space: { floor: { buildingId } } },
      });
      await tx.building.delete({ where: { id: buildingId } });
    });
    return { id: buildingId };
  }
  @Post(":id/buildings/:buildingId/floors") async addFloor(
    @Req() r: any,
    @Param("id") id: string,
    @Param("buildingId") buildingId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const building = await this.db.building.findFirst({
      where: { id: buildingId, venue: { eventId: id } },
    });
    if (!building)
      throw new ForbiddenException("Prédio não pertence ao evento");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do pavimento");
    return this.db.floor.create({
      data: {
        venueId: building.venueId,
        buildingId,
        name,
        code: b.code ? String(b.code).trim() : null,
      },
    });
  }
  @Put(":id/buildings/:buildingId/floors/:floorId") async updateFloor(
    @Req() r: any,
    @Param("id") id: string,
    @Param("buildingId") buildingId: string,
    @Param("floorId") floorId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const floor = await this.db.floor.findFirst({
      where: { id: floorId, buildingId, building: { venue: { eventId: id } } },
    });
    if (!floor)
      throw new ForbiddenException("Pavimento não pertence ao prédio");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do pavimento");
    return this.db.floor.update({
      where: { id: floorId },
      data: { name, code: b.code ? String(b.code).trim() : null },
    });
  }
  @Delete(":id/buildings/:buildingId/floors/:floorId") async deleteFloor(
    @Req() r: any,
    @Param("id") id: string,
    @Param("buildingId") buildingId: string,
    @Param("floorId") floorId: string,
  ) {
    await this.api.scoped(r.user, id);
    const floor = await this.db.floor.findFirst({
      where: { id: floorId, buildingId, building: { venue: { eventId: id } } },
    });
    if (!floor)
      throw new ForbiddenException("Pavimento não pertence ao prédio");
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({ where: { space: { floorId } } });
      await tx.floor.delete({ where: { id: floorId } });
    });
    return { id: floorId };
  }
  @Post(":id/floors/:floorId/sectors") async addSector(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const floor = await this.db.floor.findFirst({
      where: { id: floorId, venue: { eventId: id } },
    });
    if (!floor) throw new ForbiddenException("Andar não pertence ao evento");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do setor ou área");
    return this.db.sector.create({
      data: { floorId, name, code: b.code ? String(b.code).trim() : null },
    });
  }
  @Put(":id/floors/:floorId/sectors/:sectorId") async updateSector(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("sectorId") sectorId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const sector = await this.db.sector.findFirst({
      where: { id: sectorId, floorId, floor: { venue: { eventId: id } } },
    });
    if (!sector) throw new ForbiddenException("Setor não pertence ao andar");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do setor ou área");
    return this.db.sector.update({
      where: { id: sectorId },
      data: { name, code: b.code ? String(b.code).trim() : null },
    });
  }
  @Delete(":id/floors/:floorId/sectors/:sectorId") async deleteSector(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("sectorId") sectorId: string,
  ) {
    await this.api.scoped(r.user, id);
    const sector = await this.db.sector.findFirst({
      where: { id: sectorId, floorId, floor: { venue: { eventId: id } } },
      include: { _count: { select: { spaces: true } } },
    });
    if (!sector) throw new ForbiddenException("Setor não pertence ao andar");
    if (sector._count.spaces)
      throw new BadRequestException(
        "Mova ou exclua os ambientes deste setor antes de excluí-lo",
      );
    await this.db.sector.delete({ where: { id: sectorId } });
    return { id: sectorId };
  }
  @Post(":id/floors/:floorId/spaces") async addSpace(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const floor = await this.db.floor.findFirst({
      where: { id: floorId, venue: { eventId: id } },
    });
    if (!floor) throw new ForbiddenException("Andar não pertence ao evento");
    const types = [
      "SALA",
      "CORREDOR",
      "BANHEIRO",
      "SALA_COORDENACAO",
      "SALA_APOIO",
    ];
    if (
      !types.includes(b.type) ||
      !Number.isInteger(Number(b.requiredStaff)) ||
      Number(b.requiredStaff) < 0 ||
      !String(b.name || "").trim()
    )
      throw new BadRequestException(
        "Tipo de ambiente ou fiscais inválidos",
      );
    const name = String(b.name).trim();
    return this.db.$transaction(async (tx) => {
      let participation: any = null;
      let jobFunction: any = null;
      if (b.participationId) {
        participation = await tx.participation.findFirst({
          where: { id: String(b.participationId), eventId: id },
          include: { assignments: true },
        });
        if (!participation)
          throw new BadRequestException(
            "O participante selecionado não está cadastrado neste evento",
          );
        const assistant = await tx.eventAssistant.findUnique({
          where: {
            eventId_userId: { eventId: id, userId: participation.userId },
          },
        });
        if (assistant) {
          await tx.assignment.deleteMany({
            where: { participationId: participation.id },
          });
          participation = null;
        } else if (participation.assignments.length)
          throw new BadRequestException(
            "O participante já possui uma alocação. Escolha outro participante ou crie o ambiente sem alocar agora.",
          );
        if (participation)
          jobFunction =
            (await tx.jobFunction.findFirst({
              where: { eventId: id, active: true, name: "Fiscal de Sala" },
            })) ||
            (await tx.jobFunction.findFirst({
              where: { eventId: id, active: true },
              orderBy: { name: "asc" },
            }));
        if (participation && !jobFunction)
          jobFunction = await tx.jobFunction.create({
            data: { eventId: id, name: "Fiscal de Sala" },
          });
      }
      const space = await tx.space.create({
        data: {
          floorId,
          name,
          type: b.type,
          requiredStaff: Number(b.requiredStaff),
        },
      });
      if (participation && jobFunction)
        await tx.assignment.create({
          data: {
            participationId: participation.id,
            spaceId: space.id,
            functionId: jobFunction.id,
          },
        });
      return tx.space.findUniqueOrThrow({
        where: { id: space.id },
      });
    });
  }
  @Put(":id/floors/:floorId/spaces/:spaceId") async updateSpace(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("spaceId") spaceId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const space = await this.db.space.findFirst({
      where: { id: spaceId, floorId, floor: { venue: { eventId: id } } },
    });
    if (!space) throw new ForbiddenException("Ambiente não pertence ao andar");
    const types = [
      "SALA",
      "CORREDOR",
      "BANHEIRO",
      "SALA_COORDENACAO",
      "SALA_APOIO",
    ];
    if (
      !types.includes(b.type) ||
      !Number.isInteger(Number(b.requiredStaff)) ||
      Number(b.requiredStaff) < 0 ||
      !String(b.name || "").trim()
    )
      throw new BadRequestException(
        "Informe ambiente, tipo e quantidade de fiscais válidos",
      );
    const name = String(b.name).trim();
    return this.db.$transaction(async (tx) => {
      const updated = await tx.space.update({
        where: { id: spaceId },
        data: {
          sectorId: null,
          name,
          type: b.type,
          requiredStaff: Number(b.requiredStaff),
        },
      });
      if (b.participationId) {
        const participation = await tx.participation.findFirst({
          where: { id: String(b.participationId), eventId: id },
          include: { assignments: true },
        });
        if (!participation)
          throw new BadRequestException(
            "O participante selecionado não está cadastrado neste evento",
          );
        const assistant = await tx.eventAssistant.findUnique({
          where: {
            eventId_userId: { eventId: id, userId: participation.userId },
          },
        });
        if (assistant) {
          await tx.assignment.deleteMany({
            where: { participationId: participation.id },
          });
          return updated;
        }
        if (participation.assignments.length)
          throw new BadRequestException(
            "O participante já possui uma alocação. Escolha outro participante.",
          );
        let jobFunction =
          (await tx.jobFunction.findFirst({
            where: { eventId: id, active: true, name: "Fiscal de Sala" },
          })) ||
          (await tx.jobFunction.findFirst({
            where: { eventId: id, active: true },
            orderBy: { name: "asc" },
          }));
        if (!jobFunction)
          jobFunction = await tx.jobFunction.create({
            data: { eventId: id, name: "Fiscal de Sala" },
          });
        await tx.assignment.create({
          data: {
            participationId: participation.id,
            spaceId: updated.id,
            functionId: jobFunction.id,
          },
        });
      }
      return updated;
    });
  }
  @Delete(":id/floors/:floorId/spaces/:spaceId") async deleteSpace(
    @Req() r: any,
    @Param("id") id: string,
    @Param("floorId") floorId: string,
    @Param("spaceId") spaceId: string,
  ) {
    await this.api.scoped(r.user, id);
    const space = await this.db.space.findFirst({
      where: { id: spaceId, floorId, floor: { venue: { eventId: id } } },
    });
    if (!space) throw new ForbiddenException("Espaço não pertence ao evento");
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({ where: { spaceId } });
      await tx.space.delete({ where: { id: spaceId } });
    });
    return { id: spaceId };
  }
  @Post(":id/functions") async addFunction(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome da função");
    return this.db.jobFunction.create({
      data: {
        eventId: id,
        name,
        payAmount: b.payAmount === undefined ? undefined : Number(b.payAmount),
      },
    });
  }
  @Put(":id/functions/:functionId") async updateFunction(
    @Req() r: any,
    @Param("id") id: string,
    @Param("functionId") functionId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const fn = await this.db.jobFunction.findFirst({
      where: { id: functionId, eventId: id },
    });
    if (!fn) throw new ForbiddenException("Função não pertence ao evento");
    const name = String(b.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome da função");
    return this.db.jobFunction.update({
      where: { id: functionId },
      data: {
        name,
        payAmount:
          b.payAmount === "" || b.payAmount === null
            ? null
            : b.payAmount === undefined
              ? undefined
              : Number(b.payAmount),
        active: typeof b.active === "boolean" ? b.active : undefined,
      },
    });
  }
  @Delete(":id/functions/:functionId") async deleteFunction(
    @Req() r: any,
    @Param("id") id: string,
    @Param("functionId") functionId: string,
  ) {
    await this.api.scoped(r.user, id);
    const fn = await this.db.jobFunction.findFirst({
      where: { id: functionId, eventId: id },
    });
    if (!fn) throw new ForbiddenException("Função não pertence ao evento");
    return this.db.jobFunction.update({
      where: { id: functionId },
      data: { active: false },
    });
  }
  @Post(":id/participations") async addParticipant(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const user = await this.db.user.findUnique({
      where: { id: String(b.userId) },
    });
    if (!user || user.role !== "PARTICIPANTE")
      throw new ForbiddenException("Participante não encontrado");
    return this.db.participation.create({
      data: { eventId: id, userId: user.id },
    });
  }
  @Post(":id/participants") async createParticipant(
    @Req() r: any,
    @Param("id") id: string,
    @Body() d: EventParticipantDto,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const email = d.email.trim().toLowerCase();
    const existing = await this.db.user.findUnique({ where: { email } });
    if (existing && existing.role !== "PARTICIPANTE")
      throw new ForbiddenException("Este e-mail pertence a um coordenador");
    const space = await this.db.space.findFirst({
      where: { id: d.spaceId, floor: { venue: { eventId: id } } },
    });
    if (!space)
      throw new BadRequestException("Selecione um espaço deste evento");
    let selectedFunction: any = null;
    if (d.functionId) {
      selectedFunction = await this.db.jobFunction.findFirst({
        where: { id: d.functionId, eventId: id, active: true },
      });
      if (!selectedFunction)
        throw new BadRequestException(
          "A função selecionada não pertence a este evento",
        );
    }
    const temporaryPassword = !existing
      ? randomBytes(18).toString("base64url")
      : undefined;
    const passwordHash = !existing
      ? await bcrypt.hash(temporaryPassword!, 12)
      : undefined;
    const result = await this.db.$transaction(async (tx) => {
      const user = existing
        ? await tx.user.update({
            where: { id: existing.id },
            data: { name: d.name },
          })
        : await tx.user.create({
            data: {
              email,
              name: d.name,
              passwordHash: passwordHash!,
              role: "PARTICIPANTE",
              mustChangePassword: true,
            },
          });
      const participation = await tx.participation.upsert({
        where: { eventId_userId: { eventId: id, userId: user.id } },
        create: { eventId: id, userId: user.id },
        update: {},
      });
      const assistant = await tx.eventAssistant.findUnique({
        where: { eventId_userId: { eventId: id, userId: user.id } },
      });
      if (assistant) {
        await tx.assignment.deleteMany({
          where: { participationId: participation.id },
        });
        return { user, participation, assignment: null };
      }
      let jobFunction = selectedFunction;
      if (!jobFunction)
        jobFunction = await tx.jobFunction.findFirst({
          where: { eventId: id, name: "Fiscal de Sala", active: true },
        });
      if (!jobFunction)
        jobFunction = await tx.jobFunction.create({
          data: { eventId: id, name: "Fiscal de sala" },
        });
      await tx.assignment.deleteMany({
        where: { participationId: participation.id },
      });
      const assignment = await tx.assignment.create({
        data: {
          participationId: participation.id,
          spaceId: space.id,
          functionId: jobFunction.id,
        },
        include: {
          space: {
            include: {
              sector: true,
              floor: { include: { venue: true, building: true } },
            },
          },
          function: true,
        },
      });
      return { user, participation, assignment };
    });
    let credentialsSent = true;
    if (!existing) {
      const log = await this.db.notificationDelivery.create({
        data: {
          eventId: id,
          userId: result.user.id,
          type: "CREDENTIALS",
          status: "PENDING",
        },
      });
      try {
        await sendEmail(
          result.user.email,
          "Acesso à Gestão de Concursos",
          `Olá, ${result.user.name}.\n\nSeu login é ${result.user.email} e sua senha provisória é ${temporaryPassword}. No primeiro acesso, será necessário criar uma nova senha.`,
        );
        await this.db.notificationDelivery.update({
          where: { id: log.id },
          data: { status: "SENT", attempts: 1, sentAt: new Date() },
        });
      } catch (e: any) {
        credentialsSent = false;
        await this.db.notificationDelivery.update({
          where: { id: log.id },
          data: {
            status: "FAILED",
            attempts: 1,
            lastError: String(e?.message || e).slice(0, 500),
          },
        });
      }
    }
    return {
      createdAccount: !existing,
      credentialsSent,
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
      },
      participation: {
        ...result.participation,
        assignments: result.assignment ? [result.assignment] : [],
      },
    };
  }
  @Post(":id/assistants") async addAssistant(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event)
      throw new ForbiddenException(
        "Somente o coordenador responsável pode designar assistentes",
      );
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId: String(b.userId) } },
    });
    if (!participation)
      throw new BadRequestException(
        "O assistente precisa estar cadastrado como participante do evento",
      );
    const floor = await this.db.floor.findFirst({
      where: { id: String(b.floorId || ""), venue: { eventId: id } },
    });
    if (!floor)
      throw new BadRequestException(
        "Selecione um andar de atuação deste evento",
      );
    return this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: { participationId: participation.id },
      });
      return tx.eventAssistant.upsert({
        where: {
          eventId_userId: { eventId: id, userId: participation.userId },
        },
        create: {
          eventId: id,
          userId: participation.userId,
          floorId: floor.id,
        },
        update: { floorId: floor.id },
        include: { floor: { include: { venue: true, building: true } } },
      });
    });
  }
  @Put(":id/assistants/:userId/floor") async setAssistantFloor(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
    @Body() b: any,
  ) {
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event)
      throw new ForbiddenException(
        "Somente o coordenador responsável pode alterar o andar dos assistentes",
      );
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
    });
    if (!participation)
      throw new BadRequestException(
        "O assistente precisa estar cadastrado como participante do evento",
      );
    const assistant = await this.db.eventAssistant.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
    });
    if (!assistant)
      throw new BadRequestException(
        "O participante não está designado como assistente",
      );
    const floor = await this.db.floor.findFirst({
      where: { id: String(b.floorId || ""), venue: { eventId: id } },
    });
    if (!floor)
      throw new BadRequestException(
        "Selecione um andar existente deste evento",
      );
    return this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: { participationId: participation.id },
      });
      return tx.eventAssistant.update({
        where: { eventId_userId: { eventId: id, userId } },
        data: { floorId: floor.id },
        include: { floor: { include: { venue: true, building: true } } },
      });
    });
  }
  @Delete(":id/assistants/:userId") async removeAssistant(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event)
      throw new ForbiddenException(
        "Somente o coordenador responsável pode remover assistentes",
      );
    await this.db.eventAssistant.deleteMany({ where: { eventId: id, userId } });
    return { userId };
  }
  @Post(":id/participants/:userId/credentials/retry") async retryCredentials(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const p = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
      include: { user: true },
    });
    if (!p || p.user.role !== "PARTICIPANTE")
      throw new BadRequestException(
        "Participante não está vinculado a este evento",
      );
    const password = randomBytes(18).toString("base64url");
    const log = await this.db.notificationDelivery.create({
      data: { eventId: id, userId, type: "CREDENTIALS", status: "PENDING" },
    });
    try {
      await sendEmail(
        p.user.email,
        "Acesso à Gestão de Concursos",
        `Olá, ${p.user.name}.\n\nSeu login é ${p.user.email} e sua senha provisória é ${password}. No próximo acesso, crie uma nova senha pessoal.`,
      );
      await this.db.user.update({
        where: { id: userId },
        data: {
          passwordHash: await bcrypt.hash(password, 12),
          mustChangePassword: true,
        },
      });
      await this.db.notificationDelivery.update({
        where: { id: log.id },
        data: { status: "SENT", attempts: 1, sentAt: new Date() },
      });
      await this.db.auditLog.create({
        data: {
          actorId: r.user.sub,
          action: "PARTICIPANT_PASSWORD_RESET",
          targetType: "USER",
          targetId: userId,
          details: { eventId: id },
        },
      });
      return { sent: true };
    } catch (e: any) {
      await this.db.notificationDelivery.update({
        where: { id: log.id },
        data: {
          status: "FAILED",
          attempts: 1,
          lastError: String(e?.message || e).slice(0, 500),
        },
      });
      return {
        sent: false,
        message:
          "Não foi possível enviar a senha provisória. A senha atual continua válida; verifique o serviço de e-mail e tente novamente.",
      };
    }
  }
  @Put(":id/participants/:userId") async updateParticipant(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
    @Body() d: UpdateEventParticipantDto,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
      include: { assignments: true },
    });
    if (!participation)
      throw new ForbiddenException(
        "Participante não está vinculado a este evento",
      );
    const email = d.email.trim().toLowerCase();
    const duplicate = await this.db.user.findUnique({ where: { email } });
    if (duplicate && duplicate.id !== userId)
      throw new BadRequestException("Este e-mail já está sendo usado");
    const assistant = await this.db.eventAssistant.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
    });
    const space = assistant
      ? null
      : await this.db.space.findFirst({
          where: { id: d.spaceId, floor: { venue: { eventId: id } } },
        });
    const jobFunction = assistant
      ? null
      : await this.db.jobFunction.findFirst({
          where: { id: d.functionId, eventId: id, active: true },
        });
    if (!assistant && (!space || !jobFunction))
      throw new BadRequestException(
        "Selecione um espaço e uma função ativa deste evento",
      );
    const pixKey = String(d.pixKey || "").trim();
    const pixType = String(d.pixKeyType || "").toUpperCase();
    if (pixKey) {
      const digits = pixKey.replace(/\D/g, "");
      const valid =
        pixType === "EMAIL"
          ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pixKey)
          : pixType === "CPF"
            ? digits.length === 11
            : pixType === "CNPJ"
              ? digits.length === 14
              : pixType === "TELEFONE"
                ? digits.length >= 10 && digits.length <= 13
                : pixType === "ALEATORIA"
                  ? /^[a-f0-9-]{32,36}$/i.test(pixKey)
                  : false;
      if (!valid)
        throw new BadRequestException(
          "Chave Pix inválida para o tipo selecionado",
        );
    } else if (pixType)
      throw new BadRequestException(
        "Informe a chave Pix ou remova o tipo selecionado",
      );
    if (assistant) {
      const floor = await this.db.floor.findFirst({
        where: { id: String(d.floorId || ""), venue: { eventId: id } },
      });
      if (!floor)
        throw new BadRequestException(
          "Selecione uma unidade e andar deste evento",
        );
      const user = await this.db.user.update({
        where: { id: userId },
        data: {
          name: d.name.trim(),
          email,
          phone: String(d.phone || "").replace(/\D/g, "") || null,
          pixKey: pixKey || null,
          pixKeyType: pixKey ? pixType : null,
        },
      });
      await this.db.$transaction(async (tx) => {
        await tx.eventAssistant.update({
          where: { eventId_userId: { eventId: id, userId } },
          data: { floorId: floor.id },
        });
        await tx.assignment.deleteMany({
          where: { participationId: participation.id },
        });
      });
      return {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          pixKey: user.pixKey,
          pixKeyType: user.pixKeyType,
        },
        participation: { ...participation, assignments: [] },
      };
    }
    const result = await this.db.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: {
          name: d.name.trim(),
          email,
          phone: String(d.phone || "").replace(/\D/g, "") || null,
          pixKey: pixKey || null,
          pixKeyType: pixKey ? pixType : null,
        },
      });
      let assignment;
      if (participation.assignments[0])
        assignment = await tx.assignment.update({
          where: { id: participation.assignments[0].id },
          data: {
            spaceId: space!.id,
            functionId: jobFunction!.id,
            arrivalTime: d.arrivalTime || null,
          },
          include: {
            space: {
              include: {
                sector: true,
                floor: { include: { venue: true, building: true } },
              },
            },
            function: true,
          },
        });
      else
        assignment = await tx.assignment.create({
          data: {
            participationId: participation.id,
            spaceId: space!.id,
            functionId: jobFunction!.id,
            arrivalTime: d.arrivalTime || undefined,
          },
          include: {
            space: {
              include: {
                sector: true,
                floor: { include: { venue: true, building: true } },
              },
            },
            function: true,
          },
        });
      return { user, assignment };
    });
    const assignments = participation.assignments.length
      ? [result.assignment, ...participation.assignments.slice(1)]
      : [result.assignment];
    return {
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        phone: result.user.phone,
        pixKey: result.user.pixKey,
        pixKeyType: result.user.pixKeyType,
      },
      participation: { ...participation, assignments },
    };
  }
  @Delete(":id/participants/:userId") async deleteParticipant(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
    });
    if (!participation)
      throw new ForbiddenException(
        "Participante não está vinculado a este evento",
      );
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: { participationId: participation.id },
      });
      await tx.participation.delete({ where: { id: participation.id } });
    });
    return { userId };
  }
  @Delete(":id/participants/:userId/assignment") async unassign(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
    });
    if (!participation)
      throw new BadRequestException(
        "Participante não está vinculado a este evento",
      );
    await this.db.assignment.deleteMany({
      where: { participationId: participation.id },
    });
    return { userId, assignments: [] };
  }
  @Delete(":id/assignments/:assignmentId") async unassignAssignment(
    @Req() r: any,
    @Param("id") id: string,
    @Param("assignmentId") assignmentId: string,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const assignment = await this.db.assignment.findFirst({
      where: { id: assignmentId, participation: { eventId: id } },
      select: {
        id: true,
        participationId: true,
        participation: { select: { userId: true } },
      },
    });
    if (!assignment)
      throw new BadRequestException(
        "A alocação não pertence a este evento ou já foi removida",
      );
    await this.db.assignment.delete({ where: { id: assignment.id } });
    return {
      id: assignment.id,
      participationId: assignment.participationId,
      userId: assignment.participation.userId,
    };
  }
  @Post(":id/assignments") async assign(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const participation = await this.db.participation.findFirst({
      where: { id: String(b.participationId), eventId: id },
      include: { assignments: true },
    });
    const space = await this.db.space.findFirst({
      where: { id: String(b.spaceId), floor: { venue: { eventId: id } } },
    });
    const fn = await this.db.jobFunction.findFirst({
      where: { id: String(b.functionId), eventId: id, active: true },
    });
    if (!participation || !space || !fn)
      throw new ForbiddenException(
        "Atribuição precisa usar participante, espaço e função ativa do mesmo evento",
      );
    const assistant = await this.db.eventAssistant.findUnique({
      where: { eventId_userId: { eventId: id, userId: participation.userId } },
    });
    if (assistant) {
      await this.db.assignment.deleteMany({
        where: { participationId: participation.id },
      });
      throw new BadRequestException(
        "Assistente da coordenação atua somente na unidade e no andar, sem alocação em ambiente.",
      );
    }
    if (participation.assignments.length)
      throw new BadRequestException(
        "Cada participante pode ter somente uma alocação por evento. Edite a alocação existente.",
      );
    return this.db.assignment.create({
      data: {
        participationId: participation.id,
        spaceId: space.id,
        functionId: fn.id,
        arrivalTime: b.arrivalTime ? String(b.arrivalTime) : undefined,
      },
    });
  }
  @Get(":id/dashboard") async dashboard(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({
      where: { id },
      include: {
        venues: {
          include: {
            buildings: {
              include: {
                floors: {
                  include: {
                    spaces: {
                      include: {
                        assignments: true,
                        sector: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        checklist: true,
        participations: {
          include: {
            user: true,
            assignments: {
              include: {
                space: {
                  include: {
                    sector: true,
                    floor: { include: { venue: true, building: true } },
                  },
                },
                function: true,
              },
            },
          },
        },
      },
    });
    const floors = e.venues.flatMap((v) =>
      v.buildings.flatMap((b) => b.floors),
    );
    const spaces = floors.flatMap((f) => f.spaces);
    const needed = spaces.reduce((s, x) => s + x.requiredStaff, 0);
    const assigned = new Set(
      spaces.flatMap((x) => x.assignments.map((a) => a.participationId)),
    ).size;
    return {
      event: e.name,
      participantsNeeded: needed,
      participantsAssigned: assigned,
      spaces: spaces.map((x) => {
        const count = new Set(x.assignments.map((a) => a.participationId)).size;
        return {
          id: x.id,
          name: x.name,
          type: x.type,
          sector: x.sector?.name || "Área geral",
          needed: x.requiredStaff,
          assigned: count,
          status:
            count >= x.requiredStaff ? "COMPLETE" : count ? "PARTIAL" : "EMPTY",
        };
      }),
      checklist: {
        total: e.checklist.length,
        checked: e.checklist.filter((x) => x.checked).length,
        pending: e.checklist.filter((x) => !x.checked).length,
      },
      absent: e.participations
        .filter((p) => p.attendance === "FALTOU")
        .map((p) => ({
          participant: p.user.name,
          event: e.name,
          date: e.date,
          assignments: p.assignments.map((a) => ({
            function: a.function.name,
            arrivalTime: a.arrivalTime,
            space: `${a.space.floor.venue.name} · ${a.space.floor.building?.name || "Prédio A"} · ${a.space.floor.name} · ${a.space.sector?.name || "Área geral"} · ${a.space.name}`,
          })),
        })),
    };
  }
  @Post(":id/checklist") async addItem(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    return this.db.checklistItem.create({
      data: {
        eventId: id,
        description: String(b.description),
        quantity: Math.max(1, Number(b.quantity) || 1),
      },
    });
  }
  @Put(":id/checklist/:itemId") async updateItem(
    @Req() r: any,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
    @Body() d: ChecklistItemDto,
  ) {
    await this.api.scoped(r.user, id);
    const item = await this.db.checklistItem.findFirst({
      where: { id: itemId, eventId: id },
    });
    if (!item) throw new ForbiddenException("Item não pertence ao evento");
    return this.db.checklistItem.update({
      where: { id: itemId },
      data: { description: d.description.trim(), quantity: d.quantity },
    });
  }
  @Delete(":id/checklist/:itemId") async deleteItem(
    @Req() r: any,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
  ) {
    await this.api.scoped(r.user, id);
    const item = await this.db.checklistItem.findFirst({
      where: { id: itemId, eventId: id },
    });
    if (!item) throw new ForbiddenException("Item não pertence ao evento");
    await this.db.checklistItem.delete({ where: { id: itemId } });
    return { id: itemId };
  }
  @Post(":id/checklist/:itemId/toggle") async toggle(
    @Req() r: any,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
  ) {
    await this.api.scoped(r.user, id);
    const i = await this.db.checklistItem.findFirstOrThrow({
      where: { id: itemId, eventId: id },
    });
    return this.db.checklistItem.update({
      where: { id: itemId },
      data: { checked: !i.checked },
    });
  }
  @Post(":id/presence") async presence(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    if (
      r.user.role !== "COORDENADOR" &&
      !(await this.db.eventAssistant.findUnique({
        where: { eventId_userId: { eventId: id, userId: r.user.sub } },
      }))
    )
      throw new ForbiddenException();
    if (!["PRESENTE", "FALTOU", "NAO_REGISTRADO"].includes(b.attendance))
      throw new BadRequestException("Status inválido");
    return this.db.participation.update({
      where: { eventId_userId: { eventId: id, userId: b.userId } },
      data: {
        attendance: b.attendance,
        attendanceUpdatedAt: new Date(),
        attendanceUpdatedBy: r.user.sub,
      },
    });
  }
  @Put(":id/participants/:userId/payment")
  async payment(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    if (
      r.user.role !== "COORDENADOR" &&
      !(await this.db.eventAssistant.findUnique({
        where: { eventId_userId: { eventId: id, userId: r.user.sub } },
      }))
    )
      throw new ForbiddenException();
    if (typeof b.paymentDone !== "boolean")
      throw new BadRequestException("Informe o status do pagamento");
    const before = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
      include: { user: true, event: true },
    });
    if (!before) throw new BadRequestException("Participação não encontrada");
    let receiptData: string | undefined;
    let receiptName: string | undefined;
    let receiptType: string | undefined;
    if (
      b.paymentReceiptData !== undefined &&
      b.paymentReceiptData !== null &&
      b.paymentReceiptData !== ""
    ) {
      receiptData = String(b.paymentReceiptData);
      receiptName = String(b.paymentReceiptName || "comprovante");
      receiptType = String(b.paymentReceiptType || "");
      const allowedType =
        receiptType === "application/pdf" || receiptType.startsWith("image/");
      if (
        !allowedType ||
        !receiptData.startsWith(`data:${receiptType};base64,`)
      )
        throw new BadRequestException(
          "Anexe um comprovante PDF ou uma imagem válida",
        );
      if (receiptData.length > 8_500_000)
        throw new BadRequestException("O comprovante deve ter no máximo 6 MB");
      if (receiptName.length > 255)
        throw new BadRequestException("O nome do comprovante é muito longo");
    }
    const updated = await this.db.$transaction(async (tx: any) => {
      await tx.participation.update({
        where: { id: before.id },
        data: { paymentDone: b.paymentDone },
      });
      if (receiptData && receiptName && receiptType) {
        await tx.paymentReceipt.upsert({
          where: { participationId: before.id },
          create: {
            participationId: before.id,
            fileName: receiptName,
            mimeType: receiptType,
            data: receiptData,
          },
          update: {
            fileName: receiptName,
            mimeType: receiptType,
            data: receiptData,
            createdAt: new Date(),
          },
        });
      }
      return tx.participation.findUniqueOrThrow({
        where: { id: before.id },
        include: { paymentReceipt: true },
      });
    });
    let notificationSent = true;
    if (!before.paymentDone && b.paymentDone) {
      notificationSent = false;
      const log = await this.db.notificationDelivery.create({
        data: { eventId: id, userId, type: "PAYMENT", status: "PENDING" },
      });
      try {
        await sendEmail(
          before.user.email,
          `Pagamento realizado: ${before.event.name}`,
          `Olá, ${before.user.name}.

O pagamento referente ao evento ${before.event.name} foi realizado.

Gestão de Concursos`,
        );
        await this.db.notificationDelivery.update({
          where: { id: log.id },
          data: { status: "SENT", attempts: 1, sentAt: new Date() },
        });
        notificationSent = true;
      } catch (e: any) {
        await this.db.notificationDelivery.update({
          where: { id: log.id },
          data: {
            status: "FAILED",
            attempts: 1,
            lastError: String(e?.message || e).slice(0, 500),
          },
        });
      }
    }
    const { paymentReceipt, ...paymentStatus } = updated;
    return {
      ...paymentStatus,
      paymentReceipt: r.user.role === "COORDENADOR" ? paymentReceipt : null,
      notificationSent,
      paymentReceiptAttached: Boolean(paymentReceipt),
    };
  }
  @Post(":id/participants/:userId/payment-notification/retry")
  async retryPaymentNotification(
    @Req() r: any,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    await this.api.scoped(r.user, id);
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const participation = await this.db.participation.findUnique({
      where: { eventId_userId: { eventId: id, userId } },
      include: { user: true, event: true },
    });
    if (!participation?.paymentDone)
      throw new BadRequestException(
        "O pagamento precisa estar marcado como realizado",
      );
    let log = await this.db.notificationDelivery.findFirst({
      where: { eventId: id, userId, type: "PAYMENT" },
      orderBy: { createdAt: "desc" },
    });
    if (log)
      log = await this.db.notificationDelivery.update({
        where: { id: log.id },
        data: { status: "PENDING", lastError: null },
      });
    else
      log = await this.db.notificationDelivery.create({
        data: { eventId: id, userId, type: "PAYMENT", status: "PENDING" },
      });
    try {
      await sendEmail(
        participation.user.email,
        `Pagamento realizado: ${participation.event.name}`,
        `Olá, ${participation.user.name}.

O pagamento referente ao evento ${participation.event.name} foi realizado.

Gestão de Concursos`,
      );
      await this.db.notificationDelivery.update({
        where: { id: log.id },
        data: {
          status: "SENT",
          attempts: { increment: 1 },
          lastError: null,
          sentAt: new Date(),
        },
      });
      return { sent: true };
    } catch (e: any) {
      await this.db.notificationDelivery.update({
        where: { id: log.id },
        data: {
          status: "FAILED",
          attempts: { increment: 1 },
          lastError: String(e?.message || e).slice(0, 500),
        },
      });
      return {
        sent: false,
        message: "O pagamento continua salvo; o e-mail ainda não foi enviado.",
      };
    }
  }
  @Get(":id/notifications") async notificationStatus(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    const event = await this.db.event.findFirst({
      where: { id, coordinatorId: r.user.sub },
    });
    if (!event) throw new ForbiddenException();
    return this.db.notificationDelivery.findMany({
      where: { eventId: id },
      select: {
        id: true,
        userId: true,
        type: true,
        status: true,
        attempts: true,
        lastError: true,
        createdAt: true,
        sentAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }
  @Post(":id/open") async openEvent(@Req() r: any, @Param("id") id: string) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({ where: { id } });
    if (e.operationStatus !== "NAO_INICIADO")
      throw new BadRequestException("O evento já foi iniciado ou encerrado");
    return this.db.event.update({
      where: { id },
      data: { operationStatus: "EM_ANDAMENTO", openedAt: new Date() },
    });
  }
  @Post(":id/reopen") async reopenEvent(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({ where: { id } });
    if (e.operationStatus !== "ENCERRADO")
      throw new BadRequestException(
        "Somente uma operação encerrada pode voltar ao status inicial",
      );
    return this.db.event.update({
      where: { id },
      data: { operationStatus: "NAO_INICIADO", openedAt: null, closedAt: null },
    });
  }
  @Get(":id/mailbags") async getMailbags(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    await this.api.scoped(r.user, id);
    return this.db.mailbag.findMany({
      where: { eventId: id },
      include: { checks: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "asc" },
    });
  }
  @Put(":id/mailbags/:bagId/checks/:checkId") async updateMailbagCheck(
    @Req() r: any,
    @Param("id") id: string,
    @Param("bagId") bagId: string,
    @Param("checkId") checkId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const event = await this.db.event.findUniqueOrThrow({ where: { id } });
    const bag = await this.db.mailbag.findFirst({
      where: { id: bagId, eventId: id },
    });
    if (!bag) throw new ForbiddenException("Malote não pertence a este evento");
    const check = await this.db.mailbagCheck.findFirst({
      where: { id: checkId, mailbagId: bag.id },
    });
    if (!check)
      throw new ForbiddenException("Conferência não pertence a este malote");
    const closingCheck = await this.db.mailbagCheck.findFirst({
      where: { mailbagId: bag.id, stage: "FECHAMENTO" },
    });
    if (event.operationStatus !== "ENCERRADO" && !closingCheck)
      throw new BadRequestException(
        "A edição fica disponível depois do fechamento do malote",
      );
    const sealId = String(b.sealId || "").trim();
    if (!sealId || !["INTEGRO", "VIOLADO", "AUSENTE"].includes(b.sealStatus))
      throw new BadRequestException("Informe o lacre e um estado válido");
    const observation = String(b.observation || "").trim();
    const occurrence =
      check.stage === "FECHAMENTO" ? String(b.occurrence || "").trim() : "";
    const photoData = b.photoData === undefined ? check.photoData : b.photoData;
    const visualConfirmed =
      b.visualConfirmed === undefined
        ? check.visualConfirmed
        : b.visualConfirmed === true;
    if (photoData && !String(photoData).startsWith("data:image/"))
      throw new BadRequestException("A foto da conferência é inválida");
    if (check.stage === "ABERTURA" && (!photoData || !visualConfirmed))
      throw new BadRequestException(
        "A conferência de abertura precisa manter foto e confirmação visual",
      );
    if (
      check.stage === "FECHAMENTO" &&
      !occurrence &&
      (!photoData || !visualConfirmed)
    )
      throw new BadRequestException(
        "Informe uma foto com confirmação visual ou registre uma ocorrência",
      );
    if (check.stage === "FECHAMENTO") {
      const opening = await this.db.mailbagCheck.findFirst({
        where: { mailbagId: bag.id, stage: "ABERTURA" },
        orderBy: { createdAt: "asc" },
      });
      if (
        opening &&
        (opening.sealId !== sealId || opening.sealStatus !== b.sealStatus) &&
        !observation
      )
        throw new BadRequestException("Descreva a divergência do lacre");
    }
    return this.db.mailbagCheck.update({
      where: { id: check.id },
      data: {
        sealId,
        sealStatus: b.sealStatus,
        observation: observation || null,
        occurrence: occurrence || null,
        photoData: photoData || null,
        visualConfirmed,
        updatedAt: new Date(),
      },
    });
  }
  @Post(":id/mailbags") async addMailbag(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({ where: { id } });
    if (e.operationStatus !== "EM_ANDAMENTO")
      throw new BadRequestException(
        "Inicie o evento antes de registrar malotes",
      );
    if (
      !String(b.labelId || "").trim() ||
      !String(b.sealId || "").trim() ||
      !["INTEGRO", "VIOLADO", "AUSENTE"].includes(b.sealStatus)
    )
      throw new BadRequestException(
        "Informe etiqueta, lacre e estado do lacre",
      );
    if (!String(b.photoData || "").startsWith("data:image/"))
      throw new BadRequestException("Anexe uma foto do malote");
    if (b.visualConfirmed !== true)
      throw new BadRequestException(
        "Confirme a conferência visual da etiqueta e do lacre",
      );
    return this.db.mailbag.create({
      data: {
        eventId: id,
        labelId: String(b.labelId).trim(),
        checks: {
          create: {
            stage: "ABERTURA",
            sealId: String(b.sealId).trim(),
            sealStatus: b.sealStatus,
            observation: b.observation ? String(b.observation) : undefined,
            photoData: b.photoData,
            visualConfirmed: true,
            userId: r.user.sub,
          },
        },
      },
      include: { checks: true },
    });
  }
  @Post(":id/mailbags/:bagId/close-check") async closeMailbagCheck(
    @Req() r: any,
    @Param("id") id: string,
    @Param("bagId") bagId: string,
    @Body() b: any,
  ) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({ where: { id } });
    if (e.operationStatus !== "EM_ANDAMENTO")
      throw new BadRequestException("O evento não está em andamento");
    const bag = await this.db.mailbag.findFirst({
      where: { id: bagId, eventId: id },
      include: {
        checks: {
          where: { stage: "ABERTURA" },
          orderBy: { createdAt: "asc" },
          take: 1,
        },
      },
    });
    if (!bag) throw new ForbiddenException("Malote não pertence a este evento");
    const opening = bag.checks[0];
    const occurrence = String(b.occurrence || "").trim();
    const mismatch =
      opening.sealId !== String(b.sealId || "").trim() ||
      opening.sealStatus !== b.sealStatus;
    if (mismatch && !String(b.observation || "").trim())
      throw new BadRequestException("Descreva a divergência do lacre");
    if (
      !occurrence &&
      (!String(b.photoData || "").startsWith("data:image/") ||
        b.visualConfirmed !== true)
    )
      throw new BadRequestException(
        "Anexe uma foto e confirme a conferência visual",
      );
    if (!["INTEGRO", "VIOLADO", "AUSENTE"].includes(b.sealStatus))
      throw new BadRequestException("Estado do lacre inválido");
    return this.db.mailbagCheck.create({
      data: {
        mailbagId: bag.id,
        stage: "FECHAMENTO",
        sealId: String(b.sealId || "").trim(),
        sealStatus: b.sealStatus,
        observation: b.observation ? String(b.observation) : undefined,
        photoData: b.photoData || undefined,
        occurrence: occurrence || undefined,
        visualConfirmed: b.visualConfirmed === true,
        userId: r.user.sub,
      },
    });
  }
  @Post(":id/close") async closeEvent(@Req() r: any, @Param("id") id: string) {
    await this.api.scoped(r.user, id);
    const e = await this.db.event.findUniqueOrThrow({ where: { id } });
    if (e.operationStatus !== "EM_ANDAMENTO")
      throw new BadRequestException("O evento não está em andamento");
    const bags = await this.db.mailbag.findMany({
      where: { eventId: id },
      include: {
        checks: {
          where: { stage: "FECHAMENTO" },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
    if (
      bags.some(
        (b) =>
          !b.checks[0] || (!b.checks[0].photoData && !b.checks[0].occurrence),
      )
    )
      throw new BadRequestException(
        "Registre a conferência ou ocorrência de todos os malotes antes de encerrar",
      );
    return this.db.event.update({
      where: { id },
      data: { operationStatus: "ENCERRADO", closedAt: new Date() },
    });
  }
}
@Controller("dashboard")
@UseGuards(AuthGuard)
class DashboardController {
  constructor(private db: Db) {}
  @Get("absences") async absences(@Req() r: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const rows = await this.db.participation.findMany({
      where: { attendance: "FALTOU", event: { coordinatorId: r.user.sub } },
      include: {
        user: { select: { name: true } },
        event: { select: { id: true, name: true, date: true } },
        assignments: {
          include: {
            function: true,
            space: {
              include: {
                sector: true,
                floor: { include: { venue: true, building: true } },
              },
            },
          },
        },
      },
      orderBy: { event: { date: "desc" } },
    });
    return rows.map((p: any) => ({
      eventId: p.event.id,
      event: p.event.name,
      date: p.event.date,
      participant: p.user.name,
      assignments: p.assignments.map((a: any) => ({
        function: a.function.name,
        arrivalTime: a.arrivalTime,
        space: `${a.space.floor.venue.name} · ${a.space.floor.building?.name || "Prédio A"} · ${a.space.floor.name} · ${a.space.sector?.name || "Área geral"} · ${a.space.name}`,
      })),
    }));
  }
  @Get("me") async me(@Req() r: any) {
    if (r.user.role === "MASTER")
      throw new ForbiddenException(
        "O perfil master não tem acesso aos dados dos eventos",
      );
    const ps = await this.db.participation.findMany({
      where: { userId: r.user.sub },
      include: {
        event: true,
        assignments: {
          include: {
            space: {
              include: {
                sector: true,
                floor: { include: { venue: true, building: true } },
              },
            },
            function: true,
          },
        },
      },
    });
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const today = `${parts.find((p) => p.type === "year")?.value}-${parts.find((p) => p.type === "month")?.value}-${parts.find((p) => p.type === "day")?.value}`;
    const day = (date: Date | null) => date?.toISOString().slice(0, 10);
    const events = ps
      .map((p) => ({
        id: p.eventId,
        name: p.event.name,
        date: p.event.date,
        attendance: p.attendance,
        assignments: p.assignments.map((a) => ({
          function: a.function.name,
          arrivalTime: a.arrivalTime,
          space: {
            name: a.space.name,
            type: a.space.type,
            floor: a.space.floor.name,
            venue: a.space.floor.venue.name,
            sector: a.space.sector?.name || "Área geral",
            building: a.space.floor.building?.name || "Prédio A",
          },
        })),
      }))
      .sort((a, b) => {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return b.date.getTime() - a.date.getTime();
      });
    return {
      realizados: ps.filter(
        (p) =>
          p.event.date &&
          day(p.event.date)! < today &&
          p.attendance === "PRESENTE",
      ).length,
      futuros: ps.filter((p) => p.event.date && day(p.event.date)! > today)
        .length,
      faltas: ps.filter(
        (p) =>
          p.event.date &&
          day(p.event.date)! < today &&
          p.attendance === "FALTOU",
      ).length,
      events,
    };
  }
}
@Controller("users/me")
@UseGuards(AuthGuard)
class ProfileController {
  constructor(private db: Db) {}
  @Get() async read(@Req() r: any) {
    const select: any = {
      id: true,
      name: true,
      email: true,
      role: true,
      deletionRequestedAt: true,
    };
    if (r.user.role !== "MASTER")
      Object.assign(select, { phone: true, pixKey: true, pixKeyType: true });
    return this.db.user.findUniqueOrThrow({
      where: { id: r.user.sub },
      select,
    });
  }
  @Patch() async update(@Req() r: any, @Body() d: ProfileDto) {
    if (
      r.user.role === "MASTER" &&
      (d.pixKey !== undefined || d.pixKeyType !== undefined)
    )
      throw new ForbiddenException("O perfil master não utiliza chave Pix");
    const pixKey = String(d.pixKey || "").trim();
    const type = String(d.pixKeyType || "").toUpperCase();
    if (pixKey) {
      const digits = pixKey.replace(/\D/g, "");
      const valid =
        type === "EMAIL"
          ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pixKey)
          : type === "CPF"
            ? digits.length === 11
            : type === "CNPJ"
              ? digits.length === 14
              : type === "TELEFONE"
                ? digits.length >= 10 && digits.length <= 13
                : type === "ALEATORIA"
                  ? /^[a-f0-9-]{32,36}$/i.test(pixKey)
                  : false;
      if (!valid)
        throw new BadRequestException(
          "Chave Pix inválida para o tipo selecionado",
        );
    } else if (type)
      throw new BadRequestException(
        "Informe a chave Pix ou remova o tipo selecionado",
      );
    return this.db.user.update({
      where: { id: r.user.sub },
      data: {
        name: d.name.trim(),
        phone: String(d.phone || "").replace(/\D/g, "") || null,
        pixKey: pixKey || null,
        pixKeyType: pixKey ? type : null,
      },
      select:
        r.user.role === "MASTER"
          ? {
              id: true,
              name: true,
              email: true,
              role: true,
              deletionRequestedAt: true,
            }
          : {
              id: true,
              name: true,
              email: true,
              phone: true,
              pixKey: true,
              pixKeyType: true,
              role: true,
              deletionRequestedAt: true,
            },
    });
  }
}
@Controller("privacy")
@UseGuards(AuthGuard)
class PrivacyController {
  constructor(private db: Db) {}
  @Get("subscription") async subscription(@Req() r: any) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const u = await this.db.user.findUniqueOrThrow({
      where: { id: r.user.sub },
      select: {
        monthlyFee: true,
        subscriptionPaidUntil: true,
        vipAccess: true,
        vipGrantedAt: true,
      },
    });
    const invoices = await this.db.subscriptionInvoice.findMany({
      where: { coordinatorId: r.user.sub },
      orderBy: { periodStart: "desc" },
    });
    return {
      monthlyFee: u.monthlyFee,
      paidUntil: u.subscriptionPaidUntil,
      vipAccess: u.vipAccess,
      vipGrantedAt: u.vipGrantedAt,
      invoices,
    };
  }
  @Post("deletion-request") async requestDeletion(@Req() r: any) {
    if (!["COORDENADOR", "PARTICIPANTE"].includes(r.user.role))
      throw new ForbiddenException();
    const updated = await this.db.user.update({
      where: { id: r.user.sub },
      data: { deletionRequestedAt: new Date() },
    });
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: `${r.user.role}_DELETION_REQUESTED`,
        targetType: "USER",
        targetId: r.user.sub,
      },
    });
    return { requestedAt: updated.deletionRequestedAt };
  }
  @Delete("participants/:userId") async deleteParticipant(
    @Req() r: any,
    @Param("userId") userId: string,
  ) {
    if (r.user.role !== "COORDENADOR") throw new ForbiddenException();
    const events = await this.db.event.findMany({
      where: { coordinatorId: r.user.sub },
      select: { id: true },
    });
    const eventIds = events.map((e) => e.id);
    const participant = await this.db.user.findFirst({
      where: {
        id: userId,
        role: "PARTICIPANTE",
        deletionRequestedAt: { not: null },
      },
    });
    if (!participant)
      throw new BadRequestException(
        "O participante precisa solicitar a exclusão dos dados antes",
      );
    const participation = await this.db.participation.findFirst({
      where: { userId, eventId: { in: eventIds } },
    });
    if (!participation)
      throw new NotFoundException(
        "Participante não encontrado nos seus eventos",
      );
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "PARTICIPANT_DATA_DELETION",
        targetType: "USER",
        targetId: userId,
        details: { scope: "coordinator-events" },
      },
    });
    await this.db.$transaction(async (tx) => {
      await tx.notificationDelivery.deleteMany({
        where: { userId, eventId: { in: eventIds } },
      });
      await tx.participation.deleteMany({
        where: { userId, eventId: { in: eventIds } },
      });
      if ((await tx.participation.count({ where: { userId } })) === 0) {
        await tx.notificationDelivery.deleteMany({ where: { userId } });
        await tx.auditLog.updateMany({
          where: { OR: [{ actorId: userId }, { targetId: userId }] },
          data: { actorId: null, targetId: null },
        });
        await tx.user.delete({ where: { id: userId } });
      }
    });
    return { deleted: true };
  }
}

@Controller("master")
@UseGuards(AuthGuard)
class MasterController {
  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}
  private ensure(user: any) {
    if (user.role !== "MASTER")
      throw new ForbiddenException("Acesso exclusivo ao perfil master");
  }
  @Patch("credentials") async updateMasterCredentials(
    @Req() r: any,
    @Body() d: MasterCredentialUpdateDto,
  ) {
    this.ensure(r.user);
    const master = await this.db.user.findUniqueOrThrow({
      where: { id: r.user.sub },
    });
    if (!(await bcrypt.compare(d.currentPassword, master.passwordHash)))
      throw new UnauthorizedException("A senha atual está incorreta");
    const name = d.name === undefined ? master.name : d.name.trim();
    const email =
      d.email === undefined ? master.email : d.email.trim().toLowerCase();
    if (name.length < 2) throw new BadRequestException("Informe seu nome");
    const nameChanged = name !== master.name;
    const emailChanged = email !== master.email;
    const passwordChanged = !!d.password;
    if (!nameChanged && !emailChanged && !passwordChanged)
      throw new BadRequestException("Informe ao menos uma alteração");
    if (
      passwordChanged &&
      (await bcrypt.compare(d.password!, master.passwordHash))
    )
      throw new BadRequestException(
        "A nova senha deve ser diferente da senha atual",
      );
    if (emailChanged && (await this.db.user.findUnique({ where: { email } })))
      throw new ConflictException(
        "Este e-mail já está sendo usado por outra conta",
      );
    const data: any = { name, email };
    if (passwordChanged) data.passwordHash = await bcrypt.hash(d.password!, 12);
    const updated = await this.db.user.update({
      where: { id: master.id },
      data,
    });
    await this.db.auditLog.create({
      data: {
        actorId: master.id,
        action: "MASTER_CREDENTIALS_CHANGED",
        targetType: "USER",
        targetId: master.id,
        details: { nameChanged, emailChanged, passwordChanged },
      },
    });
    return {
      accessToken: await this.jwt.signAsync({
        sub: updated.id,
        role: updated.role,
        mustChangePassword: false,
      }),
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        mustChangePassword: false,
      },
    };
  }
  @Post("coordinators") async createCoordinator(
    @Req() r: any,
    @Body() d: CreateCoordinatorDto,
  ) {
    this.ensure(r.user);
    const email = d.email.trim().toLowerCase();
    const name = d.name.trim();
    const fee = Number(d.monthlyFee);
    if (name.length < 2)
      throw new BadRequestException("Informe o nome completo do coordenador");
    if (
      !Number.isFinite(fee) ||
      fee < 0 ||
      fee > 99999999.99 ||
      Math.abs(fee * 100 - Math.round(fee * 100)) > 1e-7
    )
      throw new BadRequestException(
        "Informe uma mensalidade válida com até duas casas decimais; use 0 para conceder o plano VIP",
      );
    const vipAccess = fee === 0;
    const temporaryPassword = randomBytes(18).toString("base64url");
    let coordinator: any;
    try {
      coordinator = await this.db.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email,
            name,
            passwordHash: await bcrypt.hash(temporaryPassword, 12),
            role: "COORDENADOR",
            mustChangePassword: true,
            monthlyFee: vipAccess ? null : fee,
            vipAccess,
            vipGrantedAt: vipAccess ? new Date() : null,
          },
        });
        if (!vipAccess) {
          const start = new Date();
          start.setUTCDate(1);
          start.setUTCHours(0, 0, 0, 0);
          const end = new Date(start);
          end.setUTCMonth(end.getUTCMonth() + 1);
          await tx.subscriptionInvoice.create({
            data: {
              coordinatorId: user.id,
              periodStart: start,
              periodEnd: end,
              amount: fee,
              note: "Cobrança inicial",
            },
          });
        }
        return user;
      });
    } catch (e: any) {
      if (e?.code === "P2002")
        throw new ConflictException("Este e-mail já está cadastrado");
      throw e;
    }
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "COORDINATOR_CREATED",
        targetType: "USER",
        targetId: coordinator.id,
        details: { vipAccess, monthlyFee: vipAccess ? null : fee },
      },
    });
    let credentialsSent = true;
    let message: string | undefined;
    try {
      await sendEmail(
        coordinator.email,
        "Acesso à Gestão de Concursos",
        `Olá, ${coordinator.name}.\n\nSeu acesso foi criado pelo administrador do sistema.\nLogin: ${coordinator.email}\nSenha provisória: ${temporaryPassword}\n\nNo primeiro acesso, você deverá definir uma nova senha pessoal.`,
      );
    } catch (e: any) {
      credentialsSent = false;
      message =
        "A conta foi criada, mas não foi possível enviar a senha provisória. Verifique o SMTP e use a ação de reenviar acesso.";
    }
    return {
      coordinator: {
        id: coordinator.id,
        name: coordinator.name,
        email: coordinator.email,
        active: coordinator.active,
        monthlyFee: coordinator.monthlyFee,
        vipAccess: coordinator.vipAccess,
        vipGrantedAt: coordinator.vipGrantedAt,
        createdAt: coordinator.createdAt,
      },
      credentialsSent,
      message,
    };
  }
  @Post("coordinators/:id/credentials/reset") async resetCoordinatorCredentials(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    this.ensure(r.user);
    const coordinator = await this.db.user.findFirst({
      where: { id, role: "COORDENADOR" },
    });
    if (!coordinator) throw new NotFoundException("Coordenador não encontrado");
    const password = randomBytes(18).toString("base64url");
    try {
      await sendEmail(
        coordinator.email,
        "Redefinição de acesso — Gestão de Concursos",
        `Olá, ${coordinator.name}.\n\nSua senha provisória foi redefinida pelo administrador.\nLogin: ${coordinator.email}\nSenha provisória: ${password}\n\nNo próximo acesso, você deverá criar uma nova senha pessoal.`,
      );
      await this.db.user.update({
        where: { id },
        data: {
          passwordHash: await bcrypt.hash(password, 12),
          mustChangePassword: true,
        },
      });
      await this.db.auditLog.create({
        data: {
          actorId: r.user.sub,
          action: "COORDINATOR_PASSWORD_RESET",
          targetType: "USER",
          targetId: id,
        },
      });
      return { sent: true };
    } catch (e: any) {
      return {
        sent: false,
        message:
          "Não foi possível enviar a senha provisória. A senha atual continua válida; verifique o SMTP e tente novamente.",
      };
    }
  }
  @Get("coordinators") async coordinators(@Req() r: any) {
    this.ensure(r.user);
    return this.db.user.findMany({
      where: { role: "COORDENADOR" },
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        monthlyFee: true,
        subscriptionPaidUntil: true,
        vipAccess: true,
        vipGrantedAt: true,
        deletionRequestedAt: true,
        createdAt: true,
        subscriptionInvoices: { orderBy: { periodStart: "desc" }, take: 12 },
      },
      orderBy: { createdAt: "desc" },
    });
  }
  @Patch("coordinators/:id") async updateCoordinator(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    this.ensure(r.user);
    const target = await this.db.user.findFirst({
      where: { id, role: "COORDENADOR" },
    });
    if (!target) throw new NotFoundException("Coordenador não encontrado");
    const data: any = {};
    if (typeof b.active === "boolean") data.active = b.active;
    if (b.monthlyFee !== undefined) {
      const fee = Number(b.monthlyFee);
      if (!Number.isFinite(fee) || fee <= 0)
        throw new BadRequestException(
          "A mensalidade deve ser maior que zero; use o VIP para conceder acesso gratuito",
        );
      data.monthlyFee = fee;
    }
    if (typeof b.vipAccess === "boolean") {
      data.vipAccess = b.vipAccess;
      data.vipGrantedAt = b.vipAccess
        ? target.vipGrantedAt || new Date()
        : null;
    }
    const updated = await this.db.user.update({
      where: { id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        monthlyFee: true,
        subscriptionPaidUntil: true,
        vipAccess: true,
        vipGrantedAt: true,
        deletionRequestedAt: true,
      },
    });
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "COORDINATOR_UPDATED",
        targetType: "USER",
        targetId: id,
        details: {
          active: data.active,
          monthlyFee: data.monthlyFee,
          vipAccess: data.vipAccess,
        },
      },
    });
    return updated;
  }
  @Post("coordinators/:id/invoices/:invoiceId/paid") async markInvoicePaid(
    @Req() r: any,
    @Param("id") id: string,
    @Param("invoiceId") invoiceId: string,
    @Body() b: any,
  ) {
    this.ensure(r.user);
    const invoice = await this.db.subscriptionInvoice.findFirst({
      where: { id: invoiceId, coordinatorId: id },
    });
    if (!invoice) throw new NotFoundException("Cobrança não encontrada");
    const paidAt =
      b.paid === false ? null : b.paidAt ? new Date(b.paidAt) : new Date();
    if (paidAt && Number.isNaN(paidAt.getTime()))
      throw new BadRequestException("Data de pagamento inválida");
    const updated = await this.db.subscriptionInvoice.update({
      where: { id: invoice.id },
      data: { paidAt, note: String(b.note || "").trim() || null },
    });
    const lastPaid = await this.db.subscriptionInvoice.findFirst({
      where: { coordinatorId: id, paidAt: { not: null } },
      orderBy: { periodEnd: "desc" },
    });
    await this.db.user.update({
      where: { id },
      data: { subscriptionPaidUntil: lastPaid?.periodEnd || null },
    });
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: paidAt
          ? "SUBSCRIPTION_INVOICE_PAID"
          : "SUBSCRIPTION_PAYMENT_REVERTED",
        targetType: "SUBSCRIPTION_INVOICE",
        targetId: invoice.id,
      },
    });
    return updated;
  }
  @Post("coordinators/:id/invoices") async createInvoice(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    this.ensure(r.user);
    const coordinator = await this.db.user.findFirst({
      where: { id, role: "COORDENADOR" },
    });
    if (!coordinator) throw new NotFoundException("Coordenador não encontrado");
    if (coordinator.vipAccess)
      throw new BadRequestException(
        "Coordenador com plano VIP não recebe cobrança mensal",
      );
    const start = new Date(String(b.periodStart || ""));
    if (Number.isNaN(start.getTime()))
      throw new BadRequestException(
        "Informe o primeiro dia do mês de referência",
      );
    start.setUTCDate(1);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    const amount = Number(b.amount ?? coordinator.monthlyFee);
    if (!Number.isFinite(amount) || amount <= 0)
      throw new BadRequestException(
        "O valor da cobrança deve ser maior que zero",
      );
    const invoice = await this.db.subscriptionInvoice.upsert({
      where: {
        coordinatorId_periodStart: { coordinatorId: id, periodStart: start },
      },
      create: {
        coordinatorId: id,
        periodStart: start,
        periodEnd: end,
        amount,
        note: String(b.note || "").trim() || null,
      },
      update: { amount, note: String(b.note || "").trim() || null },
    });
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "SUBSCRIPTION_INVOICE_CREATED",
        targetType: "SUBSCRIPTION_INVOICE",
        targetId: invoice.id,
        details: { amount },
      },
    });
    return invoice;
  }
  @Delete("coordinators/:id") async deleteCoordinator(
    @Req() r: any,
    @Param("id") id: string,
  ) {
    this.ensure(r.user);
    const target = await this.db.user.findFirst({
      where: { id, role: "COORDENADOR" },
    });
    if (!target) throw new NotFoundException("Coordenador não encontrado");
    if (!target.deletionRequestedAt)
      throw new BadRequestException(
        "O coordenador ainda não solicitou a exclusão dos dados",
      );
    await this.db.auditLog.create({
      data: {
        actorId: r.user.sub,
        action: "COORDINATOR_DATA_DELETED",
        targetType: "USER",
        targetId: id,
        details: {
          requestedAt: target.deletionRequestedAt?.toISOString() || null,
        },
      },
    });
    const events = await this.db.event.findMany({
      where: { coordinatorId: id },
      select: { id: true },
    });
    const eventIds = events.map((e) => e.id);
    await this.db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({
        where: {
          OR: [
            { function: { eventId: { in: eventIds } } },
            { participation: { eventId: { in: eventIds } } },
          ],
        },
      });
      await tx.notificationDelivery.deleteMany({
        where: { eventId: { in: eventIds } },
      });
      await tx.notificationDelivery.deleteMany({ where: { userId: id } });
      await tx.event.deleteMany({ where: { coordinatorId: id } });
      await tx.auditLog.updateMany({
        where: { OR: [{ actorId: id }, { targetId: id }] },
        data: { actorId: null, targetId: null },
      });
      await tx.user.delete({ where: { id } });
    });
    return { deleted: true };
  }
  @Get("logs") async logs(@Req() r: any) {
    this.ensure(r.user);
    return this.db.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 500,
    });
  }
}

@Injectable()
class AuditInterceptor {
  constructor(private db: Db) {}
  intercept(context: any, next: any) {
    const req = context.switchToHttp().getRequest();
    return next.handle().pipe(
      tap({
        next: () => {
          if (!String(req.originalUrl || "").includes("/auth/"))
            void this.db.auditLog
              .create({
                data: {
                  actorId: req.user?.sub || null,
                  action: `${req.method} ${String(req.baseUrl || "")}${String(req.route?.path || "/unmatched")}`,
                  targetType: "HTTP_REQUEST",
                  details: { status: req.res?.statusCode || 200 },
                },
              })
              .catch(() => undefined);
        },
      }),
    );
  }
}
@Module({
  imports: [
    JwtModule.register({ secret: jwtSecret, signOptions: { expiresIn: "8h" } }),
  ],
  controllers: [
    AuthController,
    EventsController,
    DashboardController,
    ProfileController,
    PrivacyController,
    MasterController,
  ],
  providers: [
    Db,
    Api,
    AuthGuard,
    AuditInterceptor,
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}
