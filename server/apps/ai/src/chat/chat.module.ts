import { Module } from '@nestjs/common';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { RagModule } from '../rag/rag.module';

@Module({
  controllers: [ChatController],
  providers: [ChatService],
  imports: [RagModule],
})
export class ChatModule {}
