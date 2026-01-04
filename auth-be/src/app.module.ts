import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './auth/auth.module';
import { Connection } from 'mongoose';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true, // Makes ConfigModule available globally
    }),
    MongooseModule.forRootAsync({
      useFactory: () => {
        const mongoUri =
          process.env.MONGODB_URI || 'mongodb://localhost:27017/authdb';

        if (!mongoUri) {
          console.error('❌ MONGODB_URI is not set!');
          throw new Error('MONGODB_URI environment variable is required');
        }

        if (
          !mongoUri.startsWith('mongodb://') &&
          !mongoUri.startsWith('mongodb+srv://')
        ) {
          console.error(
            '❌ Invalid MONGODB_URI format! Must start with mongodb:// or mongodb+srv://',
          );
          throw new Error(
            'MONGODB_URI must start with mongodb:// or mongodb+srv://',
          );
        }

        console.log('🔌 Connecting to MongoDB...');
        return {
          uri: mongoUri,
          retryWrites: true,
          w: 'majority',
          serverSelectionTimeoutMS: 10000, // 10 seconds timeout
          socketTimeoutMS: 45000, // 45 seconds socket timeout
          connectionFactory: (connection: Connection) => {
            connection.on('connected', () => {
              console.log('✅ MongoDB connected successfully');
            });
            connection.on('error', (err) => {
              console.error('❌ MongoDB connection error:', err);
            });
            connection.on('disconnected', () => {
              console.log('⚠️ MongoDB disconnected');
            });
            return connection;
          },
        };
      },
    }),
    RedisModule,
    AuthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
