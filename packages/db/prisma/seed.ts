import { PrismaClient, Role, BookingStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// ── Fixed UUIDs ───────────────────────────────────────────────────────────────

// Existing (Salon Ana)
const SERVICE_HAIRCUT_ID  = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
const SERVICE_COLORING_ID = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e";
const STAFF_SARA_ID       = "c3d4e5f6-a7b8-4c9d-0e1f-2a3b4c5d6e7f";

// New businesses
const BIZ_BEAUTY_LENA    = "b1000000-0000-4000-8000-000000000001";
const BIZ_BARBER_VIKTOR  = "b2000000-0000-4000-8000-000000000002";
const BIZ_SPA_RELAX      = "b3000000-0000-4000-8000-000000000003";
const BIZ_KOZMETIKA      = "b4000000-0000-4000-8000-000000000004";

// Staff
const STAFF_MARKO_ID     = "s1000000-0000-4000-8000-000000000001"; // Salon Ana, standalone
const STAFF_LENA_ID      = "s2000000-0000-4000-8000-000000000002"; // Beauty Lena, owner
const STAFF_MAJA_ID      = "s3000000-0000-4000-8000-000000000003"; // Beauty Lena, standalone
const STAFF_VIKTOR_ID    = "s4000000-0000-4000-8000-000000000004"; // Barber Viktor, owner
const STAFF_DARKO_ID     = "s5000000-0000-4000-8000-000000000005"; // Barber Viktor, standalone
const STAFF_BOJANA_ID    = "s6000000-0000-4000-8000-000000000006"; // Spa Relax, owner
const STAFF_TAMARA_ID    = "s7000000-0000-4000-8000-000000000007"; // Spa Relax, standalone
const STAFF_ELENA_ID     = "s8000000-0000-4000-8000-000000000008"; // Kozmetika, owner

// Services — new businesses
const SVC_MANIKIR_ID     = "v1000000-0000-4000-8000-000000000001";
const SVC_PEDIKIR_ID     = "v2000000-0000-4000-8000-000000000002";
const SVC_BRICENJE_ID    = "v3000000-0000-4000-8000-000000000003";
const SVC_BRADA_ID       = "v4000000-0000-4000-8000-000000000004";
const SVC_SVEDSKA_ID     = "v5000000-0000-4000-8000-000000000005";
const SVC_AROMA_ID       = "v6000000-0000-4000-8000-000000000006";
const SVC_TRETMAN_ID     = "v7000000-0000-4000-8000-000000000007";
const SVC_DEPILACIJA_ID  = "v8000000-0000-4000-8000-000000000008";

// Bookings
const BKG_1  = "k1000000-0000-4000-8000-000000000001";
const BKG_2  = "k2000000-0000-4000-8000-000000000002";
const BKG_3  = "k3000000-0000-4000-8000-000000000003";
const BKG_4  = "k4000000-0000-4000-8000-000000000004";
const BKG_5  = "k5000000-0000-4000-8000-000000000005";
const BKG_6  = "k6000000-0000-4000-8000-000000000006";
const BKG_7  = "k7000000-0000-4000-8000-000000000007";
const BKG_8  = "k8000000-0000-4000-8000-000000000008";
const BKG_9  = "k9000000-0000-4000-8000-000000000009";
const BKG_10 = "k0000000-0000-4000-8000-000000000010";

// ── Helpers ───────────────────────────────────────────────────────────────────

const hash = (password: string) => bcrypt.hashSync(password, 10);

const dt = (y: number, m: number, d: number, h: number, min = 0) =>
  new Date(y, m - 1, d, h, min);

async function upsertUser(data: {
  email: string;
  phone: string;
  passwordHash: string;
  role: Role;
  firstName: string;
  lastName: string;
  isVerified: boolean;
}) {
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: data.email }, { phone: data.phone }] },
  });
  if (existing) {
    return prisma.user.update({ where: { id: existing.id }, data });
  }
  return prisma.user.create({ data });
}

async function seedHours(
  businessId: string,
  days: string[],
  open: string,
  close: string,
) {
  for (const day of days) {
    await prisma.businessHours.upsert({
      where: { businessId_dayOfWeek: { businessId, dayOfWeek: day as never } },
      update: {},
      create: { businessId, dayOfWeek: day as never, openTime: open, closeTime: close },
    });
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  // This seed is a local-development fixture. It upserts users, and upsertUser()
  // matches on email OR phone and then UPDATEs — so a run against a deployed
  // database silently overwrites real accounts' passwords.
  //
  // NODE_ENV alone does not protect against the realistic accident. Per FIX-20
  // every local .env currently points at the *production* Neon endpoint, where
  // NODE_ENV is still "development" — so the guard is on the target host, not
  // the mode: anything but a local database has to be opted into explicitly.
  const target = process.env.DATABASE_URL ?? "";
  if (!target) throw new Error("DATABASE_URL must be set.");
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed: NODE_ENV=production. This fixture is local-only.");
  }

  const host = (() => {
    try { return new URL(target).hostname; } catch { return ""; }
  })();
  const isLocal = ["localhost", "127.0.0.1", "::1"].includes(host);
  if (!isLocal && process.env.SEED_ALLOW_REMOTE !== "yes") {
    throw new Error(
      `Refusing to seed: DATABASE_URL points at "${host}", not a local database. ` +
        "This fixture overwrites existing accounts. If that host really is a throwaway " +
        "branch, re-run with SEED_ALLOW_REMOTE=yes.",
    );
  }
  console.log(`Seeding ${target.replace(/\/\/[^@]*@/, "//***@")}`);

  // ── Internal users ──────────────────────────────────────────────────────────
  // No password is committed to the repo (FIX-19). The platform admin gets its
  // own credentials; the remaining fixture accounts share SEED_PASSWORD.
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const fixturePassword = process.env.SEED_PASSWORD;
  if (!adminEmail || !adminPassword || !fixturePassword) {
    throw new Error(
      "SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD and SEED_PASSWORD must all be set — " +
        "seeded accounts no longer carry passwords committed to the repo.",
    );
  }
  const fixtureHash = hash(fixturePassword);

  await upsertUser({
    email: adminEmail, phone: "+38970100001",
    passwordHash: hash(adminPassword), role: Role.internalAdmin,
    firstName: "Platform", lastName: "Admin", isVerified: true,
  });

  await upsertUser({
    email: "manager@bookit.mk", phone: "+38970100002",
    passwordHash: fixtureHash, role: Role.internalManager,
    firstName: "Platform", lastName: "Manager", isVerified: true,
  });

  // ── Salon Ana ───────────────────────────────────────────────────────────────
  const clientAdmin = await upsertUser({
    email: "owner@salon-ana.mk", phone: "+38970200001",
    passwordHash: fixtureHash, role: Role.clientAdmin,
    firstName: "Ana", lastName: "Petrovska", isVerified: true,
  });

  const clientManager = await upsertUser({
    email: "receptionist@salon-ana.mk", phone: "+38970200002",
    passwordHash: fixtureHash, role: Role.clientManager,
    firstName: "Sara", lastName: "Ilieva", isVerified: true,
  });

  const approvedBusiness = await prisma.business.upsert({
    where: { slug: "salon-ana-skopje" },
    update: {},
    create: {
      ownerId: clientAdmin.id,
      slug: "salon-ana-skopje",
      name: "Салон Ана",
      description: "Женски фризерски салон во срцето на Скопје",
      address: "Bulevar Partizanski Odredi 3",
      city: "Скопје",
      phone: "+38971300001",
      email: "info@salon-ana.mk",
      status: "approved",
    },
  });

  await prisma.service.upsert({
    where: { id: SERVICE_HAIRCUT_ID },
    update: {},
    create: { id: SERVICE_HAIRCUT_ID, businessId: approvedBusiness.id, name: "Шишање", durationMinutes: 30, price: 500 },
  });

  await prisma.service.upsert({
    where: { id: SERVICE_COLORING_ID },
    update: {},
    create: { id: SERVICE_COLORING_ID, businessId: approvedBusiness.id, name: "Бојадисување", durationMinutes: 90, price: 2000 },
  });

  await seedHours(approvedBusiness.id, ["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY"], "09:00", "18:00");

  await prisma.staffMember.upsert({
    where: { id: STAFF_SARA_ID },
    update: {},
    create: { id: STAFF_SARA_ID, businessId: approvedBusiness.id, userId: clientManager.id, firstName: "Сара", lastName: "Илиева" },
  });

  await prisma.staffMember.upsert({
    where: { id: STAFF_MARKO_ID },
    update: {},
    create: { id: STAFF_MARKO_ID, businessId: approvedBusiness.id, firstName: "Марко", lastName: "Јованов" },
  });

  for (const [staffId, serviceId] of [
    [STAFF_SARA_ID, SERVICE_HAIRCUT_ID],
    [STAFF_SARA_ID, SERVICE_COLORING_ID],
    [STAFF_MARKO_ID, SERVICE_HAIRCUT_ID],
  ]) {
    await prisma.staffService.upsert({
      where: { staffId_serviceId: { staffId, serviceId } },
      update: {},
      create: { staffId, serviceId },
    });
  }

  await prisma.businessBalance.upsert({
    where: { businessId: approvedBusiness.id },
    update: {},
    create: { businessId: approvedBusiness.id, balance: 0 },
  });

  // ── Pending business (existing) ─────────────────────────────────────────────
  const pendingOwner = await upsertUser({
    email: "owner@barber-milan.mk", phone: "+38970300001",
    passwordHash: fixtureHash, role: Role.clientAdmin,
    firstName: "Милан", lastName: "Стојковски", isVerified: false,
  });

  await prisma.business.upsert({
    where: { slug: "barber-milan-bitola" },
    update: {},
    create: {
      ownerId: pendingOwner.id,
      slug: "barber-milan-bitola",
      name: "Barber Milan",
      address: "Широк Сокак 15",
      city: "Битола",
      phone: "+38971300002",
      email: "info@barber-milan.mk",
      status: "pending",
    },
  });

  // ── Beauty Studio Lena ──────────────────────────────────────────────────────
  const lenaOwner = await upsertUser({
    email: "owner@beauty-lena.mk", phone: "+38970400001",
    passwordHash: fixtureHash, role: Role.clientAdmin,
    firstName: "Лена", lastName: "Крстевска", isVerified: true,
  });

  const beautyLena = await prisma.business.upsert({
    where: { slug: "beauty-studio-lena" },
    update: {},
    create: {
      ownerId: lenaOwner.id,
      slug: "beauty-studio-lena",
      name: "Beauty Studio Lena",
      description: "Нокти, маникир и педикир — врвен квалитет во Скопје",
      address: "Ул. Македонија 22",
      city: "Скопје",
      phone: "+38971300003",
      email: "info@beauty-lena.mk",
      instagram: "beautystudiolena",
      status: "approved",
    },
  });

  await prisma.service.upsert({
    where: { id: SVC_MANIKIR_ID },
    update: {},
    create: { id: SVC_MANIKIR_ID, businessId: beautyLena.id, name: "Маникир", durationMinutes: 45, price: 800 },
  });

  await prisma.service.upsert({
    where: { id: SVC_PEDIKIR_ID },
    update: {},
    create: { id: SVC_PEDIKIR_ID, businessId: beautyLena.id, name: "Педикир", durationMinutes: 60, price: 1000 },
  });

  await seedHours(beautyLena.id, ["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY"], "10:00", "19:00");
  await seedHours(beautyLena.id, ["SATURDAY"], "10:00", "16:00");

  await prisma.staffMember.upsert({
    where: { id: STAFF_LENA_ID },
    update: {},
    create: { id: STAFF_LENA_ID, businessId: beautyLena.id, userId: lenaOwner.id, firstName: "Лена", lastName: "Крстевска" },
  });

  await prisma.staffMember.upsert({
    where: { id: STAFF_MAJA_ID },
    update: {},
    create: { id: STAFF_MAJA_ID, businessId: beautyLena.id, firstName: "Маја", lastName: "Ристова" },
  });

  for (const [staffId, serviceId] of [
    [STAFF_LENA_ID, SVC_MANIKIR_ID],
    [STAFF_LENA_ID, SVC_PEDIKIR_ID],
    [STAFF_MAJA_ID, SVC_MANIKIR_ID],
    [STAFF_MAJA_ID, SVC_PEDIKIR_ID],
  ]) {
    await prisma.staffService.upsert({
      where: { staffId_serviceId: { staffId, serviceId } },
      update: {},
      create: { staffId, serviceId },
    });
  }

  await prisma.businessBalance.upsert({
    where: { businessId: beautyLena.id },
    update: {},
    create: { businessId: beautyLena.id, balance: 0 },
  });

  // ── Barber Shop Viktor ──────────────────────────────────────────────────────
  const viktorOwner = await upsertUser({
    email: "owner@barber-viktor.mk", phone: "+38970400002",
    passwordHash: fixtureHash, role: Role.clientAdmin,
    firstName: "Виктор", lastName: "Илиевски", isVerified: true,
  });

  const barberViktor = await prisma.business.upsert({
    where: { slug: "barber-shop-viktor" },
    update: {},
    create: {
      ownerId: viktorOwner.id,
      slug: "barber-shop-viktor",
      name: "Barber Shop Viktor",
      description: "Класично бричење и уредување во Охрид",
      address: "Цар Самоил 8",
      city: "Охрид",
      phone: "+38971300004",
      email: "info@barber-viktor.mk",
      facebook: "barbershopviktor",
      status: "approved",
    },
  });

  await prisma.service.upsert({
    where: { id: SVC_BRICENJE_ID },
    update: {},
    create: { id: SVC_BRICENJE_ID, businessId: barberViktor.id, name: "Бричење", durationMinutes: 25, price: 400 },
  });

  await prisma.service.upsert({
    where: { id: SVC_BRADA_ID },
    update: {},
    create: { id: SVC_BRADA_ID, businessId: barberViktor.id, name: "Бричење + уредување брада", durationMinutes: 45, price: 600 },
  });

  await seedHours(barberViktor.id, ["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY"], "08:00", "17:00");

  await prisma.staffMember.upsert({
    where: { id: STAFF_VIKTOR_ID },
    update: {},
    create: { id: STAFF_VIKTOR_ID, businessId: barberViktor.id, userId: viktorOwner.id, firstName: "Виктор", lastName: "Илиевски" },
  });

  await prisma.staffMember.upsert({
    where: { id: STAFF_DARKO_ID },
    update: {},
    create: { id: STAFF_DARKO_ID, businessId: barberViktor.id, firstName: "Дарко", lastName: "Николов" },
  });

  for (const [staffId, serviceId] of [
    [STAFF_VIKTOR_ID, SVC_BRICENJE_ID],
    [STAFF_VIKTOR_ID, SVC_BRADA_ID],
    [STAFF_DARKO_ID, SVC_BRICENJE_ID],
    [STAFF_DARKO_ID, SVC_BRADA_ID],
  ]) {
    await prisma.staffService.upsert({
      where: { staffId_serviceId: { staffId, serviceId } },
      update: {},
      create: { staffId, serviceId },
    });
  }

  await prisma.businessBalance.upsert({
    where: { businessId: barberViktor.id },
    update: {},
    create: { businessId: barberViktor.id, balance: 0 },
  });

  // ── Spa & Masaža Relax ──────────────────────────────────────────────────────
  const bojanaOwner = await upsertUser({
    email: "owner@spa-relax.mk", phone: "+38970400003",
    passwordHash: fixtureHash, role: Role.clientAdmin,
    firstName: "Бојана", lastName: "Мицевска", isVerified: true,
  });

  const spaRelax = await prisma.business.upsert({
    where: { slug: "spa-relax-skopje" },
    update: {},
    create: {
      ownerId: bojanaOwner.id,
      slug: "spa-relax-skopje",
      name: "Spa & Masaža Relax",
      description: "Релаксирачки масажи и спа третмани во Скопје",
      address: "Ул. Партизанска 45",
      city: "Скопје",
      phone: "+38971300005",
      email: "info@spa-relax.mk",
      instagram: "sparelaxskopje",
      status: "approved",
    },
  });

  await prisma.service.upsert({
    where: { id: SVC_SVEDSKA_ID },
    update: {},
    create: { id: SVC_SVEDSKA_ID, businessId: spaRelax.id, name: "Шведска масажа", durationMinutes: 60, price: 1500 },
  });

  await prisma.service.upsert({
    where: { id: SVC_AROMA_ID },
    update: {},
    create: { id: SVC_AROMA_ID, businessId: spaRelax.id, name: "Арома масажа", durationMinutes: 90, price: 2000 },
  });

  await seedHours(spaRelax.id, ["TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY","SUNDAY"], "10:00", "20:00");

  await prisma.staffMember.upsert({
    where: { id: STAFF_BOJANA_ID },
    update: {},
    create: { id: STAFF_BOJANA_ID, businessId: spaRelax.id, userId: bojanaOwner.id, firstName: "Бојана", lastName: "Мицевска" },
  });

  await prisma.staffMember.upsert({
    where: { id: STAFF_TAMARA_ID },
    update: {},
    create: { id: STAFF_TAMARA_ID, businessId: spaRelax.id, firstName: "Тамара", lastName: "Јовановиќ" },
  });

  for (const [staffId, serviceId] of [
    [STAFF_BOJANA_ID, SVC_SVEDSKA_ID],
    [STAFF_BOJANA_ID, SVC_AROMA_ID],
    [STAFF_TAMARA_ID, SVC_SVEDSKA_ID],
    [STAFF_TAMARA_ID, SVC_AROMA_ID],
  ]) {
    await prisma.staffService.upsert({
      where: { staffId_serviceId: { staffId, serviceId } },
      update: {},
      create: { staffId, serviceId },
    });
  }

  await prisma.businessBalance.upsert({
    where: { businessId: spaRelax.id },
    update: {},
    create: { businessId: spaRelax.id, balance: 0 },
  });

  // ── Козметика Елена ─────────────────────────────────────────────────────────
  const elenaOwner = await upsertUser({
    email: "owner@kozmetika-elena.mk", phone: "+38970400004",
    passwordHash: fixtureHash, role: Role.clientAdmin,
    firstName: "Елена", lastName: "Стојанова", isVerified: true,
  });

  const kozmetika = await prisma.business.upsert({
    where: { slug: "kozmetika-elena-tetovo" },
    update: {},
    create: {
      ownerId: elenaOwner.id,
      slug: "kozmetika-elena-tetovo",
      name: "Козметика Елена",
      description: "Козметички третмани и депилација во Тетово",
      address: "Ул. Илинденска 12",
      city: "Тетово",
      phone: "+38971300006",
      email: "info@kozmetika-elena.mk",
      status: "approved",
    },
  });

  await prisma.service.upsert({
    where: { id: SVC_TRETMAN_ID },
    update: {},
    create: { id: SVC_TRETMAN_ID, businessId: kozmetika.id, name: "Третман на лице", durationMinutes: 60, price: 1200 },
  });

  await prisma.service.upsert({
    where: { id: SVC_DEPILACIJA_ID },
    update: {},
    create: { id: SVC_DEPILACIJA_ID, businessId: kozmetika.id, name: "Депилација", durationMinutes: 45, price: 800 },
  });

  await seedHours(kozmetika.id, ["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY"], "09:00", "18:00");

  await prisma.staffMember.upsert({
    where: { id: STAFF_ELENA_ID },
    update: {},
    create: { id: STAFF_ELENA_ID, businessId: kozmetika.id, userId: elenaOwner.id, firstName: "Елена", lastName: "Стојанова" },
  });

  for (const serviceId of [SVC_TRETMAN_ID, SVC_DEPILACIJA_ID]) {
    await prisma.staffService.upsert({
      where: { staffId_serviceId: { staffId: STAFF_ELENA_ID, serviceId } },
      update: {},
      create: { staffId: STAFF_ELENA_ID, serviceId },
    });
  }

  await prisma.businessBalance.upsert({
    where: { businessId: kozmetika.id },
    update: {},
    create: { businessId: kozmetika.id, balance: 0 },
  });

  // ── Test bookings ───────────────────────────────────────────────────────────
  const bookings = [
    {
      id: BKG_1,
      businessId: approvedBusiness.id,
      staffId: STAFF_SARA_ID,
      serviceId: SERVICE_HAIRCUT_ID,
      customerName: "Марија Тодоровска",
      customerPhone: "+38971500001",
      startTime: dt(2026, 4, 15, 10, 0),
      endTime:   dt(2026, 4, 15, 10, 30),
      status: BookingStatus.confirmed,
      serviceSnapshot: { name: "Шишање", price: 500, durationMinutes: 30 },
      bookingToken: "tok-bkg-0001",
    },
    {
      id: BKG_2,
      businessId: approvedBusiness.id,
      staffId: STAFF_MARKO_ID,
      serviceId: SERVICE_HAIRCUT_ID,
      customerName: "Петар Митревски",
      customerPhone: "+38971500002",
      startTime: dt(2026, 4, 20, 11, 0),
      endTime:   dt(2026, 4, 20, 11, 30),
      status: BookingStatus.confirmed,
      serviceSnapshot: { name: "Шишање", price: 500, durationMinutes: 30 },
      bookingToken: "tok-bkg-0002",
    },
    {
      id: BKG_3,
      businessId: approvedBusiness.id,
      staffId: STAFF_SARA_ID,
      serviceId: SERVICE_COLORING_ID,
      customerName: "Снежана Павловска",
      customerPhone: "+38971500003",
      startTime: dt(2026, 4, 27, 14, 0),
      endTime:   dt(2026, 4, 27, 15, 30),
      status: BookingStatus.pending,
      serviceSnapshot: { name: "Бојадисување", price: 2000, durationMinutes: 90 },
      bookingToken: "tok-bkg-0003",
    },
    {
      id: BKG_4,
      businessId: beautyLena.id,
      staffId: STAFF_LENA_ID,
      serviceId: SVC_MANIKIR_ID,
      customerName: "Ана Костадиновска",
      customerPhone: "+38971500004",
      startTime: dt(2026, 4, 18, 13, 0),
      endTime:   dt(2026, 4, 18, 13, 45),
      status: BookingStatus.confirmed,
      serviceSnapshot: { name: "Маникир", price: 800, durationMinutes: 45 },
      bookingToken: "tok-bkg-0004",
    },
    {
      id: BKG_5,
      businessId: beautyLena.id,
      staffId: STAFF_MAJA_ID,
      serviceId: SVC_PEDIKIR_ID,
      customerName: "Биљана Стефановска",
      customerPhone: "+38971500005",
      startTime: dt(2026, 4, 28, 15, 0),
      endTime:   dt(2026, 4, 28, 16, 0),
      status: BookingStatus.pending,
      serviceSnapshot: { name: "Педикир", price: 1000, durationMinutes: 60 },
      bookingToken: "tok-bkg-0005",
    },
    {
      id: BKG_6,
      businessId: barberViktor.id,
      staffId: STAFF_VIKTOR_ID,
      serviceId: SVC_BRICENJE_ID,
      customerName: "Александар Георгиев",
      customerPhone: "+38971500006",
      startTime: dt(2026, 4, 22, 9, 0),
      endTime:   dt(2026, 4, 22, 9, 25),
      status: BookingStatus.confirmed,
      serviceSnapshot: { name: "Бричење", price: 400, durationMinutes: 25 },
      bookingToken: "tok-bkg-0006",
    },
    {
      id: BKG_7,
      businessId: barberViktor.id,
      staffId: STAFF_DARKO_ID,
      serviceId: SVC_BRADA_ID,
      customerName: "Никола Трајковски",
      customerPhone: "+38971500007",
      startTime: dt(2026, 4, 30, 10, 0),
      endTime:   dt(2026, 4, 30, 10, 45),
      status: BookingStatus.pending,
      serviceSnapshot: { name: "Бричење + уредување брада", price: 600, durationMinutes: 45 },
      bookingToken: "tok-bkg-0007",
    },
    {
      id: BKG_8,
      businessId: spaRelax.id,
      staffId: STAFF_BOJANA_ID,
      serviceId: SVC_SVEDSKA_ID,
      customerName: "Марија Ангеловска",
      customerPhone: "+38971500008",
      startTime: dt(2026, 5, 2, 16, 0),
      endTime:   dt(2026, 5, 2, 17, 0),
      status: BookingStatus.pending,
      serviceSnapshot: { name: "Шведска масажа", price: 1500, durationMinutes: 60 },
      bookingToken: "tok-bkg-0008",
    },
    {
      id: BKG_9,
      businessId: spaRelax.id,
      staffId: STAFF_TAMARA_ID,
      serviceId: SVC_AROMA_ID,
      customerName: "Соња Велковска",
      customerPhone: "+38971500009",
      startTime: dt(2026, 4, 16, 11, 0),
      endTime:   dt(2026, 4, 16, 12, 30),
      status: BookingStatus.confirmed,
      serviceSnapshot: { name: "Арома масажа", price: 2000, durationMinutes: 90 },
      bookingToken: "tok-bkg-0009",
    },
    {
      id: BKG_10,
      businessId: kozmetika.id,
      staffId: STAFF_ELENA_ID,
      serviceId: SVC_TRETMAN_ID,
      customerName: "Даниела Петровска",
      customerPhone: "+38971500010",
      startTime: dt(2026, 5, 5, 10, 0),
      endTime:   dt(2026, 5, 5, 11, 0),
      status: BookingStatus.pending,
      serviceSnapshot: { name: "Третман на лице", price: 1200, durationMinutes: 60 },
      bookingToken: "tok-bkg-0010",
    },
  ];

  for (const b of bookings) {
    await prisma.booking.upsert({
      where: { id: b.id },
      update: {},
      create: b,
    });
  }

  // ── 120 Barber Shop Viktor bookings in May 2026 ─────────────────────────────
  const viktorStaff = [STAFF_VIKTOR_ID, STAFF_DARKO_ID];
  const viktorServices = [
    { id: SVC_BRICENJE_ID, name: "Бричење", price: 400, duration: 25 },
    { id: SVC_BRADA_ID, name: "Бричење + уредување брада", price: 600, duration: 45 },
  ];
  const viktorStatuses = [BookingStatus.confirmed, BookingStatus.pending, BookingStatus.completed, BookingStatus.cancelled, BookingStatus.no_show];
  const mkNames = [
    "Стефан Димитров", "Горан Ристовски", "Дејан Поповски", "Бојан Ангелов", "Филип Стоилов",
    "Иван Николовски", "Марјан Трпков", "Кирил Василевски", "Тони Спасовски", "Ненад Јованов",
    "Дамјан Костов", "Борис Петров", "Ристо Трајковски", "Зоран Јордановски", "Здравко Миленков",
    "Самуил Илиевски", "Оливер Ѓорчев", "Дарко Миланов", "Симон Андоновски", "Блаже Стојчев",
    "Влатко Серафимов", "Љубе Панчев", "Тоше Николов", "Ацо Петровски", "Ване Крстевски",
    "Сашо Георгиев", "Мите Павлов", "Раде Костадинов", "Цане Димитриев", "Перо Јакимов",
  ];

  for (let i = 0; i < 120; i++) {
    const day = (i % 31) + 1;
    const hour = 8 + (i % 9);
    const svc = viktorServices[i % 2];
    const staff = viktorStaff[i % 2];
    const status = viktorStatuses[i % 5];
    const name = mkNames[i % mkNames.length];
    const phone = `+3897${String(2000000 + i).padStart(7, "0")}`;
    const bkgId = `m${String(i + 1).padStart(7, "0")}-0000-4000-8000-000000000000`;

    await prisma.booking.upsert({
      where: { id: bkgId },
      update: {},
      create: {
        id: bkgId,
        businessId: barberViktor.id,
        staffId: staff,
        serviceId: svc.id,
        customerName: name,
        customerPhone: phone,
        startTime: dt(2026, 5, day > 31 ? 31 : day, hour, 0),
        endTime: dt(2026, 5, day > 31 ? 31 : day, hour, svc.duration),
        status,
        serviceSnapshot: { name: svc.name, price: svc.price, durationMinutes: svc.duration },
        bookingToken: `tok-viktor-${String(i + 1).padStart(4, "0")}`,
      },
    });
  }

  // ── Subscription Models (Pricing Plans) ─────────────────────────────────────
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

  // ── Summary ─────────────────────────────────────────────────────────────────
  console.log("\nSeed complete.");
  console.log("\nTest accounts (password: Owner1234! for all business owners):");
  console.log("  internalAdmin   → admin@bookit.mk / Admin1234!");
  console.log("  internalManager → manager@bookit.mk / Manager1234!");
  console.log("  clientAdmin     → owner@salon-ana.mk / Owner1234!");
  console.log("  clientManager   → receptionist@salon-ana.mk / Receptionist1234!");
  console.log("  clientAdmin     → owner@beauty-lena.mk / Owner1234!");
  console.log("  clientAdmin     → owner@barber-viktor.mk / Owner1234!");
  console.log("  clientAdmin     → owner@spa-relax.mk / Owner1234!");
  console.log("  clientAdmin     → owner@kozmetika-elena.mk / Owner1234!");
  console.log("\nBusiness slugs:");
  console.log("  salon-ana-skopje, beauty-studio-lena, barber-shop-viktor");
  console.log("  spa-relax-skopje, kozmetika-elena-tetovo");
  console.log("\n10 + 120 test bookings seeded (120 for Barber Shop Viktor in May 2026).");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
