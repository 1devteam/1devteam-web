import { RepoForm } from "@/components/product/repo-form";
import { useProductStore } from "@/lib/product/store";

export function GraftReconstruct() {
  const projects = useProductStore((s) => s.projects);
  const openProject = useProductStore((s) => s.openProject);
  const list = Object.values(projects).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <section id="reconstruct" className="scroll-mt-24 border-b border-border">
      <div className="container-site max-w-3xl py-12 sm:py-16">
        <p className="mt-3 max-w-2xl text-pretty text-sm text-muted">
          The map lives in this tab until you download it or leave. Reconstruct the same SHA to compare facts, subject to the same ingested files and detector version.
        </p>
        <div className="mt-8">
          <RepoForm onOpened={(id) => openProject(id)} />
        </div>
        {list.length ? (
          <div className="mt-10">
            <h2 className="text-lg font-medium">This tab</h2>
            <ul className="mt-3 space-y-2">
              {list.map((project) => (
                <li key={project.id}>
                  <button
                    type="button"
                    onClick={() => openProject(project.id)}
                    className="text-sm font-medium underline-offset-4 hover:underline"
                  >
                    {project.origin?.kind === "github"
                      ? `${project.origin.owner}/${project.origin.repo}`
                      : project.name}
                  </button>
                  <span className="ml-2 font-mono text-xs text-subtle">
                    {project.profile.files.length} files
                    {project.origin?.omitted ? ` · ${project.origin.omitted} not ingested` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="mt-6 text-sm text-muted">The downloadable pack contains structural facts, not raw source. Unmapped files remain visible; GRAFT+ neither plans nor authorizes your changes.</p>
      </div>
    </section>
  );
}
