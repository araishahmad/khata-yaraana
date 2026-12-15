// Who may see and change a group: its owner, plus anyone who joined it with the
// invite code. Owner-only actions (edit, delete, reset code) use findOwnedGroup.
const mongoose = require('mongoose');
const crypto = require('crypto');
const { Group } = require('../models/schemas');
const { HttpError } = require('../middleware/errors');

const accessFilter = (userId) => ({ $or: [{ createdBy: userId }, { 'participants.user': userId }] });

const accessibleGroupIds = (userId) => Group.find(accessFilter(userId)).distinct('_id');

async function findAccessibleGroup(groupId, userId) {
  if (!mongoose.isValidObjectId(groupId)) throw new HttpError(404, 'Group not found');
  const group = await Group.findOne({ _id: groupId, ...accessFilter(userId) });
  if (!group) throw new HttpError(404, 'Group not found');
  return group;
}

const ownerIdOf = (group) => String(group.createdBy?._id ?? group.createdBy);
const isOwner = (group, userId) => ownerIdOf(group) === String(userId);

async function findOwnedGroup(groupId, userId) {
  const group = await findAccessibleGroup(groupId, userId);
  if (!isOwner(group, userId)) throw new HttpError(403, 'Only the group’s owner can do that');
  return group;
}

// Names and payment details of the owner and the people who joined: group mates see
// each other's payment details next to "Settle up" (see serializeGroup).
const withPeople = (target) =>
  target.populate([
    { path: 'createdBy', select: 'name paymentMethods' },
    { path: 'participants.user', select: 'name paymentMethods' },
  ]);

// --- Invite codes -------------------------------------------------------------
// 8 characters from an alphabet without look-alikes (no 0/O, 1/I/L), shown as XXXX-XXXX.
// 31^8 ≈ 850 billion combinations, so codes can't realistically be guessed.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function newInviteCode(length = 8) {
  let code = '';
  while (code.length < length) {
    const byte = crypto.randomBytes(1)[0];
    if (byte < 248) code += ALPHABET[byte % ALPHABET.length]; // 248 = 8 × 31: no modulo bias
  }
  return code;
}

/** Accepts codes typed with spaces, dashes or lower case. */
const normalizeInviteCode = (input) => String(input ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Gives the group a fresh, unique code and saves it. */
async function assignInviteCode(group) {
  for (let attempt = 0; attempt < 5; attempt++) {
    group.inviteCode = newInviteCode();
    try {
      await group.save();
      return group;
    } catch (error) {
      if (error.code !== 11000) throw error; // anything but a (vanishingly rare) duplicate
    }
  }
  throw new HttpError(500, 'Could not create an invite code, please try again');
}

/** Groups created before sharing existed get a code on startup. */
async function ensureInviteCodes() {
  const missing = await Group.find({ $or: [{ inviteCode: { $exists: false } }, { inviteCode: null }] });
  for (const group of missing) await assignInviteCode(group);
  return missing.length;
}

module.exports = {
  accessFilter,
  accessibleGroupIds,
  findAccessibleGroup,
  findOwnedGroup,
  isOwner,
  ownerIdOf,
  withPeople,
  newInviteCode,
  normalizeInviteCode,
  assignInviteCode,
  ensureInviteCodes,
};
