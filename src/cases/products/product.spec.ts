import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { Category } from '../categories/category.entity';
import { Product } from './product.entity';
import { ProductController } from './product.controller';
import { ProductService } from './product.service';

describe('API de produtos (repositórios isolados)', () => {
  let app: INestApplication<App>;
  const id = 'a21c81e0-f467-4ad5-a70a-13794558a670';
  const categoryId = 'f90cfa24-1b97-4d05-8f3e-83f7c2c1bf94';
  const otherId = 'dd439a7c-8ecc-443b-990c-f736545c1557';
  const category = {
    id: categoryId,
    name: 'Categoria',
    active: true,
    icon: null,
    displayOrder: 0,
  };
  const original = {
    id,
    name: 'Produto',
    description: 'Descrição',
    price: 10.5,
    picture: 'https://example.com/a.png',
    active: false,
    vegetarian: true,
    isNew: true,
    category,
  };
  const categories = { findOneBy: jest.fn() };
  const products = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProductController],
      providers: [
        ProductService,
        { provide: getRepositoryToken(Category), useValue: categories },
        { provide: getRepositoryToken(Product), useValue: products },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    await app.init();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    products.find.mockResolvedValue([]);
    products.findOne.mockResolvedValue({
      ...original,
      category: { ...category },
    });
    products.create.mockImplementation((data: Partial<Product>) => ({
      id,
      ...data,
    }));
    products.save.mockImplementation((data: Product) => Promise.resolve(data));
    products.remove.mockResolvedValue(undefined);
    categories.findOneBy.mockResolvedValue(category);
  });
  afterAll(async () => {
    await app.close();
  });

  it('preserva ativos na consulta padrão do cardápio', async () => {
    await request(app.getHttpServer()).get('/products').expect(200);
    expect(products.find).toHaveBeenCalledWith({
      where: { active: true },
      order: { name: 'ASC', id: 'ASC' },
      relations: { category: true },
    });
  });
  it('inclui inativos e combina filtro de categoria no CMS', async () => {
    await request(app.getHttpServer())
      .get('/products')
      .query({ includeInactive: 'true', categoryId })
      .expect(200);
    expect(products.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { category: { id: categoryId } } }),
    );
  });
  it('includeInactive=false mantém ativos', async () => {
    await request(app.getHttpServer())
      .get('/products?includeInactive=false')
      .expect(200);
    expect(products.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { active: true } }),
    );
  });
  it.each([
    'includeInactive=1',
    'includeInactive=qualquer',
    'categoryId=abc',
    'outro=1',
  ])('rejeita query inválida %s', async (query) => {
    await request(app.getHttpServer())
      .get('/products?' + query)
      .expect(400);
    expect(products.find).not.toHaveBeenCalled();
  });
  it('cria inativo com indicadores, nome normalizado e categoria ativa', async () => {
    const response = await request(app.getHttpServer())
      .post('/products')
      .send({
        name: '  Novo  ',
        price: 12.5,
        active: false,
        vegetarian: true,
        isNew: true,
        categoryId,
      })
      .expect(201);
    expect(response.body).toMatchObject({
      name: 'Novo',
      active: false,
      vegetarian: true,
      isNew: true,
      category,
      picture: null,
      description: null,
    });
    expect(categories.findOneBy).toHaveBeenCalledWith({
      id: categoryId,
      active: true,
    });
  });
  it('aplica padrões e permite produto sem categoria', async () => {
    const response = await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Novo', price: 0.01 })
      .expect(201);
    expect(response.body).toMatchObject({
      active: true,
      vegetarian: false,
      isNew: false,
      category: null,
    });
  });
  const invalid = [
    { name: '' },
    { name: '   ' },
    { name: 'x'.repeat(61) },
    { name: null },
    { price: 0 },
    { price: -1 },
    { price: 1.001 },
    { price: 100000000 },
    { price: null },
    { price: '12.50' },
    { active: null },
    { active: 'false' },
    { vegetarian: null },
    { vegetarian: 1 },
    { isNew: null },
    { isNew: 'true' },
    { picture: 'ftp://example.com/a.png' },
    { picture: 'invalida' },
    { categoryId: 'abc' },
    { description: 1 },
    { extra: true },
  ];
  it.each(invalid)('rejeita cadastro inválido %j', async (data) => {
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Produto', price: 10, ...data })
      .expect(400);
    expect(products.save).not.toHaveBeenCalled();
  });
  it.each(invalid)('rejeita atualização inválida %j', async (data) => {
    await request(app.getHttpServer())
      .patch('/products/' + id)
      .send(data)
      .expect(400);
    expect(products.save).not.toHaveBeenCalled();
  });
  it('preserva omitidos e atualiza situação e indicadores falsos', async () => {
    const response = await request(app.getHttpServer())
      .patch('/products/' + id)
      .send({ active: true, vegetarian: false, isNew: false })
      .expect(200);
    expect(response.body).toMatchObject({
      ...original,
      active: true,
      vegetarian: false,
      isNew: false,
    });
  });
  it('atualiza nome, preço, descrição, imagem e categoria', async () => {
    categories.findOneBy.mockResolvedValue({ ...category, id: otherId });
    const response = await request(app.getHttpServer())
      .patch('/products/' + id)
      .send({
        name: ' Outro ',
        price: 99.99,
        description: 'Outra',
        picture: 'https://example.com/b.png',
        categoryId: otherId,
      })
      .expect(200);
    expect(response.body).toMatchObject({
      name: 'Outro',
      price: 99.99,
      description: 'Outra',
      picture: 'https://example.com/b.png',
      category: { id: otherId },
    });
  });
  it('null remove imagem, descrição e categoria', async () => {
    const response = await request(app.getHttpServer())
      .patch('/products/' + id)
      .send({ picture: null, description: null, categoryId: null })
      .expect(200);
    expect(response.body).toMatchObject({
      picture: null,
      description: null,
      category: null,
    });
  });
  it('permite preservar categoria atual inativa', async () => {
    products.findOne.mockResolvedValue({
      ...original,
      category: { ...category, active: false },
    });
    await request(app.getHttpServer())
      .patch('/products/' + id)
      .send({ name: 'Alterado', categoryId })
      .expect(200);
    expect(categories.findOneBy).not.toHaveBeenCalled();
  });
  it('rejeita vínculo novo com categoria inexistente/inativa', async () => {
    categories.findOneBy.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Novo', price: 10, categoryId })
      .expect(404);
    await request(app.getHttpServer())
      .patch('/products/' + id)
      .send({ categoryId: otherId })
      .expect(404);
    expect(products.save).not.toHaveBeenCalled();
  });
  it('retorna 404 para produto ausente', async () => {
    products.findOne.mockResolvedValue(null);
    await request(app.getHttpServer())
      .get('/products/' + id)
      .expect(404);
    await request(app.getHttpServer())
      .patch('/products/' + id)
      .send({ name: 'Outro' })
      .expect(404);
    await request(app.getHttpServer())
      .delete('/products/' + id)
      .expect(404);
  });
  it('rejeita UUID inválido', async () => {
    await request(app.getHttpServer()).delete('/products/invalido').expect(400);
  });
  it('exclui por UUID com 204', async () => {
    await request(app.getHttpServer())
      .delete('/products/' + id)
      .expect(204);
    expect(products.remove).toHaveBeenCalled();
  });
  it('traduz vínculo com pedido para 409', async () => {
    products.remove.mockRejectedValue(
      new QueryFailedError(
        'DELETE',
        [],
        Object.assign(new Error(), { code: '23503' }),
      ),
    );
    await request(app.getHttpServer())
      .delete('/products/' + id)
      .expect(409);
  });
  it('traduz conflito de categoria durante gravação para 409', async () => {
    products.save.mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error(), { code: '23503' }),
      ),
    );
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Novo', price: 10 })
      .expect(409);
  });
  it('não converte falha inesperada em conflito', async () => {
    products.remove.mockRejectedValue(new Error('falha inesperada'));
    await request(app.getHttpServer())
      .delete('/products/' + id)
      .expect(500);
  });
});
