const express = require('express');
const { Expense, Settlement } = require('../models/schemas');
const authMiddleware = require('../middleware/auth');
const { serializeExpense, serializeSettlement } = require('../lib/serialize');
const { accessibleGroupIds, findAccessibleGroup } = require('../lib/access');
const { summarizeGroup } = require('../lib/ledger');

const router = express.Router();
router.use(authMiddleware);

function summarizeSpending(expenses) {
  const totalSpending = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const categoryData = {};
  for (const expense of expenses) {
    categoryData[expense.category] = (categoryData[expense.category] || 0) + expense.amount;
  }
  return {
    totalSpending,
    averageExpense: expenses.length > 0 ? totalSpending / expenses.length : 0,
    totalExpenses: expenses.length,
    categoryData,
  };
}

const recent = (expenses, count) =>
  expenses.slice(0, count).map(({ id, title, amount, paidBy, date, category }) => ({
    id,
    title,
    amount,
    paidBy,
    date,
    category,
  }));

// GET /api/analytics/group/:groupId
router.get('/group/:groupId', async (req, res) => {
  const group = await findAccessibleGroup(req.params.groupId, req.userId);
  const [expenseDocs, settlementDocs] = await Promise.all([
    Expense.find({ groupId: group._id }).sort({ date: -1, createdAt: -1 }),
    Settlement.find({ groupId: group._id }),
  ]);
  const expenses = expenseDocs.map(serializeExpense);
  const spending = summarizeSpending(expenses);
  const { balances, settlements } = summarizeGroup(group.members, expenses, settlementDocs.map(serializeSettlement));

  res.json({
    success: true,
    analytics: {
      ...spending,
      splitPerPerson: group.members.length > 0 ? spending.totalSpending / group.members.length : 0,
      balances,
      settlements,
      recentExpenses: recent(expenses, 5),
    },
  });
});

// GET /api/analytics/user
router.get('/user', async (req, res) => {
  const groupIds = await accessibleGroupIds(req.userId);
  const expenseDocs = await Expense.find({ groupId: { $in: groupIds } }).sort({ date: -1, createdAt: -1 });
  const expenses = expenseDocs.map(serializeExpense);

  res.json({
    success: true,
    analytics: {
      ...summarizeSpending(expenses),
      totalGroups: groupIds.length,
      recentExpenses: recent(expenses, 10),
    },
  });
});

module.exports = router;
