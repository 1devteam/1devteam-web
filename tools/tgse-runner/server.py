"""MCP stdio bridge; operator authorizes exactly one immutable manifest path."""
import argparse
import asyncio
from pathlib import Path
from typing import Any
from mcp.server.fastmcp import FastMCP
import runner

def build_server(manifest):
    manifest = Path(manifest).resolve(strict=True)
    # Do not silently accept a changed approved configuration in a live session.
    approved = runner.config(manifest)[-1]
    lock = asyncio.Lock()
    server = FastMCP("TGSE local isolated runner", instructions=(
        "Use the hosted TGSE service for charter and static reconstruction. This local "
        "tool executes only an operator-configured manifest, whose witnesses, revisions "
        "and runtime image were selected outside the MCP call. No input shell commands, "
        "no automatic promotion, no external network. Do not upload confidential artifacts."
    ))

    def checked():
        if runner.config(manifest)[-1] != approved:
            raise runner.Hold("Manifest changed; operator must restart local server")
        return manifest

    @server.tool(structured_output=True)
    async def tgse_local_manifest() -> dict[str, Any]:
        """Inspect the approved paired simulation; never executes target code."""
        return await asyncio.to_thread(runner.manifest_info, checked())

    @server.tool(structured_output=True)
    async def tgse_run_pair() -> dict[str, Any]:
        """Run the configured paired simulation in fresh local Docker containers."""
        async with lock:
            # Execution is serialized. Approved path is not a client argument.
            return await asyncio.to_thread(runner.run, checked(), approved)

    return server

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--manifest", required=True)
    args = p.parse_args()
    build_server(args.manifest).run(transport="stdio")

if __name__ == "__main__":
    main()
