import { DashboardPage, ProtectedPage } from "../../features/WorkspacePages";

export default function DashboardRoute() {
  return <ProtectedPage><DashboardPage /></ProtectedPage>;
}
