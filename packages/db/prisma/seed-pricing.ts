import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding subscription models...");

  const SUB_BASIC_ID      = "p1000000-0000-4000-8000-000000000001";
  const SUB_PRO_ID        = "p2000000-0000-4000-8000-000000000002";
  const SUB_ENTERPRISE_ID = "p3000000-0000-4000-8000-000000000003";

  await prisma.subscriptionModel.upsert({
    where: { id: SUB_BASIC_ID },
    update: {},
    create: {
      id: SUB_BASIC_ID,
      name: "Basic",
      monthlyPrice: 1490,
      discount: 0,
      trialDays: 14,
      features: [
        "1 вработен",
        "Онлајн резервации",
        "SMS потсетници",
        "Основна статистика",
      ],
      isActive: true,
    },
  });

  await prisma.subscriptionModel.upsert({
    where: { id: SUB_PRO_ID },
    update: {},
    create: {
      id: SUB_PRO_ID,
      name: "Pro",
      monthlyPrice: 2990,
      discount: 10,
      trialDays: 14,
      features: [
        "До 5 вработени",
        "Онлајн резервации",
        "SMS потсетници",
        "Депозити и наплата",
        "Напредна статистика",
        "Приоритетна поддршка",
      ],
      isActive: true,
    },
  });

  await prisma.subscriptionModel.upsert({
    where: { id: SUB_ENTERPRISE_ID },
    update: {},
    create: {
      id: SUB_ENTERPRISE_ID,
      name: "Enterprise",
      monthlyPrice: 5990,
      discount: 0,
      trialDays: 30,
      features: [
        "Неограничени вработени",
        "Онлајн резервации",
        "SMS потсетници",
        "Депозити и наплата",
        "Повеќе локации",
        "API пристап",
        "Посветен менаџер",
        "Приоритетна поддршка 24/7",
      ],
      isActive: true,
    },
  });

  console.log("Subscription models seeded: Basic (1490), Pro (2990), Enterprise (5990)");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
