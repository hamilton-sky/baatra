import { createDirectoryApp } from './directory-app.js';
import { directoryFile } from './directory.data.js';

const app = await createDirectoryApp({
  directoryFile,
  dbFile: process.env.DIRECTORY_DB_FILE,
  admins: process.env.BAATRA_ADMINS,
  publicUrl: process.env.BAATRA_PUBLIC_URL,
});
await app.listen(Number(process.env.PORT ?? 3000), '127.0.0.1');
console.log(await app.getUrl());
