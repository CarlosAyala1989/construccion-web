-- F11: cada cambio crítico incrementa esta versión para revocar JWT y sesiones de escritorio.
ALTER TABLE `User`
  ADD COLUMN `authorizationVersion` INTEGER NOT NULL DEFAULT 1;
