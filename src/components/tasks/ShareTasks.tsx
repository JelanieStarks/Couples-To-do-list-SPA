import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useTask } from '../../contexts/TaskContext';
import { taskCalendarFile, taskEmailBody, taskEmailLink } from '../../utils/taskSharing';

export default function ShareTasks() {
  const { tasks } = useTask();
  const { partner } = useAuth();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [recipient, setRecipient] = useState(partner?.email ?? '');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');
  const openTasks = tasks.filter(task => !task.completed && !task.deletedAt);
  const chosen = openTasks.filter(task => selected.has(task.id));
  const calendar = taskCalendarFile(chosen);
  const body = taskEmailBody(chosen, message);
  const email = taskEmailLink(recipient.trim(), body);

  function downloadCalendar() {
    const url = URL.createObjectURL(new Blob([calendar], { type: 'text/calendar;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'couples2do-tasks.ics';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(body);
      setStatus('Draft copied.');
    } catch {
      setStatus('Copy failed. Select and copy the preview below.');
    }
  }

  return <section aria-label="Share tasks" className="space-y-4 rounded-xl border border-slate-600 p-4">
    {openTasks.length > 0 && <fieldset>
      <legend className="font-semibold">Choose open tasks</legend>
      <div className="max-h-56 overflow-auto">
        {openTasks.map(task => <label key={task.id} className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={selected.has(task.id)} onChange={event => {
            const checked = event.currentTarget.checked;
            setSelected(previous => {
              const next = new Set(previous);
              if (checked) next.add(task.id);
              else next.delete(task.id);
              return next;
            });
          }} />
          {task.title}
        </label>)}
      </div>
    </fieldset>}
    <div className="space-y-2">
      <h3 className="font-semibold">Calendar</h3>
      <p className="text-sm">Import the calendar file into Google Calendar, Outlook, or your phone calendar. Only dated tasks are included. Timed tasks use this device’s time zone and a 30-minute slot.</p>
      <button type="button" className="neon-action-button" disabled={!calendar} onClick={downloadCalendar}>
        Download calendar file
      </button>
    </div>
    <div className="grid gap-2">
      <h3 className="font-semibold">Email {partner?.name || 'your partner'}</h3>
      <label>Recipient email
        <input type="email" value={recipient} onChange={event => setRecipient(event.target.value)} className="glow-form-input block w-full" />
      </label>
      <label>Personal message
        <textarea value={message} onChange={event => setMessage(event.target.value)} className="glow-form-input block w-full" />
      </label>
      {body && <label>Draft preview
        <textarea readOnly value={body} className="glow-form-input block w-full" />
      </label>}
      <div className="flex flex-wrap gap-2">
        {body && email && email.length <= 1800 &&
          <a className="neon-action-button" href={email}>Open email draft</a>}
        <button type="button" className="neon-action-button" disabled={!body} onClick={() => void copyDraft()}>
          Copy draft
        </button>
      </div>
      {email.length > 1800 && <p className="text-sm">Copy this longer draft into your email app.</p>}
      {status && <p role="status">{status}</p>}
    </div>
  </section>;
}
