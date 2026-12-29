-- Prix par million de jetons, relevés le 28 décembre 2026.
-- Pour les changer ensuite : UPDATE "PricingConfig", sans redéployer.
INSERT INTO "PricingConfig" ("model", "inputPerMTok", "outputPerMTok") VALUES
  ('claude-opus-5-6', 4, 20),
  ('claude-sonnet-5-6', 2, 10),
  -- Haiku 5.5 : prix des requêtes de 100 000 jetons au plus.
  ('claude-haiku-5-5', 0.1, 0.5),
  -- Faux client du mode démo : prix fictif, pour montrer le suivi des coûts.
  ('demo-simule', 4, 20)
ON CONFLICT ("model") DO NOTHING;
