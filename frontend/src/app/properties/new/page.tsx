import { PropertyFormPage, ProtectedPage } from "../../../features/WorkspacePages";

export default function NewPropertyRoute() {
  return <ProtectedPage><PropertyFormPage /></ProtectedPage>;
}
