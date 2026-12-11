"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/modules/auth/guards";
import type { ImportNeighborhoodsInput, PreviewLocality } from "@/modules/geo/osm-import";
import { ConfirmDialog } from "./confirm-dialog";
import { AdminTable, Td, Th, Tr } from "./table";
import { useAdminAction } from "./use-admin-action";

const MAX_FILE_BYTES = 2_000_000;

type Preview = { attribution: string; localities: PreviewLocality[] };
type PreviewAction = (input: { file: unknown }) => Promise<ActionResult<Preview>>;
type ImportAction = (input: ImportNeighborhoodsInput) => Promise<
  ActionResult<{
    created: { name: string; slug: string }[];
    skipped: { name: string; reason: string }[];
  }>
>;

const STATUS_LABEL = { new: "Nuevo", exists: "Ya existe", invalid: "No sirve" } as const;

/**
 * Importar barrios del archivo que generó `pnpm geo:barrios` y Lazar revisó. Se sube el `.json`,
 * se ve la vista previa (los sospechosos vienen destildados) y se confirma. Nada se carga hasta
 * confirmar, y repetirlo no duplica.
 */
export function GeoImport({
  localityId,
  localitySlug,
  previewAction,
  importAction,
}: {
  localityId: string;
  localitySlug: string;
  previewAction: PreviewAction;
  importAction: ImportAction;
}) {
  const previewing = useAdminAction();
  const importing = useAdminAction();
  const [block, setBlock] = useState<PreviewLocality | null>(null);
  const [attribution, setAttribution] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [fileError, setFileError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    setBlock(null);
    setOutcome(null);
    setFileError(null);
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setFileError("El archivo es demasiado grande.");
      return;
    }
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      setFileError("El archivo no es un JSON válido.");
      return;
    }
    // Se manda solo el bloque de esta localidad: el archivo trae todas.
    const sent =
      json && typeof json === "object" && "localities" in json && Array.isArray(json.localities)
        ? {
            ...json,
            localities: json.localities.filter(
              (entry: unknown) =>
                typeof entry === "object" &&
                entry !== null &&
                "localitySlug" in entry &&
                entry.localitySlug === localitySlug,
            ),
          }
        : json;
    const result = await previewing.run(() => previewAction({ file: sent }), { refresh: false });
    if (!result?.ok) return;
    const found = result.data.localities.find((entry) => entry.localitySlug === localitySlug);
    if (!found) {
      setFileError("El archivo no trae barrios para esta localidad.");
      return;
    }
    setAttribution(result.data.attribution);
    setBlock(found);
    setPicked(
      new Set(
        found.items
          .filter((item) => item.status === "new" && !item.suspicious)
          .map((item) => item.osmId + item.slug),
      ),
    );
  }

  const keyOf = (item: PreviewLocality["items"][number]) => item.osmId + item.slug;
  const selected = block?.items.filter((item) => picked.has(keyOf(item))) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor="geo-import-file" className="font-medium text-text">
          Archivo de barrios (.json)
        </label>
        <input
          id="geo-import-file"
          type="file"
          accept="application/json,.json"
          onChange={(event) => void onFile(event.target.files?.[0])}
          className="min-h-11 w-full max-w-form rounded-lg border border-border bg-surface px-3 py-2 text-base text-text file:mr-3 file:font-semibold file:text-primary"
        />
        <p className="type-small text-text-muted">
          Es el archivo de barrios que arma el script de OpenStreetMap (barrios-osm.json), ya
          revisado. Se carga solo lo de esta localidad.
        </p>
      </div>
      {fileError ? (
        <p role="alert" className="type-small text-danger">
          {fileError}
        </p>
      ) : null}
      {previewing.state.status === "error" ? (
        <p role="alert" className="type-small text-danger">
          {previewing.state.message}
        </p>
      ) : null}
      {previewing.state.status === "pending" ? (
        <p role="status" className="type-small text-text-muted">
          Leyendo el archivo…
        </p>
      ) : null}

      {block ? (
        <div className="flex flex-col gap-3">
          <p className="type-small text-text-muted">
            {block.items.filter((item) => item.status === "new").length} nuevos,{" "}
            {block.items.filter((item) => item.status === "exists").length} ya existen,{" "}
            {block.items.filter((item) => item.status === "invalid").length} no sirven.
            {block.items.some((item) => item.suspicious)
              ? " Los sospechosos vienen destildados: miralos antes de tildarlos."
              : ""}
          </p>
          <AdminTable caption="Barrios del archivo">
            <thead>
              <tr>
                <Th>
                  <span className="sr-only">Importar</span>
                </Th>
                <Th>Barrio</Th>
                <Th>Estado</Th>
                <Th>Observación</Th>
              </tr>
            </thead>
            <tbody>
              {block.items.map((item) => {
                const key = keyOf(item);
                return (
                  <Tr key={key}>
                    <Td>
                      <input
                        type="checkbox"
                        aria-label={`Importar ${item.name}`}
                        disabled={item.status !== "new"}
                        checked={picked.has(key)}
                        onChange={(event) => {
                          const next = new Set(picked);
                          if (event.target.checked) next.add(key);
                          else next.delete(key);
                          setPicked(next);
                        }}
                        className="size-5 cursor-pointer accent-primary disabled:cursor-not-allowed"
                      />
                    </Td>
                    <Td className="font-medium">
                      {item.name}
                      <span className="block font-normal text-text-muted">{item.slug}</span>
                    </Td>
                    <Td>
                      <Badge
                        variant={
                          item.status === "new"
                            ? "published"
                            : item.status === "invalid"
                              ? "removed"
                              : "neutral"
                        }
                      >
                        {STATUS_LABEL[item.status]}
                      </Badge>
                    </Td>
                    <Td className="min-w-48 whitespace-normal text-text-muted">
                      {[item.problem, ...item.reasons].filter(Boolean).join(" ") || "—"}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </AdminTable>
          <div>
            <ConfirmDialog
              trigger={
                <Button size="lg" disabled={selected.length === 0}>
                  Importar {selected.length} {selected.length === 1 ? "barrio" : "barrios"}
                </Button>
              }
              title={`¿Importar ${selected.length} ${selected.length === 1 ? "barrio" : "barrios"}?`}
              description="Se crean como barrios activos de esta localidad. Los que ya existen se saltean."
              confirmLabel="Importar"
              pending={importing.state.status === "pending"}
              error={importing.state.status === "error" ? importing.state.message : undefined}
              onConfirm={async () => {
                const result = await importing.run(() =>
                  importAction({
                    localityId,
                    items: selected.map((item) => ({ name: item.name, center: item.center })),
                  }),
                );
                if (!result?.ok) return false;
                setOutcome(
                  `Se cargaron ${result.data.created.length} barrios.${
                    result.data.skipped.length ? ` Se saltearon ${result.data.skipped.length}.` : ""
                  }`,
                );
                setBlock(null);
                return true;
              }}
            />
          </div>
          <p className="type-caption text-text-muted">{attribution}</p>
        </div>
      ) : null}
      {outcome ? (
        <p role="status" className="type-body text-primary">
          {outcome}
        </p>
      ) : null}
    </div>
  );
}
