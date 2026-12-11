import { Module } from '@nestjs/common';
import { RustfsService } from './rustfs.service';

@Module({
  providers: [RustfsService],
  exports: [RustfsService], //导出RustfsService给其他地方用
})
export class RustfsModule {}
