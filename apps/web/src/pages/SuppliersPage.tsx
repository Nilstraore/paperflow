import type { Supplier } from '@paperflow/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { fetchSuppliers } from '../api.js';
import { ErrorMessage, Loading } from '../components/Feedback.js';
import { formatAmount, formatReadDate } from '../labels.js';

/** Fournisseurs des documents validés, avec leurs totaux et leurs coordonnées. */
export function SuppliersPage() {
  const suppliers = useQuery({ queryKey: ['suppliers'], queryFn: fetchSuppliers });
  return (
    <>
      <h1>Fournisseurs</h1>
      <p className="intro">D’après les documents validés seulement.</p>
      {suppliers.isError ? (
        <ErrorMessage error={suppliers.error} onRetry={() => void suppliers.refetch()} />
      ) : !suppliers.data ? (
        <Loading>Chargement des fournisseurs…</Loading>
      ) : suppliers.data.items.length === 0 ? (
        <p className="empty">
          Aucun fournisseur pour l’instant. Ils apparaissent dès qu’un document est validé.
        </p>
      ) : (
        <ul className="cards">
          {suppliers.data.items.map((supplier) => (
            <SupplierCard key={supplier.nom} supplier={supplier} />
          ))}
        </ul>
      )}
    </>
  );
}

function SupplierCard({ supplier }: { supplier: Supplier }) {
  const { nom, documents, totaux, dernierDocument, infos } = supplier;
  const contacts = [
    infos.fournisseurAdresse,
    infos.fournisseurTelephone,
    infos.fournisseurCourriel,
    infos.fournisseurSite,
    infos.fournisseurTaxes,
  ].filter(Boolean);
  return (
    <li className="card">
      <h2>
        <Link to={`/?${new URLSearchParams({ q: nom }).toString()}`} className="cover">
          {nom}
        </Link>
      </h2>
      {totaux.map(({ devise, total }) => (
        <p key={devise} className="amount">
          {formatAmount(total, devise)}
        </p>
      ))}
      <p className="muted">
        {documents} {documents > 1 ? 'documents validés' : 'document validé'}
        {dernierDocument && `, le dernier du ${formatReadDate(dernierDocument)}`}
      </p>
      {contacts.length > 0 && (
        <ul className="contacts">
          {contacts.map((contact) => (
            <li key={contact}>{contact}</li>
          ))}
        </ul>
      )}
    </li>
  );
}
