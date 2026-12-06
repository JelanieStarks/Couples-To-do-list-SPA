# Couples2Do companions

## Phone home screen

Open the hosted Couples2Do web app and use your browser’s **Add to Home Screen** or **Install app** command. Launch it from the home screen to open Today. Use Life Meetings for notes and Week for the planner. The Chrome extension opens the same Today view. Both use the existing household account and sync.

## Chrome

Download the Couples2Do-Chrome artifact from the **Build Couples2Do Chrome companion** workflow, extract it to a permanent folder, open `chrome://extensions`, enable Developer mode and choose **Load unpacked**. Select the folder containing manifest.json. Click the toolbar action to open the bundled index.html. Keep the folder in place when updating so Chrome retains its extension origin and local drafts.

Use your existing Couples2Do account on each PC. Tasks and Life Meeting notes use the same Save & Sync and autosave controls as the web app. Let pending saves finish before switching computers. Changes kept only in a browser profile are available on that computer. Managed computers must permit unpacked extensions.

For a local build, install Node 22+, run `npm ci`, set the public web variables in .env.local as described in docs/SUPABASE-SETUP.md, including both auth and sync flags, and run `node scripts/build-chrome.mjs`. Load dist-chrome.

## Social sign-in and sharing

Google, Microsoft and Apple use Supabase Auth for identity only. The Chrome build uses its identity permission to return from provider sign-in. Calendar and mail sharing are separate from login and require zero calendar or mailbox access.

- In Supabase Auth, configure Google, Azure (Microsoft), and Apple with their provider credentials. Register the project’s `https://PROJECT.supabase.co/auth/v1/callback` URL with each provider. For Microsoft personal and work accounts, configure the app registration for both account types and use the common tenant. For Apple web sign-in, configure the Services ID and rotate the expiring client secret in Supabase.
- Allow the exact hosted web return URL ending in `?social=callback` in Supabase URL Configuration. For Chrome, allow `https://EXTENSION_ID.chromiumapp.org/oauth` for the installation being tested. Use the published extension ID for a distributed build. Keep all provider secrets in Supabase.
- Enable **Allow manual linking** in Supabase Auth. For an existing account, sign in with the original email first, then go to **Menu → Settings → Sign-in methods**. Choose **Link Google**, **Link Microsoft**, or **Link Apple** and complete provider consent. After linking, **Continue with** that provider signs into the same account on another supported device. Email sign-in remains available for recovery.
- Linking is attached to the signed-in account ID, including when Apple uses a relay address. An identity already attached to a separate account must be resolved before linking. The app keeps the two accounts separate.
- Open **Share tasks**, select dated tasks, and download the calendar file. Import it into Google Calendar or Outlook and choose the destination calendar. Imports are one-time events. Undated tasks remain available for email sharing.
- Enter your partner’s email, select the tasks, and preview the draft. **Open email draft** sends the text to your email composer, where you can review and send. Use **Copy draft** if no mail app is configured or the draft is long. The partner address is entered when needed and does not require access to contacts.

## ChatGPT

This companion is a remote MCP app. It uses the signed-in person's Supabase session and household database policies. The model in ChatGPT handles summaries, planning and task extraction.

1. Deploy this branch's web build to an HTTPS site using the existing Vite configuration. Set the Supabase Auth Site URL to the production web app origin and configure the OAuth authorization path to reach the deployed index.html, including the project subdirectory when using GitHub Pages. Opening that URL with a valid authorization_id should show the sign-in gate followed by consent.
2. Enable the Supabase OAuth 2.1 server and use an asymmetric JWT signing key. Register ChatGPT as a confidential OAuth client with the exact callback URI from its connection screen. Keep the client secret in the ChatGPT connection settings.
3. From the repository root run `supabase functions deploy couples-assistant --project-ref YOUR_PROJECT_REF --no-verify-jwt`. The function performs its own OAuth challenge and token verification. Do not add a service-role key. The database needs the existing task and meeting migrations through sync_revision and goals.
4. In ChatGPT's developer app/plugin settings add the HTTPS MCP server at `https://YOUR_PROJECT_REF.supabase.co/functions/v1/couples-assistant`. Choose OAuth and enter the registered client details. Sign in with your Couples2Do account.
5. Type a request, or use the microphone to dictate, review the transcript and send. Try “List my open tasks and suggest the top three for today,” “Save a Life Meeting note for today,” or “Summarize our last Life Meeting and propose follow-up tasks.” Ask ChatGPT to save the chosen tasks. Successful writes return the saved ID and version. Meeting searches return titles and dates. ChatGPT reads the selected meeting when you request a summary or follow-up tasks.

## Acceptance check

Use a test household. Create a task in Chrome, read and complete it in ChatGPT, then check the change in Chrome after sync. Dictate a new meeting note, reopen it on a second PC, then confirm an unrelated household cannot see it. Try updating with a stale revision and confirm the newer note survives.
