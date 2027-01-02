"""Metadata-only Python Shadow probe. Run inside the isolated Python container.

In-process observation is not tamper-proof and does not certify a hostile target.
No arguments, return values, locals, exception messages or environment are inspected.
"""
import hashlib
import json
import linecache
import os
import runpy
import sys
import threading
import time

ROOT = "/source/"
LIMIT = 1600
active = {}
rows = []
lines = []
counts = {"starts": 0, "completed": 0, "dropped": 0, "unmatched": 0, "line_dropped": 0}
lock = threading.Lock()

def observe(frame, event, _arg):
    if event not in ("call", "return"):
        return
    path = frame.f_code.co_filename
    if not path.startswith(ROOT):
        return
    key = (threading.get_ident(), id(frame))
    now = time.monotonic_ns()
    with lock:
        if event == "call":
            counts["starts"] += 1
            parent = frame.f_back
            ancestor = None
            while parent:
                found = active.get((key[0], id(parent)))
                if found:
                    ancestor = found[0]
                    break
                parent = parent.f_back
            if len(active) >= LIMIT:
                counts["dropped"] += 1
                return
            active[key] = (counts["starts"], ancestor, now, path[len(ROOT):],
                           frame.f_code.co_qualname, frame.f_code.co_firstlineno)
        else:
            data = active.pop(key, None)
            if data is None:
                counts["unmatched"] += 1
                return
            counts["completed"] += 1
            if len(rows) >= LIMIT:
                counts["dropped"] += 1
                return
            ident, ancestor, start, owner, name, line = data
            rows.append({"segment": ident, "parent": ancestor, "owner": owner,
                         "operation": name, "line": line, "thread": key[0],
                         "start_ns": start, "duration_ns": now - start})

def trace_lines(frame, event, _arg):
    path = frame.f_code.co_filename
    if not path.startswith(ROOT):
        return None
    if event in ("line", "exception"):
        with lock:
            if len(lines) >= 4000:
                counts["line_dropped"] += 1
            else:
                statement = linecache.getline(path, frame.f_lineno).strip()
                lines.append({"owner": path[len(ROOT):], "operation": frame.f_code.co_qualname,
                              "line": frame.f_lineno, "event": event,
                              "statement_sha256": hashlib.sha256(statement.encode()).hexdigest()})
    return trace_lines

def main():
    sys.path[:0] = ["/source/src", "/source"]
    # Retain ordinary witness failure exit codes; the final report is metadata.
    missing_dependency = False
    try:
        threading.setprofile(observe)
        sys.setprofile(observe)
        threading.settrace(trace_lines)
        sys.settrace(trace_lines)
        runpy.run_path("/witness/check.py", run_name="__main__")
    except ModuleNotFoundError:
        missing_dependency = True
        raise
    finally:
        sys.settrace(None)
        threading.settrace(None)
        sys.setprofile(None)
        threading.setprofile(None)
        with lock:
            payload = {"schema": "1devteam.shadow.python-segments.v1",
                       "scope": "selected Python call segments; no business authority",
                       "missing_dependency": missing_dependency,
                       "counts": {**counts, "remaining_active": len(active)},
                       "segments": rows, "lines": lines}
        # Separate marker from ordinary stderr; observer cannot attest hostile code.
        print("\nTGSE_SHADOW:" + json.dumps(payload, separators=(",", ":")),
              file=sys.stderr, flush=True)

if __name__ == "__main__":
    main()
