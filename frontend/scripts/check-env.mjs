import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper to parse simple .env files if not loaded by runner
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!(key in process.env)) {
          process.env[key] = val;
        }
      }
    }
  } catch (err) {
    // ignore
  }
}

// Load .env.local in frontend, and root .env
loadEnvFile(path.resolve(__dirname, '../.env.local'));
loadEnvFile(path.resolve(__dirname, '../.env'));
loadEnvFile(path.resolve(__dirname, '../../.env'));

const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod') || process.env.VERCEL_ENV === 'production';
// Google sign-in is opt-in: it is only enabled when explicitly turned on AND the web
// SDK keys are provided. Without them the app still works with email + password.
const googleAuthEnabled = (process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED || 'false').toLowerCase() === 'true';

const PLACEHOLDERS = ['replace', 'your_', 'xxx', 'changeme'];

function validateVar(name, val, isApiKey = false) {
  if (!val || typeof val !== 'string' || val.trim().length === 0) {
    return { ok: false, reason: 'missing or empty' };
  }
  if (val.includes('"') || val.includes("'")) {
    return { ok: false, reason: 'contains quotes' };
  }
  if (/\s/.test(val)) {
    return { ok: false, reason: 'contains whitespace' };
  }
  const lower = val.toLowerCase();
  for (const ph of PLACEHOLDERS) {
    if (lower.includes(ph)) {
      return { ok: false, reason: `contains placeholder token "${ph}"` };
    }
  }
  if (isApiKey && !val.startsWith('AIza')) {
    return { ok: false, reason: 'API key must start with "AIza"' };
  }
  return { ok: true };
}

console.log('--- Environment Check (Google Auth & Firebase) ---');
console.log(`Google Auth Enabled: ${googleAuthEnabled}`);
console.log(`Mode: ${isProd ? 'production' : 'development'}`);

let hasErrors = false;

if (googleAuthEnabled) {
  const varsToCheck = [
    { name: 'NEXT_PUBLIC_FIREBASE_API_KEY', isApiKey: true },
    { name: 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', isApiKey: false },
    { name: 'NEXT_PUBLIC_FIREBASE_PROJECT_ID', isApiKey: false },
    { name: 'NEXT_PUBLIC_FIREBASE_APP_ID', isApiKey: false },
  ];

  for (const item of varsToCheck) {
    const val = process.env[item.name];
    const res = validateVar(item.name, val, item.isApiKey);
    if (res.ok) {
      console.log(`  [PASS] ${item.name}`);
    } else {
      console.warn(`  [WARN] ${item.name}: ${res.reason}`);
      hasErrors = true;
    }
  }
} else {
  console.log('  Google Auth is disabled. Skipping Firebase checks.');
}

console.log('--------------------------------------------------');

if (hasErrors && isProd) {
  console.error('[ERROR] Production build failed: Invalid or placeholder Firebase configuration when Google Auth is enabled.');
  console.error('See docs/FIREBASE_SETUP.md for setup instructions.');
  process.exit(1);
} else if (hasErrors) {
  console.warn('[NOTICE] Development mode: Some Firebase variables are missing or invalid.');
  console.warn('Google sign-in will be disabled or show configuration warning.');
  process.exit(0);
} else {
  console.log('[OK] All required environment variables passed validation.');
  process.exit(0);
}
