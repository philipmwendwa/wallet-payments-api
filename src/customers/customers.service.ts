import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Customer } from './entitities/customer.entity';
import { Wallet } from '../wallets/entities/wallet.entity';
import { CreateCustomerDto } from './dto/create-customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private customerRepository: Repository<Customer>,
    @InjectDataSource()
    private dataSource: DataSource,
  ) {}

  async create(dto: CreateCustomerDto): Promise<Customer> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const customer = queryRunner.manager.create(Customer, {
        name: dto.name,
        email: dto.email,
      });
      const savedCustomer = await queryRunner.manager.save(customer);

      const wallet = queryRunner.manager.create(Wallet, {
        customerId: savedCustomer.id,
        balance: 0,
      });
      await queryRunner.manager.save(wallet);

      await queryRunner.commitTransaction();

      return this.findOne(savedCustomer.id);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async findOne(id: string): Promise<Customer> {
    const customer = await this.customerRepository.findOne({
      where: { id },
      relations: { wallet: true },
    });

    if (!customer) {
      throw new NotFoundException({
        message: `Customer with id ${id} not found`,
        errorCode: 'CUSTOMER_NOT_FOUND',
      });
    }

    return customer;
  }
}