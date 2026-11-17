/**
 * API nomenclatures: procesa las peticiones y valida datos y permisos antes de responder.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { opcionesAutenticacion } from "@/lib/auth";
import { interpretarNuevaNomenclatura } from "@/lib/request-validation";

// GET /api/nomenclatures — Enumera todos los campos de nomenclatura.
export async function GET() {
  const session = await getServerSession(opcionesAutenticacion);

  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const fields = await prisma.nomenclatureField.findMany({
    orderBy: { fieldOrder: "asc" }
  });

  return NextResponse.json(fields);
}

// POST /api/nomenclatures — Crea un campo de nomenclatura.
export async function POST(request: Request) {
  const session = await getServerSession(opcionesAutenticacion);

  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  try {
    let requestBody: unknown;
    try {
      requestBody = await request.json();
    } catch {
      return NextResponse.json({ error: "El cuerpo JSON de la solicitud no es v\u00e1lido." }, { status: 400 });
    }
    const parsedPayload = interpretarNuevaNomenclatura(requestBody);
    if (!parsedPayload.ok) {
      return NextResponse.json({ error: parsedPayload.error }, { status: 400 });
    }
    const { fieldName, fieldOrder, isRequired, separator } = parsedPayload.value;

    const newField = await prisma.nomenclatureField.create({
      data: {
        fieldName,
        fieldOrder,
        isRequired,
        separator,
      }
    });

    return NextResponse.json(newField, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error al crear campo de nomenclatura" }, { status: 500 });
  }
}

// DELETE /api/nomenclatures — Elimina un campo de nomenclatura por ID (mediante parámetro de consulta).
export async function DELETE(request: Request) {
  const session = await getServerSession(opcionesAutenticacion);

  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Se requiere el ID del campo" }, { status: 400 });
    }

    await prisma.nomenclatureField.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Error al eliminar campo de nomenclatura" }, { status: 500 });
  }
}
