CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  usage_type VARCHAR(20) NOT NULL CHECK (usage_type IN ('income', 'expense', 'both'))
);

CREATE TABLE IF NOT EXISTS people (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS financial_config (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  initial_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  reference_date DATE NOT NULL DEFAULT CURRENT_DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO financial_config (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS transactions (
  id SERIAL PRIMARY KEY,
  type VARCHAR(7) NOT NULL CHECK (type IN ('income', 'expense')),
  description VARCHAR(160) NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  effective_date DATE NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  payable_id INTEGER UNIQUE,
  receivable_id INTEGER UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((payable_id IS NULL AND receivable_id IS NULL) OR
         (payable_id IS NOT NULL AND receivable_id IS NULL) OR
         (payable_id IS NULL AND receivable_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS payables (
  id SERIAL PRIMARY KEY,
  person_id INTEGER REFERENCES people(id) ON DELETE RESTRICT,
  description VARCHAR(160) NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  due_date DATE NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
  paid_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS receivables (
  id SERIAL PRIMARY KEY,
  person_id INTEGER REFERENCES people(id) ON DELETE RESTRICT,
  description VARCHAR(160) NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  due_date DATE,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'received', 'cancelled')),
  received_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE transactions
  ADD CONSTRAINT transactions_payable_fk
  FOREIGN KEY (payable_id) REFERENCES payables(id) ON DELETE RESTRICT;

ALTER TABLE transactions
  ADD CONSTRAINT transactions_receivable_fk
  FOREIGN KEY (receivable_id) REFERENCES receivables(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_transactions_type_date ON transactions(type, effective_date);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_payables_status_due ON payables(status, due_date);
CREATE INDEX IF NOT EXISTS idx_receivables_status_due ON receivables(status, due_date);

INSERT INTO categories (name, usage_type) VALUES
  ('Salário', 'income'), ('Trabalho eventual', 'income'), ('Venda', 'income'),
  ('Alimentação', 'expense'), ('Moradia', 'expense'), ('Transporte', 'expense'),
  ('Saúde', 'expense'), ('Lazer', 'expense'), ('Diversos', 'both')
ON CONFLICT (name) DO NOTHING;
