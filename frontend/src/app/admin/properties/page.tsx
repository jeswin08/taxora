import { AdminPropertiesPage, ProtectedPage } from "../../../features/WorkspacePages";

export default function AdminPropertiesRoute() {
  return <ProtectedPage adminOnly><AdminPropertiesPage /></ProtectedPage>;
}
