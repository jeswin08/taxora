import { AdminUsersPage, ProtectedPage } from "../../../features/WorkspacePages";

export default function AdminUsersRoute() {
  return <ProtectedPage adminOnly><AdminUsersPage /></ProtectedPage>;
}
