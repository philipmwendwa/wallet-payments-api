import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Customer } from 'src/customers/entitities/customer.entity';

@Entity()
export class Wallet {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  customerId!: string;

  @OneToOne(() => Customer, (customer) => customer.wallet)
  @JoinColumn({ name: 'customerId' })
  customer!: Customer;

  @Column({ type: 'int', default: 0 })
  balance!: number; // stored in minor units (cents)

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
