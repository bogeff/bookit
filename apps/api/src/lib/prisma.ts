// API-local re-export of the shared Prisma client. Keep this indirection: it
// is the seam that vi.mock("../lib/prisma") relies on to swap a mock client
// into service tests. Mocking @bookit/db directly would force every test to
// re-stub Prisma enum types as well.
export { prisma } from "@bookit/db";
