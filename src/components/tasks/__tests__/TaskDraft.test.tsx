import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { TaskForm } from '../TaskForm';
import { flushDrafts } from '../../../utils/draftPersistence';

const createTask = vi.hoisted(() => vi.fn());
vi.mock('../../../contexts/TaskContext', () => ({ useTask: () => ({ createTask }) }));
vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'device-solo' } }) }));
afterEach(() => { cleanup(); localStorage.clear(); });

it('keeps a draft on Back without creating a task and uses the selected day on submission', async () => {
  const date = '2026-12-15';
  const page = render(<TaskForm date={date} />);
  fireEvent.click(screen.getByRole('button', { name: /add new task/i }));
  fireEvent.change(screen.getByLabelText(/what needs to be done/i), { target: { value: 'Pick up groceries' } });
  await flushDrafts();
  page.unmount();
  expect(createTask).not.toHaveBeenCalled();
  render(<TaskForm date={date} />);
  fireEvent.click(screen.getByRole('button', { name: /resume task draft/i }));
  const field = screen.getByDisplayValue('Pick up groceries');
  fireEvent.submit(field.closest('form')!);
  expect(createTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Pick up groceries', scheduledDate: date }));
  expect(screen.getByRole('button', { name: /add new task/i })).toBeTruthy();
});
