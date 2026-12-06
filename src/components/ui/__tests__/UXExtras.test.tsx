import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { AuthProvider } from '../../../contexts/AuthContext';
import { TaskProvider } from '../../../contexts/TaskContext';
import { Layout } from '../Layout';

const user = {
  id: 'test-user', name: 'Test User', inviteCode: 'ABC123',
  color: '#000000', createdAt: '2026-12-06T00:00:00.000Z',
};

// These tests focus on small UX enhancements. They aim to be readable and behavior-driven.

describe('Small UX enhancements', () => {
  beforeEach(() => {
    // Ensure deterministic starting point for auth/UI
    localStorage.clear();
  });

  const renderLayout = () => {
    render(<AuthProvider initialUser={user}>
      <TaskProvider><Layout><div>Planner</div></Layout></TaskProvider>
    </AuthProvider>);
  };

  const openDrawer = async () => {
    fireEvent.click(await screen.findByTestId('hamburger-btn'));
    return screen.findByTestId('side-drawer');
  };

  it('shows a resize handle on the side drawer (md+ only)', async () => {
    renderLayout();
    await openDrawer();
    // We assert the handle exists in DOM; responsiveness is covered by CSS classes.
    expect(screen.getByTestId('drawer-resize-handle')).toBeTruthy();
  });

  it('allows copying the invite code with feedback', async () => {
    renderLayout();
    // Mock clipboard in JSDOM so the copy action succeeds without throwing
    const originalClipboard = (navigator as any).clipboard;
    (navigator as any).clipboard = {
      writeText: vi.fn().mockResolvedValue(undefined),
    };
    const copyBtn = await screen.findByTestId('copy-invite');
    fireEvent.click(copyBtn);
    // Feedback label appears
  expect(await screen.findByText(/copied!/i)).toBeTruthy();
    // Restore clipboard
    (navigator as any).clipboard = originalClipboard;
  });

  it('exposes Clear All Local Data under Settings card', async () => {
    renderLayout();
    const drawer = await openDrawer();
  const settingsSection = within(drawer).getByTestId('drawer-settings');
  expect(within(settingsSection).getByTestId('drawer-clear-data')).toBeTruthy();
  });

  it('drawer nav items are wired: Dashboard/Planner/AI/Partner/Settings', async () => {
    renderLayout();
    const drawer = await openDrawer();
    fireEvent.click(screen.getByTestId('nav-ai'));
    expect(within(drawer).getByTestId('drawer-ai')).toBeTruthy();

    fireEvent.click(screen.getByTestId('nav-partner'));
    expect(within(drawer).getByTestId('drawer-partner')).toBeTruthy();

    fireEvent.click(screen.getByTestId('nav-settings'));
    expect(within(drawer).getByTestId('drawer-settings')).toBeTruthy();
  });
});
