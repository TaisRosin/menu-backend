import { QueryFailedError, Repository } from 'typeorm';
import { Product } from './product.entity';
import { InjectRepository } from '@nestjs/typeorm';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateProductDto } from './dto/create-product';
import { UpdateProductDto } from './dto/update-product';
import { Category } from '../categories/category.entity';

@Injectable()
export class ProductService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
  ) {}

  findAll(categoryId?: string, includeInactive = false): Promise<Product[]> {
    return this.productRepository.find({
      where: {
        ...(!includeInactive && { active: true }),
        ...(categoryId && { category: { id: categoryId } }),
      },
      order: { name: 'ASC', id: 'ASC' },
      relations: { category: true },
    });
  }

  async findOne(id: string): Promise<Product> {
    const product = await this.productRepository.findOne({
      where: { id },
      relations: { category: true },
    });
    if (!product) throw new NotFoundException('Produto não encontrado');
    return product;
  }

  async create(dto: CreateProductDto): Promise<Product> {
    const category = dto.categoryId
      ? await this.getActiveCategory(dto.categoryId)
      : null;
    return this.save(
      this.productRepository.create({
        name: dto.name.trim(),
        description: dto.description ?? null,
        price: dto.price,
        picture: dto.picture ?? null,
        active: dto.active ?? true,
        vegetarian: dto.vegetarian ?? false,
        isNew: dto.isNew ?? false,
        category,
      }),
    );
  }

  async update(id: string, dto: UpdateProductDto): Promise<Product> {
    const product = await this.findOne(id);
    if (dto.name !== undefined) product.name = dto.name.trim();
    if (dto.description !== undefined) product.description = dto.description;
    if (dto.price !== undefined) product.price = dto.price;
    if (dto.picture !== undefined) product.picture = dto.picture;
    if (dto.active !== undefined) product.active = dto.active;
    if (dto.vegetarian !== undefined) product.vegetarian = dto.vegetarian;
    if (dto.isNew !== undefined) product.isNew = dto.isNew;
    if (
      dto.categoryId !== undefined &&
      dto.categoryId !== product.category?.id
    ) {
      product.category = dto.categoryId
        ? await this.getActiveCategory(dto.categoryId)
        : null;
    }
    return this.save(product);
  }

  async remove(id: string): Promise<void> {
    const product = await this.findOne(id);
    try {
      await this.productRepository.remove(product);
    } catch (error) {
      if (this.isForeignKeyError(error)) {
        throw new ConflictException(
          'Não é possível excluir um produto vinculado a itens de pedidos.',
        );
      }
      throw error;
    }
  }

  private async save(product: Product): Promise<Product> {
    try {
      return await this.productRepository.save(product);
    } catch (error) {
      if (this.isForeignKeyError(error)) {
        throw new ConflictException(
          'A categoria foi alterada ou removida. Atualize a lista e tente novamente.',
        );
      }
      throw error;
    }
  }

  private isForeignKeyError(error: unknown): boolean {
    return (
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string }).code === '23503'
    );
  }

  private async getActiveCategory(id: string): Promise<Category> {
    const category = await this.categoryRepository.findOneBy({
      id,
      active: true,
    });
    if (!category)
      throw new NotFoundException('Nenhuma categoria ativa foi encontrada');
    return category;
  }
}
