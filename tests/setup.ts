// Point the app at a throwaway database before src/lib/db.ts is imported.
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pharma-tests-'));
process.env.DATABASE_PATH = path.join(dir, 'test.sqlite');
process.env.JWT_SECRET = 'test-only-secret';
