import { Loader2 } from 'lucide-react';
import { useAuth } from './auth/auth-context';
import { LoginPage } from './auth/LoginPage';
import { Workspace } from './components/Workspace';

export function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }
  return user ? <Workspace /> : <LoginPage />;
}
