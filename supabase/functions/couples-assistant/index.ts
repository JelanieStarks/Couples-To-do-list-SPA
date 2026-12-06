import { createMcpHandler, McpServer } from 'npm:@modelcontextprotocol/server@^2.0.0';
import { pipeline } from 'npm:@supabase/middleware@1';
import { withOAuthProtectedResource, withSupabase } from 'npm:@supabase/server@^1.6.0';
import { z } from 'npm:zod@^4.3.6';

const page = z.object({ offset: z.number().int().min(0).default(0) });
const priority = z.enum(['A1','A2','A3','B1','B2','B3','C1','C2','C3','D']);
const fields = {
  title: z.string().trim().min(1).max(240),
  description: z.string().max(8000),
  priority,
  assignment: z.enum(['me','partner','both']),
  scheduledDate: z.iso.date(),
  scheduledTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
};
const write = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const read = { readOnlyHint: true, openWorldHint: false };
const asText = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] });

Deno.serve(pipeline([withOAuthProtectedResource(), withSupabase({ auth: 'user' })], async (req, { supabase }) => {
  const handler = createMcpHandler(() => {
    const server = new McpServer({ name: 'couples2do', version: '1.0.0' });
    async function account() {
      const token = req.headers.get('authorization')?.replace(/^Bearer /i, '');
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user) throw new Error('Sign in to Couples2Do.');
      const userId = data.user.id;
      const { data: member, error: lookup } = await supabase.from('household_members')
        .select('household_id').eq('user_id', userId).single();
      if (lookup || !member) throw new Error('Could not load your household.');
      return { userId, household: member.household_id };
    }
    server.registerTool('list_tasks', {
      description: 'List household tasks for daily planning, prioritization and scheduling. Pages contain up to 30 tasks.',
      inputSchema: page.extend({ completed: z.boolean().optional() }), annotations: read,
    }, async ({ offset, completed }) => {
      const { household } = await account();
      let query = supabase.from('tasks').select('client_id, task_data, updated_at')
        .eq('household_id', household).is('deleted_at', null);
      if (completed !== undefined) query = query.eq('completed', completed);
      const { data, error } = await query.order('client_id').range(offset, offset + 29);
      if (error) throw error;
      return asText(data);
    });

    server.registerTool('save_task', {
      description: 'Create or edit one task. Generate a UUID for a new task and reuse it on retries. For edits use client_id and updated_at from list_tasks. Supports completing and reopening.',
      inputSchema: z.object(fields).partial().extend({ id: z.string().min(1).max(160),
        expectedUpdatedAt: z.string().optional(), completed: z.boolean().optional() }), annotations: write,
    }, async ({ id, expectedUpdatedAt, ...changes }) => {
      const { household, userId } = await account();
      const { data: row, error } = await supabase.from('tasks').select('task_data, updated_at, created_by, deleted_at')
        .eq('household_id', household).eq('client_id', id).maybeSingle();
      if (error) throw error;
      if (row?.deleted_at || (row?.updated_at ?? undefined) !== expectedUpdatedAt) throw new Error('Task changed. Read the latest version before editing.');
      const now = new Date().toISOString();
      const task = { priority: 'C1', assignment: 'me', color: '#8b5cf6', completed: false,
        createdAt: now, ...row?.task_data, ...changes, id, createdBy: row?.created_by ?? userId, updatedAt: now };
      if (!task.title) throw new Error('A new task needs a title.');
      task.urgency = ({ A: 'urgent', B: 'high', C: 'medium', D: 'low' } as Record<string,string>)[task.priority[0]];
      if (!row || changes.assignment !== undefined) {
        if (task.assignment === 'partner') {
          const { data: partner, error } = await supabase.from('household_members').select('user_id')
            .eq('household_id', household).neq('user_id', userId).single();
          if (error || !partner) throw new Error('Link a partner before assigning this task.');
          task.assignedTo = partner.user_id;
        } else if (task.assignment === 'me') task.assignedTo = userId;
        else delete task.assignedTo;
      }
      if (changes.completed === true && !task.completedAt) task.completedAt = now;
      if (changes.completed === false) delete task.completedAt;
      const values = { task_data: task, title: task.title, description: task.description ?? null,
        priority: task.priority, assignment: task.assignment, assigned_to: task.assignedTo ?? null,
        color: task.color, completed: task.completed, completed_at: task.completedAt ?? null,
        scheduled_date: task.scheduledDate ?? null, scheduled_time: task.scheduledTime ?? null, updated_at: now };
      const mutation = row ? supabase.from('tasks').update(values).eq('household_id', household)
        .eq('client_id', id).eq('updated_at', expectedUpdatedAt)
        : supabase.from('tasks').insert({ ...values, household_id: household, client_id: id, created_by: userId, created_at: now });
      const saved = await mutation.select('client_id,updated_at').single();
      if (saved.error) throw new Error('Save failed. Read current tasks before retrying.');
      return asText(saved.data);
    });

    server.registerTool('list_meetings', {
      description: 'List Life Meeting titles and dates to find a meeting. Fetch its contents with get_meeting only if the user needs them. Pages contain up to 10 meetings.',
      inputSchema: page, annotations: read,
    }, async ({ offset }) => {
      const { household } = await account();
      const { data, error } = await supabase.from('life_meetings')
        .select('id,title,meeting_date,status,sync_revision')
        .eq('household_id', household).order('meeting_date', { ascending: false }).order('id').range(offset, offset + 9);
      if (error) throw error;
      return asText(data);
    });
    server.registerTool('get_meeting', {
      description: 'Read a single household Life Meeting for a summary, goals or follow-up tasks. Use its ID from list_meetings.',
      inputSchema: z.object({ id: z.uuid() }), annotations: read,
    }, async ({ id }) => {
      const { household } = await account();
      const { data, error } = await supabase.from('life_meetings')
        .select('id,title,meeting_date,status,check_in,gratitude,agenda,decisions,action_items,goals,notes,sync_revision')
        .eq('household_id', household).eq('id', id).single();
      if (error) throw new Error('Meeting is unavailable.');
      return asText(data);
    });
    server.registerTool('save_meeting_note', {
      description: 'Append typed or dictated notes to a meeting using its current revision. For a new meeting provide a new UUID, title and local date. Keep the same ID on retry.',
      inputSchema: z.object({ id: z.uuid(), note: z.string().trim().min(1).max(16000), title: fields.title.optional(),
        date: z.iso.date().optional(), revision: z.number().int().nonnegative().optional() }), annotations: write,
    }, async ({ id, note, title, date, revision }) => {
      const { household, userId } = await account();
      const table = () => supabase.from('life_meetings');
      if (revision === undefined) {
        if (!title || !date) throw new Error('Provide a title and date for a new meeting.');
        const { data, error } = await table().insert({ id, title, meeting_date: date, notes: note,
          household_id: household, created_by: userId }).select('id,sync_revision').single();
        if (error) throw new Error('Could not create the meeting. Check existing meetings before retrying.');
        return asText(data);
      }
      const current = await table().select('notes').eq('id', id).eq('household_id', household).eq('sync_revision', revision).single();
      if (current.error) throw new Error('Meeting changed or unavailable. Reload it first.');
      const { data, error } = await table().update({ notes: [current.data.notes, note].filter(Boolean).join('\n\n'),
        sync_revision: revision + 1, updated_at: new Date().toISOString() })
        .eq('id', id).eq('household_id', household).eq('sync_revision', revision).select('id,sync_revision').single();
      if (error) throw new Error('Meeting changed or unavailable. Reload before retrying.');
      return asText(data);
    });
    return server;
  });
  return handler.fetch(req);
}));
