import { HttpService } from '@nestjs/axios';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import type { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { UsersService } from '../users/users.service';
import { Order } from './order.entity';

export class OrdersService {
  constructor(
    @InjectRepository(Order) private readonly repo: Repository<Order>,
    @InjectQueue('emails') private readonly emails: Queue,
    private readonly users: UsersService,
    private readonly http: HttpService,
  ) {}

  find(id: string) {
    return this.repo.findOneBy({ id });
  }

  async create(userId: string) {
    await this.users.assertActive(userId);
    const order = await this.repo.save({ userId });
    await this.charge(order.id);
    await this.emails.add('confirmation', { id: order.id });
    return order;
  }

  remove(id: string) {
    return this.repo.delete(id);
  }

  private charge(id: string) {
    return this.http.post('/charges', { id });
  }
}
