import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../shared/auth.guard';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get(':id')
  find(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.find(id);
  }

  @Post()
  @UseGuards(AuthGuard)
  create(@Body() dto: { userId: string }) {
    return this.orders.create(dto.userId);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.orders.remove(id);
  }
}
