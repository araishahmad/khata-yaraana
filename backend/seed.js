// Seeds a demo account for KhataYaarana.
//   npm run seed            -> (re)creates only the demo user and its groups
//   npm run seed -- --reset -> wipes ALL users, groups, expenses and settlements first
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { mongoUri } = require('./config/env');
const { User, Group, Expense, Settlement } = require('./models/schemas');
const { newInviteCode } = require('./lib/access');

const DEMO_EMAIL = 'demo@example.com';
const DEMO_PASSWORD = 'password123';

const daysAgo = (days) => {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - days));
};

async function removeDemoData() {
  const user = await User.findOne({ email: DEMO_EMAIL });
  if (!user) return;
  const groupIds = await Group.find({ createdBy: user._id }).distinct('_id');
  await Promise.all([
    Expense.deleteMany({ groupId: { $in: groupIds } }),
    Settlement.deleteMany({ groupId: { $in: groupIds } }),
    Group.deleteMany({ _id: { $in: groupIds } }),
  ]);
  await user.deleteOne();
}

async function seed() {
  await mongoose.connect(mongoUri);
  console.log(`Connected to ${mongoose.connection.db.databaseName}`);

  if (process.argv.includes('--reset')) {
    await Promise.all([User.deleteMany({}), Group.deleteMany({}), Expense.deleteMany({}), Settlement.deleteMany({})]);
    console.log('Removed all existing data');
  } else {
    await removeDemoData();
  }

  const user = await User.create({
    name: 'Ali Raza',
    email: DEMO_EMAIL,
    password: await bcrypt.hash(DEMO_PASSWORD, 10),
    phone: '+92 300 1234567',
  });
  const owner = { createdBy: user._id };
  const shareable = () => ({ ...owner, inviteCode: newInviteCode() });

  const hostel = await Group.create({ name: 'Hostel Room 12', members: ['Ali', 'Bilal', 'Hamza'], ...shareable() });
  const trip = await Group.create({ name: 'Murree Trip', members: ['Ali', 'Sana', 'Usman', 'Zara'], ...shareable() });
  const office = await Group.create({ name: 'Office Lunch', members: ['Ali', 'Fahad', 'Hina'], ...shareable() });

  const expense = (group, fields) => ({
    groupId: group._id,
    splitAmong: group.members,
    splitMethod: 'equal',
    ...owner,
    ...fields,
  });

  await Expense.create([
    expense(hostel, { title: 'Monthly groceries', amount: 4500, paidBy: 'Ali', date: daysAgo(2), category: 'Groceries' }),
    expense(hostel, {
      title: 'Electricity bill',
      amount: 6200,
      paidBy: 'Bilal',
      date: daysAgo(6),
      category: 'Utilities',
      splitMethod: 'custom',
      customShares: [
        { member: 'Ali', amount: 2500 },
        { member: 'Bilal', amount: 1850 },
        { member: 'Hamza', amount: 1850 },
      ],
    }),
    expense(hostel, { title: 'Internet', amount: 3000, paidBy: 'Hamza', date: daysAgo(12), category: 'Utilities' }),
    expense(trip, { title: 'Hotel booking', amount: 18000, paidBy: 'Sana', date: daysAgo(20), category: 'Travel' }),
    expense(trip, { title: 'Dinner at the Mall Road', amount: 7200, paidBy: 'Ali', date: daysAgo(19), category: 'Food' }),
    expense(trip, { title: 'Fuel', amount: 5000, paidBy: 'Usman', date: daysAgo(21), category: 'Transport' }),
    expense(office, { title: 'Biryani lunch', amount: 2400, paidBy: 'Fahad', date: daysAgo(1), category: 'Food' }),
    expense(office, { title: 'Chai and samosas', amount: 900, paidBy: 'Ali', date: daysAgo(4), category: 'Food' }),
  ]);

  await Settlement.create({ groupId: trip._id, from: 'Zara', to: 'Sana', amount: 4000, settledAt: daysAgo(15), ...owner });

  console.log('Demo data ready.');
  console.log(`Sign in with ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

seed()
  .catch((error) => {
    console.error('Seeding failed:', error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.connection.close());
