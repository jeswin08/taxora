import { AdminDashboardPage, ProtectedPage } from "../../features/WorkspacePages";

export default function AdminDashboardRoute() {
  return <ProtectedPage adminOnly><AdminDashboardPage /></ProtectedPage>;
}
