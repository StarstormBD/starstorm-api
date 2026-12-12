import { Link } from "react-router";

export function repoPath(repo: string): string {
  const [owner = "", name = ""] = repo.split("/");
  return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
}

/** owner/name, linked to its Repo detail page. */
export function RepoLink({ repo }: { repo: string }) {
  const [owner, name] = repo.split("/");
  return (
    <Link to={repoPath(repo)} className="repo-link">
      <span className="repo-owner">{owner}/</span>
      <wbr />
      {name}
    </Link>
  );
}
