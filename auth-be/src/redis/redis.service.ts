import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, RedisClientType } from 'redis';

@Injectable()
export class RedisService implements OnModuleInit {
  private client: RedisClientType;

  constructor(private configService: ConfigService) {}

  async onModuleInit() {
    this.client = createClient({
      socket: {
        host: this.configService.get<string>('REDIS_HOST') || 'localhost',
        port: parseInt(this.configService.get<string>('REDIS_PORT') || '6379'),
      },
      password: this.configService.get<string>('REDIS_PASSWORD'),
      database: parseInt(this.configService.get<string>('REDIS_DB') || '0'),
    });

    this.client.on('error', (err) =>
      console.error('❌ Redis Client Error', err),
    );
    this.client.on('connect', () => console.log('🔌 Redis Client Connected'));

    await this.client.connect();
    console.log('✅ Redis Client Ready');
  }

  // Store refresh token with expiration (in seconds)
  async setRefreshToken(
    userId: string,
    tokenHash: string,
    expiresInSeconds: number,
  ): Promise<void> {
    const key = `refresh_token:${tokenHash}`;
    console.log('💾 Storing refresh token:', { key, userId, expiresInSeconds });
    await this.client.set(key, userId, { EX: expiresInSeconds });

    // Verify it was stored
    const stored = await this.client.get(key);
    console.log('✅ Token stored successfully. Verification:', stored);
  }

  // Get userId by token hash
  async getRefreshToken(tokenHash: string): Promise<string | null> {
    const key = `refresh_token:${tokenHash}`;
    const userId = await this.client.get(key);
    return userId || null;
  }

  // Delete a specific refresh token
  async deleteRefreshToken(tokenHash: string): Promise<void> {
    const key = `refresh_token:${tokenHash}`;
    await this.client.del(key);
  }

  // Delete all refresh tokens for a user
  async deleteAllUserTokens(userId: string): Promise<void> {
    await this.deleteAllUserTokensList(userId);
  }

  // Store user's token list for efficient logout all
  async addUserToken(userId: string, tokenHash: string): Promise<void> {
    const key = `user_tokens:${userId}`;
    const tokens = await this.getUserTokens(userId);
    tokens.push(tokenHash);
    console.log('💾 Storing user tokens:', { key, tokensCount: tokens.length });
    await this.client.set(key, JSON.stringify(tokens), {
      EX: 7 * 24 * 60 * 60,
    });
    console.log('✅ User tokens stored successfully');
  }

  async getUserTokens(userId: string): Promise<string[]> {
    const key = `user_tokens:${userId}`;
    const data = await this.client.get(key);
    return data ? (JSON.parse(data) as string[]) : [];
  }

  async removeUserToken(userId: string, tokenHash: string): Promise<void> {
    const key = `user_tokens:${userId}`;
    const tokens = await this.getUserTokens(userId);
    const updated = tokens.filter((t) => t !== tokenHash);
    if (updated.length > 0) {
      await this.client.set(key, JSON.stringify(updated), {
        EX: 7 * 24 * 60 * 60,
      });
    } else {
      await this.client.del(key);
    }
  }

  async deleteAllUserTokensList(userId: string): Promise<void> {
    const key = `user_tokens:${userId}`;
    const tokens = await this.getUserTokens(userId);

    // Delete all refresh tokens
    for (const tokenHash of tokens) {
      await this.deleteRefreshToken(tokenHash);
    }

    // Delete the user tokens list
    await this.client.del(key);
  }
}
