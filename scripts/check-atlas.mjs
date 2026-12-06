import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set. Add it to .env.local first.");
  process.exitCode = 1;
} else {
  const client = new MongoClient(uri, { appName: "ShiftNear setup check", serverSelectionTimeoutMS: 12000 });
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB_NAME || "shiftnear");
    await db.command({ ping: 1 });
    await db.listCollections({}, { nameOnly: true }).toArray();
    console.log(`MongoDB Atlas is reachable. Database access is ready for “${db.databaseName}”.`);
  } catch (error) {
    const message = error instanceof Error ? error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s"']+/ig, "mongodb+srv://[redacted]") : "Unknown connection error.";
    console.error(`MongoDB Atlas check failed: ${message}`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}
