import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { OrderController } from './order.controller';
import { OrderService } from './order.service';
import { Order, OrderStatus } from './entities/order-entity';
import { OrderItem } from './entities/order-item.entity';
import { GuestCheckService } from '../guest-checks/guest-check.service';
import { ProductService } from '../products/product.service';

describe('Pedidos HTTP (isolado)', () => {
  let app: INestApplication<App>;
  const id = 'a21c81e0-f467-4ad5-a70a-13794558a670';
  const checkId = 'f90cfa24-1b97-4d05-8f3e-83f7c2c1bf94';
  const productId = 'dd439a7c-8ecc-443b-990c-f736545c1557';
  const orders = {
    find: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };
  const items = { create: jest.fn(), save: jest.fn() };
  const checks = { findOrCreateOpened: jest.fn() };
  const products = { findOne: jest.fn() };
  const original = {
    id,
    status: OrderStatus.NEW,
    total: '12.50',
    guestCheck: { id: checkId },
    items: [
      {
        id: productId,
        quantity: 1,
        price: '12.50',
        subtotal: '12.50',
        product: { id: productId, name: 'Produto', price: '99.00' },
      },
    ],
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [OrderController],
      providers: [
        OrderService,
        { provide: getRepositoryToken(Order), useValue: orders },
        { provide: getRepositoryToken(OrderItem), useValue: items },
        { provide: GuestCheckService, useValue: checks },
        { provide: ProductService, useValue: products },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    await app.init();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    orders.find.mockResolvedValue([original]);
    orders.findOne.mockResolvedValue(original);
    orders.update.mockResolvedValue({ affected: 1 });
    orders.create.mockImplementation((data: Partial<Order>) => data);
    orders.save.mockImplementation((data: Order) => Promise.resolve(data));
    items.create.mockImplementation((data: Partial<OrderItem>) => data);
    checks.findOrCreateOpened.mockResolvedValue({ id: checkId });
    products.findOne.mockResolvedValue({ id: productId, price: '12.50' });
  });
  afterAll(async () => {
    await app.close();
  });
  it('filtra comanda e carrega relações preservando preços históricos', async () => {
    await request(app.getHttpServer())
      .get('/orders')
      .query({ guestCheckId: checkId })
      .expect(200)
      .expect([original]);
    expect(orders.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { guestCheck: { id: checkId } },
        relations: { guestCheck: { spot: true }, items: { product: true } },
      }),
    );
  });
  it('mantém consulta sem filtro', async () => {
    await request(app.getHttpServer()).get('/orders').expect(200);
    expect(orders.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: {} }),
    );
  });
  it.each(['guestCheckId=invalido', 'extra=1'])(
    'rejeita query %s',
    async (query) => {
      await request(app.getHttpServer())
        .get('/orders?' + query)
        .expect(400);
      expect(orders.find).not.toHaveBeenCalled();
    },
  );
  const transitions = Object.values(OrderStatus).flatMap((from) =>
    Object.values(OrderStatus).map((to) => [from, to]),
  );
  it.each(transitions)(
    'permite %s -> %s alterando somente status',
    async (from, to) => {
      orders.findOne.mockResolvedValue({ ...original, status: from });
      orders.update.mockImplementation(
        (receivedId: string, data: { status: OrderStatus }) => {
          orders.findOne.mockResolvedValue({
            ...original,
            status: data.status,
          });
          return Promise.resolve({ affected: receivedId === id ? 1 : 0 });
        },
      );
      const response = await request(app.getHttpServer())
        .patch('/orders/' + id + '/status')
        .send({ status: to })
        .expect(200);
      expect(response.body).toEqual({ ...original, status: to });
      expect(orders.update).toHaveBeenCalledWith(id, { status: to });
      expect(items.save).not.toHaveBeenCalled();
      expect(orders.save).not.toHaveBeenCalled();
    },
  );
  it.each([
    {},
    { status: null },
    { status: '' },
    { status: 'DELIVERY' },
    { status: 'OUTRO' },
    { status: 1 },
    { status: 'READY', total: 0 },
  ])('rejeita corpo %j', async (data) => {
    await request(app.getHttpServer())
      .patch('/orders/' + id + '/status')
      .send(data)
      .expect(400);
    expect(orders.update).not.toHaveBeenCalled();
  });
  it('rejeita UUID inválido antes de gravar', async () => {
    await request(app.getHttpServer())
      .patch('/orders/abc/status')
      .send({ status: 'NEW' })
      .expect(400);
    expect(orders.update).not.toHaveBeenCalled();
  });
  it('retorna 404 para atualização de pedido ausente', async () => {
    orders.update.mockResolvedValue({ affected: 0 });
    await request(app.getHttpServer())
      .patch('/orders/' + id + '/status')
      .send({ status: 'READY' })
      .expect(404);
  });
  it('retorna 404 em leitura ausente', async () => {
    orders.findOne.mockResolvedValue(null);
    await request(app.getHttpServer())
      .get('/orders/' + id)
      .expect(404);
  });
  it('propaga falha de gravação sem salvar itens', async () => {
    orders.update.mockRejectedValue(new Error());
    await request(app.getHttpServer())
      .patch('/orders/' + id + '/status')
      .send({ status: 'READY' })
      .expect(500);
    expect(items.save).not.toHaveBeenCalled();
  });
  it('preserva contrato de criação do fluxo existente', async () => {
    const response = await request(app.getHttpServer())
      .post('/orders')
      .send({ spotID: id, items: [{ productId, quantity: 2 }] })
      .expect(201);
    expect(response.body).toMatchObject({
      status: 'NEW',
      total: 25,
      guestCheck: { id: checkId },
    });
  });
});
