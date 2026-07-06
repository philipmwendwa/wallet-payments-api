import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getDataSourceToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TransactionsService } from './transactions.service';
import { Transaction } from './entitities/transaction.entity';
import { Wallet } from '../wallets/entities/wallet.entity';
import { Customer } from '../customers/entitities/customer.entity';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('TransactionsService', () => {
  let service: TransactionsService;
  let dataSource: DataSource;
  let walletA: Wallet;
  let walletB: Wallet;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [Customer, Wallet, Transaction],
          synchronize: true,
        }),
        TypeOrmModule.forFeature([Transaction, Wallet]),
      ],
      providers: [TransactionsService],
    }).compile();

    service = module.get<TransactionsService>(TransactionsService);
    dataSource = module.get<DataSource>(getDataSourceToken());
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  beforeEach(async () => {
    await dataSource.getRepository(Transaction).clear();
    await dataSource.getRepository(Wallet).clear();
    await dataSource.getRepository(Customer).clear();

    const customerRepo = dataSource.getRepository(Customer);
    const walletRepo = dataSource.getRepository(Wallet);

    const customerA = await customerRepo.save(
      customerRepo.create({ name: 'Alice', email: 'alice@test.com' }),
    );
    const customerB = await customerRepo.save(
      customerRepo.create({ name: 'Bob', email: 'bob@test.com' }),
    );

    walletA = await walletRepo.save(
      walletRepo.create({ customerId: customerA.id, balance: 1000 }),
    );
    walletB = await walletRepo.save(
      walletRepo.create({ customerId: customerB.id, balance: 0 }),
    );
  });

  it('transfers funds successfully between two wallets', async () => {
    const result = await service.transfer({
      fromWalletId: walletA.id,
      toWalletId: walletB.id,
      amount: 300,
    });

    expect(result.amount).toBe(300);
    expect(result.fromWalletId).toBe(walletA.id);
    expect(result.toWalletId).toBe(walletB.id);

    const walletRepo = dataSource.getRepository(Wallet);
    const updatedA = await walletRepo.findOne({ where: { id: walletA.id } });
    const updatedB = await walletRepo.findOne({ where: { id: walletB.id } });

    expect(updatedA?.balance).toBe(700);
    expect(updatedB?.balance).toBe(300);
  });

  it('rejects a transfer when the source wallet has insufficient funds', async () => {
    await expect(
      service.transfer({
        fromWalletId: walletA.id,
        toWalletId: walletB.id,
        amount: 999999,
      }),
    ).rejects.toThrow(BadRequestException);

    const walletRepo = dataSource.getRepository(Wallet);
    const updatedA = await walletRepo.findOne({ where: { id: walletA.id } });
    const updatedB = await walletRepo.findOne({ where: { id: walletB.id } });

    expect(updatedA?.balance).toBe(1000);
    expect(updatedB?.balance).toBe(0);

    const transactionRepo = dataSource.getRepository(Transaction);
    const count = await transactionRepo.count();
    expect(count).toBe(0);
  });

  it('throws NotFoundException when either wallet does not exist', async () => {
    await expect(
      service.transfer({
        fromWalletId: walletA.id,
        toWalletId: 'non-existent-id',
        amount: 100,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('rolls back the entire transaction if an error is thrown mid-transaction', async () => {
    const originalCreateQueryRunner =
      dataSource.createQueryRunner.bind(dataSource);

    let saveCallCount = 0;
    jest.spyOn(dataSource, 'createQueryRunner').mockImplementationOnce(() => {
      const qr = originalCreateQueryRunner();
      const originalSave = qr.manager.save.bind(qr.manager);

      qr.manager.save = jest.fn((...args: any[]) => {
        saveCallCount++;
        if (saveCallCount === 3) {
          throw new Error(
            'Simulated failure before transaction record is saved',
          );
        }
        return originalSave(...args);
      }) as any;

      return qr;
    });

    await expect(
      service.transfer({
        fromWalletId: walletA.id,
        toWalletId: walletB.id,
        amount: 200,
      }),
    ).rejects.toThrow('Simulated failure before transaction record is saved');

    // Confirm NOTHING changed — balances untouched, no transaction row
    const walletRepo = dataSource.getRepository(Wallet);
    const updatedA = await walletRepo.findOne({ where: { id: walletA.id } });
    const updatedB = await walletRepo.findOne({ where: { id: walletB.id } });

    expect(updatedA?.balance).toBe(1000); // unchanged
    expect(updatedB?.balance).toBe(0); // unchanged

    const transactionRepo = dataSource.getRepository(Transaction);
    const count = await transactionRepo.count();
    expect(count).toBe(0); // no transaction row inserted

    jest.restoreAllMocks();
  });
});
