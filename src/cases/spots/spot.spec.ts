import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { Spot } from './spot.entity';
import { SpotController } from './spot.controller';
import { SpotService } from './spot.service';

describe('API de mesas (repositório isolado)', () => {
  let app: INestApplication<App>;
  const id = 'a21c81e0-f467-4ad5-a70a-13794558a670';
  const original = { id, name: 'Mesa 1', active: false };
  const repository = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SpotController],
      providers: [
        SpotService,
        { provide: getRepositoryToken(Spot), useValue: repository },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    await app.init();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    repository.find.mockResolvedValue([original]);
    repository.findOneBy.mockResolvedValue({ ...original });
    repository.create.mockImplementation((data: Partial<Spot>) => ({
      id,
      ...data,
    }));
    repository.save.mockImplementation((data: Spot) => Promise.resolve(data));
    repository.remove.mockResolvedValue(undefined);
  });
  afterAll(async () => {
    await app.close();
  });
  it('lista ambas situações e ordena por nome/id', async () => {
    await request(app.getHttpServer())
      .get('/spots')
      .expect(200)
      .expect([original]);
    expect(repository.find).toHaveBeenCalledWith({
      order: { name: 'ASC', id: 'ASC' },
    });
  });
  it('cria inativa e remove espaços', async () => {
    const response = await request(app.getHttpServer())
      .post('/spots')
      .send({ name: ' Mesa 2 ', active: false })
      .expect(201);
    expect(response.body).toEqual({ id, name: 'Mesa 2', active: false });
  });
  it('padrão ativo e nome no limite', async () => {
    const response = await request(app.getHttpServer())
      .post('/spots')
      .send({ name: 'x'.repeat(60) })
      .expect(201);
    expect(response.body).toMatchObject({ active: true });
  });
  const invalid = [
    { name: '' },
    { name: '   ' },
    { name: 'x'.repeat(61) },
    { name: null },
    { name: 1 },
    { active: null },
    { active: 'false' },
    { active: 1 },
    { extra: true },
  ];
  it.each(invalid)('rejeita cadastro inválido %j', async (data) => {
    await request(app.getHttpServer())
      .post('/spots')
      .send({ name: 'Mesa', ...data })
      .expect(400);
    expect(repository.save).not.toHaveBeenCalled();
  });
  it.each(invalid)('rejeita edição inválida %j', async (data) => {
    await request(app.getHttpServer())
      .patch('/spots/' + id)
      .send(data)
      .expect(400);
    expect(repository.save).not.toHaveBeenCalled();
  });
  it('exige nome no cadastro', async () => {
    await request(app.getHttpServer())
      .post('/spots')
      .send({ active: false })
      .expect(400);
  });
  it('edita parcialmente e preserva omitidos', async () => {
    const response = await request(app.getHttpServer())
      .patch('/spots/' + id)
      .send({ name: ' Mesa nova ' })
      .expect(200);
    expect(response.body).toEqual({ id, name: 'Mesa nova', active: false });
  });
  it('reativa sem alterar nome', async () => {
    const response = await request(app.getHttpServer())
      .patch('/spots/' + id)
      .send({ active: true })
      .expect(200);
    expect(response.body).toEqual({ ...original, active: true });
  });
  it.each(['get', 'patch', 'delete'] as const)(
    'rejeita UUID inválido em %s',
    async (method) => {
      await request(app.getHttpServer())
        [method]('/spots/invalido')
        .send({})
        .expect(400);
    },
  );
  it.each(['get', 'patch', 'delete'] as const)(
    'retorna 404 em %s',
    async (method) => {
      repository.findOneBy.mockResolvedValue(null);
      await request(app.getHttpServer())
        [method]('/spots/' + id)
        .send({})
        .expect(404);
    },
  );
  it('exclui com 204', async () => {
    await request(app.getHttpServer())
      .delete('/spots/' + id)
      .expect(204);
  });
  it('traduz vínculo de comanda para 409', async () => {
    repository.remove.mockRejectedValue(
      new QueryFailedError(
        'DELETE',
        [],
        Object.assign(new Error(), { code: '23503' }),
      ),
    );
    await request(app.getHttpServer())
      .delete('/spots/' + id)
      .expect(409);
  });
  it('preserva falhas inesperadas como 500', async () => {
    repository.remove.mockRejectedValue(new Error());
    await request(app.getHttpServer())
      .delete('/spots/' + id)
      .expect(500);
  });
});
