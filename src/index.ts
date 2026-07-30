import dotenv from "dotenv";

// Load env before any module that reads configuration
dotenv.config();

const { startServer } = await import("./server.js");

startServer().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
