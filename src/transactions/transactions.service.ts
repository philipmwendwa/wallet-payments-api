import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Transaction, TransactionType } from './entitities/transaction.entity';
import { Wallet } from '../wallets/entities/wallet.entity';
import { CreateTransferDto } from './dto/create-transfer.dto';

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectDataSource()
    private dataSource: DataSource,
  ) {}

  async transfer(dto: CreateTransferDto): Promise<Transaction> {
    if (dto.fromWalletId === dto.toWalletId) {
      throw new BadRequestException({
        message: 'Cannot transfer to the same wallet',
        errorCode: 'INVALID_TRANSFER',
      });
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const fromWallet = await queryRunner.manager.findOne(Wallet, {
        where: { id: dto.fromWalletId },
      });
      if (!fromWallet) {
        throw new NotFoundException({
          message: `Wallet with id ${dto.fromWalletId} not found`,
          errorCode: 'WALLET_NOT_FOUND',
        });
      }

      const toWallet = await queryRunner.manager.findOne(Wallet, {
        where: { id: dto.toWalletId },
      });
      if (!toWallet) {
        throw new NotFoundException({
          message: `Wallet with id ${dto.toWalletId} not found`,
          errorCode: 'WALLET_NOT_FOUND',
        });
      }

      if (fromWallet.balance < dto.amount) {
        throw new BadRequestException({
          message: 'Insufficient funds',
          errorCode: 'INSUFFICIENT_FUNDS',
        });
      }

      fromWallet.balance -= dto.amount;
      toWallet.balance += dto.amount;

      await queryRunner.manager.save(fromWallet);
      await queryRunner.manager.save(toWallet);

      const transaction = queryRunner.manager.create(Transaction, {
        type: TransactionType.TRANSFER,
        fromWalletId: dto.fromWalletId,
        toWalletId: dto.toWalletId,
        amount: dto.amount,
      });
      const saved = await queryRunner.manager.save(transaction);

      await queryRunner.commitTransaction();
      return saved;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async findOne(id: string): Promise<Transaction> {
    const transaction = await this.transactionRepository.findOne({
      where: { id },
    });
    if (!transaction) {
      throw new NotFoundException({
        message: `Transaction with id ${id} not found`,
        errorCode: 'TRANSACTION_NOT_FOUND',
      });
    }
    return transaction;
  }

  async findByWallet(walletId: string, page: number, limit: number) {
    const [items, total] = await this.transactionRepository
      .createQueryBuilder('transaction')
      .where(
        'transaction.fromWalletId = :walletId OR transaction.toWalletId = :walletId',
        {
          walletId,
        },
      )
      .orderBy('transaction.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
