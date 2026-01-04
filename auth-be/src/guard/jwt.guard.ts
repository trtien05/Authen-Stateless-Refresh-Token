// auth/jwt.guard.ts
import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from 'src/schema/users/user.schema';
import { RedisService } from 'src/redis/redis.service';
import { hashToken, createRefreshToken } from 'src/util/helpers';
import { Response } from 'express';
import { JwtPayload } from 'src/auth/types/jwt-payload.type';

@Injectable()
export class JwtGuard extends AuthGuard('jwt') {
  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    @InjectModel(User.name)
    private userModel: Model<UserDocument>,
    private redisService: RedisService,
  ) {
    super();
  }
  async tryRefresh(
    request: Request & {
      cookies: { refresh_token?: string };
      user?: JwtPayload;
    },
    response: Response,
  ) {
    // Lấy refresh token từ cookie
    const refreshToken = request.cookies?.refresh_token;

    if (!refreshToken) {
      throw new UnauthorizedException('No refresh token available');
    }

    try {
      // Hash token và tìm trong Redis
      const tokenHash = hashToken(refreshToken);
      const userId = await this.redisService.getRefreshToken(tokenHash);

      if (!userId) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const user = await this.userModel.findById(userId);
      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      // Delete old refresh token
      await this.redisService.deleteRefreshToken(tokenHash);
      await this.redisService.removeUserToken(userId, tokenHash);

      // Create new tokens
      const newAccessToken = this.jwtService.sign(
        {
          sub: user._id.toString(),
          tokenVersion: user.tokenVersion,
        },
        { expiresIn: '1m' },
      );

      const newRefreshToken = createRefreshToken();
      const newTokenHash = hashToken(newRefreshToken);

      await this.redisService.setRefreshToken(
        user._id.toString(),
        newTokenHash,
        7 * 24 * 60 * 60, // 7 days in seconds
      );
      await this.redisService.addUserToken(user._id.toString(), newTokenHash);

      // Set new cookies
      const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax' as const,
      };

      response.cookie('access_token', newAccessToken, cookieOptions);
      response.cookie('refresh_token', newRefreshToken, cookieOptions);

      // Manually set user in request
      request.user = {
        sub: user._id.toString(),
        tokenVersion: user.tokenVersion,
      };

      return true;
    } catch (error) {
      console.log('Refresh token error:', error);
      throw new UnauthorizedException('Token refresh failed');
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<
      Request & {
        cookies: { refresh_token?: string; access_token?: string };
        user?: JwtPayload;
      }
    >();
    const response = context.switchToHttp().getResponse<Response>();
    const accessToken = request.cookies?.access_token;
    // 1️⃣ Không có access token → thử refresh
    if (!accessToken) {
      return this.tryRefresh(request, response);
    }
    try {
      // 2️⃣ Verify access token
      const payload = this.jwtService.verify<JwtPayload>(accessToken, {
        secret: this.configService.get<string>('JWT_SECRET') || 'defaultSecret',
      });
      request.user = payload;
      return true;
    } catch (error) {
      const err = error as Error;
      // 3️⃣ Token expired → refresh
      if (err.name !== 'TokenExpiredError') {
        throw new UnauthorizedException();
      }
      return this.tryRefresh(request, response);
    }
  }
}
