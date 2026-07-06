import { IsInt, IsPositive, IsUUID } from 'class-validator';

export class CreateTransferDto {
  @IsUUID()
  fromWalletId!: string;

  @IsUUID()
  toWalletId!: string;

  @IsInt()
  @IsPositive()
  amount!: number;
}
