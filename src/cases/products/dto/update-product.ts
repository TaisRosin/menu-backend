import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpdateProductDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(99999999.99)
  price?: number;

  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  active?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  vegetarian?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isNew?: boolean;

  @IsOptional()
  @IsUrl({
    require_protocol: true,
    protocols: ['http', 'https'],
    require_valid_protocol: true,
  })
  picture?: string | null;
}
