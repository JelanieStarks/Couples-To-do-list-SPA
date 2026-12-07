# Offline workspace

Sign into the updated app once on a trusted device while the cloud is available. Then use **Open saved workspace** if cloud sign-in is unavailable. This opens the previously verified workspace stored in that browser profile or native app installation. Protect the device with its operating system lock. Sign out to remove the offline shortcut. A first sign-in, sign-up, and OAuth consent require the cloud.

Tasks, routines, and Life Meetings can be edited locally. **Save & Sync** saves first, then checks the cloud. If the session needs to be renewed and the authentication service responds, sign into the same account. Records are scoped to the original household and user. A different account or household does not receive the queued edits.

Apply `supabase/migrations/202612060001_workspace_versions.sql` before testing cloud routine and task history uploads. Those changes append revision rows using household RLS and operation IDs. Routine displays choose the latest revision. Task displays still use the existing task merge and explicit trash markers. The history keeps observed edits even when a different revision wins the visible view. Life Meetings keep pending changes with their original base and use the existing merge and revision checks when replayed. Older routines become cloud revisions on the next edit and save.

The hosted web app pre-caches its app shell and feature bundles on an online visit. Android, Windows, and the Chrome extension already ship with their UI files. ChatGPT's remote connector requires a network connection.

## Moving to another backend

Keep the Typescript record models and local workspace keys stable. Implement the `WorkspaceCloud` contract for the destination, and replace the provider in its factory. Map or preserve household/user IDs, entity IDs, revisions, and operation IDs during migration. The auth and ChatGPT connection layers also need their provider configuration updated and verified. Changing a backend URL alone does not move records.

Use **Settings → Download workspace backup** before migration. The versioned JSON contains local records and queued changes. It contains private household content and excludes authentication credentials. Export server records and revision history separately, reconcile IDs on the destination, and validate before switching production clients. The current build provides an export and a cloud adapter boundary. A new backend still needs its adapter and migration tooling.
