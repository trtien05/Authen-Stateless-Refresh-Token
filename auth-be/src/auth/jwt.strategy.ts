// auth/jwt.strategy.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, ExtractJwt } from 'passport-jwt';
import { Request } from 'express';
import { JwtPayload } from './types/jwt-payload.type';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from 'src/schema/users/user.schema';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @InjectModel(User.name)
    private userModel: Model<UserDocument>,
    private configService: ConfigService,
  ) {
    const secret = configService.get<string>('JWT_SECRET') || 'defaultSecret';
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => {
          const token = req?.cookies?.access_token as string | null;
          return token;
        },
      ]),
      secretOrKey: secret,
    });
  }

  async validate(payload: JwtPayload): Promise<JwtPayload> {
    console.log('✅ JWT decoded payload:', payload);
    const user = await this.userModel.findById(payload.sub);
    console.log('👤 User from DB:', user);
    if (!user) {
      console.log('❌ User not found');
      throw new UnauthorizedException('User not found');
    }
    console.log(
      '🔢 Token versions - Payload:',
      payload.tokenVersion,
      'DB:',
      user.tokenVersion,
    );
    if (user.tokenVersion !== payload.tokenVersion) {
      console.log('❌ Token version mismatch');
      throw new UnauthorizedException('Token has been revoked');
    }
    console.log('✅ Validation successful');
    return payload;
  }
}
