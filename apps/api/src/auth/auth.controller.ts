import { Body, Controller, Get, Post, Req, UnauthorizedException, BadRequestException, ForbiddenException, ConflictException } from "@nestjs/common";
import { Request } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { AuthService } from "./auth.service";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  @Post("login")
  async login(@Body() payload: Record<string, unknown>) {
    const email = String(payload.email || "").trim();
    const password = String(payload.password || "");
    if (!email || !password) {
      throw new UnauthorizedException("Credenciais invalidas.");
    }
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive || !this.auth.verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException("Credenciais invalidas.");
    }
    const token = this.auth.createAccessToken(user.id);
    return {
      access_token: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }

  @Get("me")
  async me(@Req() req: Request) {
    const token = req.headers.authorization?.replace(/^Bearer\\s+/i, "");
    const user = await this.auth.requireUser(token);
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      is_active: user.isActive,
    };
  }

  @Post("users")
  async createUser(@Body() payload: Record<string, unknown>, @Req() req: Request) {
    const token = req.headers.authorization?.replace(/^Bearer\\s+/i, "");
    const currentUser = await this.auth.getUserByToken(token);
    const allowedRoles = new Set(["admin", "advogado", "assistente", "cliente-portal"]);

    const name = String(payload.name || "").trim();
    const email = String(payload.email || "").trim();
    const password = String(payload.password || "");
    const role = String(payload.role || "assistente").trim();

    if (!name || !email || !password) {
      throw new BadRequestException("Dados incompletos.");
    }
    if (!allowedRoles.has(role)) {
      throw new BadRequestException("Role invalida.");
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException("Email ja cadastrado.");
    }

    const count = await this.prisma.user.count();
    if (count > 0 && this.auth.authRequired && (!currentUser || currentUser.role !== "admin")) {
      throw new ForbiddenException("Sem permissao.");
    }

    const user = await this.prisma.user.create({
      data: {
        name,
        email,
        passwordHash: this.auth.hashPassword(password),
        role,
        isActive: true,
      },
    });
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };
  }

  @Get("users")
  async listUsers(@Req() req: Request) {
    const token = req.headers.authorization?.replace(/^Bearer\\s+/i, "");
    await this.auth.requireUser(token);
    const rows = await this.prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    });
    return rows.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    }));
  }
}
