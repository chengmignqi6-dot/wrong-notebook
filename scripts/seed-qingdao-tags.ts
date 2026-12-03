/**
 * 增量写入青岛地区小学教材系统标签（tagSet = 'qingdao'），不删除已有标签。
 * 源码运行：npx ts-node --compiler-options '{"module":"CommonJS"}' scripts/seed-qingdao-tags.ts
 * Docker 和安装包运行：node dist-scripts/scripts/seed-qingdao-tags.js
 */
import { PrismaClient } from '@prisma/client';
import { getErrorMessage } from '../src/lib/error-message';
import { createLogger } from '../src/lib/logger';
import { seedQingdaoTags } from '../src/lib/tags/seed/qingdao-tags';

const logger = createLogger('seed-qingdao-tags');

async function main() {
    const prisma = new PrismaClient();
    try {
        const result = await seedQingdaoTags(prisma);
        logger.info({ ...result }, '青岛地区小学教材系统标签同步完成');
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((error: unknown) => {
    logger.error({ error: getErrorMessage(error) }, '青岛地区小学教材系统标签同步失败');
    process.exitCode = 1;
});
