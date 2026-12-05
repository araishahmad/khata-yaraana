const express = require('express');
const mongoose = require('mongoose');
const { Expense, Group } = require('../models/schemas');
const authMiddleware = require('../middleware/auth');
const { HttpError } = require('../middleware/errors');
const { serializeExpense } = require('../lib/serialize');
const { parseExpense } = require('../lib/validate');
const { accessFilter, accessibleGroupIds, findAccessibleGroup } = require('../lib/access');

const router = express.Router();
router.use(authMiddleware);

const newestFirst = { date: -1, createdAt: -1 };

const touchGroup = (groupId) =>
  Group.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } }, { timestamps: false });

async function findOwnedExpense(expenseId, userId) {
  if (!mongoose.isValidObjectId(expenseId)) throw new HttpError(404, 'Expense not found');
  const expense = await Expense.findById(expenseId);
  if (!expense) throw new HttpError(404, 'Expense not found');
  const group = await Group.findOne({ _id: expense.groupId, ...accessFilter(userId) });
  if (!group) throw new HttpError(404, 'Expense not found');
  return { expense, group };
}

function applyExpense(expense, fields) {
  Object.assign(expense, fields);
  if (fields.splitMethod !== 'custom') expense.customShares = undefined;
  expense.customAmounts = undefined;
}

// GET /api/expenses — every expense across the user's groups.
router.get('/', async (req, res) => {
  const groupIds = await accessibleGroupIds(req.userId);
  const expenses = await Expense.find({ groupId: { $in: groupIds } }).sort(newestFirst);
  res.json({ success: true, expenses: expenses.map(serializeExpense) });
});

// GET /api/expenses/group/:groupId
router.get('/group/:groupId', async (req, res) => {
  const group = await findAccessibleGroup(req.params.groupId, req.userId);
  const expenses = await Expense.find({ groupId: group._id }).sort(newestFirst);
  res.json({ success: true, expenses: expenses.map(serializeExpense) });
});

// GET /api/expenses/:id
router.get('/:id', async (req, res) => {
  const { expense } = await findOwnedExpense(req.params.id, req.userId);
  res.json({ success: true, expense: serializeExpense(expense) });
});

// POST /api/expenses
router.post('/', async (req, res) => {
  const group = await findAccessibleGroup(req.body.groupId, req.userId);
  const expense = new Expense({ groupId: group._id, createdBy: req.userId });
  applyExpense(expense, parseExpense(req.body, group));
  await expense.save();
  await touchGroup(group._id);
  res.status(201).json({ success: true, expense: serializeExpense(expense) });
});

// PUT /api/expenses/:id
router.put('/:id', async (req, res) => {
  const { expense, group } = await findOwnedExpense(req.params.id, req.userId);
  applyExpense(expense, parseExpense(req.body, group));
  await expense.save();
  await touchGroup(group._id);
  res.json({ success: true, expense: serializeExpense(expense) });
});

// DELETE /api/expenses/:id
router.delete('/:id', async (req, res) => {
  const { expense, group } = await findOwnedExpense(req.params.id, req.userId);
  await expense.deleteOne();
  await touchGroup(group._id);
  res.json({ success: true });
});

module.exports = router;
