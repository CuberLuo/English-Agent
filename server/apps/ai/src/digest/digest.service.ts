import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { PrismaService } from '@libs/shared';
import type { Queue } from 'bullmq';
import dayjs from 'dayjs';
import { marked } from 'marked';
import { createDeepSeek } from '../llm/llm.config';
import { digestQueueName } from './digest.queue';

@Injectable()
export class DigestService implements OnModuleInit {
  constructor(
    private readonly prismaService: PrismaService,
    @InjectQueue(digestQueueName.name) private readonly digestQueue: Queue,
  ) {}

  async onModuleInit() {
    await this.digestQueue.add(
      digestQueueName.task.everyDayDigest,
      {},
      { repeat: { pattern: '0 0 * * *' } },
    );
  }

  async handleEmailDigest(scheduledAt: number) {
    const sendDay = dayjs(scheduledAt).startOf('day');
    const reportDay = sendDay.subtract(1, 'day');
    const reportWindow = { gte: reportDay.toDate(), lt: sendDay.toDate() };
    const reportDate = reportDay.format('YYYY-MM-DD');
    const users = await this.prismaService.user.findMany({
      where: {
        isTimingTask: true,
        timingTaskTime: { not: '' },
        email: { not: null },
        wordBookRecords: { some: { createdAt: reportWindow } },
      },
      select: {
        id: true,
        email: true,
        name: true,
        wordNumber: true,
        timingTaskTime: true,
        wordBookRecords: {
          where: { createdAt: reportWindow },
          select: { word: { select: { word: true } } },
        },
      },
    });

    const failures: Error[] = [];
    for (const user of users) {
      const email = user.email?.trim();
      if (!email || !/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(user.timingTaskTime)) {
        continue;
      }

      const jobId = `digest-${reportDate}-${user.id}`;
      try {
        if (await this.digestQueue.getJob(jobId)) {
          continue;
        }

        const result = await createDeepSeek().invoke([
          {
            role: 'system',
            content: '你是一个单词记忆助手，根据指定日期的学习记录生成单词记忆报告。',
          },
          {
            role: 'user',
            content: JSON.stringify({
              date: reportDate,
              name: user.name,
              totalWordsLearned: user.wordNumber,
              words: user.wordBookRecords.map(record => record.word.word),
            }),
          },
        ]);
        const content = result.text.trim();
        if (!content) {
          throw new Error('模型返回了空报告');
        }

        const text = await marked.parse(content);
        const [hour, minute, second] = user.timingTaskTime.split(':').map(Number);
        const sendAt = sendDay.hour(hour).minute(minute).second(second);
        await this.digestQueue.add(
          digestQueueName.task.emailDigest,
          { userId: user.id, text, email },
          { jobId, delay: Math.max(0, sendAt.diff(dayjs())) },
        );
      } catch (error) {
        failures.push(new Error(`用户 ${user.id} 的单词报告任务创建失败`, { cause: error }));
      }
    }

    if (failures.length) {
      throw new AggregateError(failures, `${failures.length} 个单词报告任务创建失败`);
    }
  }
}
