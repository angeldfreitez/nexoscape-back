import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Put,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  MAX_PASSWORD_LENGTH,
  PASSWORD_INPUT_LIMIT,
  passwordLength,
} from '../domain/password-length.js';
import {
  SESSION_ACCESS,
  type SessionAccess,
} from '../application/ports/session-access.js';
import { Authenticate } from '../application/use-cases/authenticate.js';
import { generateToken } from '../infrastructure/security/csrf.js';
import {
  SESSION_COOKIE,
  SESSION_LIFETIME_MS,
} from '../infrastructure/sessions/session-types.js';
import { SessionGuard, type AuthenticatedRequest } from './session.guard.js';

import { AccountProfiles } from '../application/ports/account-profiles.js';

const name = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}]+$/u);
const profileSchema = z.strictObject({
  firstName: name,
  lastName: name,
  avatar: z
    .string()
    .length(65536)
    .regex(/^[A-Za-z0-9+/]+$/)
    .nullable(),
});

const loginSchema = z
  .object({
    email: z
      .email()
      .max(254)
      .transform((value) => value.trim().toLowerCase()),
    password: z
      .string()
      .min(1)
      .max(PASSWORD_INPUT_LIMIT)
      .refine(
        (password) =>
          passwordLength(password) <= MAX_PASSWORD_LENGTH ||
          passwordLength(password.normalize('NFC')) <= MAX_PASSWORD_LENGTH,
      ),
  })
  .strict();

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AccountProfiles) private readonly profiles: AccountProfiles,
    @Inject(Authenticate) private readonly authenticate: Authenticate,
    @Inject(SESSION_ACCESS) private readonly access: SessionAccess,
  ) {}

  @Get('csrf')
  csrf(@Req() request: Request): { token: string } {
    return { token: generateToken(request) };
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async login(@Body() body: unknown, @Req() request: Request) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('invalid_input');
    const user = await this.authenticate.execute(
      parsed.data.email,
      parsed.data.password,
    );
    if (!user) throw new UnauthorizedException('invalid_credentials');
    const version = await this.access.version(user.id);
    if (version === null)
      throw new UnauthorizedException('invalid_credentials');
    // Destroy the anonymous/pre-login session to prevent session fixation.
    await new Promise<void>((resolve, reject) => {
      request.session.regenerate((error) =>
        error ? reject(error) : resolve(),
      );
    });
    request.session.userId = user.id;
    request.session.accessVersion = version;
    request.session.authenticatedUntil = Date.now() + SESSION_LIFETIME_MS;
    request.session.cookie.maxAge = SESSION_LIFETIME_MS;
    const token = generateToken(request);
    await new Promise<void>((resolve, reject) => {
      request.session.save((error) => (error ? reject(error) : resolve()));
    });
    return { user, token };
  }

  @Get('me')
  @Throttle({ default: { limit: 240, ttl: 60000 } })
  @UseGuards(SessionGuard)
  async me(
    @Req() request: AuthenticatedRequest,
    @Query('profile') include: unknown,
  ) {
    const user = request.identityUser;
    if (include !== 'true') return { user };
    return { user, profile: await this.profiles.find(user.id) };
  }

  @Put('profile')
  @UseGuards(SessionGuard)
  async saveProfile(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const parsed = profileSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('invalid_profile');
    await this.profiles.save(request.identityUser.id, parsed.data);
    return { profile: parsed.data };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      request.session.destroy((error) => (error ? reject(error) : resolve()));
    });
    response.clearCookie(SESSION_COOKIE, {
      path: '/api',
      httpOnly: true,
      sameSite: 'lax',
      secure: request.secure,
    });
    response.status(204).send();
  }
}
