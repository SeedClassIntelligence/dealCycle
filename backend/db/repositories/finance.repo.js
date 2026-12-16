// ══════════════════════════════════════════════════════════════
// db/repositories/finance.repo.js
// DEVOS-CF-1: Post-Closing Financial Core (Budget, COs, Live ACR,
//             Lien Waivers & 1-Click Lender Draw Packages)
// ══════════════════════════════════════════════════════════════

const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

async function verifyProjectOwnership(client, projectId, organizationId) {
  const { rows } = await client.query(
    `SELECT id, name, organization_id FROM projects WHERE id = $1 AND organization_id = $2`,
    [projectId, organizationId]
  );
  return rows[0] || null;
}

async function createBudgetLine(projectId, organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const project = await verifyProjectOwnership(client, projectId, organizationId);
    if (!project) return null;

    const id = `bln-${uuidv4()}`;
    const originalBudget = round2(data.originalBudget);
    const committedAmount = round2(data.committedAmount);
    const uncommittedForecast = data.uncommittedForecast !== undefined
      ? round2(data.uncommittedForecast)
      : Math.max(0, round2(originalBudget - committedAmount));

    const { rows } = await client.query(`
      INSERT INTO project_budget_lines (
        id, organization_id, project_id, cost_code, name, category,
        original_budget, committed_amount, uncommitted_forecast, paid_to_date, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10)
      ON CONFLICT (project_id, cost_code) DO UPDATE SET
        name = EXCLUDED.name,
        category = EXCLUDED.category,
        original_budget = EXCLUDED.original_budget,
        committed_amount = EXCLUDED.committed_amount,
        uncommitted_forecast = EXCLUDED.uncommitted_forecast,
        updated_at = NOW()
      RETURNING *
    `, [
      id,
      organizationId,
      projectId,
      String(data.costCode || '01-GEN').trim(),
      String(data.name || 'Budget Line').trim(),
      data.category || 'HARD_COSTS',
      originalBudget,
      committedAmount,
      uncommittedForecast,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'BUDGET_LINE_UPSERTED',
      entityType: 'project_budget_line',
      entityId: rows[0].id,
      newState: { projectId, costCode: rows[0].cost_code, originalBudget, committedAmount },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function computeProjectACR(projectId, organizationId, existingClient = null) {
  const exec = existingClient ? existingClient.query.bind(existingClient) : query;

  const projRes = await exec(
    `SELECT id, name, organization_id FROM projects WHERE id = $1 AND organization_id = $2`,
    [projectId, organizationId]
  );
  if (!projRes.rows[0]) return null;

  const linesRes = await exec(`
    SELECT * FROM project_budget_lines
    WHERE project_id = $1 AND organization_id = $2
    ORDER BY cost_code ASC
  `, [projectId, organizationId]);

  const coRes = await exec(`
    SELECT * FROM change_orders
    WHERE project_id = $1 AND organization_id = $2
    ORDER BY created_at DESC
  `, [projectId, organizationId]);

  const cosByLine = new Map();
  for (const co of coRes.rows) {
    if (!cosByLine.has(co.budget_line_id)) cosByLine.set(co.budget_line_id, []);
    cosByLine.get(co.budget_line_id).push(co);
  }

  let originalBudget = 0;
  let committedBase = 0;
  let approvedChangeOrders = 0;
  let potentialChangeOrders = 0;
  let uncommittedForecast = 0;
  let paidToDate = 0;

  const lines = linesRes.rows.map((l) => {
    const lineCos = cosByLine.get(l.id) || [];
    const lineApprovedCO = round2(
      lineCos.filter(c => c.status === 'APPROVED').reduce((s, c) => s + Number(c.amount), 0)
    );
    const linePotentialCO = round2(
      lineCos.filter(c => c.status === 'POTENTIAL').reduce((s, c) => s + Number(c.amount), 0)
    );
    const orig = round2(l.original_budget);
    const commBase = round2(l.committed_amount);
    const uncomm = round2(l.uncommitted_forecast);
    const paid = round2(l.paid_to_date);

    const totalCommitted = round2(commBase + lineApprovedCO);
    const forecastAtCompletion = round2(totalCommitted + linePotentialCO + uncomm);
    const variance = round2(orig - forecastAtCompletion);

    originalBudget = round2(originalBudget + orig);
    committedBase = round2(committedBase + commBase);
    approvedChangeOrders = round2(approvedChangeOrders + lineApprovedCO);
    potentialChangeOrders = round2(potentialChangeOrders + linePotentialCO);
    uncommittedForecast = round2(uncommittedForecast + uncomm);
    paidToDate = round2(paidToDate + paid);

    return {
      ...l,
      original_budget: orig,
      committed_amount: commBase,
      approved_change_orders: lineApprovedCO,
      potential_change_orders: linePotentialCO,
      total_committed: totalCommitted,
      uncommitted_forecast: uncomm,
      forecast_at_completion: forecastAtCompletion,
      variance,
      paid_to_date: paid,
      remaining_to_draw: Math.max(0, round2(forecastAtCompletion - paid)),
    };
  });

  const totalCommitted = round2(committedBase + approvedChangeOrders);
  const forecastAtCompletion = round2(totalCommitted + potentialChangeOrders + uncommittedForecast);
  const variance = round2(originalBudget - forecastAtCompletion);
  const percentDrawn = forecastAtCompletion > 0
    ? round2((paidToDate / forecastAtCompletion) * 100)
    : 0;

  return {
    project: projRes.rows[0],
    summary: {
      originalBudget,
      committedBase,
      approvedChangeOrders,
      potentialChangeOrders,
      totalCommitted,
      uncommittedForecast,
      forecastAtCompletion,
      variance,
      paidToDate,
      percentDrawn,
    },
    lines,
    changeOrders: coRes.rows,
  };
}

async function createChangeOrder(projectId, organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const project = await verifyProjectOwnership(client, projectId, organizationId);
    if (!project) return null;

    const lineRes = await client.query(
      `SELECT id FROM project_budget_lines WHERE id = $1 AND project_id = $2 AND organization_id = $3`,
      [data.budgetLineId, projectId, organizationId]
    );
    if (!lineRes.rows[0]) {
      const err = new Error('Budget line not found for this project');
      err.status = 404;
      throw err;
    }

    const id = `co-${uuidv4()}`;
    const amount = round2(data.amount);
    const { rows } = await client.query(`
      INSERT INTO change_orders (
        id, organization_id, project_id, budget_line_id, co_number,
        vendor_name, description, amount, status, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'POTENTIAL', $9)
      RETURNING *
    `, [
      id,
      organizationId,
      projectId,
      data.budgetLineId,
      String(data.coNumber || `CO-${Date.now().toString().slice(-4)}`).trim(),
      String(data.vendorName || 'General Contractor').trim(),
      String(data.description || 'Scope adjustment').trim(),
      amount,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'CHANGE_ORDER_LOGGED',
      entityType: 'change_order',
      entityId: id,
      newState: { projectId, budgetLineId: data.budgetLineId, amount, status: 'POTENTIAL' },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function updateChangeOrderStatus(coId, organizationId, status, actor, correlationId) {
  if (!['APPROVED', 'REJECTED'].includes(status)) {
    const err = new Error('status must be APPROVED or REJECTED');
    err.status = 400;
    throw err;
  }

  return transaction(async (client) => {
    const coRes = await client.query(
      `SELECT * FROM change_orders WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [coId, organizationId]
    );
    const co = coRes.rows[0];
    if (!co) return null;

    if (co.status !== 'POTENTIAL') {
      const err = new Error(`Change order is already ${co.status}`);
      err.status = 409;
      throw err;
    }

    const { rows } = await client.query(`
      UPDATE change_orders
      SET status = $1::varchar,
          approved_by = CASE WHEN $1::varchar = 'APPROVED' THEN $2 ELSE approved_by END,
          approved_at = CASE WHEN $1::varchar = 'APPROVED' THEN NOW() ELSE approved_at END,
          updated_at = NOW()
      WHERE id = $3
      RETURNING *
    `, [status, actor.userId, coId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: `CHANGE_ORDER_${status}`,
      entityType: 'change_order',
      entityId: coId,
      previousState: { status: co.status },
      newState: { status, amount: Number(co.amount) },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function listProjectDraws(projectId, organizationId) {
  const projRes = await query(
    `SELECT id FROM projects WHERE id = $1 AND organization_id = $2`,
    [projectId, organizationId]
  );
  if (!projRes.rows[0]) return null;

  const drawsRes = await query(`
    SELECT * FROM draw_requests
    WHERE project_id = $1 AND organization_id = $2
    ORDER BY draw_number DESC
  `, [projectId, organizationId]);

  const itemsRes = await query(`
    SELECT i.*, b.cost_code, b.name AS budget_line_name
    FROM draw_line_items i
    JOIN project_budget_lines b ON b.id = i.budget_line_id
    WHERE i.organization_id = $1 AND i.draw_request_id = ANY($2::varchar[])
    ORDER BY i.created_at ASC
  `, [organizationId, drawsRes.rows.map(d => d.id)]);

  const itemsByDraw = new Map();
  for (const it of itemsRes.rows) {
    if (!itemsByDraw.has(it.draw_request_id)) itemsByDraw.set(it.draw_request_id, []);
    itemsByDraw.get(it.draw_request_id).push(it);
  }

  return drawsRes.rows.map(d => ({
    ...d,
    items: itemsByDraw.get(d.id) || [],
  }));
}

async function createDrawRequest(projectId, organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const project = await verifyProjectOwnership(client, projectId, organizationId);
    if (!project) return null;

    const maxRes = await client.query(
      `SELECT COALESCE(MAX(draw_number), 0) AS max_num FROM draw_requests WHERE project_id = $1`,
      [projectId]
    );
    const nextNum = Number(maxRes.rows[0].max_num) + 1;
    const id = `drw-${uuidv4()}`;

    const { rows } = await client.query(`
      INSERT INTO draw_requests (
        id, organization_id, project_id, draw_number, period_end_date, status, total_requested, created_by
      )
      VALUES ($1, $2, $3, $4, $5, 'DRAFT', 0, $6)
      RETURNING *
    `, [id, organizationId, projectId, nextNum, data.periodEndDate || null, actor.userId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'DRAW_CREATED',
      entityType: 'draw_request',
      entityId: id,
      newState: { projectId, drawNumber: nextNum, status: 'DRAFT' },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function addDrawLineItem(drawId, organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const drawRes = await client.query(
      `SELECT * FROM draw_requests WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [drawId, organizationId]
    );
    const draw = drawRes.rows[0];
    if (!draw) return null;

    if (draw.status !== 'DRAFT') {
      const err = new Error(`Cannot add items to a draw in status ${draw.status}`);
      err.status = 409;
      throw err;
    }

    const lineRes = await client.query(
      `SELECT id FROM project_budget_lines WHERE id = $1 AND project_id = $2 AND organization_id = $3`,
      [data.budgetLineId, draw.project_id, organizationId]
    );
    if (!lineRes.rows[0]) {
      const err = new Error('Budget line not found for this draw project');
      err.status = 404;
      throw err;
    }

    const amount = round2(data.amount);
    if (amount <= 0) {
      const err = new Error('amount must be greater than 0');
      err.status = 400;
      throw err;
    }

    const itemId = `dli-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO draw_line_items (
        id, organization_id, draw_request_id, budget_line_id, vendor_name,
        invoice_number, description, amount, lien_waiver_required, lien_waiver_status, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `, [
      itemId,
      organizationId,
      drawId,
      data.budgetLineId,
      String(data.vendorName || 'Vendor').trim(),
      String(data.invoiceNumber || 'INV-001').trim(),
      data.description || null,
      amount,
      data.lienWaiverRequired !== false,
      data.lienWaiverStatus || 'MISSING',
      actor.userId,
    ]);

    const sumRes = await client.query(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM draw_line_items WHERE draw_request_id = $1`,
      [drawId]
    );
    const drawTotal = round2(sumRes.rows[0].total);
    await client.query(
      `UPDATE draw_requests SET total_requested = $1, updated_at = NOW() WHERE id = $2`,
      [drawTotal, drawId]
    );

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'DRAW_ITEM_ADDED',
      entityType: 'draw_line_item',
      entityId: itemId,
      newState: { drawId, amount, vendorName: rows[0].vendor_name, lienWaiverStatus: rows[0].lien_waiver_status },
      correlationId,
    }, client);

    return { item: rows[0], drawTotal };
  });
}

async function updateLienWaiverStatus(itemId, organizationId, lienWaiverStatus, documentId, actor, correlationId) {
  if (!['MISSING', 'CONDITIONAL_RECEIVED', 'UNCONDITIONAL_RECEIVED', 'WAIVED'].includes(lienWaiverStatus)) {
    const err = new Error('Invalid lienWaiverStatus');
    err.status = 400;
    throw err;
  }

  return transaction(async (client) => {
    const res = await client.query(
      `SELECT * FROM draw_line_items WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [itemId, organizationId]
    );
    const item = res.rows[0];
    if (!item) return null;

    const { rows } = await client.query(`
      UPDATE draw_line_items
      SET lien_waiver_status = $1,
          lien_waiver_document_id = COALESCE($2, lien_waiver_document_id),
          updated_at = NOW()
      WHERE id = $3
      RETURNING *
    `, [lienWaiverStatus, documentId || null, itemId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'LIEN_WAIVER_UPDATED',
      entityType: 'draw_line_item',
      entityId: itemId,
      previousState: { lienWaiverStatus: item.lien_waiver_status },
      newState: { lienWaiverStatus },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function submitDrawPackage(drawId, organizationId, actor, correlationId) {
  return transaction(async (client) => {
    const drawRes = await client.query(
      `SELECT * FROM draw_requests WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [drawId, organizationId]
    );
    const draw = drawRes.rows[0];
    if (!draw) return null;

    if (draw.status !== 'DRAFT') {
      const err = new Error(`Draw #${draw.draw_number} is already ${draw.status}`);
      err.status = 409;
      throw err;
    }

    const itemsRes = await client.query(`
      SELECT i.*, b.cost_code, b.name AS budget_line_name, b.original_budget, b.committed_amount, b.paid_to_date
      FROM draw_line_items i
      JOIN project_budget_lines b ON b.id = i.budget_line_id
      WHERE i.draw_request_id = $1 AND i.organization_id = $2
      ORDER BY i.created_at ASC
    `, [drawId, organizationId]);
    const items = itemsRes.rows;

    if (items.length === 0) {
      const err = new Error('Cannot submit an empty draw request');
      err.status = 422;
      throw err;
    }

    // 1. Lien Waiver Compliance Gate
    const missingWaivers = items.filter(
      it => it.lien_waiver_required && it.lien_waiver_status === 'MISSING'
    );
    if (missingWaivers.length > 0) {
      const err = new Error(
        `Lien waiver compliance block: ${missingWaivers.length} invoice(s) missing required lien waivers (${missingWaivers.map(m => m.invoice_number).join(', ')})`
      );
      err.status = 422;
      throw err;
    }

    // 2. Budget Overrun Guardrail (per budget line against forecast/revised budget)
    const acr = await computeProjectACR(draw.project_id, organizationId, client);
    const acrByLine = new Map(acr.lines.map(l => [l.id, l]));
    const requestedByLine = new Map();
    for (const it of items) {
      requestedByLine.set(it.budget_line_id, round2((requestedByLine.get(it.budget_line_id) || 0) + Number(it.amount)));
    }
    for (const [lineId, reqAmt] of requestedByLine.entries()) {
      const line = acrByLine.get(lineId);
      const maxAllowed = Math.max(Number(line.original_budget), Number(line.total_committed));
      if (round2(Number(line.paid_to_date) + reqAmt) > maxAllowed) {
        const err = new Error(
          `Budget overrun block: ${line.cost_code} (${line.name}) draw request ($${reqAmt.toLocaleString()}) exceeds remaining authorized budget ($${Math.max(0, maxAllowed - Number(line.paid_to_date)).toLocaleString()})`
        );
        err.status = 422;
        throw err;
      }
    }

    const totalRequested = round2(items.reduce((s, it) => s + Number(it.amount), 0));
    const packageSnapshot = {
      generatedAt: new Date().toISOString(),
      coverSheet: {
        projectName: acr.project.name,
        drawNumber: draw.draw_number,
        periodEndDate: draw.period_end_date,
        totalRequested,
        invoiceCount: items.length,
      },
      acrSummary: acr.summary,
      lienWaiverChecklist: items.map(it => ({
        invoiceNumber: it.invoice_number,
        vendorName: it.vendor_name,
        costCode: it.cost_code,
        amount: round2(it.amount),
        lienWaiverStatus: it.lien_waiver_status,
      })),
    };

    const { rows } = await client.query(`
      UPDATE draw_requests
      SET status = 'SUBMITTED',
          total_requested = $1,
          package_snapshot = $2::jsonb,
          submitted_by = $3,
          submitted_at = NOW(),
          updated_at = NOW()
      WHERE id = $4
      RETURNING *
    `, [totalRequested, JSON.stringify(packageSnapshot), actor.userId, drawId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'DRAW_PACKAGE_SUBMITTED',
      entityType: 'draw_request',
      entityId: drawId,
      newState: { drawNumber: draw.draw_number, totalRequested, invoiceCount: items.length },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function fundDrawRequest(drawId, organizationId, actor, correlationId) {
  return transaction(async (client) => {
    const drawRes = await client.query(
      `SELECT * FROM draw_requests WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [drawId, organizationId]
    );
    const draw = drawRes.rows[0];
    if (!draw) return null;

    if (draw.status !== 'SUBMITTED') {
      const err = new Error(`Only SUBMITTED draws can be funded (current: ${draw.status})`);
      err.status = 409;
      throw err;
    }

    const itemsRes = await client.query(
      `SELECT budget_line_id, amount FROM draw_line_items WHERE draw_request_id = $1`,
      [drawId]
    );

    for (const it of itemsRes.rows) {
      await client.query(`
        UPDATE project_budget_lines
        SET paid_to_date = paid_to_date + $1,
            updated_at = NOW()
        WHERE id = $2 AND organization_id = $3
      `, [round2(it.amount), it.budget_line_id, organizationId]);
    }

    const { rows } = await client.query(`
      UPDATE draw_requests
      SET status = 'FUNDED',
          funded_by = $1,
          funded_at = NOW(),
          updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `, [actor.userId, drawId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'DRAW_FUNDED',
      entityType: 'draw_request',
      entityId: drawId,
      newState: { drawNumber: draw.draw_number, totalFunded: Number(draw.total_requested) },
      correlationId,
    }, client);

    return rows[0];
  });
}

module.exports = {
  createBudgetLine,
  computeProjectACR,
  createChangeOrder,
  updateChangeOrderStatus,
  listProjectDraws,
  createDrawRequest,
  addDrawLineItem,
  updateLienWaiverStatus,
  submitDrawPackage,
  fundDrawRequest,
};
