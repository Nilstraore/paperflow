import { useQuery } from '@tanstack/react-query';
import { Link, NavLink, Route, Routes } from 'react-router';
import { fetchReviewQueue, RequestError } from './api.js';
import { TokenForm } from './components/TokenForm.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { DocumentPage } from './pages/DocumentPage.js';
import { DocumentsPage } from './pages/DocumentsPage.js';
import { HealthPage } from './pages/HealthPage.js';
import { ReviewsPage } from './pages/ReviewsPage.js';
import { useHealth } from './use-health.js';

/** Cadre commun et adresses de l'application. */
export function App() {
  const health = useHealth();
  const queue = useQuery({ queryKey: ['reviews', 1], queryFn: () => fetchReviewQueue(1) });
  const needsToken = queue.error instanceof RequestError && queue.error.code === 'UNAUTHORIZED';
  const waiting = queue.data?.total ?? 0;

  return (
    <>
      {!health.isError && health.data?.mode === 'demo' && (
        <p className="banner">Mode démo : données simulées</p>
      )}
      <header className="bar">
        <Link to="/" className="brand">
          Paperflow
        </Link>
        <nav aria-label="Principale">
          <NavLink to="/" end>
            Documents
          </NavLink>
          <NavLink to="/revue">
            À vérifier
            {waiting > 0 && <span className="count">{waiting}</span>}
          </NavLink>
          <NavLink to="/tableau-de-bord">Tableau de bord</NavLink>
          <NavLink to="/etat">État</NavLink>
        </nav>
      </header>
      <main>{needsToken ? <TokenForm /> : <Pages />}</main>
    </>
  );
}

/** Une adresse par écran. */
function Pages() {
  return (
    <Routes>
      <Route index element={<DocumentsPage />} />
      <Route path="documents/:id" element={<DocumentPage />} />
      <Route path="revue" element={<ReviewsPage />} />
      <Route path="tableau-de-bord" element={<DashboardPage />} />
      <Route path="etat" element={<HealthPage />} />
      <Route
        path="*"
        element={
          <p className="empty">
            Cette page n’existe pas. <Link to="/">Voir les documents</Link>
          </p>
        }
      />
    </Routes>
  );
}
