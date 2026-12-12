import { Route, Routes } from "react-router";
import { Shell } from "./components/Shell";
import { AlertsPage } from "./pages/AlertsPage";
import { ComingSoonPage } from "./pages/ComingSoonPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RisingNowPage } from "./pages/RisingNowPage";

export function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<RisingNowPage />} />
        <Route path="alerts" element={<AlertsPage />} />
        <Route path="repos/:owner/:name" element={<ComingSoonPage title="Repo detail" />} />
        <Route path="insights" element={<ComingSoonPage title="Insights" />} />
        <Route path="accuracy" element={<ComingSoonPage title="Accuracy" />} />
        <Route path="search" element={<ComingSoonPage title="Search" />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
