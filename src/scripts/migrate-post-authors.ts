import mongoose from "mongoose";

// One-time script: moves the old single `author` of each post into the new `authors` list
async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");

  await mongoose.connect(uri);
  const posts = mongoose.connection.collection("blogposts");

  const copied = await posts.updateMany(
    { author: { $ne: null }, $or: [{ authors: { $exists: false } }, { authors: { $size: 0 } }] },
    [{ $set: { authors: ["$author"] } }]
  );
  const cleaned = await posts.updateMany({ author: { $exists: true } }, { $unset: { author: "" } });

  console.log(`Posts updated with authors: ${copied.modifiedCount}`);
  console.log(`Old author field removed from: ${cleaned.modifiedCount}`);
  await mongoose.disconnect();
}

main().catch((error: unknown) => {
  console.error("Migration failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});