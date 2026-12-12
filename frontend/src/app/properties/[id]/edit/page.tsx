import { PropertyFormPage, ProtectedPage } from "../../../../features/WorkspacePages";

export default function EditPropertyRoute() {
  return <ProtectedPage><PropertyFormPage /></ProtectedPage>;
}
