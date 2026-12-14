import { Link } from "react-router";
import { PageHeader } from "../components/PageHeader";

export function NotFoundPage() {
  return (
    <PageHeader title="Page not found" line="scarlet">
      No line stops at this address. <Link to="/">Back to the network map</Link>, or <Link to="/rising">see what's rising now</Link>.
    </PageHeader>
  );
}
