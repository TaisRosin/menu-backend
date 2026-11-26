import { IsIn, IsUUID, ValidateIf } from 'class-validator';

export class ListProductsDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  categoryId?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['true', 'false'])
  includeInactive?: string;
}
