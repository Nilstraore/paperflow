import { useQuery } from '@tanstack/react-query';
import { type ComponentProps, type RefObject, useEffect, useRef } from 'react';
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigationType,
  NavigationType,
} from 'react-router';
import { fetchReviewQueue, RequestError } from './api.js';
import { Icon } from './components/Icon.js';
import { TokenForm } from './components/TokenForm.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { DocumentPage } from './pages/DocumentPage.js';
import { DocumentsPage } from './pages/DocumentsPage.js';
import { HealthPage } from './pages/HealthPage.js';
import { ReviewsPage } from './pages/ReviewsPage.js';
import { SuppliersPage } from './pages/SuppliersPage.js';
import { useHealth } from './use-health.js';

const SECTIONS: readonly {
  readonly to: string;
  readonly icon: ComponentProps<typeof Icon>['name'];
  readonly label: string;
}[] = [
  { to: '/', icon: 'documents', label: 'Documents' },
  { to: '/revue', icon: 'review', label: 'À vérifier' },
  { to: '/fournisseurs', icon: 'suppliers', label: 'Fournisseurs' },
  { to: '/tableau-de-bord', icon: 'dashboard', label: 'Tableau de bord' },
  { to: '/etat', icon: 'health', label: 'État' },
];

/**
 * Cadre commun et adresses de l'application.
 *
 * La navigation est la même partout ; seule la feuille de style la place : en bas sur un téléphone,
 * en colonne d'icônes sur une tablette, en colonne complète sur un ordinateur.
 */
export function App() {
  const health = useHealth();
  const queue = useQuery({ queryKey: ['reviews', 1], queryFn: () => fetchReviewQueue(1) });
  const needsToken = queue.error instanceof RequestError && queue.error.code === 'UNAUTHORIZED';
  const waiting = queue.data?.total ?? 0;
  const main = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  useArrival(main, pathname);

  return (
    <div className="shell">
      <header className="rail">
        <Link to="/" className="brand">
          Paperflow
        </Link>
        <nav aria-label="Principale">
          {SECTIONS.map(({ to, icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              // Le détail d'un document fait partie de la première section.
              className={({ isActive }) =>
                isActive || (to === '/' && pathname.startsWith('/documents/')) ? 'active' : ''
              }
            >
              <Icon name={icon} />
              <span>{label}</span>
              {to === '/revue' && waiting > 0 && <span className="count">{waiting}</span>}
            </NavLink>
          ))}
        </nav>
      </header>
      <div className="stage">
        {!health.isError && health.data?.mode === 'demo' && (
          <p className="banner">Mode démo : données simulées</p>
        )}
        {/* La clé rejoue l'entrée à chaque changement de page. */}
        <main key={pathname} ref={main} tabIndex={-1}>
          {needsToken ? <TokenForm /> : <Pages />}
        </main>
      </div>
    </div>
  );
}

/**
 * Au changement de page, remonte en haut et y place le focus : sinon, un lecteur d'écran resterait sur
 * un lien disparu. Avec « Précédent », le navigateur retrouve lui-même la position.
 */
function useArrival(main: RefObject<HTMLElement | null>, pathname: string): void {
  const navigation = useNavigationType();
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) {
      return;
    }
    previous.current = pathname;
    if (navigation !== NavigationType.Pop) {
      document.documentElement.scrollTop = 0;
    }
    main.current?.focus({ preventScroll: true });
  }, [main, navigation, pathname]);
}

/** Une adresse par écran. */
function Pages() {
  return (
    <Routes>
      <Route index element={<DocumentsPage />} />
      <Route path="documents/:id" element={<DocumentPage />} />
      <Route path="revue" element={<ReviewsPage />} />
      <Route path="fournisseurs" element={<SuppliersPage />} />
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
