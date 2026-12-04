# 03 — Database Schema

Copy this into `server/prisma/schema.prisma`. Column names are snake_case in
Postgres via `@map`; models/fields are camelCase in code.

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum TxnType {
  INCOME
  EXPENSE
}

enum TxnSource {
  MANUAL
  CSV
  BILL
}

enum Frequency {
  WEEKLY
  MONTHLY
  QUARTERLY
  YEARLY
  ONE_TIME
}

model User {
  id            String         @id @default(uuid()) @db.Uuid
  name          String         @db.VarChar(80)
  email         String         @unique @db.VarChar(160)
  passwordHash  String         @map("password_hash") @db.VarChar(100)
  createdAt     DateTime       @default(now()) @map("created_at") @db.Timestamptz
  updatedAt     DateTime       @updatedAt @map("updated_at") @db.Timestamptz
  refreshTokens RefreshToken[]
  categories    Category[]
  transactions  Transaction[]
  budgets       Budget[]
  bills         Bill[]
  goals         Goal[]

  @@map("users")
}

model RefreshToken {
  id        String    @id @default(uuid()) @db.Uuid
  userId    String    @map("user_id") @db.Uuid
  tokenHash String    @map("token_hash") @db.VarChar(128)
  expiresAt DateTime  @map("expires_at") @db.Timestamptz
  revokedAt DateTime? @map("revoked_at") @db.Timestamptz
  createdAt DateTime  @default(now()) @map("created_at") @db.Timestamptz
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([tokenHash])
  @@map("refresh_tokens")
}

model Category {
  id           String        @id @default(uuid()) @db.Uuid
  userId       String        @map("user_id") @db.Uuid
  type         TxnType
  name         String        @db.VarChar(50)
  color        String        @db.Char(7)
  icon         String        @default("tag") @db.VarChar(40)
  isDefault    Boolean       @default(false) @map("is_default")
  createdAt    DateTime      @default(now()) @map("created_at") @db.Timestamptz
  user         User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  transactions Transaction[]
  budgets      Budget[]
  bills        Bill[]

  @@unique([userId, type, name])
  @@map("categories")
}

model Transaction {
  id          String       @id @default(uuid()) @db.Uuid
  userId      String       @map("user_id") @db.Uuid
  categoryId  String       @map("category_id") @db.Uuid
  type        TxnType
  title       String       @db.VarChar(120)
  amountPaise Int          @map("amount_paise")
  txnDate     DateTime     @map("txn_date") @db.Date
  note        String?
  source      TxnSource    @default(MANUAL)
  createdAt   DateTime     @default(now()) @map("created_at") @db.Timestamptz
  updatedAt   DateTime     @updatedAt @map("updated_at") @db.Timestamptz
  user        User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  category    Category     @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  billPayment BillPayment?

  @@index([userId, txnDate])
  @@map("transactions")
}

model Budget {
  id         String   @id @default(uuid()) @db.Uuid
  userId     String   @map("user_id") @db.Uuid
  categoryId String   @map("category_id") @db.Uuid
  month      DateTime @db.Date
  limitPaise Int      @map("limit_paise")
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  category   Category @relation(fields: [categoryId], references: [id], onDelete: Restrict)

  @@unique([userId, categoryId, month])
  @@map("budgets")
}

model Bill {
  id           String        @id @default(uuid()) @db.Uuid
  userId       String        @map("user_id") @db.Uuid
  categoryId   String        @map("category_id") @db.Uuid
  name         String        @db.VarChar(80)
  amountPaise  Int           @map("amount_paise")
  frequency    Frequency
  nextDueDate  DateTime      @map("next_due_date") @db.Date
  reminderDays Int           @default(3) @map("reminder_days") @db.SmallInt
  isActive     Boolean       @default(true) @map("is_active")
  createdAt    DateTime      @default(now()) @map("created_at") @db.Timestamptz
  user         User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  category     Category      @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  payments     BillPayment[]

  @@map("bills")
}

model BillPayment {
  id            String      @id @default(uuid()) @db.Uuid
  billId        String      @map("bill_id") @db.Uuid
  transactionId String      @unique @map("transaction_id") @db.Uuid
  cycleDueDate  DateTime    @map("cycle_due_date") @db.Date
  paidOn        DateTime    @map("paid_on") @db.Date
  amountPaise   Int         @map("amount_paise")
  bill          Bill        @relation(fields: [billId], references: [id], onDelete: Cascade)
  transaction   Transaction @relation(fields: [transactionId], references: [id], onDelete: Restrict)

  @@unique([billId, cycleDueDate])
  @@map("bill_payments")
}

model Goal {
  id            String             @id @default(uuid()) @db.Uuid
  userId        String             @map("user_id") @db.Uuid
  name          String             @db.VarChar(80)
  goalType      String?            @map("goal_type") @db.VarChar(40)
  targetPaise   Int                @map("target_paise")
  targetDate    DateTime           @map("target_date") @db.Date
  icon          String?            @db.VarChar(40)
  completedAt   DateTime?          @map("completed_at") @db.Timestamptz
  createdAt     DateTime           @default(now()) @map("created_at") @db.Timestamptz
  user          User               @relation(fields: [userId], references: [id], onDelete: Cascade)
  contributions GoalContribution[]

  @@map("goals")
}

model GoalContribution {
  id            String   @id @default(uuid()) @db.Uuid
  goalId        String   @map("goal_id") @db.Uuid
  amountPaise   Int      @map("amount_paise")
  contributedOn DateTime @map("contributed_on") @db.Date
  note          String?  @db.VarChar(200)
  goal          Goal     @relation(fields: [goalId], references: [id], onDelete: Cascade)

  @@map("goal_contributions")
}
```

## CHECK constraints (add via a raw SQL migration after `prisma migrate dev`)
```sql
ALTER TABLE transactions ADD CONSTRAINT transactions_amount_positive CHECK (amount_paise > 0);
ALTER TABLE budgets      ADD CONSTRAINT budgets_limit_positive      CHECK (limit_paise > 0);
ALTER TABLE bills        ADD CONSTRAINT bills_amount_positive       CHECK (amount_paise > 0);
ALTER TABLE goals        ADD CONSTRAINT goals_target_positive       CHECK (target_paise > 0);
ALTER TABLE budgets      ADD CONSTRAINT budgets_month_first_day     CHECK (EXTRACT(DAY FROM month) = 1);
```

## Integrity behaviour the code must surface
- Delete category with transactions/budgets/bills → Prisma P2003 → API 409 `CATEGORY_IN_USE`.
- Delete a transaction linked to a BillPayment → 409 `LINKED_TO_BILL_PAYMENT`.
- Duplicate category name (same user+type) → 409 `DUPLICATE`.
- Duplicate envelope (user+category+month) → 409 `DUPLICATE`.
- Second payment for a cycle → 409 `ALREADY_PAID`.
- Transaction type must equal category type → 422 `CATEGORY_TYPE_MISMATCH`.
- Budgets and bills may only use EXPENSE categories → 422.

## Default categories (seeded on register, `is_default = true`)
| Type | Name | Color | Icon (lucide) |
|---|---|---|---|
| EXPENSE | Housing | #0D9488 | home |
| EXPENSE | Food & Dining | #F97316 | utensils |
| EXPENSE | Food Orders | #D946EF | bike |
| EXPENSE | Groceries | #84CC16 | shopping-basket |
| EXPENSE | Transportation | #EAB308 | car |
| EXPENSE | Healthcare | #06B6D4 | heart-pulse |
| EXPENSE | Shopping | #EC4899 | shopping-bag |
| EXPENSE | Utilities | #64748B | zap |
| EXPENSE | Education | #3B82F6 | graduation-cap |
| EXPENSE | Entertainment | #8B5CF6 | clapperboard |
| EXPENSE | Subscriptions | #0EA5E9 | repeat |
| EXPENSE | Miscellaneous | #A8A29E | tag |
| INCOME | Salary | #16A34A | briefcase |
| INCOME | Freelance | #22C55E | laptop |
| INCOME | Investments | #10B981 | trending-up |
| INCOME | Gifts | #14B8A6 | gift |
| INCOME | Other Income | #4ADE80 | circle-plus |

Expense colours avoid the income green (#16A34A) and expense red (#DC2626).
Full 24-colour palette is in docs/05.
