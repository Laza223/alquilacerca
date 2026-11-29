import { TEST_DATABASE_URL } from "./test-db";

// Valores solo para pruebas. Las claves de Turnstile son las de prueba públicas de Cloudflare.
Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: TEST_DATABASE_URL,
  BETTER_AUTH_SECRET: "test-secret-que-solo-sirve-para-las-pruebas-0123456789",
  BETTER_AUTH_URL: "http://localhost:3000",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  HASH_SECRET: "test-hash-secret-que-solo-sirve-para-las-pruebas-0123",
  ADMIN_EMAILS: "Admin@AlquilaCerca.test, otra.admin@alquilacerca.test",
  EMAIL_TRANSPORT: "file",
  EMAIL_FILE_DIR: ".tmp/test-emails",
  EMAIL_FROM: "AlquilaCerca <hola@alquilacerca.test>",
  TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  DNI_SECRET_KEY: "test-dni-secret-que-solo-sirve-para-las-pruebas-0123",
  CRON_SECRET: "test-cron-secret-que-solo-sirve-para-las-pruebas",
});
