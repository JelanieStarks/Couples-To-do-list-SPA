import { describe, expect, it } from 'vitest';
import type { Task } from '../types';
import { taskCalendarFile, taskEmailBody, taskEmailLink } from './taskSharing';

const task: Task = {
  id: 'one', title: 'Pick up keys, then call\nHOME', scheduledDate: '2026-12-10',
  assignment: 'both', priority: 'C1', color: '#fff', completed: false,
  createdBy: 'user', createdAt: '2026-12-06', updatedAt: '2026-12-06',
};

describe('task sharing', () => {
  it('exports all-day events with an exclusive end date and escaped title', () => {
    const file = taskCalendarFile([task]);
    expect(file).toContain('DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261211');
    expect(file).toContain('SUMMARY:Pick up keys\\, then call\\nHOME');
    expect(taskCalendarFile([{ ...task, scheduledDate: '2026-02-30' }])).toBe('');
  });

  it('exports timed tasks while folding UTF-8 calendar lines', () => {
    const file = taskCalendarFile([{ ...task, scheduledTime: '12:00', title: 'é'.repeat(70) }]);
    expect(file).toMatch(/DTSTART:\d{8}T\d{6}Z/);
    expect(file.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75)).toBe(true);
  });

  it('accepts a single recipient and encodes the reviewed draft', () => {
    const body = taskEmailBody([task], 'Can you take these?');
    expect(body).toContain('- Pick up keys, then call HOME (2026-12-10)');
    expect(taskEmailLink('partner+tasks@example.com', body)).toContain('mailto:partner%2Btasks@example.com?subject=');
    expect(taskEmailLink('partner@example.com?bcc=other@example.com', body)).toBe('');
    expect(taskEmailLink('partner@example.com\r\nBcc: other@example.com', body)).toBe('');
  });
});
