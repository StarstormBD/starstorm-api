import { PageHeader } from "../components/PageHeader";

/** Holds a page's place in the navigation until its ticket is done. */
export function ComingSoonPage({ title }: { title: string }) {
  return <PageHeader title={title}>This page isn't built yet.</PageHeader>;
}
