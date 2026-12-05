// Copies every collection (documents and indexes) from one MongoDB database to
// another, e.g. after the project's default database was renamed:
//
//   node scripts/rename-database.js                     # splitwise -> khatayaarana
//   node scripts/rename-database.js <from> <to>
//
// The source database is left untouched as a backup; drop it yourself once you
// have checked the copy. Refuses to run if the target already contains data.
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');

const [from = 'splitwise', to = 'khatayaarana'] = process.argv.slice(2);

// Same server as the app uses (MONGODB_URI), whatever database it names.
const serverUri = (() => {
  const uri = new URL(process.env.MONGODB_URI || 'mongodb://localhost:27017/');
  uri.pathname = '/';
  return uri.toString();
})();

async function main() {
  const connection = await mongoose.createConnection(serverUri).asPromise();
  try {
    const source = connection.useDb(from, { useCache: false }).db;
    const target = connection.useDb(to, { useCache: false }).db;

    const collections = (await source.listCollections().toArray()).filter((c) => c.type !== 'view' && !c.name.startsWith('system.'));
    if (collections.length === 0) {
      console.log(`Nothing to copy: database "${from}" is empty or does not exist.`);
      return;
    }
    for (const { name } of await target.listCollections().toArray()) {
      if ((await target.collection(name).estimatedDocumentCount()) > 0) {
        throw new Error(`Database "${to}" already has data (collection "${name}"). Nothing was copied.`);
      }
    }

    for (const { name } of collections) {
      const documents = await source.collection(name).find().toArray();
      if (documents.length > 0) await target.collection(name).insertMany(documents, { ordered: true });

      const indexes = (await source.collection(name).indexes()).filter((index) => index.name !== '_id_');
      if (indexes.length > 0) {
        await target.collection(name).createIndexes(
          indexes.map(({ key, name: indexName, unique, sparse, expireAfterSeconds, partialFilterExpression, collation }) => ({
            key,
            name: indexName,
            ...(unique !== undefined && { unique }),
            ...(sparse !== undefined && { sparse }),
            ...(expireAfterSeconds !== undefined && { expireAfterSeconds }),
            ...(partialFilterExpression !== undefined && { partialFilterExpression }),
            ...(collation !== undefined && { collation }),
          }))
        );
      }

      const copied = await target.collection(name).countDocuments();
      if (copied !== documents.length) throw new Error(`Count mismatch in "${name}": ${documents.length} read, ${copied} written.`);
      console.log(`  ${name}: ${copied} document(s), ${indexes.length} index(es)`);
    }
    console.log(`Copied "${from}" -> "${to}". "${from}" was left untouched as a backup.`);
  } finally {
    await connection.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
