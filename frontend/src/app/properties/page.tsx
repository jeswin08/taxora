import { PropertiesPage, ProtectedPage } from "../../features/WorkspacePages";

export default function PropertiesRoute() {
  return <ProtectedPage><PropertiesPage /></ProtectedPage>;
}
