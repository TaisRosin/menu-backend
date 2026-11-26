import { QueryFailedError, Repository } from 'typeorm';
import { Spot } from './spot.entity';
import { InjectRepository } from '@nestjs/typeorm';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateSpotDto } from './dto/create-spot';
import { UpdateSpotDto } from './dto/update-spot';

@Injectable()
export class SpotService {
  constructor(
    @InjectRepository(Spot)
    private readonly spotRepository: Repository<Spot>,
  ) {}

  findAll(): Promise<Spot[]> {
    return this.spotRepository.find({
      order: { name: 'ASC', id: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Spot> {
    const spot = await this.spotRepository.findOneBy({ id });

    if (!spot) {
      throw new NotFoundException('Mesa não encontrada');
    }

    return spot;
  }

  create(dto: CreateSpotDto): Promise<Spot> {
    const spot = this.spotRepository.create({
      name: dto.name.trim(),
      active: dto.active ?? true,
    });

    return this.spotRepository.save(spot);
  }

  async update(id: string, dto: UpdateSpotDto): Promise<Spot> {
    const spot = await this.findOne(id);

    if (dto.name !== undefined) {
      spot.name = dto.name.trim();
    }

    if (dto.active !== undefined) {
      spot.active = dto.active;
    }

    return this.spotRepository.save(spot);
  }

  async remove(id: string): Promise<void> {
    const spot = await this.findOne(id);

    try {
      await this.spotRepository.remove(spot);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23503'
      ) {
        throw new ConflictException(
          'Não é possível excluir uma mesa com comandas vinculadas.',
        );
      }
      throw error;
    }
  }
}
