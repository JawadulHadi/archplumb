import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

export const AddressSchema = new MongooseSchema({ city: { type: String, required: true }, zip: String });

@Schema()
export class Profile {
  @Prop({ required: true, unique: true })
  userId: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Avatar' })
  avatar: string;

  @Prop({ type: [AddressSchema] })
  addresses: unknown[];
}

export const ProfileSchema = SchemaFactory.createForClass(Profile);
ProfileSchema.index({ userId: 1 }, { unique: true });
