// auth/auth.controller.ts
import {
  Controller,
  Post,
  Req,
  Res,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  Get,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ObjectId } from 'mongodb';

import { AuthService } from 'src/auth/services/auth.service';
import { JwtGuard } from 'src/guard/jwt.guard';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  async register(@Body() body: { email: string; password: string }) {
    const user = await this.authService.register(body.email, body.password);
    return { message: 'User registered successfully', userId: user._id };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: { email: string; password: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.login(body.email, body.password, res);
    return { status: 200, message: 'Login successful' };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.refresh(req, res);
    return { message: 'Token refreshed' };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(req, res);
    return { message: 'Logout successful' };
  }

  @UseGuards(JwtGuard)
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  async logoutAll(@Req() req: Request & { user: { sub: ObjectId } }) {
    await this.authService.logoutAll(req.user.sub);
    return { status: 200, message: 'All sessions logged out' };
  }

  @UseGuards(JwtGuard)
  @Get('profile')
  async getProfile(@Req() req: Request & { user: { sub: string } }) {
    const profile = await this.authService.getProfile(req.user.sub);
    return { profile };
  }
}
