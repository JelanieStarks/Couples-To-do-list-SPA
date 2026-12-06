import React from 'react';
import { AssistantConsent } from './components/auth/AssistantConsent';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { TaskProvider } from './contexts/TaskContext';
import { DbzHeartLoginGate } from './components/auth/DbzHeartLoginGate';
import { Layout } from './components/ui/Layout';
import { TaskForm } from './components/tasks/TaskForm';
import { RoutineBlock } from './components/tasks/RoutineBlock';
import { TodaysTasks } from './components/tasks/TodaysTasks';
import { TurboWeekTracker } from './components/calendar/TurboWeekTracker';
import { LifeMeetingPanel } from './components/meetings/LifeMeetingPanel';
// Feature components are now rendered inside TopNav cards, not directly here.

// 🚀 Main App Component - Where the magic happens
function AppContent() {
  const { isAuthenticated, isLoading } = useAuth();

  let content = null;
  if (isLoading) {
    content = (
      <div className="min-h-[50vh] bg-transparent flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-300">🤖 Jarvis is warming up the productivity engines...</p>
        </div>
      </div>
    );
  } else if (!isAuthenticated) {
    content = <DbzHeartLoginGate />;
  } else if (new URLSearchParams(location.search).has('authorization_id')) {
    content = <AssistantConsent id={new URLSearchParams(location.search).get('authorization_id')} />;
  } else {
    content = (
      <div className="space-y-8">
        {/* Welcome Section */}
        <div className="text-center">
          <h2 className="text-3xl font-bold text-slate-100 mb-2">
            Welcome to Your Productivity Command Center! 🎯
          </h2>
          <p className="text-slate-300 max-w-2xl mx-auto">
            🤖 Use the panel below and the weekly planner to organize your day.
          </p>
        </div>

        {/* Quick add row */}
        <div className="max-w-3xl mx-auto">
          <TaskForm />
        </div>

        <LifeMeetingPanel />

        {/* Dashboard: Routine + Today's Tasks */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] gap-6">
          <RoutineBlock />
          <TodaysTasks />
        </div>

        {/* Turbo Week Tracker */}
        <TurboWeekTracker />
      </div>
    );
  }

  return <Layout>{content}</Layout>;
}

function App() {
  return (
    <AuthProvider>
      <TaskProvider>
        <AppContent />
      </TaskProvider>
    </AuthProvider>
  );
}

export default App;
