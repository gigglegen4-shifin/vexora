import { useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { VexoraProvider, useVexora } from './context/VexoraContext';
import { VexoraErrorBoundary, VexoraLogo } from './components/ui/VexoraBrand';
import { AuthScreen } from './components/shell/AuthScreen';
import { WorkspaceShell } from './components/shell/WorkspaceShell';
import { PublicShareView } from './components/PublicShareView';
import { PublicChatShareView } from './components/ai/PublicChatShareView';
import { DashboardPage } from './components/pages/DashboardPage';
import { MediaLibraryPage } from './components/pages/MediaLibraryPage';
import { FoldersPage, CollectionsPage } from './components/pages/FoldersCollectionsPage';
import { AiStudioPage } from './components/pages/AiStudioPage';
import { PromptLibraryPage } from './components/pages/PromptLibraryPage';
import { ToolsPage } from './components/pages/ToolsPage';
import {
  BackupCenterPage,
  StorageManagerPage,
  UploadManagerPage,
} from './components/pages/StorageAndUploadsPage';
import {
  ActivityHistoryPage,
  NotificationsPage,
  SharedLinksPage,
  TrashPage,
} from './components/pages/ManagePages';
import {
  AboutContactPage,
  AdminPage,
  SettingsPage,
} from './components/pages/SettingsAdminAboutPages';

function VexoraWorkspace() {
  const { isAuthenticated, authReady, route } = useVexora();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#080808] text-white flex flex-col items-center justify-center gap-4 p-6">
        <VexoraLogo />
        <div className="flex items-center gap-2 text-xs text-neutral-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#FFD000]" />
          Loading your creative workspace...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthScreen />;
  }

  const renderRoute = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardPage />;
      case 'images':
        return <MediaLibraryPage mode="images" />;
      case 'videos':
        return <MediaLibraryPage mode="videos" />;
      case 'files':
        return <MediaLibraryPage mode="files" />;
      case 'favorites':
        return <MediaLibraryPage mode="favorites" />;
      case 'recent':
        return <MediaLibraryPage mode="recent" />;
      case 'folders':
        return <FoldersPage />;
      case 'collections':
        return <CollectionsPage />;
      case 'prompts':
        return <PromptLibraryPage />;
      case 'ai-studio':
        return <AiStudioPage />;
      case 'tools':
        return <ToolsPage />;
      case 'uploads':
        return <UploadManagerPage />;
      case 'storage':
        return <StorageManagerPage />;
      case 'backups':
        return <BackupCenterPage />;
      case 'shared':
        return <SharedLinksPage />;
      case 'trash':
        return <TrashPage />;
      case 'notifications':
        return <NotificationsPage />;
      case 'activity':
        return <ActivityHistoryPage />;
      case 'settings':
        return <SettingsPage />;
      case 'about':
        return <AboutContactPage mode="about" />;
      case 'contact':
        return <AboutContactPage mode="contact" />;
      case 'admin':
        return <AdminPage />;
      default:
        return <DashboardPage />;
    }
  };

  return <WorkspaceShell>{renderRoute()}</WorkspaceShell>;
}

export default function App() {
  const { shareToken, chatShareToken } = useMemo(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return {
        shareToken: params.get('share')?.trim() || '',
        chatShareToken: params.get('chatShare')?.trim() || '',
      };
    } catch {
      return { shareToken: '', chatShareToken: '' };
    }
  }, []);

  if (chatShareToken) {
    return (
      <VexoraErrorBoundary>
        <PublicChatShareView token={chatShareToken} />
      </VexoraErrorBoundary>
    );
  }

  if (shareToken) {
    return (
      <VexoraErrorBoundary>
        <PublicShareView token={shareToken} />
      </VexoraErrorBoundary>
    );
  }

  return (
    <VexoraErrorBoundary>
      <VexoraProvider>
        <VexoraWorkspace />
      </VexoraProvider>
    </VexoraErrorBoundary>
  );
}
