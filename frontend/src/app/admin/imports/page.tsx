import { DatasetImportsPage, ProtectedPage } from "../../../features/WorkspacePages";

export default function AdminImportsRoute() {
  return <ProtectedPage adminOnly><DatasetImportsPage /></ProtectedPage>;
}
