# Firebase Authentication Setup for DataPilot AI

This guide walks you through setting up Google Sign-In with Firebase Authentication for DataPilot AI, configuring environment variables, and establishing production security controls.

---

## 1. Firebase Project Setup

1. **Create Firebase Project**:
   - Navigate to [Firebase Console](https://console.firebase.google.com/).
   - Click **Add project**, name it `datapilot-ai` (or your chosen identifier), and click **Continue**.
   - Google Analytics is optional; choose your preference and click **Create project**.

2. **Enable Google Sign-In Provider**:
   - In the left sidebar, navigate to **Build** → **Authentication**.
   - Click **Get started**.
   - Under the **Sign-in method** tab, select **Google** from the list of providers.
   - Switch the toggle to **Enable**.
   - Select a **Project support email** from the dropdown menu.
   - Click **Save**.

3. **Configure Authorized Domains**:
   - Still in **Authentication**, switch to the **Settings** tab.
   - Click **Authorized domains**.
   - Verify `localhost` is listed.
   - Add your production domains (e.g., `app.datapilot.ai`, `your-vercel-domain.vercel.app`) and any preview/staging domains.

4. **Register Web Application (Frontend Config)**:
   - Click the gear icon next to **Project Overview** in the left sidebar and select **Project settings**.
   - Under the **General** tab, scroll down to the **Your apps** section.
   - Click the **Web** icon (`</>`) to add an app.
   - Register app with a nickname (e.g. `datapilot-web`), leave Firebase Hosting unchecked, and click **Register app**.
   - You will see the `firebaseConfig` object containing:
     - `apiKey`
     - `authDomain`
     - `projectId`
     - `appId`

5. **Generate Admin Service Account Key (Backend Secret)**:
   - In **Project settings**, click the **Service accounts** tab.
   - Ensure **Firebase Admin SDK** is selected.
   - Click **Generate new private key**, then confirm **Generate key**.
   - A `.json` credential file will download to your computer.
   - Base64-encode this file for deployment:
     ```bash
     # Linux / macOS:
     base64 -w0 key.json > key.b64

     # Windows PowerShell:
     [Convert]::ToBase64String([IO.File]::ReadAllBytes("key.json")) | Out-File -Encoding ascii key.b64
     ```
   - Copy the base64 string into `FIREBASE_SERVICE_ACCOUNT_JSON_B64` on your backend environment.
   - **Crucial Security Step**: Delete the downloaded `key.json` and `key.b64` files immediately from your local disk. Never commit raw JSON service account keys to git.

---

## 2. Environment Variables Reference

### Frontend (`frontend/.env.local` or hosting provider)
> [!NOTE]
> Firebase frontend configuration values (`NEXT_PUBLIC_FIREBASE_*`) are **public by design** and bundled into client JavaScript. They identify your Firebase project to Google's Auth servers and are secured by domain whitelisting in the Firebase Console.

| Variable | Description | Example |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Public Firebase Web API Key | `AIzaSyD...` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase Auth Domain | `datapilot-ai.firebaseapp.com` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase Project ID | `datapilot-ai` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase Web App ID | `1:1234567890:web:abcdef` |
| `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` | Feature flag toggle (`true`/`false`) | `true` |
| `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` | Local emulator host (optional) | `localhost:9099` |

### Backend (`backend/.env` or Docker / Cloud environment)
> [!IMPORTANT]
> The Firebase Admin Service Account key is a **high-privilege secret**. It allows administrative verification of user identities on behalf of your backend. Never expose it to the browser or commit it to source control.

| Variable | Description | Example |
|---|---|---|
| `GOOGLE_AUTH_ENABLED` | Backend feature flag (`true`/`false`) | `true` |
| `FIREBASE_PROJECT_ID` | Matches Firebase Project ID | `datapilot-ai` |
| `FIREBASE_SERVICE_ACCOUNT_JSON_B64` | Base64-encoded Service Account JSON | `ewogICJ0eXBlI...` |
| `GOOGLE_APPLICATION_CREDENTIALS` | Alternative path to service account JSON file | `/etc/secrets/firebase.json` |
| `GOOGLE_ALLOWED_EMAIL_DOMAINS` | Optional comma-separated domain filter | `company.com,partner.org` |
| `FIREBASE_AUTH_EMULATOR_HOST` | Host for Auth Emulator in dev/testing | `firebase-emulator:9099` |

---

## 3. Local Development with Firebase Emulator

To test Google authentication locally without external Firebase API calls:
1. Start the Docker stack including the `firebase-emulator` service:
   ```bash
   docker compose --profile dev up -d
   ```
2. The emulator listens on port `9099`.
3. Set `FIREBASE_AUTH_EMULATOR_HOST=localhost:9099` (backend) and `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST=localhost:9099` (frontend).

---

## 4. Git Security Precautions

Ensure `.gitignore` contains patterns preventing accidental credential commits:
```gitignore
*.json.key
*firebase*.json
*service-account*.json
*.b64
```

---

## 5. Troubleshooting & Error Resolutions

| Error / Symptom | Root Cause | Resolution |
|---|---|---|
| `auth/api-key-not-valid` | Invalid or placeholder Firebase Web API key | Verify `NEXT_PUBLIC_FIREBASE_API_KEY` in `.env.local`. Must start with `AIza` and match Project Settings in Firebase Console. |
| `auth/unauthorized-domain` | Current domain/host is not whitelisted | Add your hostname (e.g. `localhost`, `app.yourdomain.com`) in Firebase Console → Authentication → Settings → Authorized domains. |
| `INVALID_GOOGLE_TOKEN` | Project ID mismatch or expired token | Ensure `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (frontend) exactly matches `FIREBASE_PROJECT_ID` (backend). Token has a 1-hour lifespan. |
| `AUTH_PROVIDER_UNAVAILABLE` (503) | Network / Google Cert fetch failure | Transient network issue connecting to Google Auth servers or public cert endpoints. Safe to retry automatically. |
| `DOMAIN_NOT_ALLOWED` (403) | Restricted email domain policy | The signing-in email domain does not match `GOOGLE_ALLOWED_EMAIL_DOMAINS`. Update the allowed domains list if needed. |
| `ACCOUNT_DISABLED` (403) | Inactive or deactivated user | The user account has been disabled (`is_active=False`). An administrator must re-enable it. |
| Docker container using old env | Next.js inlines `NEXT_PUBLIC_*` at build time | Run `docker compose up --build` whenever you update frontend environment variables. |
| Vercel build missing variables | Variables updated but deployment is cached | Go to Vercel Project Settings → Environment Variables, save changes, and trigger a **Redeploy**. |

