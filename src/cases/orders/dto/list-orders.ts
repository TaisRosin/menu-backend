import { IsUUID, ValidateIf } from 'class-validator';
export class ListOrdersDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  guestCheckId?: string;
}
