import { Route, Routes } from "react-router";
import { Shell } from "./components/Shell";
import { AccuracyPage } from "./pages/AccuracyPage";
import { AlertsPage } from "./pages/AlertsPage";
import { InsightsPage } from "./pages/InsightsPage";
import { NetworkPage } from "./pages/NetworkPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RepoPage } from "./pages/RepoPage";
import { RisingNowPage } from "./pages/RisingNowPage";
import { SearchPage } from "./pages/SearchPage";

export function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<NetworkPage />} />
        <Route path="rising" element={<RisingNowPage />} />
        <Route path="alerts" element={<AlertsPage />} />
        <Route path="repos/:owner/:name" element={<RepoPage />} />
        <Route path="insights" element={<InsightsPage />} />
        <Route path="accuracy" element={<AccuracyPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
