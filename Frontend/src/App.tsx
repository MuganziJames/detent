import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { PlatformPage } from './pages/PlatformPage';
import { FeaturesPage } from './pages/FeaturesPage';
import { DocsPage } from './pages/DocsPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { ArticlePage } from './pages/ArticlePage';
import { SolutionPage } from './pages/SolutionPage';
import { SecurityPage } from './pages/SecurityPage';
import { CareersPage } from './pages/CareersPage';
import { AboutPage } from './pages/AboutPage';
import { LoginPage } from './pages/LoginPage';
import { AuthPlaceholderPage } from './pages/AuthPlaceholderPage';
import { ConsolePage } from './pages/ConsolePage';
import { ActivityPage } from './pages/ActivityPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { RulesPage } from './pages/RulesPage';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { ConnectedAppsPage } from './pages/ConnectedAppsPage';

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/platform" element={<PlatformPage />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/docs" element={<Navigate to="/docs/introduction" replace />} />
          <Route path="/docs/:slug" element={<DocsPage />} />
          <Route path="/research" element={<ResourcesPage />} />
          <Route path="/research/:slug" element={<ArticlePage />} />
          <Route path="/resources" element={<Navigate to="/research" replace />} />
          <Route path="/solutions" element={<Navigate to="/solutions/fintech" replace />} />
          <Route path="/solutions/:industry" element={<SolutionPage />} />
          <Route path="/security" element={<SecurityPage />} />
          <Route path="/careers" element={<CareersPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<AuthPlaceholderPage mode="signup" />} />
          <Route path="/console" element={<ConsolePage />} />
          <Route path="/console/activity" element={<ActivityPage />} />
          <Route path="/console/reports" element={<ReportsPage />} />
          <Route path="/console/settings" element={<SettingsPage />} />
          <Route path="/console/rules" element={<RulesPage />} />
          <Route path="/console/approvals" element={<ApprovalsPage />} />
          <Route path="/console/apps" element={<ConnectedAppsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;

