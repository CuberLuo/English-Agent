/**
 * ECDICT 词典导入脚本
 * 数据来源：server/prisma/ecdict.csv（GBK 编码，约 57MB）
 * 运行：cd server && npx tsx prisma/import-words.ts
 */
import fs from 'node:fs';
import { PrismaClient } from '../libs/shared/src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL, // 从 server/.env 读取，不再硬编码
});
const prisma = new PrismaClient({ adapter });

// CSV行解析函数（处理引号内的逗号）
function parseCSVLine(line: string) {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);

  return result;
}

// 解析tag字段，返回布尔字段对象
function parseTagToBoolean(tagValue: string) {
  const tags = tagValue ? tagValue.split(' ').filter((t) => t.trim() !== '') : [];

  return {
    zk: tags.includes('zk'),
    gk: tags.includes('gk'),
    cet4: tags.includes('cet4'),
    cet6: tags.includes('cet6'),
    ky: tags.includes('ky'),
    toefl: tags.includes('toefl'),
    ielts: tags.includes('ielts'),
    gre: tags.includes('gre'),
  };
}

async function readLargeCSV(filePath: string) {
  let lineCount = 0;
  let headers: string[] = [];
  let batch: Record<string, unknown>[] = [];
  const BATCH_SIZE = 5000; // 每5000条数据批量插入一次
  let totalInserted = 0;

  console.log('开始读取CSV文件并插入数据库...\n');

  try {
    // GBK -> UTF-8：Node 22 自带 full-ICU，直接用 TextDecoder 解码，无需 iconv-lite
    const raw = fs.readFileSync(filePath);
    const csv = new TextDecoder('gbk').decode(raw);

    const lines = csv.split(/\r?\n/);
    for (const line of lines) {
      lineCount++;

      if (lineCount === 1) {
        headers = line.split(',');
        console.log('表头字段:', headers);
        console.log('='.repeat(60));
        continue;
      }
      if (!line) continue; // 跳过空行

      const values = parseCSVLine(line);
      const rowData: Record<string, string> = {};
      headers.forEach((header, index) => {
        rowData[header] = values[index] || '';
      });

      const booleanFields = parseTagToBoolean(rowData.tag ?? '');

      const wordData = {
        word: rowData.word || '',
        phonetic: rowData.phonetic || null,
        definition: rowData.definition || null,
        translation: rowData.translation || null,
        pos: rowData.pos || null,
        collins: rowData.collins || null,
        oxford: rowData.oxford || null,
        tag: rowData.tag || null,
        bnc: rowData.bnc || null,
        frq: rowData.frq || null,
        exchange: rowData.exchange || null,
        ...booleanFields,
      };

      batch.push(wordData);

      if (batch.length >= BATCH_SIZE) {
        await prisma.wordBook.createMany({
          data: batch as never,
          skipDuplicates: true, // 跳过重复数据
        });
        totalInserted += batch.length;
        console.log(`已插入 ${totalInserted.toLocaleString()} 条数据...`);
        batch = [];
      }
    }

    if (batch.length > 0) {
      await prisma.wordBook.createMany({
        data: batch as never,
        skipDuplicates: true,
      });
      totalInserted += batch.length;
    }

    console.log('\n' + '='.repeat(60));
    console.log(`插入完成！总共处理 ${(lineCount - 1).toLocaleString()} 行数据`);
    console.log(`成功插入 ${totalInserted.toLocaleString()} 条数据`);
    console.log('='.repeat(60));
  } catch (error) {
    console.error('错误:', error instanceof Error ? error.message : error);
    throw new Error(`读取CSV文件失败`);
  } finally {
    await prisma.$disconnect();
  }
}

readLargeCSV('./prisma/ecdict.csv');
