const express = require('express');
const mongoose = require('mongoose');
const { Group, Expense, Settlement } = require('../models/schemas');
const authMiddleware = require('../middleware/auth');
const { HttpError } = require('../middleware/errors');
const { serializeGroup } = require('../lib/serialize');
const { LIMITS, requireString, parseMembers } = require('../lib/validate');
const {
  accessFilter,
  findAccessibleGroup,
  findOwnedGroup,
  isOwner,
  withPeople,
  newInviteCode,
  assignInviteCode,
} = require('../lib/access');

const router = express.Router();
router.use(authMiddleware);

const send = async (res, group, userId, status = 200) => {
  await withPeople(group);
  res.status(status).json({ success: true, group: serializeGroup(group, userId) });
};

// Members who appear on an expense or settlement, or who a person has joined as,
// cannot be removed: otherwise balances would silently stop adding up.
async function membersInUse(group) {
  const [expenses, settlements] = await Promise.all([
    Expense.find({ groupId: group._id }, { paidBy: 1, splitAmong: 1 }).lean(),
    Settlement.find({ groupId: group._id }, { from: 1, to: 1 }).lean(),
  ]);
  const used = new Set(group.participants.map((p) => p.member));
  for (const expense of expenses) {
    used.add(expense.paidBy);
    expense.splitAmong.forEach((member) => used.add(member));
  }
  for (const settlement of settlements) {
    used.add(settlement.from);
    used.add(settlement.to);
  }
  return used;
}

// GET /api/groups: groups you own and groups you've joined.
router.get('/', async (req, res) => {
  const groups = await withPeople(Group.find(accessFilter(req.userId)).sort({ updatedAt: -1 }));
  res.json({ success: true, groups: groups.map((g) => serializeGroup(g, req.userId)) });
});

// POST /api/groups
router.post('/', async (req, res) => {
  const name = requireString(req.body.name, 'Group name', LIMITS.groupName);
  const members = parseMembers(req.body.members);
  for (let attempt = 0; ; attempt++) {
    try {
      const group = await Group.create({ name, members, createdBy: req.userId, inviteCode: newInviteCode() });
      return send(res, group, req.userId, 201);
    } catch (error) {
      if (error.code !== 11000 || attempt >= 4) throw error; // retry on a duplicate code only
    }
  }
});

// GET /api/groups/:id
router.get('/:id', async (req, res) => {
  await send(res, await findAccessibleGroup(req.params.id, req.userId), req.userId);
});

// PUT /api/groups/:id (owner only)
router.put('/:id', async (req, res) => {
  const group = await findOwnedGroup(req.params.id, req.userId);
  const name = requireString(req.body.name, 'Group name', LIMITS.groupName);
  const members = parseMembers(req.body.members);

  const used = await membersInUse(group);
  const removed = [...used].filter((member) => !members.includes(member));
  if (removed.length > 0) {
    throw new HttpError(
      409,
      `${removed.join(', ')} still ${removed.length === 1 ? 'appears' : 'appear'} on expenses or settlements, or joined as that member, and can't be removed`
    );
  }

  group.name = name;
  group.members = members;
  await group.save();
  await send(res, group, req.userId);
});

// DELETE /api/groups/:id (owner only): removes the group, its expenses and settlements for everyone.
router.delete('/:id', async (req, res) => {
  const group = await findOwnedGroup(req.params.id, req.userId);
  await Promise.all([Expense.deleteMany({ groupId: group._id }), Settlement.deleteMany({ groupId: group._id })]);
  await group.deleteOne();
  res.json({ success: true });
});

// POST /api/groups/:id/invite (owner only): new code; the old link stops working.
router.post('/:id/invite', async (req, res) => {
  const group = await findOwnedGroup(req.params.id, req.userId);
  await assignInviteCode(group);
  await send(res, group, req.userId);
});

// POST /api/groups/:id/leave: leave a group you joined (owners delete instead).
router.post('/:id/leave', async (req, res) => {
  const group = await findAccessibleGroup(req.params.id, req.userId);
  if (isOwner(group, req.userId)) {
    throw new HttpError(400, 'You own this group, so you can’t leave it. Delete it instead.');
  }
  group.participants = group.participants.filter((p) => String(p.user) !== String(req.userId));
  await group.save();
  res.json({ success: true });
});

// DELETE /api/groups/:id/people/:userId (owner only): remove someone's access.
router.delete('/:id/people/:userId', async (req, res) => {
  const group = await findOwnedGroup(req.params.id, req.userId);
  if (!mongoose.isValidObjectId(req.params.userId)) throw new HttpError(404, 'That person isn’t in this group');
  const before = group.participants.length;
  group.participants = group.participants.filter((p) => String(p.user) !== req.params.userId);
  if (group.participants.length === before) throw new HttpError(404, 'That person isn’t in this group');
  await group.save();
  await send(res, group, req.userId);
});

module.exports = router;
