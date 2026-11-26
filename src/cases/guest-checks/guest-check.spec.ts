import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { GuestCheck, GuestCheckStatus } from './guest-check.entity';
import { GuestCheckController } from './guest-check.controller';
import { GuestCheckService } from './guest-check.service';
import { Spot } from '../spots/spot.entity';
import { Order } from '../orders/entities/order-entity';

describe('Comandas HTTP (isolado)', () => {
  let app: INestApplication<App>;
  const id = 'a21c81e0-f467-4ad5-a70a-13794558a670';
  const otherId = 'f90cfa24-1b97-4d05-8f3e-83f7c2c1bf94';
  const original = {
    id,
    status: GuestCheckStatus.OPENED,
    createdAt: '2026-11-26T12:00:00Z',
    spot: { id: otherId, name: 'Mesa', active: true },
  };
  const checks = { find: jest.fn(), findOne: jest.fn() };
  const query = {
    select: jest.fn(),
    addSelect: jest.fn(),
    where: jest.fn(),
    groupBy: jest.fn(),
    getRawMany: jest.fn(),
  };
  const orders = { createQueryBuilder: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [GuestCheckController],
      providers: [
        GuestCheckService,
        { provide: getRepositoryToken(GuestCheck), useValue: checks },
        { provide: getRepositoryToken(Spot), useValue: {} },
        { provide: getRepositoryToken(Order), useValue: orders },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    await app.init();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    checks.find.mockResolvedValue([original, { ...original, id: otherId }]);
    checks.findOne.mockResolvedValue(original);
    orders.createQueryBuilder.mockReturnValue(query);
    for (const method of ['select', 'addSelect', 'where', 'groupBy'] as const)
      query[method].mockReturnValue(query);
    query.getRawMany.mockResolvedValue([{ guestCheckId: id, total: '30.30' }]);
  });
  afterAll(async () => {
    await app.close();
  });
  it('lista somente abertas, com mesa e totais, incluindo zero sem pedidos', async () => {
    await request(app.getHttpServer())
      .get('/guest-checks')
      .expect(200)
      .expect([
        { ...original, total: '30.30' },
        { ...original, id: otherId, total: '0.00' },
      ]);
    expect(checks.find).toHaveBeenCalledWith({
      where: { status: GuestCheckStatus.OPENED },
      relations: { spot: true },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    expect(query.addSelect).toHaveBeenCalledWith('SUM(orders.total)', 'total');
    expect(query.where).toHaveBeenCalledWith(
      'orders.guest_check_id IN (:...ids)',
      { ids: [id, otherId] },
    );
  });
  it('vazio não executa agregação', async () => {
    checks.find.mockResolvedValue([]);
    await request(app.getHttpServer())
      .get('/guest-checks')
      .expect(200)
      .expect([]);
    expect(orders.createQueryBuilder).not.toHaveBeenCalled();
  });
  it('consulta detalhe com mesa e total', async () => {
    await request(app.getHttpServer())
      .get('/guest-checks/' + id)
      .expect(200)
      .expect({ ...original, total: '30.30' });
    expect(checks.findOne).toHaveBeenCalledWith({
      where: { id },
      relations: { spot: true },
    });
  });
  it('identifica comanda encerrada no acesso direto', async () => {
    checks.findOne.mockResolvedValue({
      ...original,
      status: GuestCheckStatus.CLOSED,
    });
    await request(app.getHttpServer())
      .get('/guest-checks/' + id)
      .expect(200)
      .expect({ ...original, status: 'CLOSED', total: '30.30' });
  });
  it('UUID inválido retorna 400', async () => {
    await request(app.getHttpServer())
      .get('/guest-checks/invalido')
      .expect(400);
    expect(checks.findOne).not.toHaveBeenCalled();
  });
  it('ausente retorna 404', async () => {
    checks.findOne.mockResolvedValue(null);
    await request(app.getHttpServer())
      .get('/guest-checks/' + id)
      .expect(404);
  });
  it('falha de consulta retorna erro, não lista vazia', async () => {
    checks.find.mockRejectedValue(new Error());
    await request(app.getHttpServer()).get('/guest-checks').expect(500);
  });
});
