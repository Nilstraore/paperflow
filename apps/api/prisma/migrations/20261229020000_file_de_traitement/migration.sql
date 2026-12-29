ALTER TABLE "Job" ADD COLUMN "runAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Un document n'a jamais deux traitements en attente ou en cours. Prisma ne sait pas décrire un
-- index partiel : il n'apparaît donc pas dans schema.prisma.
CREATE UNIQUE INDEX "Job_documentId_actif_key" ON "Job" ("documentId")
  WHERE "state" IN ('PENDING', 'RUNNING');
