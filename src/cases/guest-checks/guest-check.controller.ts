import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { GuestCheckService } from './guest-check.service';
import { GuestCheck } from './guest-check.entity';
import { CreateGuestCheckDto } from './dto/create-guest-check';

@Controller('guest-checks')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class GuestCheckController {
  constructor(private readonly service: GuestCheckService) {}
  @Get()
  findOpened(): Promise<Array<GuestCheck & { total: string }>> {
    return this.service.findOpened();
  }
  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GuestCheck & { total: string }> {
    return this.service.findDetails(id);
  }
  @Post()
  create(@Body() dto: CreateGuestCheckDto): Promise<GuestCheck> {
    return this.service.create(dto);
  }
  @Patch(':id/close')
  close(@Param('id', ParseUUIDPipe) id: string): Promise<GuestCheck> {
    return this.service.close(id);
  }
}
