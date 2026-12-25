import { forwardRef, Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { UsersService } from './users.service';

@Module({ imports: [forwardRef(() => OrdersModule)], providers: [UsersService], exports: [UsersService] })
export class UsersModule {}
