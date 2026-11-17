/** Estado mínimo persistido que decide si una sesión aún puede operar. */
export type EstadoAutorizacionUsuario = {
  isActive: boolean;
  role: string;
  accessRole: string;
  authorizationVersion: number;
};

/**
 * Una sesión se revoca ante cualquier cambio de autorización relevante.
 * También rechaza tokens antiguos que no incorporan versión.
 */
export function estaAutorizacionRevocada(
  actual: EstadoAutorizacionUsuario | null,
  sesion: {
    role?: unknown;
    accessRole?: unknown;
    authorizationVersion?: unknown;
  },
) {
  return (
    !actual ||
    !actual.isActive ||
    actual.authorizationVersion !== sesion.authorizationVersion ||
    actual.role !== sesion.role ||
    actual.accessRole !== sesion.accessRole
  );
}
