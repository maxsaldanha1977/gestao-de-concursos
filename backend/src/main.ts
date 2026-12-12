import "reflect-metadata";
import { port } from "./config/environment";
import { createApp } from "./app";

async function bootstrap() {
  const app = await createApp();
  await app.listen(port);
}
void bootstrap();
