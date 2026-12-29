import type { DocumentData, Infos, Invoice, Receipt } from '@paperflow/shared';

/** Présentation d'un document. Change la mise en page, jamais les valeurs. */
export interface LayoutStyle {
  readonly language: 'fr' | 'en';
  readonly dates: 'iso' | 'long' | 'barres';
  readonly amounts: 'simple' | 'fr' | 'en';
  readonly font: FontFamily;
  /** Coordonnées du fournisseur à gauche ou à droite. */
  readonly header: 'left' | 'right';
  /** Lignes de taxes affichées. Leur somme est la valeur `taxes`. */
  readonly taxLines?: readonly { readonly label: string; readonly amount: number }[];
  /** Ligne entre le sous-total et les taxes, par exemple un rabais. */
  readonly discount?: number;
  /** Informations voisines des champs, qu'il ne faut pas confondre avec eux. */
  readonly details?: readonly string[];
  readonly footer?: string;
  /** Remplace « Facture » et « Date », par exemple sur un contrat. */
  readonly title?: string;
  readonly dateLabel?: string;
}

export type FontFamily = 'sans' | 'serif' | 'mono';

/** Un texte posé sur la page. L'origine est en haut à gauche, `y` est la ligne de base. */
export interface TextItem {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly bold: boolean;
  readonly align: 'left' | 'right' | 'center';
}

/** Page prête à être dessinée en PDF ou en image. */
export interface PageLayout {
  readonly width: number;
  readonly height: number;
  readonly font: FontFamily;
  readonly items: readonly TextItem[];
  /** Hauteurs des traits horizontaux. */
  readonly rules: readonly number[];
  readonly margin: number;
  /** Position des totaux, pour couper la page juste avant. */
  readonly totalsTop: number;
}

/** Présentation simple, utilisée par les documents de démonstration. */
export const PLAIN_STYLE: LayoutStyle = {
  language: 'fr',
  dates: 'iso',
  amounts: 'simple',
  font: 'sans',
  header: 'left',
  footer: 'Document fictif, sans valeur.',
};

const WORDS = {
  fr: {
    invoice: 'Facture',
    receipt: 'Reçu',
    date: 'Date',
    description: 'Description',
    quantity: 'Quantité',
    price: 'Prix unitaire',
    amount: 'Montant',
    subtotal: 'Sous-total',
    discount: 'Rabais',
    taxes: 'Taxes',
    total: 'Total',
    payment: 'Paiement',
    currency: 'Devise',
  },
  en: {
    invoice: 'Invoice',
    receipt: 'Receipt',
    date: 'Date',
    description: 'Description',
    quantity: 'Qty',
    price: 'Unit price',
    amount: 'Amount',
    subtotal: 'Subtotal',
    discount: 'Discount',
    taxes: 'Tax',
    total: 'Total due',
    payment: 'Payment',
    currency: 'Currency',
  },
} as const;

/**
 * Met en page une facture ou un reçu fictif.
 *
 * @param content valeurs à imprimer
 * @param style présentation
 */
export function layOut(content: DocumentData, style: LayoutStyle): PageLayout {
  return content.type === 'facture'
    ? layOutInvoice(content.champs, style, content.infos ?? {})
    : layOutReceipt(content.champs, style, content.infos ?? {});
}

/** Coordonnées imprimées sous le nom du fournisseur. */
const supplierLines = (infos: Infos) =>
  [
    infos.fournisseurAdresse,
    [infos.fournisseurTelephone, infos.fournisseurCourriel, infos.fournisseurSite]
      .filter(Boolean)
      .join('   '),
    infos.fournisseurTaxes,
  ].filter(Boolean) as string[];

/** Client et conditions, imprimés avant les lignes. En français : seuls les exemples en ont. */
const clientLines = (infos: Infos) =>
  [
    infos.clientNom && `Client : ${infos.clientNom}`,
    infos.clientAdresse,
    [infos.clientTelephone, infos.clientCourriel].filter(Boolean).join('   '),
    infos.clientNumero && `Numéro de client : ${infos.clientNumero}`,
    infos.commande && `Bon de commande : ${infos.commande}`,
    infos.periodeDebut &&
      infos.periodeFin &&
      `Période : du ${infos.periodeDebut} au ${infos.periodeFin}`,
    infos.echeance && `Échéance : ${infos.echeance}`,
    infos.modalites && `Paiement : ${infos.modalites}`,
  ].filter(Boolean) as string[];

function layOutInvoice(champs: Invoice, style: LayoutStyle, infos: Infos): PageLayout {
  const page = new PageBuilder(595, 842, 56, style.font);
  const words = WORDS[style.language];
  const edge = page.width - page.margin;
  const amount = (value: number) => formatAmount(value, champs.devise, style.amounts);
  const plain = (value: number) => formatAmount(value, null, style.amounts);
  const [near, far] = style.header === 'left' ? [page.margin, edge] : [edge, page.margin];
  const farAlign = style.header === 'left' ? 'right' : 'left';

  page.text(champs.fournisseur, near, { size: 18, bold: true, align: style.header });
  for (const line of supplierLines(infos)) {
    page.down(16);
    page.text(line, near, { size: 9, align: style.header });
  }
  page.down(34);
  page.text(`${style.title ?? words.invoice} ${champs.numero ?? ''}`.trim(), near, {
    size: 13,
    bold: true,
    align: style.header,
  });
  (style.details ?? []).forEach((detail, index) => {
    page.text(detail, far, { align: farAlign, dy: index * 16 });
  });
  page.down(18);
  page.text(`${style.dateLabel ?? words.date} : ${formatDate(champs.date, style)}`, near, {
    align: style.header,
  });
  page.down(18);
  page.text(`${words.currency} : ${champs.devise}`, near, { align: style.header });
  for (const [index, line] of clientLines(infos).entries()) {
    page.down(index === 0 ? 28 : 16);
    page.text(line, near, { align: style.header });
  }
  page.down(36);

  page.text(words.description, page.margin, { bold: true });
  page.text(words.quantity, 350, { bold: true, align: 'right' });
  page.text(words.price, 450, { bold: true, align: 'right' });
  page.text(words.amount, edge, { bold: true, align: 'right' });
  page.rule(6);
  for (const line of champs.lignes ?? []) {
    page.down(22);
    page.text(line.description, page.margin);
    page.text(String(line.quantite), 350, { align: 'right' });
    page.text(plain(line.prixUnitaire), 450, { align: 'right' });
    page.text(plain(round(line.quantite * line.prixUnitaire)), edge, { align: 'right' });
  }
  page.rule(10);
  page.markTotals(16);
  page.down(34);
  const row = (label: string, value: number, bold = false) => {
    page.text(label, 420, { bold, align: 'right' });
    page.text(amount(value), edge, { bold, align: 'right' });
    page.down(18);
  };
  if (champs.sousTotal !== null) {
    row(words.subtotal, champs.sousTotal);
  }
  if (style.discount) {
    row(words.discount, -style.discount);
  }
  for (const tax of style.taxLines ?? [{ label: words.taxes, amount: champs.taxes ?? 0 }]) {
    row(tax.label, tax.amount);
  }
  row(words.total, champs.total, true);
  if (style.footer) {
    page.footer(style.footer);
  }
  return page.build();
}

function layOutReceipt(champs: Receipt, style: LayoutStyle, infos: Infos): PageLayout {
  const page = new PageBuilder(300, 380, 24, style.font);
  const words = WORDS[style.language];
  const middle = page.width / 2;

  page.text(champs.fournisseur, middle, { size: 15, bold: true, align: 'center' });
  for (const line of supplierLines(infos)) {
    page.down(13);
    page.text(line, middle, { size: 7, align: 'center' });
  }
  page.down(22);
  page.text(words.receipt, middle, { align: 'center' });
  page.down(30);
  page.text(`${words.date} : ${formatDate(champs.date, style)}`, page.margin);
  for (const detail of style.details ?? []) {
    page.down(18);
    page.text(detail, page.margin);
  }
  page.rule(12);
  page.markTotals(16);
  page.down(40);
  page.text(words.total, page.margin, { size: 14, bold: true });
  page.text(formatAmount(champs.total, champs.devise, style.amounts), page.width - page.margin, {
    size: 14,
    bold: true,
    align: 'right',
  });
  if (champs.moyenPaiement !== null) {
    page.down(26);
    page.text(`${words.payment} : ${champs.moyenPaiement}`, page.margin);
  }
  if (style.footer) {
    page.footer(style.footer);
  }
  return page.build();
}

interface TextOptions {
  readonly size?: number;
  readonly bold?: boolean;
  readonly align?: TextItem['align'];
  /** Décalage vers le bas, sans déplacer la suite. */
  readonly dy?: number;
}

/** Pose les textes de haut en bas. */
class PageBuilder {
  private y: number;
  private totalsTop = 0;
  private readonly items: TextItem[] = [];
  private readonly rules: number[] = [];

  constructor(
    readonly width: number,
    readonly height: number,
    readonly margin: number,
    private readonly font: FontFamily,
  ) {
    this.y = margin + 6;
  }

  text(text: string, x: number, options: TextOptions = {}): void {
    const { size = 11, bold = false, align = 'left', dy = 0 } = options;
    this.items.push({ text, x, y: this.y + dy, size, bold, align });
  }

  down(distance: number): void {
    this.y += distance;
  }

  rule(offset: number): void {
    this.rules.push(this.y + offset);
  }

  markTotals(offset: number): void {
    this.totalsTop = this.y + offset;
  }

  footer(text: string): void {
    const y = this.height - this.margin / 2;
    this.items.push({ text, x: this.margin, y, size: 9, bold: false, align: 'left' });
  }

  build(): PageLayout {
    const { width, height, margin, font, items, rules, totalsTop } = this;
    return { width, height, margin, font, items, rules, totalsTop };
  }
}

/** Écrit une date dans le format demandé. */
function formatDate(iso: string, { dates, language }: LayoutStyle): string {
  if (dates === 'iso') {
    return iso;
  }
  const [year = '', month = '', day = ''] = iso.split('-');
  if (dates === 'barres') {
    return `${day}/${month}/${year}`;
  }
  return new Intl.DateTimeFormat(language === 'fr' ? 'fr-CA' : 'en-US', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

/** Écrit un montant dans le format demandé, suivi ou précédé de sa devise. */
function formatAmount(value: number, currency: string | null, format: LayoutStyle['amounts']) {
  const fixed = Math.abs(value).toFixed(2);
  const [whole = '', cents = ''] = fixed.split('.');
  const sign = value < 0 ? '-' : '';
  if (format === 'simple') {
    return `${sign}${fixed}${currency ? ` ${currency}` : ''}`;
  }
  const separator = format === 'fr' ? ' ' : ',';
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, separator);
  if (format === 'fr') {
    const symbol = currency === 'EUR' ? '€' : currency;
    return `${sign}${grouped},${cents}${symbol ? ` ${symbol}` : ''}`;
  }
  return `${sign}${currency ? `${currency} ` : ''}${grouped}.${cents}`;
}

/** Arrondit au centime. */
export function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
