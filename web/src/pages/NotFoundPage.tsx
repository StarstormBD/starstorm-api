import { Link } from "react-router";
import { PageHeader } from "../components/PageHeader";

export function NotFoundPage() {
  return (
    <PageHeader title="Page not found">
      There is nothing at this address. <Link to="/">See what's rising now</Link>
    </PageHeader>
  );
}
