import { Route, Routes } from "react-router";
import { Shell } from "./components/Shell";
import { AccuracyPage } from "./pages/AccuracyPage";
import { AlertsPage } from "./pages/AlertsPage";
import { ComingSoonPage } from "./pages/ComingSoonPage";
import { InsightsPage } from "./pages/InsightsPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RepoPage } from "./pages/RepoPage";
import { RisingNowPage } from "./pages/RisingNowPage";

export function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<RisingNowPage />} />
        <Route path="alerts" element={<AlertsPage />} />
        <Route path="repos/:owner/:name" element={<RepoPage />} />
        <Route path="insights" element={<InsightsPage />} />
        <Route path="accuracy" element={<AccuracyPage />} />
        <Route path="search" element={<ComingSoonPage title="Search" />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
