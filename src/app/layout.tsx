/**
 * Componente principal layout para la navegación y renderización de la aplicación.
 */
import type { Metadata } from "next";
import "./globals.css";
import { ProveedoresSesion } from "@/components/Providers";

export const metadata: Metadata = {
  title: {
    default: "DocuZen",
    template: "%s · DocuZen",
  },
  description: "Gestión segura de documentos, accesos y trazabilidad.",
};

/** Renderiza DisposicionRaiz y coordina su funcionamiento en la interfaz. */
export default function DisposicionRaiz({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-PE">
      <body>
        <ProveedoresSesion>{children}</ProveedoresSesion>
      </body>
    </html>
  );
}
