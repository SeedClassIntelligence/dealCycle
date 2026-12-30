// ══════════════════════════════════════════════════════════════
// db/repositories/auth.repo.js — Users & Auth Repository
// Eliminates split in-memory store; makes users durable database records
// ══════════════════════════════════════════════════════════════

const { query } = require('../pool');
const { v4: uuidv4 } = require('uuid');

function mapUser(r) {
  if (!r) return null;
  return {
    id: r.id,
    orgId: r.org_id,
    name: r.name,
    email: r.email,
    passwordHash: r.password_hash,
    role: r.role,
    active: r.active,
    createdAt: r.created_at,
  };
}

async function findByEmail(email) {
  const { rows } = await query(
    'SELECT * FROM users WHERE LOWER(email) = LOWER($1)',
    [email]
  );
  return mapUser(rows[0]);
}

async function findById(id) {
  const { rows } = await query('SELECT * FROM users WHERE id = $1', [id]);
  return mapUser(rows[0]);
}

async function createUser(data) {
  const id = data.id || ('u' + uuidv4().replace(/-/g, ''));
  const orgId = data.orgId || 'org1';
  const { rows } = await query(`
    INSERT INTO users (id, org_id, name, email, password_hash, role, active, created_at)
    VALUES ($1, $2, $3, LOWER($4), $5, $6, $7, NOW())
    RETURNING *
  `, [
    id,
    orgId,
    data.name,
    data.email,
    data.passwordHash,
    data.role || 'developer',
    data.active !== false,
  ]);
  return mapUser(rows[0]);
}

async function updatePassword(id, passwordHash) {
  const { rows } = await query(`
    UPDATE users SET password_hash = $1
    WHERE id = $2
    RETURNING *
  `, [passwordHash, id]);
  return mapUser(rows[0]);
}

module.exports = {
  findByEmail,
  findById,
  createUser,
  updatePassword,
};
