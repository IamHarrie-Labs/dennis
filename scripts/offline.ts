// Runs Dennis locally with iMessage switched off, so test accounts never text real numbers.
process.env.PHOTON_PROJECT_ID = "";
process.env.PHOTON_PROJECT_SECRET = "";
process.env.DB_PATH ??= "data/offline.db";
await import("../src/server.ts");
