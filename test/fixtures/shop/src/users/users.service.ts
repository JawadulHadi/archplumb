import { InjectModel } from '@nestjs/mongoose';
import { Profile } from './profile.schema';

export class UsersService {
  constructor(@InjectModel(Profile.name) private readonly profiles: any) {}

  async assertActive(id: string): Promise<void> {
    await this.profiles.findById(id);
  }
}
