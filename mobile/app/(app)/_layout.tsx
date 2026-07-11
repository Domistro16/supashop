import { Redirect, Slot } from 'expo-router';
import { useAuth } from '@/providers/AuthProvider';
import { AdminShell } from '@/components/AdminShell';
import { LoadingState, Screen } from '@/components/ui';

export default function AdminLayout() {
  const { session, isBootstrapping } = useAuth();
  if (isBootstrapping) return <Screen><LoadingState label="Restoring your session…" /></Screen>;
  if (!session) return <Redirect href="/signin" />;
  return <AdminShell><Slot /></AdminShell>;
}
