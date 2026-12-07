# Test Couples2Do on Chrome and ChatGPT

Use your existing Couples2Do email sign-in and a test household. Begin online and use a task and a Life Meeting note you can safely edit during the beta.

## Chrome extension

1. Download [Couples2Do-Chrome.zip](https://github.com/JelanieStarks/Couples-To-do-list-SPA/releases/download/v1.0.20-beta.1/Couples2Do-Chrome.zip) and extract it to a permanent folder.
2. In Chrome, open `chrome://extensions`, turn on **Developer mode**, and select **Load unpacked**. Choose the extracted folder containing `manifest.json`.
3. Pin Couples2Do from Chrome’s Extensions menu. Click it, sign in, and open **Today**.
4. Create a task named **Chrome beta sync check**. Use **Save & Sync** where offered and wait for the change to sync. Keep the extension folder in place when updating.

## ChatGPT companion

1. Use a ChatGPT workspace that permits custom MCP apps in developer mode. Open the Apps settings and create a custom app named **Couples2Do**.
2. Enter `https://qdasqbghmdircokpwlwr.supabase.co/functions/v1/couples-assistant` as the MCP URL and choose OAuth. Use the registered client details supplied by the project administrator.
3. Connect the app, sign into your Couples2Do account and approve access. In a new chat, enable Couples2Do and ask, “Find my open task named Chrome beta sync check.” Then ask ChatGPT to complete that task and check Chrome after syncing.
4. Dictate “Save a Life Meeting note titled ChatGPT beta check.” Review your transcript, approve the write when prompted, and verify the note in Chrome.

An administrator must deploy the MCP function and web consent screen, enable Supabase OAuth, and register the exact callback URL from ChatGPT. If connection fails before consent, send the error text and step number to the administrator. Keep OAuth secrets and household records out of bug reports.

[Administrator setup](../integrations/README.md#chatgpt) · [Beta release and downloads](https://github.com/JelanieStarks/Couples-To-do-list-SPA/releases/tag/v1.0.20-beta.1)
