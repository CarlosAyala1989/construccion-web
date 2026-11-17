/** Contratos seguros para datos devueltos por las APIs administrativas. */

export function sanitizarConfiguracionAdministrativa<T extends { cloudCredentials: string | null }>(config: T) {
  const { cloudCredentials, ...safe } = config;
  return { ...safe, cloudCredentialsConfigured: Boolean(cloudCredentials) };
}

export function sanitizarEspacioAdministrativo<T extends {
  defaultPassword: string;
  cloudRefreshToken: string | null;
}>(workspace: T) {
  const { defaultPassword, cloudRefreshToken, ...safe } = workspace;
  return {
    ...safe,
    defaultPasswordConfigured: Boolean(defaultPassword),
    cloudRefreshTokenConfigured: Boolean(cloudRefreshToken),
  };
}

export function sanitizarPoliticaAdministrativa<T extends { password: string }>(policy: T) {
  const { password, ...safe } = policy;
  return { ...safe, passwordConfigured: Boolean(password) };
}

export function sanitizarUsuarioAdministrativo<T extends {
  password?: string;
  twoFactorSecret?: string | null;
  workspaces?: Array<{ defaultPassword: string; cloudRefreshToken: string | null }>;
}>(user: T) {
  const { password: _password, twoFactorSecret: _twoFactorSecret, workspaces, ...safe } = user;
  void _password;
  void _twoFactorSecret;
  return {
    ...safe,
    ...(workspaces && { workspaces: workspaces.map(sanitizarEspacioAdministrativo) }),
  };
}
