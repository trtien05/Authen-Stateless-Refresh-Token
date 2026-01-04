// auth/auth.service.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { Model, Types } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { User, UserDocument } from 'src/schema/users/user.schema';
import { createRefreshToken, hashToken } from 'src/util/helpers';
import type { Request, Response } from 'express';
import { RedisService } from 'src/redis/redis.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name)
    private userModel: Model<UserDocument>,
    private redisService: RedisService,
    private jwtService: JwtService,
  ) {}

  private createAccessToken(user: UserDocument) {
    return this.jwtService.sign(
      {
        sub: user._id.toString(),
        tokenVersion: user.tokenVersion,
      },
      { expiresIn: '1m' },
    );
  }

  // ========== REGISTER ==========
  async register(email: string, password: string) {
    const existing = await this.userModel.findOne({ email });
    if (existing) throw new UnauthorizedException('User already exists');
    const hashed = await bcrypt.hash(
      password,
      parseInt(process.env.SAULT_ROUNDS || '10'),
    ); // Salt rounds = 10
    const user = new this.userModel({ email, password: hashed });
    await user.save();
    return user;
  }

  // ========== LOGIN ==========
  async login(email: string, password: string, res: Response) {
    const user = await this.userModel.findOne({ email });
    if (!user) throw new UnauthorizedException();

    const match = await bcrypt.compare(password, user.password);
    if (!match) throw new UnauthorizedException();

    const accessToken = this.createAccessToken(user);
    const refreshToken = createRefreshToken();
    const tokenHash = hashToken(refreshToken);

    // Store refresh token in Redis with 7 days expiration
    await this.redisService.setRefreshToken(
      user._id.toString(),
      tokenHash,
      7 * 24 * 60 * 60, // 7 days in seconds
    );
    await this.redisService.addUserToken(user._id.toString(), tokenHash);

    this.setCookies(res, accessToken, refreshToken);
  }

  // ========== REFRESH ==========
  async refresh(req: Request, res: Response) {
    const token = (req.cookies as { refresh_token?: string })?.refresh_token;
    if (!token) throw new UnauthorizedException();

    const tokenHash = hashToken(token);
    const userId = await this.redisService.getRefreshToken(tokenHash);
    if (!userId) throw new UnauthorizedException();

    const user = await this.userModel.findById(userId);
    if (!user) throw new UnauthorizedException();

    // Delete old refresh token
    await this.redisService.deleteRefreshToken(tokenHash);
    await this.redisService.removeUserToken(userId, tokenHash);

    // Create new refresh token
    const newRefresh = createRefreshToken();
    const newTokenHash = hashToken(newRefresh);
    await this.redisService.setRefreshToken(
      user._id.toString(),
      newTokenHash,
      7 * 24 * 60 * 60,
    );
    await this.redisService.addUserToken(user._id.toString(), newTokenHash);

    const accessToken = this.createAccessToken(user);
    this.setCookies(res, accessToken, newRefresh);
  }

  // ========== LOGOUT ==========
  async logout(req: Request, res: Response) {
    const token = (req.cookies as { refresh_token?: string })?.refresh_token;
    if (token) {
      const tokenHash = hashToken(token);
      const userId = await this.redisService.getRefreshToken(tokenHash);
      await this.redisService.deleteRefreshToken(tokenHash);
      if (userId) {
        await this.redisService.removeUserToken(userId, tokenHash);
      }
    }

    res.clearCookie('access_token');
    res.clearCookie('refresh_token');
  }

  // ========== LOGOUT ALL ==========
  async logoutAll(userId: Types.ObjectId) {
    await this.redisService.deleteAllUserTokensList(userId.toString());
    await this.userModel.updateOne(
      { _id: userId },
      { $inc: { tokenVersion: 1 } },
    );
  }

  // ========== GET PROFILE ==========
  async getProfile(userId: string) {
    const user = await this.userModel.findById(userId).select('-password');
    console.log('user service', user);
    if (!user) throw new UnauthorizedException('User not found');
    return {
      id: user._id,
      email: user.email,
    };
  }

  private setCookies(res: Response, accessToken: string, refreshToken: string) {
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
    };

    res.cookie('access_token', accessToken, cookieOptions);
    res.cookie('refresh_token', refreshToken, cookieOptions);
  }
}
