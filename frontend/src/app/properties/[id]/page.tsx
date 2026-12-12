import { PropertyDetailPage, ProtectedPage } from "../../../features/WorkspacePages";

export default function PropertyDetailRoute() {
  return <ProtectedPage><PropertyDetailPage /></ProtectedPage>;
}
