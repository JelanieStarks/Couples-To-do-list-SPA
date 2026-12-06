# Couples2Do for ChatGPT

The package contains a portable plugin manifest, the remote MCP connection, and its server source. In supported developer workspaces, add the custom MCP server from the URL in mcp.json, choose OAuth, and sign into Couples2Do. OAuth client credentials belong in the connection settings. The package contains no secrets.

A project administrator must enable the Supabase OAuth server, deploy the web consent screen, and register the ChatGPT callback before testers can connect. See the [Couples2Do integration guide](https://github.com/JelanieStarks/Couples-To-do-list-SPA/blob/release/1.0.20-beta.1/integrations/README.md#chatgpt).

Once connected, type or dictate a request such as “Summarize our last Life Meeting and suggest tasks for the week.” Review any writes when ChatGPT asks for approval.
