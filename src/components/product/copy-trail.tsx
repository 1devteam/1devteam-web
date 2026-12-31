import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { emptyWorkspace, fileDigest, putGraft, readGraft, readWorkspace, workspaceJson, WORKSPACE_KEY } from "@/lib/tgse/dashboard";
import type { Project } from "@/lib/product/types";

type MaterializedArchive = {
  filename: string;
  markdown: string;
  zip: Uint8Array;
  tgseEvidence: string;
  identity: string;
};

type ArchiveWorkerResponse =
  | {
      ok: true;
      filename: string;
      markdown: string;
      zip: ArrayBuffer;
      tgseEvidence: string;
    }
  | {
      ok: false;
      error: string;
    };

function triggerDownload(archive: MaterializedArchive) {
  const zipBuffer = archive.zip.buffer.slice(
    archive.zip.byteOffset,
    archive.zip.byteOffset + archive.zip.byteLength,
  ) as ArrayBuffer;
  const blob = new Blob([zipBuffer], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = archive.filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function CopyTrail({ project }: { project: Project }) {
  const navigate = useNavigate();
  const identity = project.id + ":" + project.updatedAt + ":" + (project.origin?.sha ?? "unresolved");
  const currentIdentity = useRef(identity);
  currentIdentity.current = identity;
  const [open, setOpen] = useState(false);
  const [archive, setArchive] = useState<MaterializedArchive | null>(null);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    areaRef.current?.focus();
    areaRef.current?.select();
  }, [open, archive?.markdown]);

  async function materialize(): Promise<MaterializedArchive | null> {
    if (building) return null;
    setError(null);

    let next = archive?.identity === identity ? archive : null;
    if (!next) {
      setBuilding(true);
      try {
        next = await new Promise<MaterializedArchive>((resolve, reject) => {
          const worker = new Worker(new URL("../../lib/product/archive-worker.ts", import.meta.url), {
            type: "module",
          });
          workerRef.current = worker;

          worker.onmessage = (event: MessageEvent<ArchiveWorkerResponse>) => {
            worker.terminate();
            workerRef.current = null;
            if (!event.data.ok) {
              reject(new Error(event.data.error));
              return;
            }
            resolve({
              filename: event.data.filename,
              markdown: event.data.markdown,
              zip: new Uint8Array(event.data.zip),
              tgseEvidence: event.data.tgseEvidence,
              identity,
            });
          };

          worker.onerror = (event) => {
            worker.terminate();
            workerRef.current = null;
            reject(new Error(event.message || "Could not build G.R.A.F.T.+ pack."));
          };

          worker.postMessage({
            profile: {
              name: project.profile.name,
              provenance: project.profile.provenance,
            },
            origin: project.origin,
            files: project.files.map(({ path, content, language }) => ({ path, content, language })),
          });
        });
        if (currentIdentity.current !== identity) throw new Error("Project revision changed during reconstruction; retry against the current revision.");
        setArchive(next);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not build G.R.A.F.T.+ pack.");
        return null;
      } finally {
        setBuilding(false);
      }
    }

    return next;
  }

  async function download() {
    const next = await materialize();
    if (next) { triggerDownload(next); setOpen(true); }
  }

  async function handoffToTgse() {
    const next = await materialize();
    if (!next) return;
    try {
      // Only the canonical receipt and graph are passed to the same validator as
      // TGSE file imports. Never persist or transfer raw ingested source.
      const digest = await fileDigest(next.tgseEvidence);
      const summary = readGraft(next.tgseEvidence, digest, new Date().toISOString());
      if (currentIdentity.current !== next.identity) throw new Error("Project revision changed; retry.");
      const previous = localStorage.getItem(WORKSPACE_KEY);
      const workspace = previous ? readWorkspace(previous) : emptyWorkspace();
      localStorage.setItem(WORKSPACE_KEY, workspaceJson(putGraft(workspace, summary)));
      navigate("/tgse#tgse-graft");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not retain structural evidence in TGSE.");
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void download()}
          disabled={building}
          className="min-h-11 rounded-full bg-accent px-4 text-sm font-medium text-accent-fg disabled:opacity-60"
        >
          {building ? "Building pack…" : "Download pack"}
        </button>
        <button type="button" onClick={() => void handoffToTgse()} disabled={building} className="min-h-11 rounded-full border border-border px-4 text-sm font-medium disabled:opacity-60">Use in TGSE</button>
        {error ? <span className="max-w-xs text-right text-xs text-bad">{error}</span> : null}
      </div>
      {open && archive ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-bg/80 p-4 sm:items-center">
          <div className="flex max-h-[90vh] w-full max-w-3xl min-w-0 flex-col rounded-lg border border-border bg-surface p-4">
            <p className="text-sm font-medium">{archive.filename}</p>
            <p className="mt-1 text-sm text-muted">
              Zip is the fact pack: AI receiver guide, ASCII topology, JSON evidence graph, factual change set,
              completeness, unresolved ledger, and receipt. No source dump. Give the pack to an AI;
              G.R.A.F.T.+ does not make the architecture decision.
            </p>
            <textarea
              ref={areaRef}
              readOnly
              value={archive.markdown}
              className="mt-3 min-h-[50vh] w-full min-w-0 flex-1 rounded-md border border-border bg-bg p-3 font-mono text-xs leading-relaxed"
              onFocus={(e) => e.currentTarget.select()}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void download()}
                disabled={building}
                className="min-h-11 rounded-full bg-accent px-4 text-sm font-medium text-accent-fg disabled:opacity-60"
              >
                Download again
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-11 rounded-full border border-border px-4 text-sm font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
