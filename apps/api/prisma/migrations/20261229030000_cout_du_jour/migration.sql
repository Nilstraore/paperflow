-- Le coût du jour est relu avant chaque traitement : sans index, toute la table serait parcourue.
CREATE INDEX "Extraction_createdAt_idx" ON "Extraction"("createdAt");
CREATE INDEX "AuditEvent_action_createdAt_idx" ON "AuditEvent"("action", "createdAt");
