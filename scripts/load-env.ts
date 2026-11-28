import nextEnv from "@next/env";

/** Carga `.env.local` y compañía igual que Next.js, para los scripts. */
nextEnv.loadEnvConfig(process.cwd());
