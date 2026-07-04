import { Controller, Post, Body, UseGuards, Req, All, Get, Query } from '@nestjs/common';
import { PayService } from './pay.service';
import type { CreatePayDto } from '@en/common/pay';
import { AuthGuard } from '@libs/shared/auth/auth.guard';
import type { Request } from 'express';
@Controller('pay')
export class PayController {
  constructor(private readonly payService: PayService) {}

  @UseGuards(AuthGuard)
  @Post('create')
  create(@Body() createPayDto: CreatePayDto, @Req() req: Request) {
    const user = req.user;
    return this.payService.create(createPayDto, user);
  }

  @All('notify')
  notify(@Req() req: Request) {
    // console.log(req.body);// 支付宝回调参数
    return this.payService.notify(req);
  }

  @Get('pay_success')
  paySuccess(@Query() query: Record<string, string>) {
    return `
      <html>
        <body style="text-align:center;margin-top:100px;font-size:20px;">
          <h2>支付成功</h2>
          <p>订单号：${query.out_trade_no}</p>
          <p>支付金额：${query.total_amount}</p>
        </body>
      </html>
    `;
  }
}
