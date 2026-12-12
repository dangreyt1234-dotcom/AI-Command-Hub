import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { DEFAULT_AGENTS } from '../lib/default-agents';

const prisma = new PrismaClient();

async function main() {
  // Hidden test account
  // Password comes from the environment; a random one is generated if unset (never hardcode credentials).
  const testPw = await bcrypt.hash(process.env.SEED_TEST_PASSWORD || randomBytes(18).toString('base64url'), 12);
  const testUser = await prisma.user.upsert({
    where: { email: 'abacus-d3800f16@example.com' },
    update: {},
    create: { email: 'abacus-d3800f16@example.com', password: testPw, name: 'Test Admin', role: 'OWNER', plan: 'TEAM' },
  });

  // Create agents for test user
  for (const agent of DEFAULT_AGENTS) {
    await prisma.agent.upsert({
      where: { userId_slug: { userId: testUser.id, slug: agent.slug } },
      update: {},
      create: { ...agent, userId: testUser.id },
    });
  }

  // Global settings
  await prisma.globalSettings.upsert({ where: { id: 'global' }, update: {}, create: { id: 'global' } });

  // Sample business
  await prisma.business.upsert({
    where: { id: 'sample-biz' },
    update: {},
    create: { id: 'sample-biz', userId: testUser.id, name: 'AI Consulting Service', description: 'An AI-powered consulting business offering strategy and automation services to SMEs.', stage: 'VALIDATE', goal: 'Validate demand with 10 paid clients in 3 months', isActive: true },
  });

  // Sample memories
  await prisma.memory.upsert({
    where: { id: 'mem-1' },
    update: {},
    create: { id: 'mem-1', userId: testUser.id, content: 'Target market: UK-based SMEs with 10-50 employees looking for AI automation.', tags: ['market', 'target'], isPinned: true, source: 'manual' },
  });

  // Sample instruction
  await prisma.instruction.upsert({
    where: { id: 'inst-1' },
    update: {},
    create: { id: 'inst-1', userId: testUser.id, title: 'Set up business bank account', agentName: 'Financial Modeller', steps: JSON.parse('["Go to your bank\'s website or app", "Open a business current account", "Upload your ID and proof of address", "Note down the account details", "Come back and mark this as done"]') },
  });

  console.log('Seed completed successfully');
}

main().catch(console.error).finally(() => prisma.$disconnect());
