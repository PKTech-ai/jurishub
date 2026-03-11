import { Injectable, UnauthorizedException } from "@nestjs/common";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  private get secret() {
    return String(process.env.SECRET_KEY || "change_me");
  }

  private get algorithm() {
    return String(process.env.AUTH_JWT_ALGORITHM || "HS256");
  }

  private get tokenMinutes() {
    const raw = Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES || 1440);
    return Number.isFinite(raw) && raw > 0 ? raw : 1440;
  }

  get authRequired() {
    return String(process.env.AUTH_REQUIRED || "0").toLowerCase() === "1"
      || String(process.env.AUTH_REQUIRED || "0").toLowerCase() === "true";
  }

  hashPassword(password: string) {
    return bcrypt.hashSync(password, 10);
  }

  verifyPassword(password: string, hash: string) {
    return bcrypt.compareSync(password, hash);
  }

  createAccessToken(subject: string | number) {
    const expSeconds = Math.floor(Date.now() / 1000) + this.tokenMinutes * 60;
    return jwt.sign({ sub: String(subject), exp: expSeconds }, this.secret, {
      algorithm: this.algorithm as jwt.Algorithm,
    });
  }

  decodeToken(token: string) {
    try {
      return jwt.verify(token, this.secret, { algorithms: [this.algorithm] }) as jwt.JwtPayload;
    } catch {
      return null;
    }
  }

  async getUserByToken(token?: string) {
    if (!token) return null;
    const payload = this.decodeToken(token);
    if (!payload || !payload.sub) return null;
    const userId = Number(payload.sub);
    if (!Number.isFinite(userId)) return null;
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) return null;
    return user;
  }

  async requireUser(token?: string) {
    const user = await this.getUserByToken(token);
    if (this.authRequired && !user) {
      throw new UnauthorizedException("Nao autenticado.");
    }
    return user;
  }
}
