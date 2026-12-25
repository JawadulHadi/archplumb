import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { OrdersModule } from './orders/orders.module';
import { UsersModule } from './users/users.module';
import { LoggerMiddleware } from '@shared/logger.middleware';

@Module({ imports: [OrdersModule, UsersModule] })
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
