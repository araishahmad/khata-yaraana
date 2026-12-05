const express = require('express');
const mongoose = require('mongoose');
const { Expense, Group, Settlement } = require('../models/schemas');
const authMiddleware = require('../middleware/auth');
const { HttpError } = require('../middleware/errors');
const { serializeExpense, serializeSettlement } = require('../lib/serialize');
const { requireString, parseAmount } = require('../lib/validate');
const { accessibleGroupIds, findAccessibleGroup } = require('../lib/access');
const { toCents, computeBalanceCents } = require('../lib/ledger');

const router = express.Router();
router.use(authMiddleware);

// GET /api/settlements — every recorded settlement across the user's groups.
router.get('/', async (req, res) => {
  const groupIds = await accessibleGroupIds(req.userId);
  const settlements = await Settlement.find({ groupId: { $in: groupIds } }).sort({ settledAt: -1 });
  res.json({ success: true, settlements: settlements.map(serializeSettlement) });
});

// GET /api/settlements/group/:groupId
router.get('/group/:groupId', async (req, res) => {
  const group = await findAccessibleGroup(req.params.groupId, req.userId);
  const settlements = await Settlement.find({ groupId: group._id }).sort({ settledAt: -1 });
  res.json({ success: true, settlements: settlements.map(serializeSettlement) });
});

// POST /api/settlements — record that `from` paid `to`.
router.post('/', async (req, res) => {
  const group = await findAccessibleGroup(req.body.groupId, req.userId);
  const from = requireString(req.body.from, 'Payer', 40);
  const to = requireString(req.body.to, 'Recipient', 40);
  const amount = parseAmount(req.body.amount);

  if (!group.members.includes(from) || !group.members.includes(to)) {
    throw new HttpError(400, 'Both people must be members of this group');
  }
  if (from === to) throw new HttpError(400, 'Someone cannot settle with themselves');

  // Refuse payments larger than what is actually outstanding. This also stops a
  // double-submitted settlement from flipping the debt the other way.
  const [expenses, settlements] = await Promise.all([
    Expense.find({ groupId: group._id }),
    Settlement.find({ groupId: group._id }),
  ]);
  const balances = computeBalanceCents(
    group.members,
    expenses.map(serializeExpense),
    settlements.map(serializeSettlement)
  );
  const cents = toCents(amount);
  if (balances.get(from) > -cents || balances.get(to) < cents) {
    throw new HttpError(409, `${from} doesn't owe ${to} that much any more. Refresh to see the latest balances.`);
  }

  const settlement = await Settlement.create({ groupId: group._id, from, to, amount, createdBy: req.userId });
  await Group.updateOne({ _id: group._id }, { $set: { updatedAt: new Date() } }, { timestamps: false });
  res.status(201).json({ success: true, settlement: serializeSettlement(settlement) });
});

// DELETE /api/settlements/:id — undo a recorded settlement.
router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Settlement not found');
  const settlement = await Settlement.findById(req.params.id);
  if (!settlement) throw new HttpError(404, 'Settlement not found');
  await findAccessibleGroup(settlement.groupId, req.userId);
  await settlement.deleteOne();
  res.json({ success: true });
});

module.exports = router;
