-- Amplía los campos que recibirán envelopes AES-256-GCM versionados.
ALTER TABLE `Workspace` MODIFY `defaultPassword` TEXT NOT NULL;
ALTER TABLE `SecurityPolicy` MODIFY `password` TEXT NOT NULL;
