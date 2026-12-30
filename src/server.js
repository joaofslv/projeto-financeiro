import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import pg from 'pg';

const { Pool } = pg;
const app = express();
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false
});

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

function validateRequired(value, name) {
  if (value === undefined || value === null || String(value).trim() === '') {
    throw Object.assign(new Error(`${name} é obrigatório.`), { status: 400 });
  }
}

function validateMoney(value) {
  const text = String(value ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text) || text === '0' || text === '0.00') {
    throw Object.assign(new Error('Informe um valor positivo com até duas casas decimais.'), { status: 400 });
  }
  return text;
}

function validateDate(value, name) {
  if (value !== undefined && value !== null && value !== '') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
      throw Object.assign(new Error(`${name} deve estar no formato AAAA-MM-DD.`), { status: 400 });
    }
  }
}

function cents(value) {
  const text = String(value).split('.');
  const whole = BigInt(text[0]);
  const fraction = (text[1] ?? '').padEnd(2, '0').slice(0, 2);
  return whole * 100n + BigInt(fraction || '0');
}

function moneyFromCents(value) {
  const sign = value < 0n ? '-' : '';
  const absolute = value < 0n ? -value : value;
  return `${sign}${absolute / 100n}.${(absolute % 100n).toString().padStart(2, '0')}`;
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

app.get('/api/health', asyncRoute(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok' });
}));

app.get('/api/categories', asyncRoute(async (req, res) => {
  const usageType = req.query.type;
  const params = usageType ? [usageType] : [];
  const result = await pool.query(
    usageType
      ? `SELECT * FROM categories WHERE usage_type = $1 OR usage_type = 'both' ORDER BY name`
      : 'SELECT * FROM categories ORDER BY name',
    params
  );
  res.json(result.rows);
}));

app.post('/api/categories', asyncRoute(async (req, res) => {
  validateRequired(req.body.name, 'Nome');
  if (!['income', 'expense', 'both'].includes(req.body.usage_type)) {
    throw Object.assign(new Error('Tipo de categoria inválido.'), { status: 400 });
  }
  const result = await pool.query(
    'INSERT INTO categories (name, usage_type) VALUES ($1, $2) RETURNING *',
    [req.body.name.trim(), req.body.usage_type]
  );
  res.status(201).json(result.rows[0]);
}));

app.get('/api/people', asyncRoute(async (_req, res) => {
  const result = await pool.query('SELECT * FROM people ORDER BY name');
  res.json(result.rows);
}));

app.post('/api/people', asyncRoute(async (req, res) => {
  validateRequired(req.body.name, 'Nome');
  const result = await pool.query(
    'INSERT INTO people (name, notes) VALUES ($1, $2) RETURNING *',
    [req.body.name.trim(), req.body.notes?.trim() || null]
  );
  res.status(201).json(result.rows[0]);
}));

app.put('/api/config', asyncRoute(async (req, res) => {
  const balance = validateMoney(req.body.initial_balance ?? '0.00');
  validateDate(req.body.reference_date, 'Data de referência');
  validateRequired(req.body.reference_date, 'Data de referência');
  const result = await pool.query(
    `INSERT INTO financial_config (id, initial_balance, reference_date)
     VALUES (1, $1, $2)
     ON CONFLICT (id) DO UPDATE SET initial_balance = EXCLUDED.initial_balance,
       reference_date = EXCLUDED.reference_date, updated_at = NOW()
     RETURNING *`,
    [balance, req.body.reference_date]
  );
  res.json(result.rows[0]);
}));

app.get('/api/config', asyncRoute(async (_req, res) => {
  const result = await pool.query('SELECT * FROM financial_config WHERE id = 1');
  res.json(result.rows[0]);
}));

app.get('/api/transactions', asyncRoute(async (req, res) => {
  const { type, category_id, start_date, end_date } = req.query;
  const conditions = [];
  const params = [];
  if (type) { params.push(type); conditions.push(`t.type = $${params.length}`); }
  if (category_id) { params.push(category_id); conditions.push(`t.category_id = $${params.length}`); }
  if (start_date) { params.push(start_date); conditions.push(`t.effective_date >= $${params.length}`); }
  if (end_date) { params.push(end_date); conditions.push(`t.effective_date <= $${params.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT t.*, c.name AS category_name
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
     ${where} ORDER BY t.effective_date DESC, t.id DESC`, params
  );
  res.json(result.rows);
}));

app.post('/api/transactions', asyncRoute(async (req, res) => {
  validateRequired(req.body.description, 'Descrição');
  validateRequired(req.body.type, 'Tipo');
  validateRequired(req.body.effective_date, 'Data');
  validateDate(req.body.effective_date, 'Data');
  if (!['income', 'expense'].includes(req.body.type)) {
    throw Object.assign(new Error('Tipo de lançamento inválido.'), { status: 400 });
  }
  const amount = validateMoney(req.body.amount);
  const result = await pool.query(
    `INSERT INTO transactions (type, description, amount, effective_date, category_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [req.body.type, req.body.description.trim(), amount, req.body.effective_date, req.body.category_id || null]
  );
  res.status(201).json(result.rows[0]);
}));

app.put('/api/transactions/:id', asyncRoute(async (req, res) => {
  const existing = await pool.query('SELECT * FROM transactions WHERE id = $1', [req.params.id]);
  if (!existing.rows.length) throw Object.assign(new Error('Lançamento não encontrado.'), { status: 404 });
  if (existing.rows[0].payable_id || existing.rows[0].receivable_id) {
    throw Object.assign(new Error('Lançamento vinculado exige estorno da liquidação.'), { status: 409 });
  }
  validateRequired(req.body.description, 'Descrição');
  validateRequired(req.body.effective_date, 'Data');
  validateDate(req.body.effective_date, 'Data');
  const amount = validateMoney(req.body.amount);
  const result = await pool.query(
    `UPDATE transactions SET description=$1, amount=$2, effective_date=$3, category_id=$4
     WHERE id=$5 RETURNING *`,
    [req.body.description.trim(), amount, req.body.effective_date, req.body.category_id || null, req.params.id]
  );
  res.json(result.rows[0]);
}));

app.delete('/api/transactions/:id', asyncRoute(async (req, res) => {
  const existing = await pool.query('SELECT * FROM transactions WHERE id = $1', [req.params.id]);
  if (!existing.rows.length) throw Object.assign(new Error('Lançamento não encontrado.'), { status: 404 });
  if (existing.rows[0].payable_id || existing.rows[0].receivable_id) {
    throw Object.assign(new Error('Lançamento vinculado exige estorno da liquidação.'), { status: 409 });
  }
  await pool.query('DELETE FROM transactions WHERE id = $1', [req.params.id]);
  res.status(204).send();
}));

app.get('/api/payables', asyncRoute(async (req, res) => {
  const status = req.query.status;
  const params = status ? [status] : [];
  const result = await pool.query(
    `SELECT a.*, p.name AS person_name, c.name AS category_name
     FROM payables a LEFT JOIN people p ON p.id=a.person_id LEFT JOIN categories c ON c.id=a.category_id
     ${status ? 'WHERE a.status=$1' : ''} ORDER BY a.due_date, a.id`, params
  );
  res.json(result.rows);
}));

app.post('/api/payables', asyncRoute(async (req, res) => {
  validateRequired(req.body.description, 'Descrição');
  validateRequired(req.body.due_date, 'Vencimento');
  validateDate(req.body.due_date, 'Vencimento');
  const amount = validateMoney(req.body.amount);
  const result = await pool.query(
    `INSERT INTO payables (person_id, description, amount, due_date, category_id)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [req.body.person_id || null, req.body.description.trim(), amount, req.body.due_date, req.body.category_id || null]
  );
  res.status(201).json(result.rows[0]);
}));

app.post('/api/payables/:id/pay', asyncRoute(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const account = await client.query('SELECT * FROM payables WHERE id=$1 FOR UPDATE', [req.params.id]);
    if (!account.rows.length) throw Object.assign(new Error('Conta não encontrada.'), { status: 404 });
    if (account.rows[0].status !== 'pending') throw Object.assign(new Error('Esta conta não está pendente.'), { status: 409 });
    const paidDate = req.body.paid_date || new Date().toISOString().slice(0, 10);
    validateDate(paidDate, 'Data do pagamento');
    const transaction = await client.query(
      `INSERT INTO transactions (type, description, amount, effective_date, category_id, payable_id)
       VALUES ('expense',$1,$2,$3,$4,$5) RETURNING *`,
      [account.rows[0].description, account.rows[0].amount, paidDate, account.rows[0].category_id, account.rows[0].id]
    );
    await client.query(
      `UPDATE payables SET status='paid', paid_date=$1 WHERE id=$2`,
      [paidDate, account.rows[0].id]
    );
    await client.query('COMMIT');
    res.json({ account: { ...account.rows[0], status: 'paid', paid_date: paidDate }, transaction: transaction.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

app.post('/api/payables/:id/cancel', asyncRoute(async (req, res) => {
  const result = await pool.query(
    `UPDATE payables SET status='cancelled', paid_date=NULL WHERE id=$1 AND status='pending' RETURNING *`,
    [req.params.id]
  );
  if (!result.rows.length) throw Object.assign(new Error('Conta pendente não encontrada.'), { status: 404 });
  res.json(result.rows[0]);
}));

app.get('/api/receivables', asyncRoute(async (req, res) => {
  const status = req.query.status;
  const params = status ? [status] : [];
  const result = await pool.query(
    `SELECT a.*, p.name AS person_name, c.name AS category_name
     FROM receivables a LEFT JOIN people p ON p.id=a.person_id LEFT JOIN categories c ON c.id=a.category_id
     ${status ? 'WHERE a.status=$1' : ''} ORDER BY a.due_date NULLS LAST, a.id`, params
  );
  res.json(result.rows);
}));

app.post('/api/receivables', asyncRoute(async (req, res) => {
  validateRequired(req.body.description, 'Descrição');
  validateRequired(req.body.person_id, 'Pessoa');
  validateDate(req.body.due_date, 'Vencimento');
  const amount = validateMoney(req.body.amount);
  const result = await pool.query(
    `INSERT INTO receivables (person_id, description, amount, due_date, category_id)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [req.body.person_id, req.body.description.trim(), amount, req.body.due_date || null, req.body.category_id || null]
  );
  res.status(201).json(result.rows[0]);
}));

app.post('/api/receivables/:id/receive', asyncRoute(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const account = await client.query('SELECT * FROM receivables WHERE id=$1 FOR UPDATE', [req.params.id]);
    if (!account.rows.length) throw Object.assign(new Error('Conta não encontrada.'), { status: 404 });
    if (account.rows[0].status !== 'pending') throw Object.assign(new Error('Esta conta não está pendente.'), { status: 409 });
    const receivedDate = req.body.received_date || new Date().toISOString().slice(0, 10);
    validateDate(receivedDate, 'Data do recebimento');
    const transaction = await client.query(
      `INSERT INTO transactions (type, description, amount, effective_date, category_id, receivable_id)
       VALUES ('income',$1,$2,$3,$4,$5) RETURNING *`,
      [account.rows[0].description, account.rows[0].amount, receivedDate, account.rows[0].category_id, account.rows[0].id]
    );
    await client.query(
      `UPDATE receivables SET status='received', received_date=$1 WHERE id=$2`,
      [receivedDate, account.rows[0].id]
    );
    await client.query('COMMIT');
    res.json({ account: { ...account.rows[0], status: 'received', received_date: receivedDate }, transaction: transaction.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

app.post('/api/receivables/:id/cancel', asyncRoute(async (req, res) => {
  const result = await pool.query(
    `UPDATE receivables SET status='cancelled', received_date=NULL WHERE id=$1 AND status='pending' RETURNING *`,
    [req.params.id]
  );
  if (!result.rows.length) throw Object.assign(new Error('Conta pendente não encontrada.'), { status: 404 });
  res.json(result.rows[0]);
}));

app.get('/api/dashboard', asyncRoute(async (req, res) => {
  const start = req.query.start_date;
  const end = req.query.end_date;
  validateDate(start, 'Data inicial');
  validateDate(end, 'Data final');

  const [config, totals, payables, receivables] = await Promise.all([
    pool.query('SELECT * FROM financial_config WHERE id=1'),
    pool.query(
      `SELECT type, COALESCE(SUM(amount) FILTER (WHERE $1::date IS NULL OR effective_date >= $1),0) AS total,
              SUM(amount) AS accumulated
       FROM transactions
       WHERE ($2::date IS NULL OR effective_date <= $2)
       GROUP BY type`,
      [start || null, end || null]
    ),
    pool.query(`SELECT COALESCE(SUM(amount),0) AS total FROM payables WHERE status='pending'`),
    pool.query(`SELECT COALESCE(SUM(amount),0) AS total FROM receivables WHERE status='pending'`)
  ]);

  const income = totals.rows.find((row) => row.type === 'income')?.total ?? '0';
  const expense = totals.rows.find((row) => row.type === 'expense')?.total ?? '0';
  const balanceAccumulated = totals.rows.reduce((balance, row) =>
    balance + (row.type === 'income' ? 1n : -1n) * cents(row.accumulated),
    cents(config.rows[0].initial_balance)
  );
  res.json({
    result: moneyFromCents(cents(income) - cents(expense)),
    income,
    expense,
    balance_accumulated: moneyFromCents(balanceAccumulated),
    to_pay: payables.rows[0].total,
    to_receive: receivables.rows[0].total
  });
}));

app.use((error, _req, res, _next) => {
  if (error.code === '23505') {
    return res.status(409).json({ error: 'Este registro já existe.' });
  }
  if (error.code === '23503') {
    return res.status(400).json({ error: 'Referência inválida.' });
  }
  console.error(error);
  res.status(error.status || 500).json({ error: error.status ? error.message : 'Erro interno do servidor.' });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`API disponível em http://localhost:${port}`));
