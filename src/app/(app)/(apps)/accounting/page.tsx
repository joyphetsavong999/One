import { redirectToAppEntry } from "@/components/shell/app-index";

export default async function Page() {
  return redirectToAppEntry("accounting");
}
