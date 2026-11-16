// RF-19
// Conecta NextAuth a los métodos GET y POST para el inicio y control de sesión.

import NextAuth from "next-auth";
import { opcionesAutenticacion } from "@/lib/auth";

const manejador = NextAuth(opcionesAutenticacion);

export { manejador as GET, manejador as POST };
