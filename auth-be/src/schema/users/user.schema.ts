import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

// users/user.schema.ts
@Schema({ timestamps: true })
export class User {
  @Prop({ unique: true })
  email: string;

  @Prop()
  password: string;

  @Prop({ default: 0 })
  tokenVersion: number;
}

export type UserDocument = User & Document;
export const UserSchema = SchemaFactory.createForClass(User);
