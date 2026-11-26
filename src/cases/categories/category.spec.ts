import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { Category } from './category.entity';
import { CategoryController } from './category.controller';
import { CategoryService } from './category.service';

// Não importa AppModule: estes testes não leem .env nem conectam ao banco.
describe('API de categorias (repositório isolado)', () => {
  let app: INestApplication<App>;
  const id = 'a21c81e0-f467-4ad5-a70a-13794558a670';
  const original: Category = {
    id,
    name: 'Bebidas',
    icon: 'https://example.com/bebidas.png',
    active: false,
    displayOrder: 3,
  };
  const repository = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CategoryController],
      providers: [
        CategoryService,
        { provide: getRepositoryToken(Category), useValue: repository },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    await app.init();
  });

  beforeEach(() => {
    jest.resetAllMocks();
    repository.find.mockResolvedValue([{ ...original }]);
    repository.findOneBy.mockResolvedValue({ ...original });
    repository.create.mockImplementation((data: Partial<Category>) => ({
      id,
      ...data,
    }));
    repository.save.mockImplementation((data: Category) =>
      Promise.resolve(data),
    );
    repository.remove.mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('lista todas as situações e solicita ordem, nome e ID como desempates', async () => {
    await request(app.getHttpServer())
      .get('/categories')
      .expect(200)
      .expect([original]);
    expect(repository.find).toHaveBeenCalledWith({
      order: { displayOrder: 'ASC', name: 'ASC', id: 'ASC' },
    });
  });

  it('consulta a categoria por UUID', async () => {
    await request(app.getHttpServer())
      .get(`/categories/${id}`)
      .expect(200)
      .expect(original);
  });

  it('aceita cadastro antigo sem novos campos e apara o nome', async () => {
    await request(app.getHttpServer())
      .post('/categories')
      .send({ name: '  Sobremesas  ' })
      .expect(201)
      .expect({
        id,
        name: 'Sobremesas',
        icon: null,
        active: true,
        displayOrder: 0,
      });
  });

  it('persiste cadastro inativo com ícone e ordem', async () => {
    const data = { ...original };
    const { id: generatedId, ...body } = data;
    await request(app.getHttpServer())
      .post('/categories')
      .send(body)
      .expect(201)
      .expect({ id: generatedId, ...body });
  });

  it('edita todos os campos', async () => {
    const body = {
      name: '  Sucos  ',
      icon: 'https://example.com/sucos.png',
      active: true,
      displayOrder: 0,
    };
    await request(app.getHttpServer())
      .patch(`/categories/${id}`)
      .send(body)
      .expect(200)
      .expect({ id, ...body, name: 'Sucos' });
  });

  it('preserva campos omitidos em edição parcial', async () => {
    await request(app.getHttpServer())
      .patch(`/categories/${id}`)
      .send({ name: '  Sucos  ' })
      .expect(200)
      .expect({ ...original, name: 'Sucos' });
  });

  it('remove somente o ícone quando recebe null', async () => {
    await request(app.getHttpServer())
      .patch(`/categories/${id}`)
      .send({ icon: null })
      .expect(200)
      .expect({ ...original, icon: null });
  });

  const invalidFields = [
    { name: '' },
    { name: '   ' },
    { name: 'a'.repeat(61) },
    { name: null },
    { name: 123 },
    { icon: '' },
    { icon: 'example.com/icon.png' },
    { icon: 'ftp://example.com/icon.png' },
    { icon: 'javascript:alert(1)' },
    { active: null },
    { active: 'false' },
    { active: 0 },
    { displayOrder: null },
    { displayOrder: -1 },
    { displayOrder: 1.5 },
    { displayOrder: 2147483648 },
    { displayOrder: '2' },
    { extra: true },
    { id },
  ];

  it.each(invalidFields)('rejeita cadastro inválido: %j', async (fields) => {
    await request(app.getHttpServer())
      .post('/categories')
      .send({ name: 'Bebidas', ...fields })
      .expect(400);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it.each(invalidFields)('rejeita edição inválida: %j', async (fields) => {
    await request(app.getHttpServer())
      .patch(`/categories/${id}`)
      .send(fields)
      .expect(400);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('rejeita cadastro sem nome', async () => {
    await request(app.getHttpServer()).post('/categories').send({}).expect(400);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('aceita nome no limite e maior ordem suportada', async () => {
    await request(app.getHttpServer())
      .post('/categories')
      .send({ name: 'a'.repeat(60), displayOrder: 2147483647 })
      .expect(201);
  });

  it.each(['get', 'patch', 'delete'] as const)(
    'retorna 400 para UUID inválido em %s',
    async (method) => {
      await request(app.getHttpServer())
        [method]('/categories/invalido')
        .send(method === 'patch' ? { name: 'Bebidas' } : undefined)
        .expect(400);
      expect(repository.save).not.toHaveBeenCalled();
      expect(repository.remove).not.toHaveBeenCalled();
    },
  );

  it.each(['get', 'patch', 'delete'] as const)(
    'retorna 404 para categoria inexistente em %s',
    async (method) => {
      repository.findOneBy.mockResolvedValue(null);
      await request(app.getHttpServer())
        [method](`/categories/${id}`)
        .send(method === 'patch' ? { name: 'Bebidas' } : undefined)
        .expect(404);
      expect(repository.save).not.toHaveBeenCalled();
      expect(repository.remove).not.toHaveBeenCalled();
    },
  );

  it('exclui por UUID e retorna 204 sem corpo', async () => {
    await request(app.getHttpServer())
      .delete(`/categories/${id}`)
      .expect(204)
      .expect('');
    expect(repository.remove).toHaveBeenCalledWith(original);
  });

  it('traduz violação de vínculo em 409 sem salvar ou desvincular registros', async () => {
    const driverError = Object.assign(new Error('foreign key violation'), {
      code: '23503',
    });
    repository.remove.mockRejectedValue(
      new QueryFailedError('DELETE FROM category', [id], driverError),
    );
    const response = await request(app.getHttpServer())
      .delete(`/categories/${id}`)
      .expect(409);
    expect(response.text).toContain('produtos vinculados');
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('não confunde outro erro de banco com vínculo de produto', async () => {
    const driverError = Object.assign(new Error('connection failure'), {
      code: '08006',
    });
    repository.remove.mockRejectedValue(
      new QueryFailedError('DELETE FROM category', [id], driverError),
    );
    await request(app.getHttpServer()).delete(`/categories/${id}`).expect(500);
  });
});
