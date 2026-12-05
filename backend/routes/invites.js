const express = require('express');
const { Group } = require('../models/schemas');
const authMiddleware = require('../middleware/auth');
const { optionalAuth } = require('../middleware/auth');
const { HttpError } = require('../middleware/errors');
const { serializeGroup, ownerMemberOf } = require('../lib/serialize');
const { LIMITS, requireString } = require('../lib/validate');
const { isOwner, normalizeInviteCode, withPeople } = require('../lib/access');

const router = express.Router();

async function findByCode(rawCode) {
  const code = normalizeInviteCode(rawCode);
  const group = code.length === 8 ? await withPeople(Group.findOne({ inviteCode: code })) : null;
  if (!group) throw new HttpError(404, 'This invite link isn’t valid any more. Ask for a new one.');
  return group;
}

const hasJoined = (group, userId) => group.participants.some((p) => String(p.user?._id ?? p.user) === String(userId));

/** Member names already taken by an account (the owner's, and everyone who joined). */
const claimedMembers = (group) => {
  const claimed = new Set(group.participants.map((p) => p.member));
  const ownerMember = ownerMemberOf(group.members, group.createdBy?.name);
  if (ownerMember) claimed.add(ownerMember);
  return claimed;
};

// GET /api/invites/:code: what you're being invited to. Works signed out (name,
// owner and size only, for the sign-in screen); signed in it also lists members.
router.get('/:code', optionalAuth, async (req, res) => {
  const group = await findByCode(req.params.code);
  const invite = {
    code: group.inviteCode,
    groupName: group.name,
    ownerName: group.createdBy?.name ?? '',
    memberCount: group.members.length,
  };
  if (req.userId) {
    const joined = isOwner(group, req.userId) || hasJoined(group, req.userId);
    const claimed = claimedMembers(group);
    Object.assign(invite, {
      alreadyJoined: joined,
      groupId: joined ? String(group._id) : null,
      members: group.members.map((name) => ({ name, available: !claimed.has(name) })),
    });
  }
  res.json({ success: true, invite });
});

// POST /api/invites/:code/join  { member } to join as an existing member,
// or { newMember } to be added to the group under that name.
router.post('/:code/join', authMiddleware, async (req, res) => {
  const group = await findByCode(req.params.code);
  if (isOwner(group, req.userId) || hasJoined(group, req.userId)) {
    return res.json({ success: true, alreadyJoined: true, group: serializeGroup(group, req.userId) });
  }

  const participant = { user: req.userId, joinedAt: new Date() };
  let update;
  let filter;
  if (typeof req.body.newMember === 'string' && req.body.newMember.trim()) {
    const name = requireString(req.body.newMember, 'Your name', LIMITS.memberName);
    if (group.members.some((m) => m.toLowerCase() === name.toLowerCase())) {
      throw new HttpError(409, `${name} is already a member. Pick that name from the list instead.`);
    }
    if (group.members.length >= LIMITS.members) throw new HttpError(400, `This group already has ${LIMITS.members} members`);
    participant.member = name;
    filter = { _id: group._id, members: { $ne: name } };
    update = { $push: { members: name, participants: participant } };
  } else {
    const name = requireString(req.body.member, 'Member', LIMITS.memberName);
    if (!group.members.includes(name)) throw new HttpError(400, `${name} isn’t a member of this group`);
    if (claimedMembers(group).has(name)) throw new HttpError(409, `Someone has already joined as ${name}`);
    participant.member = name;
    filter = { _id: group._id, 'participants.member': { $ne: name } };
    update = { $push: { participants: participant } };
  }

  // Conditional update: two people can't claim the same member at the same moment.
  const result = await Group.updateOne({ ...filter, 'participants.user': { $ne: req.userId } }, { ...update, $set: { updatedAt: new Date() } }, { timestamps: false });
  if (result.modifiedCount === 0) throw new HttpError(409, 'Someone just took that name. Please choose again.');

  const joined = await withPeople(Group.findById(group._id));
  res.status(201).json({ success: true, alreadyJoined: false, group: serializeGroup(joined, req.userId) });
});

module.exports = router;
