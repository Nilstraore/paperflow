-- Copie de l'essentiel de la dernière lecture, pour lister, chercher et additionner.
ALTER TABLE "Document"
  ADD COLUMN "supplier" TEXT,
  ADD COLUMN "documentDate" TEXT,
  ADD COLUMN "total" DECIMAL(18, 4),
  ADD COLUMN "currency" TEXT,
  ADD COLUMN "infos" JSONB;

CREATE INDEX "Document_supplier_idx" ON "Document"("supplier");

-- Documents déjà lus : la donnée la plus récente gagne, correction d'un réviseur comprise.
UPDATE "Document" AS document
SET "supplier" = latest.champs ->> 'fournisseur',
    "documentDate" = latest.champs ->> 'date',
    -- Un total hors limite ferait échouer toute la migration.
    "total" = CASE WHEN (latest.champs ->> 'total')::numeric <= 1e12
                   THEN (latest.champs ->> 'total')::numeric END,
    "currency" = latest.champs ->> 'devise'
FROM (
  SELECT DISTINCT ON ("documentId") "documentId", content -> 'champs' AS champs
  FROM (
    SELECT "documentId", "parsed" AS content, "createdAt" FROM "Extraction"
    UNION ALL
    SELECT "documentId", "correctedJson", "createdAt" FROM "Review" WHERE "correctedJson" IS NOT NULL
  ) AS readings
  ORDER BY "documentId", "createdAt" DESC
) AS latest
WHERE latest."documentId" = document."id" AND latest.champs IS NOT NULL;
