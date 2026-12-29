import type { Prompt } from './prompt.js';
import { PROMPT_V3 } from './v3.js';

const INFOS = `<infos>
Remplis aussi le bloc infos. Recopie ce qui est imprimé, sans rien deviner. Une information absente ou illisible vaut un texte vide "".
- fournisseurAdresse, fournisseurTelephone, fournisseurCourriel, fournisseurSite : les coordonnées de l'entreprise qui émet le document. Une adresse tient sur une ligne, ses parties séparées par des virgules.
- fournisseurTaxes : ses numéros d'inscription aux taxes avec leur nom, comme « TPS 123456789 RT0001, TVQ 1234567890 TQ0001 ». Jamais les montants.
- clientNom, clientAdresse, clientTelephone, clientCourriel : la personne ou l'entreprise à qui le document est adressé.
- clientNumero : le numéro de client, de membre ou de compte client.
- echeance : la date limite de paiement, au format AAAA-MM-JJ. Pour des versements, la date du premier. Si le document écrit seulement un délai, comme « 30 jours », laisse echeance vide et écris le délai dans modalites.
- modalites : les conditions de paiement en une phrase courte, comme « 12 versements de 33,73 $ » ou « Net 30 jours ».
- periodeDebut, periodeFin : la période couverte ou la durée du contrat, au format AAAA-MM-JJ.
- commande : le numéro de commande ou de bon de commande.
Ne recopie jamais un numéro de carte, de compte bancaire, d'assurance sociale ou de permis, même en partie.
</infos>`;

/**
 * Quatrième version : v3, plus les coordonnées et les informations de paiement.
 *
 * Les consignes de v3 sont reprises telles quelles : un écart de mesure entre les deux vient donc
 * seulement du bloc ajouté.
 */
export const PROMPT_V4: Prompt = {
  version: 'v4',
  readsInfos: true,
  system: `${PROMPT_V3.system}\n\n${INFOS}`,
  user: PROMPT_V3.user,
};
