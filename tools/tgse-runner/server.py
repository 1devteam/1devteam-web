"""MCP stdio bridge; operator authorizes exactly one immutable manifest path."""
import argparse
import asyncio
from typing import Any
from mcp.server.fastmcp import FastMCP
from scope import ApprovedRunScope

def build_server(manifest):
    scope = ApprovedRunScope(manifest)
    server = FastMCP("TGSE local isolated runner", instructions=(
        "Use the hosted TGSE service for charter and static reconstruction. This local "
        "tool executes only an operator-configured manifest, whose witnesses, revisions "
        "and runtime image were selected outside the MCP call. No input shell commands, "
        "no automatic promotion, no external network. Do not upload confidential artifacts."
    ))

    @server.tool(structured_output=True)
    async def tgse_local_manifest() -> dict[str, Any]:
        """Inspect the approved paired simulation; never executes target code."""
        return await asyncio.to_thread(scope.inspect)

    @server.tool(structured_output=True)
    async def tgse_run_pair(run_id: str | None = None) -> dict[str, Any]:
        """Execute the approved pair. Reuse a run ID to retrieve the existing attempt."""
        return await asyncio.to_thread(scope.execute, run_id)

    @server.tool(structured_output=True)
    async def tgse_local_recent() -> dict[str, Any]:
        """List recent run IDs in this approved scope."""
        return {"runs": await asyncio.to_thread(scope.recent)}

    @server.tool(structured_output=True)
    async def tgse_local_evidence(run_id: str) -> dict[str, Any]:
        """Return observed progress, Shadow summary and final packet for a known run."""
        return await asyncio.to_thread(scope.evidence, run_id)

    @server.tool(structured_output=True)
    async def tgse_local_cancel(run_id: str) -> dict[str, Any]:
        """Request bounded cancellation of an active approved run."""
        return await asyncio.to_thread(scope.cancel, run_id)

    return server

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--manifest", required=True)
    args = p.parse_args()
    build_server(args.manifest).run(transport="stdio")

if __name__ == "__main__":
    main()
