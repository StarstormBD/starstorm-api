import { Link } from "react-router";
import { repoPath } from "../api/queries";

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
