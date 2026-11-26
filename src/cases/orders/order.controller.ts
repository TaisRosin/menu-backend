import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { OrderService } from './order.service';
import { CreateOrderDto } from './dto/create-order';
import { UpdateOrderStatusDto } from './dto/update-order-status';
import { ListOrdersDto } from './dto/list-orders';
import { Order } from './entities/order-entity';

@Controller('orders')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class OrderController {
  constructor(private readonly service: OrderService) {}
  @Post()
  create(@Body() dto: CreateOrderDto): Promise<Order> {
    return this.service.create(dto);
  }
  @Get()
  findAll(@Query() query: ListOrdersDto): Promise<Order[]> {
    return this.service.findAll(query.guestCheckId);
  }
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<Order> {
    return this.service.findOne(id);
  }
  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderStatusDto,
  ): Promise<Order> {
    return this.service.updateStatus(id, dto);
  }
}
