import { Controller, Post, Get, Body, Param, Query } from '@nestjs/common';
import { TransactionsService } from './transactions.service';
import { CreateTransferDto } from './dto/create-transfer.dto';

@Controller()
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post('transfers')
  transfer(@Body() dto: CreateTransferDto) {
    return this.transactionsService.transfer(dto);
  }

  @Get('transfers/:id')
  findOne(@Param('id') id: string) {
    return this.transactionsService.findOne(id);
  }

  @Get('wallets/:id/transactions')
  findByWallet(
    @Param('id') id: string,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
  ) {
    return this.transactionsService.findByWallet(
      id,
      Number(page),
      Number(limit),
    );
  }
}
