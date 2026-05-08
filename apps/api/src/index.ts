import "dotenv/config";
import { createApp } from "./app";

const PORT = parseInt(process.env.PORT ?? process.env.API_PORT ?? "4000", 10);

const app = createApp();

app.listen(PORT, () => {
  console.log(`BookIt API running on http://localhost:${PORT}`);
});
