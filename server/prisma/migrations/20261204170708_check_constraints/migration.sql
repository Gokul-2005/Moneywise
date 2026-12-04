-- CHECK constraints from docs/03-database-schema.md (Prisma cannot express these).
ALTER TABLE transactions ADD CONSTRAINT transactions_amount_positive CHECK (amount_paise > 0);
ALTER TABLE budgets      ADD CONSTRAINT budgets_limit_positive      CHECK (limit_paise > 0);
ALTER TABLE bills        ADD CONSTRAINT bills_amount_positive       CHECK (amount_paise > 0);
ALTER TABLE goals        ADD CONSTRAINT goals_target_positive       CHECK (target_paise > 0);
ALTER TABLE budgets      ADD CONSTRAINT budgets_month_first_day     CHECK (EXTRACT(DAY FROM month) = 1);
