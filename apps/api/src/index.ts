import "dotenv/config";
import { createApp } from "./app";

const PORT = parseInt(process.env.PORT ?? process.env.API_PORT ?? "4000", 10);

const app = createApp();

app.listen(PORT, () => {
  console.log(`BookIt API running on port ${PORT}`);
});
# Fri May  8 13:38:31 PDT 2026
