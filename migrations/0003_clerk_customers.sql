-- Links a store customer to their Clerk user. Admin sign-in does not use this.
ALTER TABLE customers ADD COLUMN clerk_user_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS customers_clerk_user ON customers(clerk_user_id);
