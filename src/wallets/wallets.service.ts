import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Wallet } from './entities/wallet.entity';
import {
  Transaction,
  TransactionType,
} from '../transactions/entitities/transaction.entity';
import { DepositDto } from './dto/deposit.dto';

@Injectable()
export class WalletsService {
  constructor(
    @InjectRepository(Wallet)
    private walletRepository: Repository<Wallet>,
    @InjectDataSource()
    private dataSource: DataSource,
  ) {}

  async deposit(walletId: string, dto: DepositDto): Promise<Wallet> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const wallet = await queryRunner.manager.findOne(Wallet, {
        where: { id: walletId },
      });

      if (!wallet) {
        throw new NotFoundException({
          message: `Wallet with id ${walletId} not found`,
          errorCode: 'WALLET_NOT_FOUND',
        });
      }

      wallet.balance += dto.amount;
      await queryRunner.manager.save(wallet);

      const transaction = queryRunner.manager.create(Transaction, {
        type: TransactionType.DEPOSIT,
        fromWalletId: null,
        toWalletId: walletId,
        amount: dto.amount,
      });
      await queryRunner.manager.save(transaction);

      await queryRunner.commitTransaction();
      return wallet;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
