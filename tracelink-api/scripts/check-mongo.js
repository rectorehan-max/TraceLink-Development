require("dotenv").config();
const { MongoClient } = require("mongodb");

(async () => {
  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB_NAME || "tracelink_logs");
    const result = await db.collection("connection_test").insertOne({ createdAt: new Date() });
    console.log("Connected. Inserted test document", result.insertedId.toString());
    await db.collection("connection_test").drop();
    console.log("Test collection removed. MongoDB is ready.");
  } finally {
    await client.close();
  }
})().catch((error) => {
  console.error("Failed:", error.message);
  process.exit(1);
});