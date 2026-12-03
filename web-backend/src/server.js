import "dotenv/config";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { connectDatabase } from "./db.js";

async function startServer() {
try {
await connectDatabase();
const app = createApp();

app.listen(config.port, config.host, () => {
  console.log(
    "Face + Eye web API listening at http://" +
      config.host +
      ":" +
      config.port,
  );
});

} catch (error) {
console.error(`Failed to start Face + Eye web API (${error?.name ?? "Error"}).`);
process.exitCode = 1;
}
}

startServer();
